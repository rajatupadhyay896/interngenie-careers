import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import * as S from './sources.mjs'
import { mail } from './mail.mjs'
import { enrich } from '../public/js/lib/extract.js'
import { merge, canonicalUrl } from '../public/js/lib/dedupe.js'

const DAY = 864e5
export const idFor = (url) => createHash('sha1').update(canonicalUrl(url)).digest('hex').slice(0, 16)

// previous raw records + this run's results -> new raw records and source health.
export function reconcile(previous, results, now = new Date()) {
  const at = now.toISOString(), today = at.slice(0, 10)
  const prior = new Map((previous.records || []).map((r) => [r.id, r]))
  // Sources that no longer exist are dropped from the report.
  const health = Object.fromEntries(Object.entries(previous.health || {}).filter(([n]) => n in results))
  const next = new Map(), complete = new Set(), failed = new Set()

  for (const [name, res] of Object.entries(results)) {
    const errors = res.units.filter((u) => u.error)
    const reached = res.units.length - errors.length
    for (const u of res.units) {
      if (u.error) failed.add(u.unit)
      else if (!u.jobs.partial) complete.add(u.unit)
    }
    health[name] = {
      lastAttempt: at,
      lastSuccess: reached ? at : health[name]?.lastSuccess || null,
      boards: res.units.length, reached,
      fetched: res.jobs.length, indiaListings: 0,
      errors: errors.slice(0, 40).map((u) => ({ board: u.unit.split(':').slice(1).join(':'), error: u.error.slice(0, 120) })),
      skipped: res.skipped || null,
    }
    for (const j of res.jobs) {
      if (!j.title || !/^https:\/\//i.test(j.url || '') || !S.forIndia(j)) continue
      const id = idFor(j.url)
      const record = enrich({ ...j, id, body: (j.body || '').slice(0, 9000) })
      record.firstSeen = prior.get(id)?.firstSeen || at
      record.lastSeen = at
      record.missed = 0
      next.set(id, record)
      health[name].indiaListings++
    }
  }

  // Keep unseen records unless there is real evidence they closed.
  for (const [id, r] of prior) {
    if (next.has(id)) continue
    const missed = complete.has(r.unit) && !failed.has(r.unit) ? (r.missed || 0) + 1 : r.missed || 0
    const age = now - new Date(r.lastSeen)
    if (missed >= 2 || age > (r.unit.startsWith('mail:') ? 30 : 14) * DAY) continue
    next.set(id, { ...r, missed })
  }
  const records = [...next.values()].filter((r) => !r.deadline || r.deadline >= today)
  return { records, health }
}

export async function main(env = process.env) {
  const dir = env.DATA_DIR || 'data'
  const cfg = JSON.parse(await readFile(new URL('./config.json', import.meta.url), 'utf8'))
  const previous = await readFile(`${dir}/state.json`, 'utf8').then(JSON.parse).catch((e) => {
    if (e.code === 'ENOENT') return { records: [], health: {} }
    throw e
  })
  const names = ['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workday', 'workable', 'unstop', 'jobicy', 'adzuna']
  const settled = await Promise.all([...names.map((n) => S[n](cfg, env)), mail(env)])
  const results = Object.fromEntries([...names, 'email-alerts'].map((n, i) => [n, settled[i]]))
  const { records, health } = reconcile(previous, results)
  const jobs = merge(records).map(({ unit, missed, skills, ...j }) => ({ ...j, skills }))

  if (!Object.values(health).some((h) => h.reached)) throw new Error('Every source failed; keeping the previous snapshot')
  await mkdir(dir, { recursive: true })
  await writeFile(`${dir}/state.json`, JSON.stringify({ records, health }))
  await writeFile(`${dir}/jobs.json`, JSON.stringify({ generatedAt: new Date().toISOString(), count: jobs.length, health, jobs }))
  console.table(Object.fromEntries(Object.entries(health).map(([k, v]) => [k, { reached: `${v.reached}/${v.boards}`, fetched: v.fetched, india: v.indiaListings }])))
  console.log(`${jobs.length} listings after de-duplication`)
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main()

// Listings: the published snapshot (free to serve to any number of users), then the database copy, then the live feed function.
import { enrich } from './lib/extract.js'
import { merge } from './lib/dedupe.js'
import { analyseListing, match, compare } from './lib/match.js'
import { indiaEligible } from './lib/text.js'

const cfg = window.IG_CONFIG
export const feed = { jobs: [], health: {}, at: null, origin: '', loading: false, error: '' }
const analysis = new Map()

async function fromDatabase() {
  const headers = { apikey: cfg.supabaseKey }
  const rows = []
  for (let offset = 0; offset < 5000; offset += 1000) {
    const r = await fetch(`${cfg.supabaseUrl}/rest/v1/internships?select=data,synced_at&active=eq.true&order=id&limit=1000&offset=${offset}`, { headers, signal: AbortSignal.timeout(12000) })
    if (!r.ok) throw new Error('database not ready')
    const page = await r.json()
    rows.push(...page)
    if (page.length < 1000) break
  }
  if (!rows.length) throw new Error('database empty')
  const h = await fetch(`${cfg.supabaseUrl}/rest/v1/source_health?select=source,data`, { headers }).then((r) => (r.ok ? r.json() : []))
  return { jobs: rows.map((r) => r.data), health: Object.fromEntries(h.map((x) => [x.source, x.data])), at: rows.map((r) => r.synced_at).sort().at(-1), origin: 'Central database' }
}
async function fromSnapshot() {
  const r = await fetch(cfg.snapshotUrl, { cache: 'no-cache', signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error('no snapshot yet')
  const d = await r.json()
  return { jobs: d.jobs, health: d.health, at: d.generatedAt, origin: 'Scheduled snapshot' }
}
async function fromFunction() {
  const names = ['Greenhouse', 'Lever', 'Ashby', 'SmartRecruiters']
  const results = await Promise.all(names.map((s) => fetch('/.netlify/functions/jobs?v=4&source=' + s, { signal: AbortSignal.timeout(22000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null)))
  if (!results.some((r) => r?.ok)) throw new Error('No source responded')
  const at = new Date().toISOString()
  const health = Object.fromEntries(results.map((r, i) => [names[i].toLowerCase(), { lastAttempt: at, lastSuccess: r?.ok ? at : null, boards: r?.total || 0, reached: r?.ok || 0, fetched: r?.jobs.length || 0, indiaListings: r?.jobs.length || 0, errors: [] }]))
  const jobs = merge(results.flatMap((r) => r?.jobs || []).filter((j) => indiaEligible(j.location, j.body)).map(enrich))
  return { jobs, health, at, origin: 'Live employer feeds (scheduled collection has not published yet)' }
}

export async function loadJobs() {
  if (feed.loading) return
  feed.loading = true
  feed.error = ''
  try {
    const data = await fromSnapshot().catch(fromDatabase).catch(fromFunction)
    Object.assign(feed, data)
  } catch (e) {
    feed.error = e.message
  } finally {
    feed.loading = false
  }
}

export function analysed(job) {
  const key = (job.url || job.title) + '|' + (job.body || '').length
  if (!analysis.has(key)) analysis.set(key, analyseListing(job))
  return analysis.get(key)
}
export const scored = (job, profile) => ({ ...job, m: match(job, profile, analysed(job)) })
const today = () => new Date().toLocaleDateString('en-CA')
export const rank = (profile) => feed.jobs.filter((j) => !j.deadline || j.deadline >= today()).map((j) => scored(j, profile)).sort(compare)

// Analyse in slices so a large feed never freezes the page.
export async function warm() {
  for (let i = 0; i < feed.jobs.length; i += 60) {
    feed.jobs.slice(i, i + 60).forEach(analysed)
    await new Promise((r) => setTimeout(r))
  }
}

import { cityPattern } from './text.js'

export const norm = (s = '') => String(s).toLowerCase().normalize('NFKD').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()
export const normCompany = (s) => norm(s).replace(/\b(?:private|pvt|limited|ltd|llp|inc|india|technologies|services|solutions|group|global)\b/g, ' ').replace(/\s+/g, ' ').trim() || norm(s)
export const normTitle = (s) => norm(s).replace(/\b(?:internship|interns?|the|at|for)\b/g, ' ').replace(/\b20[2-3]\d\b/g, ' ').replace(/\s+/g, ' ').trim() || 'intern'
const city = (s = '') => (cityPattern.exec(s)?.[0] || (/remote|work from home|online/i.test(s) ? 'remote' : '')).toLowerCase()
  .replace('bangalore', 'bengaluru').replace('gurgaon', 'gurugram')

export const jobKey = (j) => [normCompany(j.company), normTitle(j.title), city(j.location)].join('|')

export function canonicalUrl(u = '') {
  try {
    const x = new URL(u)
    for (const k of [...x.searchParams.keys()]) if (/^(utm_|ref|trk|tracking|src$|source$|gh_src|lever-)/i.test(k)) x.searchParams.delete(k)
    x.hash = ''
    return x.toString().replace(/\/$/, '')
  } catch { return '' }
}

// Merge cross-platform copies. The richest description wins; every source link is kept.
export function merge(list) {
  const groups = new Map(), byUrl = new Map()
  for (const j of list) {
    const u = canonicalUrl(j.url)
    // Alert emails can lack an employer name; never merge those on title alone.
    const known = j.company && !/^not stated/i.test(j.company)
    const key = byUrl.get(u) || (known ? jobKey(j) : u)
    if (u) byUrl.set(u, key)
    const sources = j.sources || [{ name: j.source, url: j.url }]
    const g = groups.get(key)
    if (!g) { groups.set(key, { ...j, sources: [...sources] }); continue }
    const best = (j.body || '').length > (g.body || '').length ? j : g
    const all = [...g.sources]
    for (const s of sources) if (!all.some((a) => canonicalUrl(a.url) === canonicalUrl(s.url))) all.push(s)
    groups.set(key, {
      ...best, id: g.id, sources: all,
      pay: best.pay || g.pay || j.pay, deadline: best.deadline || g.deadline || j.deadline,
      firstSeen: [g.firstSeen, j.firstSeen].filter(Boolean).sort()[0],
    })
  }
  return [...groups.values()]
}

// Profile persistence. Existing rows in intern_genie_profiles keep their original fields.
import { cleared, paperCount, actuarial } from './lib/exams.js'
import { jobKey, canonicalUrl } from './lib/dedupe.js'
import { merge3 } from './lib/sync.js'

const cfg = window.IG_CONFIG
const TABLE = '/rest/v1/intern_genie_profiles'
const GUEST = 'genie.guest.v2', AUTH = 'ig.auth.v2', PENDING = 'ig.pending.'

export const stages = ['Saved', 'Applied', 'Interview', 'Offer', 'Closed']
export const state = { profile: null, session: null, sync: '', loading: false, error: '' }
let revision = 0, queue = Promise.resolve(), dirty = false, ready = false, base = null, listener = () => {}
const copyOf = (x) => JSON.parse(JSON.stringify(x))
export const onSync = (fn) => (listener = fn)
const note = (s) => { state.sync = s; listener() }

export function migrate(raw = {}) {
  const p = { have: [], saved: [], faves: [], include: [], cv: [], versions: [], otherExams: [], primary: [], custom: [], learning: [], ...raw }
  if (!p.examStatus) {
    p.examStatus = {}
    for (const k of p.passed || (p.cs ? ['CS1'] : [])) p.examStatus[k] = 'passed'
  }
  p.otherCount ??= Math.max(0, (p.count || 0) - Object.keys(p.examStatus).filter((k) => actuarial.includes(k)).length)
  return p
}
// Keeps the fields the previous release reads.
const legacy = (p) => Object.assign(p, { passed: cleared(p), cs: p.examStatus.CS1 === 'passed' || p.examStatus.CS1 === 'exempted', count: paperCount(p) })

const readJson = (store, key) => { try { return JSON.parse(store.getItem(key) || 'null') } catch { return null } }
state.profile = migrate(readJson(localStorage, GUEST) || {})

async function request(path, { method = 'GET', body, token, headers = {}, raw } = {}) {
  const r = await fetch(cfg.supabaseUrl + path, {
    method,
    // A hung connection must end in an error, not an endless spinner.
    signal: AbortSignal.timeout?.(raw ? 90000 : 20000),
    headers: { apikey: cfg.supabaseKey, ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body && !raw ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: raw ? body : body && JSON.stringify(body),
  })
  const data = await r.json().catch(() => null)
  if (!r.ok) throw Object.assign(new Error(data?.msg || data?.message || data?.error_description || `Request failed (${r.status})`), { status: r.status })
  return data
}

function keep(auth) {
  state.session = { access_token: auth.access_token, refresh_token: auth.refresh_token, expires: Date.now() + (auth.expires_in || 3600) * 1000, user: state.session?.user }
  localStorage.setItem(AUTH, JSON.stringify(state.session))
}
let refreshing
export async function token() {
  const s = state.session
  if (!s) return null
  if (Date.now() < s.expires - 60000 || !s.refresh_token) return s.access_token
  refreshing ||= request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })
    .then(keep).finally(() => (refreshing = null))
  await refreshing
  return state.session.access_token
}
export const api = async (path, options = {}) => request(path, { ...options, token: await token() })

async function load() {
  ready = false
  dirty = false
  const before = copyOf(state.profile)
  const user = await api('/auth/v1/user')
  const rows = await api(`${TABLE}?select=profile,revision&user_id=eq.${user.id}`)
  const row = rows[0] || (await api(TABLE, { method: 'POST', body: { user_id: user.id }, headers: { Prefer: 'return=representation' } }))[0]
  revision = row.revision
  const server = migrate(row.profile)
  let next = server
  // Re-apply anything left unsent last time, then anything changed while this was loading.
  const pending = readJson(localStorage, PENDING + user.id)
  if (pending?.base) next = migrate(merge3(pending.base, pending.profile, next))
  if (dirty) next = migrate(merge3(before, state.profile, next))
  base = copyOf(server)
  state.profile = next
  state.session.user = { id: user.id, email: user.email }
  localStorage.setItem(AUTH, JSON.stringify(state.session))
  note('Synced')
  ready = true
  if (pending?.base || dirty) save()
}

export async function restore() {
  const hash = new URLSearchParams(location.hash.slice(1))
  const fromLink = hash.get('access_token')
  const saved = fromLink ? { access_token: fromLink, refresh_token: hash.get('refresh_token'), expires_in: +hash.get('expires_in') || 3600 } : readJson(localStorage, AUTH)
  if (fromLink) history.replaceState({}, '', location.pathname)
  if (!saved?.access_token) return null
  if (fromLink) keep(saved)
  else state.session = saved
  state.loading = true
  try {
    await load()
  } catch (e) {
    state.session = null
    const expired = e.status === 401 || e.status === 400 || e.status === 403
    if (expired) localStorage.removeItem(AUTH)
    state.error = expired ? 'Your session ended. Sign in again.' : 'Could not load your account. Reload to try again.'
    note('Signed out')
  } finally {
    state.loading = false
  }
  return hash.get('type')
}

export async function signIn(email, password, create) {
  const auth = await request(create ? `/auth/v1/signup?redirect_to=${encodeURIComponent(location.origin)}` : '/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })
  if (!auth.access_token) return false
  state.session = null
  keep(auth)
  try {
    await load()
  } catch (e) {
    // Never leave a half signed-in session behind: saves would go nowhere.
    state.session = null
    localStorage.removeItem(AUTH)
    throw e
  }
  return true
}
export const recover = (email) => request(`/auth/v1/recover?redirect_to=${encodeURIComponent(location.origin)}`, { method: 'POST', body: { email } })
export const setPassword = (password) => api('/auth/v1/user', { method: 'PUT', body: { password } })
export const guestWork = () => { const g = readJson(localStorage, GUEST); return g ? migrate(g) : null }
// Once guest work has moved into an account, the next person on this browser must not see it.
export const clearGuest = () => localStorage.removeItem(GUEST)
window.addEventListener('online', () => { if (dirty && ready && state.session) save() })
// Another tab signed out or switched accounts: drop everything held in memory.
window.addEventListener('storage', (e) => {
  if (e.key !== AUTH || !state.session?.user) return
  let other
  try { other = JSON.parse(e.newValue || 'null')?.user?.id } catch {}
  if (other !== state.session.user.id) location.reload()
})
export async function signOut() {
  await queue
  if (!dirty) localStorage.removeItem(PENDING + state.session?.user?.id)
  await api('/auth/v1/logout?scope=local', { method: 'POST' }).catch(() => {})
  localStorage.removeItem(AUTH)
  location.reload()
}

async function push(retried) {
  const id = state.session?.user?.id
  if (!dirty || !id || !ready) return // still loading; load() saves once it knows the account
  dirty = false
  const sent = copyOf(state.profile)
  try {
    const rows = await api(`${TABLE}?user_id=eq.${id}&revision=eq.${revision}`, { method: 'PATCH', body: { profile: sent, revision: revision + 1 }, headers: { Prefer: 'return=representation' } })
    if (rows?.length) {
      revision++
      base = sent
      if (!dirty) localStorage.removeItem(PENDING + id)
      return note('Synced')
    }
    if (retried) throw new Error('the account kept changing elsewhere')
    // Saved from another tab or device since we loaded: merge onto that copy and try once more.
    const [row] = await api(`${TABLE}?select=profile,revision&user_id=eq.${id}`)
    revision = row.revision
    state.profile = migrate(merge3(base, state.profile, migrate(row.profile)))
    base = copyOf(migrate(row.profile))
    dirty = true
    await push(true)
  } catch (e) {
    // Kept in memory and in this browser, and retried on the next change or visit.
    dirty = true
    note('Not saved yet: ' + e.message)
  }
}

export function save() {
  const p = legacy(state.profile)
  if (!state.session) {
    try { localStorage.setItem(GUEST, JSON.stringify(p)) } catch { note('Browser storage is full') }
    return
  }
  if (new Blob([JSON.stringify(p)]).size > 950000) return note('Profile is too large. Remove some saved jobs or resume versions.')
  dirty = true
  if (!ready) return
  try { localStorage.setItem(PENDING + state.session.user.id, JSON.stringify({ base, profile: p })) } catch {}
  note('Saving…')
  queue = queue.then(() => push()).catch(() => {})
}

export async function uploadResume(file) {
  if (!state.session) return null
  const name = file.name.replace(/[^\w.-]+/g, '_').slice(-80)
  const path = `${state.session.user.id}/${name}`
  await api(`/storage/v1/object/resumes/${path}`, { method: 'POST', body: file, raw: true, headers: { 'x-upsert': 'true', 'Content-Type': file.type || 'application/octet-stream' } })
  return { path, name: file.name }
}

// Tracker ---------------------------------------------------------------
export const keyOf = (j) => j.url || [j.title, j.company, j.location].join('|').toLowerCase()
export const savedFor = (job) => state.profile.saved.find((s) => keyOf(s) === keyOf(job) || (job.sources || []).some((x) => canonicalUrl(x.url) === canonicalUrl(s.url)))
export const duplicateApplication = (job) => state.profile.saved.find((s) => s.stage !== 'Saved' && keyOf(s) !== keyOf(job) && jobKey(s) === jobKey(job))

export function track(job, patch = {}) {
  const existing = savedFor(job)
  const entry = existing || {
    title: job.title, company: job.company, location: job.location, pay: job.pay || '', body: (job.body || '').slice(0, 9000),
    url: job.url || '', source: job.source || 'Manual', deadline: job.deadline || null, stage: 'Saved', savedAt: new Date().toISOString(),
  }
  Object.assign(entry, patch)
  if (!existing) state.profile.saved.unshift(entry)
  save()
  return entry
}
export function untrack(job) {
  const existing = savedFor(job)
  state.profile.saved = state.profile.saved.filter((s) => s !== existing)
  save()
}

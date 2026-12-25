// Routing, events and the few side effects (files, mail, AI, notifications).
import { $, $$, html, icon, toast, modal, closeModal, today, date, ago } from './ui.js'
import { state, stages, onSync, restore, signIn, recover, setPassword, signOut, clearGuest, guestWork, save, uploadResume, token, keyOf, savedFor, duplicateApplication, track, untrack } from './store.js'
import { feed, loadJobs, scored, warm, analysed } from './jobs.js'
import { tracks, skills as builtInSkills } from './lib/tracks.js'
import { excludedFamily } from './lib/match.js'
import { contacts } from './lib/contacts.js'
import { fields, parseResume, resumeText, atsReport, tailor } from './lib/resume.js'
import { coverLetter, email as emailDraft, whatsapp as whatsappDraft, followUp } from './lib/letters.js'
import * as L from './views/listings.js'
import * as P from './views/profile.js'
import * as D from './views/desk.js'

const cfg = window.IG_CONFIG
let aiOn = false, openId = null, returnFocus = null, pending = null, selected = -1

const theme = () => { try { return localStorage.getItem('ig.theme') || 'dark' } catch { return 'dark' } }
function setTheme(pref) {
  try { localStorage.setItem('ig.theme', pref) } catch {}
  const paper = pref === 'paper' || (pref === 'system' && matchMedia('(prefers-color-scheme: light)').matches)
  document.documentElement.dataset.theme = paper ? 'paper' : 'dark'
}

const routes = {
  dashboard: ['Dashboard', D.dashboardPage],
  matches: ['Best matches', L.matchesPage],
  discover: ['Discover', L.discoverPage],
  saved: ['Saved jobs', L.savedPage],
  applications: ['Applications', D.applicationsPage],
  resume: ['Resume studio', () => P.resumePage(aiOn && !!state.session)],
  quals: ['Professional qualifications', P.qualsPage],
  profile: ['Profile', P.profilePage],
  sources: ['Job sources', D.sourcesPage],
  notifications: ['Notifications', D.notificationsPage],
  settings: ['Settings', () => D.settingsPage({ theme: theme(), ai: aiOn, gmail: !!cfg.googleClientId })],
}
const route = () => { const r = location.hash.replace(/^#\/?/, ''); return routes[r] ? r : 'matches' }
const go = (to) => { if (route() === to) render(); else location.hash = '#/' + to }

// Rendering ---------------------------------------------------------------
function focusKey() {
  const el = document.activeElement
  if (!el || !$('#main').contains(el)) return null
  let q = el.id ? '#' + CSS.escape(el.id) : null
  if (!q) {
    const attrs = ['action', 'change', 'input', 'value', 'key', 'id', 'i', 'tab'].filter((k) => el.dataset[k] != null)
    if (attrs.length) q = attrs.map((k) => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('')
  }
  return q && { q, caret: el.selectionStart }
}
function render() {
  const focus = focusKey()
  const open = new Set($$('#main details[open] > summary').map((s) => s.textContent))
  const [title, page] = routes[route()]
  L.shown.clear()
  $('#main').innerHTML = state.loading ? html`<div class="panel empty"><p role="status">Loading your account…</p></div>` : page()
  for (const s of $$('#main details > summary')) if (open.has(s.textContent)) s.parentElement.open = true
  if (focus) {
    const el = $('#main').querySelector(focus.q)
    if (el) { el.focus({ preventScroll: true }); if (focus.caret != null) try { el.setSelectionRange(focus.caret, focus.caret) } catch {} }
  }
  document.title = `${title} · InternGenie`
  selected = -1
  chrome()
  if (openId) drawDrawer()
}

function chrome() {
  const unread = D.unread(D.notices())
  const counts = { saved: state.profile.saved.filter((s) => s.stage === 'Saved').length, applications: state.profile.saved.filter((s) => s.stage !== 'Saved').length, notifications: unread }
  $('#side').innerHTML = html`<div class="brand">${icon('mark')}<span>Intern<b>Genie</b></span></div>
    <nav class="nav">${Object.entries(routes).map(([k, [label]]) => html`${(k === 'profile' || k === 'sources') && html`<hr>`}<a href="#/${k}" title="${label}" ${route() === k ? new Attr('aria-current="page"') : ''}>${icon(k === 'notifications' ? 'bell' : k)}<span>${label}</span>${counts[k] ? html`<span class="count">${counts[k]}</span>` : ''}</a>`)}</nav>
    <div class="side-foot"><button class="quiet" data-action="collapse" id="collapse" aria-label="Collapse sidebar">${icon('panel')}<span>Collapse</span></button><button class="quiet theme-foot" data-action="theme">Switch to ${document.documentElement.dataset.theme === 'paper' ? 'Ink' : 'Paper'}</button></div>`
  const who = state.session?.user?.email
  $('#bar').innerHTML = html`<button class="quiet icon" data-action="menu" id="menu" aria-label="Menu">${icon('menu')}</button>
    <button class="search" data-action="palette" aria-label="Search or jump"><span class="row">${icon('discover')}<span>Search<span class="wide"> or jump</span></span></span><span class="kbd">${/Mac/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</span></button>
    <span class="spacer"></span><span class="label" id="sync" role="status">${state.sync}</span>
    <button class="quiet icon" data-action="refresh" aria-label="Refresh listings" title="Refresh listings">${icon('refresh')}</button>
    <button class="quiet theme-top" data-action="theme" title="Switch theme (t)">${document.documentElement.dataset.theme === 'paper' ? 'Ink' : 'Paper'}</button>
    ${who ? html`<button data-action="go" data-to="settings" title="${who}"><span class="who-name">${who.split('@')[0].slice(0, 14)}</span></button>` : html`<button class="primary" data-action="account">Sign in</button>`}`
  tape()
}
// Small helper so a whole attribute can be emitted through html``.
function Attr(s) { const t = html``; t.s = s; return t }

// Live counts per desk, computed from the loaded listings only.
function tape() {
  if (!feed.jobs.length) { $('#tape').innerHTML = ''; return }
  const live = feed.jobs.filter((j) => !excludedFamily(j.title, state.profile.include))
  const rows = tracks.map((t, i) => {
    const hit = live.filter((j) => analysed(j).trackIds.includes(i))
    return { i, name: t[0], n: hit.length, fresh: hit.filter(L.isNew).length }
  }).filter((r) => r.n).sort((a, b) => b.n - a.n)
  const fresh = feed.jobs.filter(L.isNew).length
  $('#tape').innerHTML = html`<button data-action="desk" data-track="" title="All India listings">IN <b>${feed.jobs.length}</b>${fresh ? html`<em>+${fresh}</em>` : ''}</button>${rows.map((r) => html`<button data-action="desk" data-track="${r.i}" title="${r.name}">${L.codes[r.i]} <b>${r.n}</b>${r.fresh ? html`<em>+${r.fresh}</em>` : ''}</button>`)}`
}

// Drawer ------------------------------------------------------------------
function aiPanel(j) {
  if (!aiOn) return html`<p class="small faint">Not set up. The rating above does not use a language model.</p>`
  if (!state.session) return html`<p class="small faint">Sign in to use the AI review.</p>`
  return html`<button data-action="ai-match" data-id="${keyOf(j)}">Run AI review</button><p class="small faint" style="margin-top:8px">Sends your resume text (without the name and contact sections) and this description to Google Gemini. On the free tier, Google may use submitted text to improve its products.</p>`
}
function drawDrawer() {
  let j = L.shown.get(openId)
  if (!j) {
    const raw = feed.jobs.find((x) => keyOf(x) === openId) || state.profile.saved.find((x) => keyOf(x) === openId)
    if (!raw) return closeDrawer()
    j = scored(raw, state.profile)
    L.shown.set(openId, j)
  }
  const d = $('#drawer'), top = d.scrollTop
  d.innerHTML = L.drawer(j, aiPanel(j))
  d.scrollTop = top
}
function openDrawer(id) {
  openId = id
  returnFocus = document.activeElement
  $('#drawer').hidden = false
  $('#scrim').hidden = false
  drawDrawer()
  $('#drawer').scrollTop = 0
  $('#drawer [data-action="close-drawer"]')?.focus()
}
function closeDrawer() {
  openId = null
  $('#drawer').hidden = true
  $('#side').classList.remove('open')
  $('#scrim').hidden = true
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true })
}

// Helpers -----------------------------------------------------------------
const jobFor = (el) => L.shown.get(el.dataset.id)
function confirmBox(title, text, yes, then) {
  pending = then
  modal(title, html`<p>${text}</p><div class="row"><button class="primary" data-action="confirm-yes">${yes}</button><button data-action="close-modal">Cancel</button></div>`)
}
function download(name, text, type) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast('Copied') } catch { toast('Copy failed. Select the text and copy it.') } }
function log(entry, text) {
  entry.log = [...(entry.log || []), { at: new Date().toISOString(), text }].slice(-20)
  save()
}
const scripts = new Map()
function loadScript(src) {
  if (!scripts.has(src)) scripts.set(src, new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = src
    s.onload = resolve
    s.onerror = () => { scripts.delete(src); reject(new Error('Could not load a required file')) }
    document.head.append(s)
  }))
  return scripts.get(src)
}
const matchedSkills = (j) => (j.m || scored(j, state.profile).m).matched

// Tracker -----------------------------------------------------------------
function toggleSave(j) {
  const s = savedFor(j)
  if (!s) { track(j); toast('Saved') } else if (s.stage === 'Saved') { untrack(j); toast('Removed from saved') } else return toast(`Already in your tracker: ${s.stage}`)
  render()
}
function markApplied(j, force) {
  const s = savedFor(j)
  if (s && s.stage !== 'Saved') return toast(`Already tracked as ${s.stage}`)
  const dup = duplicateApplication(j)
  if (dup && !force) return confirmBox('Possible duplicate', `You already track an application for ${dup.title} at ${dup.company} (${dup.stage}).`, 'Record anyway', () => markApplied(j, true))
  const due = new Date(Date.now() + 7 * 864e5).toLocaleDateString('en-CA')
  log(track(j, { stage: 'Applied', appliedAt: new Date().toISOString(), followUp: due }), 'Marked applied')
  toast(`Recorded. Follow-up set for ${date(due)}.`)
  render()
}

// Email and messages ------------------------------------------------------
function compose(j, to) {
  const people = contacts(j).filter((c) => c.mail)
  to ||= people[0]?.val || ''
  const m = emailDraft(j, state.profile, matchedSkills(j))
  const prior = to && savedFor(j)?.log?.find((l) => l.text.includes(to))
  if (cfg.googleClientId) loadScript('https://accounts.google.com/gsi/client').catch(() => {})
  modal('Write email', html`<form data-submit="send-mail" data-id="${keyOf(j)}" class="stack">
    ${!people.length && html`<p class="small warn">This listing publishes no email address. Use one only if the employer gave it to you.</p>`}
    ${prior && html`<p class="small warn">${prior.text} on ${date(prior.at)}. Check before writing again.</p>`}
    <label class="field"><span class="label">To</span><input type="email" name="to" required value="${to}"></label>
    <label class="field"><span class="label">Subject</span><input name="subject" required value="${m.subject}"></label>
    <label class="field"><span class="label">Message</span><textarea name="body" required style="min-height:190px">${m.body}</textarea></label>
    ${cfg.googleClientId && html`<label class="field"><span class="label">Attach resume (PDF or DOCX)</span><input type="file" name="file" accept=".pdf,.docx"></label>`}
    <div class="actions">${cfg.googleClientId && html`<button class="primary" value="send">Review and send</button>`}<button value="gmail" class="${cfg.googleClientId ? '' : 'primary'}">Open in Gmail</button><button value="mailto">Mail app</button></div>
    <p class="small faint">${cfg.googleClientId ? 'Nothing is sent until you confirm.' : 'This opens a draft. Attach your resume there and press send yourself.'}</p></form>`)
}
const base64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s) }
const b64 = (text) => base64(new TextEncoder().encode(text))
const oneLine = (s) => String(s).replace(/[\r\n]+/g, ' ')
async function gmailSend({ to, subject, body, file }, accessToken) {
  const edge = 'ig' + Date.now()
  const parts = [`To: ${oneLine(to)}`, `Subject: =?UTF-8?B?${b64(oneLine(subject))}?=`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${edge}"`, '',
    `--${edge}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64(body)]
  if (file) {
    const name = file.name.replace(/[^\w. -]+/g, '_')
    parts.push(`--${edge}`, `Content-Type: ${file.type || 'application/octet-stream'}; name="${name}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${name}"`, '', base64(new Uint8Array(await file.arrayBuffer())))
  }
  parts.push(`--${edge}--`)
  const raw = b64(parts.join('\r\n')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw }) })
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error?.message || 'Gmail refused the message')
}
const gmailToken = () => new Promise((resolve, reject) => {
  if (!window.google?.accounts?.oauth2) return reject(new Error('Google sign-in has not loaded. Try again.'))
  window.google.accounts.oauth2.initTokenClient({
    client_id: cfg.googleClientId, scope: 'https://www.googleapis.com/auth/gmail.send',
    callback: (r) => (r.access_token ? resolve(r.access_token) : reject(new Error('Gmail permission was not granted'))),
    error_callback: () => reject(new Error('Google sign-in was closed')),
  }).requestAccessToken()
})
function messageModal(j, title, subject, body, to = '') {
  modal(title, html`<form data-submit="follow-up" class="stack"><label class="field"><span class="label">Subject</span><input name="subject" value="${subject}"></label>
    <label class="field"><span class="label">Message</span><textarea name="body" style="min-height:170px">${body}</textarea></label>
    <div class="actions"><button class="primary" value="gmail">Open in Gmail</button><button value="copy">Copy</button></div></form>`)
}
const gmailDraft = (to, subject, body) => window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, '_blank', 'noopener')

// Resume ------------------------------------------------------------------
async function readResume(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error('The file is larger than 5 MB')
  const ext = file.name.split('.').pop().toLowerCase()
  if (ext === 'txt') return file.text()
  if (ext === 'docx') {
    await loadScript('/mammoth.browser.min.js')
    return (await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value
  }
  if (ext === 'pdf') {
    const pdf = await import('/pdf.min.mjs')
    pdf.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'
    const doc = await pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise
    let out = ''
    for (let n = 1; n <= Math.min(doc.numPages, 8); n++) {
      const content = await (await doc.getPage(n)).getTextContent()
      out += content.items.map((i) => i.str + (i.hasEOL ? '\n' : '')).join('') + '\n'
    }
    return out
  }
  throw new Error('Use a PDF, DOCX or TXT file')
}
const hasText = (cv) => cv.slice(1).some((s) => String(s || '').trim())
const archive = (name, cv) => { state.profile.versions = [{ name: name.slice(0, 40), cv: [...cv], at: new Date().toISOString() }, ...state.profile.versions].slice(0, 8) }

// Saved before the review window opens, so closing that window can never lose the upload.
async function keepResume(text, from, file = null) {
  if (text.trim().length < 40) throw new Error('No readable text found. A scanned image will not work.')
  const r = parseResume(text), p = state.profile
  if (hasText(p.cv) && resumeText(p.cv) !== resumeText(r.cv)) archive(`Before ${from}`, p.cv)
  p.cv = [...r.cv]
  p.cv[0] ||= p.name || ''
  // Only blanks are filled here; anything already typed is left for the user to change.
  for (const k of textKeys) if (r[k] && !String(p[k] || '').trim()) p[k] = r[k]
  p.have = [...new Set([...p.have, ...r.skills.filter((s) => !p.learning.includes(s))])]
  p.resumeSource = { name: from.slice(0, 120), at: new Date().toISOString() }
  delete p.resumeFile
  save(); render()
  modal('Resume saved', P.reviewForm(r, p))
  if (!file || !state.session) return
  try { state.profile.resumeFile = await uploadResume(file) } catch { state.profile.resumeSource.fileFailed = true }
  save(); render()
}

// Profile import: adds to what exists and never deletes.
const textKeys = ['name', 'email', 'phone', 'degree', 'semester', 'gradYear', 'cgpa', 'city', 'languages']
const listKeys = ['have', 'learning', 'include', 'otherExams']
function importProfile(data, { adopt = false } = {}) {
  const p = state.profile, str = (v) => typeof v === 'string'
  for (const k of textKeys) if (str(data[k]) && data[k].trim()) p[k] = data[k].slice(0, 200)
  for (const k of listKeys) if (Array.isArray(data[k])) p[k] = [...new Set([...p[k], ...data[k].filter(str).map((s) => s.slice(0, 75))])]
  for (const k of ['faves', 'primary']) if (Array.isArray(data[k])) p[k] = [...new Set([...p[k], ...data[k].filter((i) => Number.isInteger(i) && tracks[i])])]
  if (Array.isArray(data.custom)) p.custom = [...new Map([...p.custom, ...data.custom.filter((c) => str(c?.name) && str(c?.words))].map((c) => [c.name, { name: c.name.slice(0, 40), words: c.words.slice(0, 200) }])).values()]
  for (const [k, v] of Object.entries(data.examStatus || {})) if (['passed', 'exempted', 'registered', 'preparing'].includes(v) && !p.examStatus[k]) p.examStatus[k] = v
  if (typeof data.preferPaid === 'boolean') p.preferPaid = data.preferPaid
  if (Array.isArray(data.cv)) {
    const incoming = fields.map((_, i) => (str(data.cv[i]) ? data.cv[i].slice(0, 6000) : ''))
    if (!adopt) incoming.forEach((v, i) => { if (v.trim() && !String(p.cv[i] || '').trim()) p.cv[i] = v })
    else if (hasText(incoming) && resumeText(incoming) !== resumeText(p.cv)) {
      // Moving a whole resume across: the newer one wins and two are never spliced together.
      if (!p.resumeSource?.at || (data.resumeSource?.at || '') > p.resumeSource.at) {
        if (hasText(p.cv)) archive('Previous account copy', p.cv)
        p.cv = incoming
        if (data.resumeSource) p.resumeSource = { ...data.resumeSource }
        delete p.resumeFile
      } else archive('From this browser', incoming)
    }
  }
  if (adopt) p.versions = [...p.versions, ...(data.versions || [])].slice(0, 8)
  for (const s of Array.isArray(data.saved) ? data.saved : []) if (str(s?.title) && str(s?.company) && !savedFor(s)) p.saved.push({ ...s, stage: stages.includes(s.stage) ? s.stage : 'Saved' })
  save()
}

// Work done while signed out would otherwise stay hidden behind the account's copy.
function offerGuestWork(always) {
  const g = state.session && !$('#modal').open && guestWork()
  if (!g) return
  const roles = g.saved.length
  const parts = [hasText(g.cv) && 'a resume', roles && `${roles} saved role${roles > 1 ? 's' : ''}`,
    (g.faves.length || g.have.length || g.custom.length || Object.keys(g.examStatus).length || textKeys.some((k) => g[k])) && 'profile details'].filter(Boolean)
  if (!parts.length) return
  const raw = JSON.stringify(g)
  let mark = 0
  for (let i = 0; i < raw.length; i++) mark = (mark * 31 + raw.charCodeAt(i)) | 0
  try {
    if (!always && localStorage.getItem('ig.guest.asked') === String(mark)) return
    localStorage.setItem('ig.guest.asked', String(mark))
  } catch {}
  confirmBox('Add your signed-out work?', `This browser holds ${parts.join(', ')} from before you signed in. Add it to ${state.session.user.email}? A resume it replaces is kept under Versions in Resume studio. Only do this if the work is yours.`, 'Add it', () => { importProfile(g, { adopt: true }); clearGuest(); render(); toast('Added to your account') })
}

// AI ----------------------------------------------------------------------
async function askAI(task, job, out) {
  if (!state.session) return toast('Sign in to use AI')
  const resume = state.profile.cv.slice(2).filter(Boolean).join('\n\n')
  out.innerHTML = html`<p class="faint">Working…</p>`
  const r = await fetch('/.netlify/functions/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await token()) }, body: JSON.stringify({ task, resume, job }) })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) { out.innerHTML = html`<p class="warn">${data.error || 'AI request failed'}</p>`; return }
  return data
}

// Listings ----------------------------------------------------------------
async function refresh(announce) {
  if (feed.loading) return
  // Only listing screens are redrawn, so arriving data never wipes a half-typed form.
  const redraw = () => (['matches', 'discover', 'dashboard', 'sources', 'notifications', 'saved'].includes(route()) ? render() : chrome())
  const job = loadJobs()
  if (!feed.jobs.length) redraw()
  await job
  await warm()
  redraw()
  if (announce) toast(feed.error || `${feed.jobs.length} listings · published ${ago(feed.at)}`)
  notify()
}
function notify() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const key = 'ig.notified.' + (state.session?.user?.id || 'guest')
  let seen = []
  try { seen = JSON.parse(localStorage.getItem(key) || '[]') } catch {}
  const fresh = D.notices().filter((n) => !seen.includes(n.key))
  if (!fresh.length) return
  new Notification('InternGenie', { body: fresh.length === 1 ? `${fresh[0].kind}: ${fresh[0].text}` : `${fresh.length} updates, including: ${fresh[0].text}` })
  try { localStorage.setItem(key, JSON.stringify([...seen, ...fresh.map((n) => n.key)].slice(-300))) } catch {}
}

// Modals ------------------------------------------------------------------
function accountModal() {
  modal('Account', html`<form data-submit="auth" class="stack">
    <label class="field"><span class="label">Email</span><input type="email" name="email" required autocomplete="email"></label>
    <label class="field"><span class="label">Password</span><input type="password" name="password" minlength="10" required autocomplete="current-password" placeholder="At least 10 characters"></label>
    <div class="row"><button class="primary" value="signin">Sign in</button><button value="signup">Create account</button><button class="quiet" value="recover" formnovalidate>Forgot password</button></div>
    <p class="small faint">Your profile, resume and applications are visible only to your account.</p><p id="auth-msg" role="status" class="small warn"></p></form>`)
}
function addListing(prefill = {}) {
  const f = (name, label, type = 'text', req = false) => html`<label class="field"><span class="label">${label}</span><input type="${type}" name="${name}" value="${prefill[name] || ''}" ${req ? 'required' : ''} maxlength="500"></label>`
  modal('Add a listing', html`<form data-submit="add-listing" class="stack">
    ${f('title', 'Role', 'text', true)}${f('company', 'Company', 'text', true)}${f('location', 'Location')}${f('url', 'Link', 'url')}${f('deadline', 'Deadline', 'date')}
    <label class="field"><span class="label">Description</span><textarea name="body" maxlength="9000">${prefill.body || ''}</textarea></label>
    <div class="actions"><button class="primary">Save to my list</button></div></form>`)
}
// Payload from the browser extension: shown for review, never saved silently.
function fromExtension() {
  if (!location.hash.startsWith('#add=')) return
  const raw = location.hash.slice(5)
  history.replaceState({}, '', location.pathname + '#/saved')
  try {
    const bytes = Uint8Array.from(atob(raw.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
    const d = JSON.parse(new TextDecoder().decode(bytes))
    const pick = (k, n) => (typeof d[k] === 'string' ? d[k].slice(0, n) : '')
    addListing({ title: pick('title', 200), company: pick('company', 200), location: pick('location', 200), url: /^https?:\/\//i.test(d.url) ? pick('url', 800) : '', body: pick('body', 9000), deadline: /^\d{4}-\d{2}-\d{2}$/.test(d.deadline) ? d.deadline : '' })
  } catch { toast('Could not read the data from the extension') }
}

// Command bar -------------------------------------------------------------
let commands = [], cursor = 0
function paintCommands() {
  $('#cmd-list').innerHTML = html`${commands.map((c, i) => html`<button data-action="run" data-i="${i}" role="option" aria-selected="${i === cursor}"><span>${c.label}</span><span class="label">${c.hint}</span></button>`)}${!commands.length && html`<p class="pad faint">Nothing found.</p>`}`
  $('#cmd-list [aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
}
function findCommands(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hit = (s) => words.every((w) => s.toLowerCase().includes(w))
  const pages = Object.entries(routes).map(([k, [label]]) => ({ label, hint: 'page', run: () => go(k) }))
  const desks = tracks.map((t, i) => ({ label: t[0], hint: L.codes[i], run: () => { L.view.discover.track = String(i); go('discover') } }))
  const actions = [{ label: 'Switch theme', hint: 'action', run: toggleTheme }, { label: 'Refresh listings', hint: 'action', run: () => refresh(true) }, { label: 'Add a listing', hint: 'action', run: () => addListing() }]
  const roles = words.length ? feed.jobs.filter((j) => hit(`${j.title} ${j.company}`)).slice(0, 8).map((j) => ({ label: `${j.title} · ${j.company}`, hint: 'role', run: () => openDrawer(keyOf(j)) })) : []
  commands = [...[...pages, ...actions, ...desks].filter((c) => hit(`${c.label} ${c.hint}`)), ...roles].slice(0, words.length ? 14 : 30)
  cursor = 0
  paintCommands()
}
function palette() {
  modal('Command bar', html`<input id="cmd" data-input="command" placeholder="Page, desk, company or role" autocomplete="off" aria-label="Command"><div id="cmd-list" class="cmd" role="listbox"></div>`)
  findCommands('')
  $('#cmd').focus()
}
function runCommand(i) {
  const c = commands[i]
  if (!c) return
  closeModal()
  c.run()
}
function toggleTheme() {
  setTheme(document.documentElement.dataset.theme === 'paper' ? 'dark' : 'paper')
  render()
}

// Events ------------------------------------------------------------------
const toggle = (list, value, on = !list.includes(value)) => (on ? [...new Set([...list, value])] : list.filter((x) => x !== value))
const studioTarget = () => P.studio.target || { title: '[Role]', company: '[Company]' }
function toStudio(j, tab) {
  Object.assign(P.studio, { tab, job: '', text: j.body || '', target: { title: j.title, company: j.company }, cover: tab === 'cover' ? coverLetter(j, state.profile, matchedSkills(j)) : P.studio.cover })
  closeDrawer()
  go('resume')
}

const actions = {
  open: (el) => openDrawer(el.dataset.id),
  'close-drawer': closeDrawer,
  'close-modal': closeModal,
  'confirm-yes': () => { closeModal(); const f = pending; pending = null; f?.() },
  save: (el) => toggleSave(jobFor(el)),
  apply: (el) => markApplied(jobFor(el)),
  compose: (el) => compose(jobFor(el), el.dataset.to),
  tailor: (el) => toStudio(jobFor(el), 'tailor'),
  letter: (el) => toStudio(jobFor(el), 'cover'),
  whatsapp: (el) => modal('WhatsApp draft', html`<form data-submit="whatsapp" data-to="${el.dataset.to}" data-id="${el.dataset.id}" class="stack"><p class="mono">${el.dataset.to}</p><textarea name="body" aria-label="Message">${whatsappDraft(jobFor(el), state.profile)}</textarea><button class="primary">Open WhatsApp</button><p class="small faint">Opens WhatsApp with this text. You press send.</p></form>`),
  go: (el) => go(el.dataset.to),
  'reset-filters': (el) => { L.resetFilters(el.dataset.view); render() },
  more: (el) => { L.view[el.dataset.view].limit += 60; render() },
  desk: (el) => { L.resetFilters('discover'); L.view.discover.track = el.dataset.track; L.view.discover.everything = el.dataset.track === ''; go('discover') },
  'add-listing': () => addListing(),
  refresh: () => refresh(true),
  theme: toggleTheme,
  menu: () => { $('#side').classList.add('open'); $('#scrim').hidden = false },
  collapse: () => { const mini = $('#shell').classList.toggle('mini'); try { localStorage.setItem('ig.mini', mini ? '1' : '') } catch {} },
  palette,
  run: (el) => runCommand(+el.dataset.i),
  account: accountModal,
  'sign-out': () => signOut(),
  'change-password': () => modal('Change password', html`<form data-submit="new-password" class="stack"><input type="password" name="password" minlength="10" required autocomplete="new-password" aria-label="New password" placeholder="New password, at least 10 characters"><button class="primary">Update password</button></form>`),
  'export-data': () => download(`interngenie-${today()}.json`, JSON.stringify(state.profile, null, 1), 'application/json'),
  'clear-guest': () => confirmBox('Clear this browser', 'This removes the guest profile and saved roles stored here. It cannot be undone.', 'Clear', () => { localStorage.removeItem('genie.guest.v2'); location.reload() }),
  primary: (el) => { const i = +el.dataset.value, p = state.profile; p.primary = toggle(p.primary, i); if (p.primary.includes(i)) p.faves = toggle(p.faves, i, true); save(); render() },
  skill: (el) => {
    const s = el.dataset.value, p = state.profile
    if (p.have.includes(s)) { p.have = toggle(p.have, s, false); p.learning = toggle(p.learning, s, true) } else if (p.learning.includes(s)) p.learning = toggle(p.learning, s, false)
    else p.have = toggle(p.have, s, true)
    save(); render()
  },
  'drop-area': (el) => { state.profile.custom.splice(+el.dataset.i, 1); save(); render() },
  'paste-resume': () => modal('Paste resume text', html`<form data-submit="paste" class="stack"><textarea name="text" required aria-label="Resume text" style="min-height:260px"></textarea><button class="primary">Read it</button></form>`),
  'studio-tab': (el) => { P.studio.tab = el.dataset.tab; render() },
  'print-cv': () => print(resumeText(state.profile.cv)),
  'download-cv': () => download('resume.txt', resumeText(state.profile.cv), 'text/plain'),
  'load-version': (el) => { const v = state.profile.versions[+el.dataset.i]; confirmBox('Load version', `Replace the editor with “${v.name}”? Keep a copy of the current resume first if you need it.`, 'Load', () => { state.profile.cv = [...v.cv]; save(); render() }) },
  'drop-version': (el) => confirmBox('Delete version', `Delete “${state.profile.versions[+el.dataset.i].name}”?`, 'Delete', () => { state.profile.versions.splice(+el.dataset.i, 1); save(); render() }),
  'keep-tailored': () => keepVersion(`${studioTarget().company.replace(/^\[.*\]$/, 'Tailored')}`.slice(0, 40), tailor(state.profile.cv, P.studio.text)),
  'draft-cover': () => { P.studio.cover = coverLetter(studioTarget(), state.profile, atsReport(state.profile.cv, P.studio.text).job?.matched || []); render() },
  'copy-cover': () => copy($('#cover').value),
  'print-cover': () => print($('#cover').value),
  'ai-match': async (el) => {
    const j = jobFor(el), out = $('#ai')
    const d = await askAI('match', `${j.title}\n${j.body || ''}`, out)
    if (d) out.innerHTML = html`<p><b>${d.verdict}</b>${d.score != null && html` <span class="mono">· ${d.score}/100 from quoted requirements</span>`}</p><p class="soft">${d.summary}</p>${d.requirements.map((r) => html`<div style="margin-top:10px"><span class="mark ${r.met === 'yes' ? 'ok' : r.met === 'partly' ? 'warn' : 'bad'}">${r.met}</span> ${r.requirement}${r.mandatory ? ' (required)' : ''}<p class="quote">“${r.excerpt}”</p></div>`)}`
  },
  'ai-improve': async () => {
    const out = $('#ai-out')
    const d = await askAI('improve', P.studio.text, out)
    if (d) out.innerHTML = html`${d.edits.map((e) => html`<div style="margin-top:10px"><p class="faint small">${e.original}</p><p>${e.suggestion}</p>${e.question && html`<p class="warn small">${e.question}</p>`}</div>`)}${d.gaps.length > 0 && html`<p class="label" style="margin-top:12px">Gaps</p><p class="soft small">${d.gaps.join(' · ')}</p>`}`
  },
  'ai-cover': async () => {
    const out = $('#cover')
    const holder = document.createElement('div')
    const d = await askAI('cover', P.studio.text, holder)
    if (d) { P.studio.cover = d.letter; out.value = d.letter } else toast(holder.textContent || 'AI request failed')
  },
  'stage-tab': (el) => { D.tracker.stage = el.dataset.stage; render() },
  'follow-up': (el) => { const s = state.profile.saved[+el.dataset.i], m = followUp(s, state.profile); messageModal(s, 'Follow-up', m.subject, m.body) },
  'drop-row': (el) => { const i = +el.dataset.i, s = state.profile.saved[i]; confirmBox('Remove from tracker', `Remove ${s.title} at ${s.company}? Its notes and history go too.`, 'Remove', () => { state.profile.saved.splice(i, 1); save(); render() }) },
  'export-csv': () => {
    const cell = (v) => `"${String(v ?? '').replace(/^([=+\-@\t])/, "'$1").replace(/"/g, '""')}"`
    const rows = [['Title', 'Company', 'Location', 'Stage', 'Applied', 'Follow up', 'Notes', 'Link'], ...state.profile.saved.map((s) => [s.title, s.company, s.location, s.stage, s.appliedAt?.slice(0, 10), s.followUp, s.notes, s.url])]
    download(`applications-${today()}.csv`, rows.map((r) => r.map(cell).join(',')).join('\r\n'), 'text/csv')
  },
  'allow-notify': async () => { await Notification.requestPermission(); render(); notify() },
  'mark-seen': () => { state.profile.seen = [...new Set([...(state.profile.seen || []), ...D.notices().map((n) => n.key)])].slice(-200); save(); render() },
}
function print(text) {
  $('#paper').textContent = text
  window.print()
}
function keepVersion(name, cv) {
  archive(name, cv)
  save(); render()
  toast('Version kept')
}

const changes = {
  filter: (el) => { L.view[el.dataset.view][el.dataset.key] = el.type === 'checkbox' ? el.checked : el.value; L.view[el.dataset.view].limit = 60; render() },
  'profile-field': (el) => { state.profile[el.dataset.key] = el.value.trim(); save() },
  fave: (el) => { const i = +el.dataset.value, p = state.profile; p.faves = toggle(p.faves, i, el.checked); if (!el.checked) p.primary = toggle(p.primary, i, false); save(); render() },
  include: (el) => { state.profile.include = toggle(state.profile.include, el.dataset.value, el.checked); save(); render() },
  'prefer-paid': (el) => { state.profile.preferPaid = el.checked; save() },
  exam: (el) => { const p = state.profile; if (el.value) p.examStatus[el.dataset.value] = el.value; else delete p.examStatus[el.dataset.value]; save(); render() },
  'other-count': (el) => { state.profile.otherCount = Math.max(0, Math.min(30, Math.floor(+el.value) || 0)); save(); render() },
  'cv-part': (el) => {
    const p = state.profile, cv = fields.map((_, i) => p.cv[i] || '')
    cv[+el.dataset.i] = el.value
    p.cv = cv
    save()
    const view = $('#preview')
    if (view) view.textContent = resumeText(cv) || 'Nothing yet.'
  },
  'resume-file': async (el) => {
    const file = el.files[0]
    el.value = ''
    if (!file) return
    // Looked up each time: the page may have been redrawn while the file was read.
    const say = (t) => { const s = $('#read-status'); if (s) s.textContent = t }
    say('Reading…')
    try { const text = await readResume(file); say(''); await keepResume(text, file.name, file) } catch (e) { say(e.message); toast(e.message) }
  },
  'studio-job': (el) => {
    const s = state.profile.saved[+el.value]
    P.studio.job = el.value
    if (el.value !== '' && s) Object.assign(P.studio, { text: s.body || '', target: { title: s.title, company: s.company } })
    render()
  },
  'studio-text': (el) => { P.studio.text = el.value },
  'cover-text': (el) => { P.studio.cover = el.value },
  row: (el) => {
    const s = state.profile.saved[+el.dataset.i], key = el.dataset.key
    s[key] = el.value
    if (key !== 'stage') return save()
    if (s.stage !== 'Saved') s.appliedAt ||= new Date().toISOString()
    log(s, `Moved to ${s.stage}`)
    render()
  },
  theme: (el) => { setTheme(el.value); render() },
  'import-file': async (el) => {
    const file = el.files[0]
    el.value = ''
    if (!file || file.size > 1e6) return file && toast('That file is too large')
    try {
      const data = JSON.parse(await file.text())
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error()
      confirmBox('Import profile', `Add the details from ${file.name} to your profile? Text fields are replaced; lists are combined.`, 'Import', () => { importProfile(data); render(); toast('Profile imported') })
    } catch { toast('That is not a profile file') }
  },
}

let typing
const inputs = {
  filter: (el) => { clearTimeout(typing); typing = setTimeout(() => changes.filter(el), 180) },
  command: (el) => findCommands(el.value),
  'exam-search': (el) => { $('#exam-list').innerHTML = html`${P.examList(el.value)}` },
}

const submits = {
  auth: async (form, value) => {
    const fd = new FormData(form), email = fd.get('email'), password = fd.get('password'), out = $('#auth-msg')
    out.textContent = 'Connecting…'
    if (value === 'recover') {
      if (!email) return (out.textContent = 'Enter your email first.')
      await recover(email)
      return (out.textContent = 'If that account exists, a reset link is on its way.')
    }
    if (!(await signIn(email, password, value === 'signup'))) return (out.textContent = 'Check your email for a confirmation link, then sign in here.')
    closeModal()
    render()
    offerGuestWork(true)
  },
  'new-password': async (form) => { await setPassword(new FormData(form).get('password')); closeModal(); toast('Password updated') },
  paste: (form) => keepResume(new FormData(form).get('text'), 'Pasted text'),
  'apply-resume': (form) => {
    const fd = new FormData(form), p = state.profile
    for (const k of textKeys) p[k] = String(fd.get(k) || '').trim()
    p.cv = fields.map((_, i) => String(fd.get('part' + i) || '').replace(/\r\n?/g, '\n'))
    if (!p.cv[0]) p.cv[0] = p.name
    // An unticked skill is one the user says they cannot show.
    const kept = fd.getAll('skill'), offered = fd.getAll('offered')
    p.have = [...new Set([...p.have.filter((s) => !offered.includes(s) || kept.includes(s)), ...kept])]
    for (const v of fd.getAll('exam')) { const [k, s] = v.split('|'); p.examStatus[k] = s }
    closeModal(); save(); render(); toast('Saved')
  },
  'add-exam': (form) => {
    const name = String(new FormData(form).get('exam')).trim(), p = state.profile
    if (name) p.otherExams = [...new Set([...p.otherExams, name])]
    P.examList(''); save(); render()
  },
  'add-area': (form) => {
    const fd = new FormData(form), name = String(fd.get('name')).trim(), words = String(fd.get('words')).trim()
    if (name && words) state.profile.custom = [...state.profile.custom.filter((c) => c.name !== name), { name, words }]
    save(); form.reset(); render()
  },
  'add-skill': (form) => {
    const raw = String(new FormData(form).get('skill')).trim()
    const s = builtInSkills.find((x) => x.toLowerCase() === raw.toLowerCase()) || raw
    if (s) state.profile.have = [...new Set([...state.profile.have, s])]
    save(); form.reset(); render()
  },
  'save-cv': (form) => { const fd = new FormData(form); state.profile.cv = fields.map((_, i) => fd.get('part' + i) || ''); save(); render(); toast('Resume saved') },
  'save-version': (form) => keepVersion(String(new FormData(form).get('name')).trim(), state.profile.cv),
  'add-listing': (form) => {
    const d = Object.fromEntries(new FormData(form))
    const job = { ...d, title: d.title.trim(), company: d.company.trim(), source: 'Added by you', deadline: d.deadline || null }
    closeModal()
    if (savedFor(job)) return toast('That listing is already in your list')
    track(job); render(); toast('Saved')
  },
  'send-mail': async (form, value) => {
    const fd = new FormData(form), j = L.shown.get(form.dataset.id)
    const mail = { to: fd.get('to'), subject: fd.get('subject'), body: fd.get('body'), file: fd.get('file')?.size ? fd.get('file') : null }
    if (mail.file && mail.file.size > 5 * 1024 * 1024) return toast('The attachment is larger than 5 MB')
    const record = (text) => j && log(track(j), text)
    if (value === 'gmail') { gmailDraft(mail.to, mail.subject, mail.body); record(`Drafted an email to ${mail.to}`); return closeModal() }
    if (value === 'mailto') { location.href = `mailto:${encodeURIComponent(mail.to)}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`; record(`Drafted an email to ${mail.to}`); return closeModal() }
    modal('Send this email?', html`<p>To <b>${mail.to}</b><br>Subject: ${mail.subject}<br>Attachment: ${mail.file ? mail.file.name : 'none'}</p><p class="description">${mail.body}</p><div class="row"><button class="primary" data-action="confirm-yes">Send now</button><button data-action="close-modal">Cancel</button></div>`)
    pending = async () => {
      try { await gmailSend(mail, await gmailToken()); record(`Emailed ${mail.to}`); toast('Sent'); render() } catch (e) { toast(e.message) }
    }
  },
  whatsapp: (form) => {
    const number = form.dataset.to.replace(/\D/g, ''), j = L.shown.get(form.dataset.id)
    window.open(`https://wa.me/${number.length === 10 ? '91' + number : number}?text=${encodeURIComponent(new FormData(form).get('body'))}`, '_blank', 'noopener')
    if (j) log(track(j), `Drafted a WhatsApp message to ${form.dataset.to}`)
    closeModal()
  },
  'follow-up': (form, value) => {
    const fd = new FormData(form)
    if (value === 'copy') return copy(fd.get('body'))
    gmailDraft('', fd.get('subject'), fd.get('body'))
  },
}

const run = async (fn) => { try { await fn() } catch (e) { toast(e.message || 'Something went wrong') } }
document.addEventListener('click', (e) => {
  if (e.target.closest('a[href^="http"]')) return
  const el = e.target.closest('[data-action]')
  if (el) return run(() => actions[el.dataset.action]?.(el))
  if (e.target.id === 'scrim') closeDrawer()
})
document.addEventListener('change', (e) => { const el = e.target.closest('[data-change]'); if (el) run(() => changes[el.dataset.change]?.(el)) })
document.addEventListener('input', (e) => {
  const el = e.target
  if (el.dataset.input) return run(() => inputs[el.dataset.input]?.(el))
  if (el.dataset.change === 'cover-text') P.studio.cover = el.value
  if (el.dataset.change === 'studio-text') {
    P.studio.text = el.value
    el.id = 'studio-text'
    clearTimeout(typing)
    typing = setTimeout(render, 700)
  }
})
document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-submit]')
  if (!form) return
  e.preventDefault()
  run(() => submits[form.dataset.submit](form, e.submitter?.value))
})

let prefix = 0
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return palette() }
  if (e.target.id === 'cmd') {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); cursor = (cursor + (e.key === 'ArrowDown' ? 1 : -1) + commands.length) % (commands.length || 1); paintCommands() }
    if (e.key === 'Enter') { e.preventDefault(); runCommand(cursor) }
    return
  }
  if (e.key === 'Escape') { if (!$('#modal').open) closeDrawer(); return }
  if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('#modal').open) return
  if (Date.now() - prefix < 900) {
    const to = { m: 'matches', d: 'dashboard', s: 'saved', a: 'applications' }[e.key]
    prefix = 0
    if (to) return go(to)
  }
  if (e.key === 'g') prefix = Date.now()
  else if (e.key === 't') toggleTheme()
  else if (e.key === '/') { e.preventDefault(); if (!$('#q')) go('discover'); setTimeout(() => $('#q')?.focus()) }
  else if (!openId && (e.key === 'j' || e.key === 'k' || e.key === 's' || e.key === 'Enter')) {
    const rows = $$('#main article.job')
    if (e.key === 'j' || e.key === 'k') {
      selected = Math.max(0, Math.min(rows.length - 1, selected + (e.key === 'j' ? 1 : -1)))
      rows.forEach((r, i) => r.classList.toggle('sel', i === selected))
      rows[selected]?.scrollIntoView({ block: 'nearest' })
    } else if (rows[selected] && e.target === document.body) {
      const id = rows[selected].dataset.id
      e.preventDefault() // or the same key press clicks the button that takes focus
      if (e.key === 'Enter') openDrawer(id); else toggleSave(L.shown.get(id))
    }
  }
})
window.addEventListener('hashchange', () => {
  if (location.hash.startsWith('#add=')) fromExtension()
  closeDrawer()
  render()
  window.scrollTo(0, 0)
})

// Start -------------------------------------------------------------------
async function start() {
  try { if (localStorage.getItem('ig.mini')) $('#shell').classList.add('mini') } catch {}
  onSync(() => { const s = $('#sync'); if (s) s.textContent = state.sync })
  const session = restore()
  fromExtension()
  render()
  fetch('/.netlify/functions/ai').then((r) => r.json()).then((d) => { aiOn = !!d.enabled; if (aiOn && ['resume', 'settings'].includes(route())) render() }).catch(() => {})
  const listings = refresh(false)
  const type = await session
  render()
  if (state.error) toast(state.error)
  if (type === 'recovery') actions['change-password']()
  else offerGuestWork(false)
  await listings
  setInterval(() => { if (!$('#modal').open && ['matches', 'discover', 'dashboard', 'sources', 'notifications'].includes(route())) refresh(false) }, 30 * 60000)
}
start()

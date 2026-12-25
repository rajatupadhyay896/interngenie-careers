import { html, icon, safeUrl, ago, date, today } from '../ui.js'
import { tracks } from '../lib/tracks.js'
import { weights } from '../lib/match.js'
import { contacts } from '../lib/contacts.js'
import { canonicalUrl } from '../lib/dedupe.js'
import { state, savedFor, keyOf } from '../store.js'
import { feed, rank, scored } from '../jobs.js'

// Ticker codes follow the track order in lib/tracks.js.
export const codes = ['IB', 'RISK', 'ACT', 'ECON', 'EQR', 'FIFX', 'DATA', 'FTEC', 'FINA', 'PEVC', 'WLTH', 'MKTS', 'BANK', 'AUDT', 'COMP', 'INSR', 'CONS', 'FPNA']
const blank = () => ({ q: '', track: '', place: '', mode: '', source: '', paid: false, deadline: false, days: '', exam: '', everything: false, ineligible: false, limit: 60 })
export const view = { matches: blank(), discover: blank() }
export const resetFilters = (name) => (view[name] = blank())
export const shown = new Map()

export const profileReady = (p) => !!(p.faves.length || p.primary.length || p.have.length || p.learning.length || p.custom.length || p.cv.some(Boolean))
const applied = (j) => { const s = savedFor(j); return s && s.stage !== 'Saved' }
const isPersonal = (j) => j.m.parts.some((x) => x.key === 'role' && x.ratio >= 0.8) || j.m.matched.length + j.m.learning.length >= 2 || j.m.qualifications.length > 0
export const isNew = (j) => !!j.firstSeen && Date.now() - new Date(j.firstSeen) < 864e5
export const daysLeft = (d) => (d ? Math.round((new Date(d) - new Date(today())) / 864e5) : null)

export function bestList(p, includeIneligible = false) {
  const ready = profileReady(p)
  const list = rank(p).filter((j) => j.m.relevant && !applied(j) && (includeIneligible || !j.m.blockers.length) && (!ready || isPersonal(j)))
  // "Prefer paid" moves unpaid roles down without hiding them.
  return p.preferPaid ? list.sort((a, b) => (a.pay === 'Unpaid') - (b.pay === 'Unpaid')) : list
}

function passes(j, f) {
  const s = [j.title, j.company, j.location, j.body].join(' ').toLowerCase()
  return (!f.q || f.q.toLowerCase().split(/\s+/).every((w) => s.includes(w)))
    && (f.track === '' || j.m.trackIds.includes(+f.track))
    && (!f.place || (f.place === 'remote' ? j.mode === 'Remote' || /remote/i.test(j.location) : new RegExp(f.place, 'i').test(j.location)))
    && (!f.mode || j.mode === f.mode)
    && (!f.source || (j.sources || [{ name: j.source }]).some((x) => x.name === f.source))
    && (!f.paid || (!!j.pay && j.pay !== 'Unpaid'))
    && (!f.deadline || !!j.deadline)
    && (!f.days || (!!j.firstSeen && Date.now() - new Date(j.firstSeen) < f.days * 864e5))
    && (!f.exam || (f.exam === 'met' ? j.m.qualifications.length > 0 : f.exam === 'none' ? j.m.actuarial?.type === 'none' : !!j.m.actuarial?.codes.includes('CS1')))
}

const opt = (value, label, current) => html`<option value="${value}" ${String(current) === String(value) ? 'selected' : ''}>${label}</option>`
function filters(name) {
  const f = view[name]
  const sources = [...new Set(feed.jobs.flatMap((j) => (j.sources || [{ name: j.source }]).map((x) => x.name)))].sort()
  const sel = (key, label, options) => html`<select id="f-${key}" aria-label="${label}" data-change="filter" data-view="${name}" data-key="${key}">${opt('', label, f[key])}${options.map(([v, l]) => opt(v, l, f[key]))}</select>`
  const box = (key, label) => html`<label class="check"><input type="checkbox" id="f-${key}" data-change="filter" data-view="${name}" data-key="${key}" ${f[key] ? 'checked' : ''}>${label}</label>`
  return html`<div class="filters">
    <input type="search" id="q" placeholder="Search role, firm or skill   /" aria-label="Search" value="${f.q}" data-input="filter" data-view="${name}" data-key="q">
    ${sel('track', 'All desks', tracks.map((t, i) => [i, `${codes[i]} · ${t[0]}`]))}
    ${sel('place', 'Any city', [['ahmedabad|gandhinagar|gift city', 'Ahmedabad / GIFT City'], ['bengaluru|bangalore', 'Bengaluru'], ['chennai', 'Chennai'], ['gurugram|gurgaon|delhi|noida', 'Delhi NCR'], ['hyderabad', 'Hyderabad'], ['kolkata', 'Kolkata'], ['mumbai|thane', 'Mumbai / Thane'], ['pune', 'Pune'], ['remote', 'Remote']])}
    ${sel('mode', 'Any mode', [['Remote', 'Remote'], ['Hybrid', 'Hybrid'], ['On-site', 'On-site']])}
    ${sel('source', 'All sources', sources.map((s) => [s, s]))}
    ${sel('days', 'Any age', [['1', 'Last 24h'], ['7', 'Last 7 days'], ['30', 'Last 30 days']])}
    ${sel('exam', 'Any exam rule', [['met', 'Uses my qualifications'], ['cs1', 'Mentions CS1'], ['none', 'No papers required']])}
    ${box('paid', 'Stipend stated')}${box('deadline', 'Has deadline')}
    ${name === 'matches' ? box('ineligible', 'Show likely ineligible') : box('everything', 'Include non-finance roles')}
    <button class="quiet" data-action="reset-filters" data-view="${name}">Reset</button>
  </div>`
}

export function row(j) {
  const id = keyOf(j)
  shown.set(id, j)
  const m = j.m, saved = savedFor(j), left = daysLeft(j.deadline)
  return html`<article class="job" data-action="open" data-id="${id}">
    <div class="score">${m.score == null ? html`<b class="none">—</b><span class="label">unrated</span>` : html`<b>${m.score}</b><div class="meter"><i style="width:${m.score}%"></i></div><span class="label">match</span>`}</div>
    <div class="body">
      <h3><button data-action="open" data-id="${id}">${j.title}</button></h3>
      <div class="meta"><span class="who">${j.company}</span><span>${String(j.location || '').split(';')[0] || 'Location not stated'}</span><span>${j.pay || 'Stipend n/a'}</span>${j.duration && html`<span>${j.duration}</span>`}${left != null && html`<span class="${left <= 5 ? 'warn' : ''}">${left < 0 ? 'Closed' : left === 0 ? 'Closes today' : `T-${left}d`}</span>`}</div>
      ${m.proof[0] && html`<p class="quote">“${m.proof[0]}”</p>`}
      <div class="marks">
        ${isNew(j) && html`<span class="mark accent">NEW</span>`}
        ${m.trackIds.slice(0, 3).map((i) => html`<span class="mark" title="${tracks[i][0]}">${codes[i]}</span>`)}
        ${m.blockers.length ? html`<span class="mark bad">Likely ineligible</span>` : m.status === 'Meets stated requirements' ? html`<span class="mark ok">Meets requirements</span>` : m.status === 'Check requirements' && html`<span class="mark warn">Check requirements</span>`}
        ${m.excluded && html`<span class="mark">${m.excluded}</span>`}
      </div>
    </div>
    <div class="act">
      <button class="quiet icon ${saved ? 'on' : ''}" data-action="save" data-id="${id}" aria-label="${saved ? 'Remove from saved' : 'Save'}" aria-pressed="${!!saved}">${icon('saved')}</button>
      <span class="label">${(j.sources?.length || 1) > 1 ? `${j.sources.length} sources` : j.source}${j.firstSeen ? ` · ${ago(j.firstSeen)}` : ''}</span>
    </div>
  </article>`
}

export const skeleton = () => html`<div class="ledger" aria-busy="true" aria-label="Loading listings">${[60, 45, 70, 50, 65].map((w) => html`<div class="job skeleton"><div class="score"><div class="bar"></div></div><div class="body"><div class="bar" style="width:${w}%"></div><div class="bar" style="width:${w - 15}%"></div></div><div></div></div>`)}</div>`

export function ledger(list, empty, limit = Infinity) {
  if (!list.length) return html`<div class="panel empty">${empty}</div>`
  return html`<div class="ledger">${list.slice(0, limit).map(row)}</div>`
}
const more = (name, total) => total > view[name].limit && html`<p style="margin-top:14px"><button data-action="more" data-view="${name}">Show more · ${total - view[name].limit} left</button></p>`
const stamp = () => (feed.at ? `${feed.origin} · updated ${ago(feed.at)}` : feed.loading ? 'Loading listings…' : feed.error || 'Not loaded')

export function matchesPage() {
  const p = state.profile, f = view.matches, ready = profileReady(p)
  const all = feed.jobs.length ? bestList(p, f.ineligible) : []
  const list = all.filter((j) => passes(j, f))
  return html`<div class="head"><div><p class="label">${stamp()}</p><h1>Best matches</h1>
    <p>${!feed.jobs.length ? 'Ranking opens once listings load.' : ready ? `${all.length} roles fit your profile, out of ${feed.jobs.length} live in India.` : 'Every finance and analytics role we can see. Add your resume to rank them for you.'}</p></div>
    <div class="row"><button class="primary" data-action="go" data-to="profile">${p.cv.some(Boolean) ? 'Edit profile' : 'Upload resume'}</button></div></div>
    ${filters('matches')}
    <div id="results">${!feed.jobs.length && feed.loading ? skeleton() : html`${ledger(list, html`<h3>No matching roles</h3><p>${feed.error ? 'Listings could not be loaded. Refresh in a moment.' : 'Clear a filter, add more desks to your profile, or search all listings.'}</p><button data-action="go" data-to="discover">Open Discover</button>`, f.limit)}${more('matches', list.length)}`}</div>`
}

const g = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`
const external = (q) => [
  ['LinkedIn', `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(q)}&location=India&f_E=1`],
  ['Naukri', g('site:naukri.com ' + q)], ['Internshala', g('site:internshala.com ' + q)],
  ['Indeed', `https://in.indeed.com/jobs?q=${encodeURIComponent(q)}&l=India`],
  ['Foundit', g('site:foundit.in ' + q)], ['Glassdoor', g('site:glassdoor.co.in ' + q)], ['Wellfound', g('site:wellfound.com ' + q)],
  ['Cutshort', g('site:cutshort.io ' + q)], ['iimjobs', g('site:iimjobs.com ' + q)], ['Prosple', g('site:in.prosple.com ' + q)],
  ['CFA Institute', g('site:careers.cfainstitute.org India ' + q)], ['Actuarial Careers', g('site:actuarialcareers.co.uk India intern')],
  ['AICTE', 'https://internship.aicte-india.org/'], ['National Career Service', 'https://www.ncs.gov.in/'], ['RBI', g('site:rbi.org.in internship')],
]

export function discoverPage() {
  const p = state.profile, f = view.discover
  const list = feed.jobs.length ? rank(p).filter((j) => (f.everything || j.m.relevant) && passes(j, f)) : []
  const q = f.q || (f.track !== '' ? tracks[+f.track][1] : 'finance intern')
  return html`<div class="head"><div><p class="label">${stamp()}</p><h1>Discover</h1><p>${list.length} shown from ${feed.jobs.length} India listings.</p></div>
    <div class="row"><button data-action="add-listing">${icon('plus')}Add listing</button></div></div>
    ${filters('discover')}
    <div id="results">${!feed.jobs.length && feed.loading ? skeleton() : html`${ledger(list, html`<h3>Nothing here yet</h3><p>No listing matches these filters.</p><button data-action="reset-filters" data-view="discover">Reset filters</button>`, f.limit)}${more('discover', list.length)}`}</div>
    <div class="panel" style="margin-top:24px"><div class="title"><h3>Search elsewhere</h3><span class="label">Outbound links, not imports</span></div>
      <div class="pad"><p class="soft small">These open a search on the other site. Save anything you find with “Add listing” or the browser extension.</p>
      <div class="row" style="margin-top:12px">${external(q).map(([n, u]) => html`<a class="btn" href="${u}" target="_blank" rel="noopener noreferrer">${n}${icon('out')}</a>`)}</div></div></div>`
}

export function savedPage() {
  const list = state.profile.saved.filter((s) => s.stage === 'Saved').map((s) => scored(s, state.profile))
  return html`<div class="head"><div><p class="label">Watchlist</p><h1>Saved jobs</h1><p>${list.length} saved. Your copy stays here even after the listing closes.</p></div>
    <div class="row"><button data-action="add-listing">${icon('plus')}Add listing</button></div></div>
    ${ledger(list, html`<h3>Your watchlist is empty</h3><p>Save roles from Best matches to compare them and apply later.</p><button data-action="go" data-to="matches">See matches</button>`)}`
}

// Employer's own board, derived from the posting URL.
export function careersPage(url) {
  try {
    const u = new URL(url)
    const parts = u.pathname.split('/').filter((x) => x && !/^[a-z]{2}-[A-Z]{2}$/.test(x))
    if (/(^|\.)(lever\.co|ashbyhq\.com|greenhouse\.io|smartrecruiters\.com)$/.test(u.hostname) && parts[0]) return `${u.origin}/${parts[0]}`
    if (u.hostname.endsWith('.myworkdayjobs.com') && parts[0]) return `${u.origin}/${parts[0]}`
  } catch {}
  return ''
}

const partName = { role: 'Role fit', skills: 'Skills', eligibility: 'Eligibility', location: 'Location' }
const listOf = (items, empty) => (items.length ? html`<ul>${items.map((x) => html`<li>${x}</li>`)}</ul>` : html`<p class="faint">${empty}</p>`)

export function drawer(j, ai) {
  const m = j.m, id = keyOf(j), saved = savedFor(j), people = contacts(j), board = careersPage(j.url)
  const links = [...new Map((j.sources || [{ name: j.source, url: j.url }]).filter((s) => safeUrl(s.url)).map((s) => [canonicalUrl(s.url), s])).values()]
  return html`<header>
      <button class="quiet icon" data-action="close-drawer" aria-label="Close">${icon('close')}</button>
      <span style="flex:1"></span>
      <button class="${saved ? 'on' : ''}" data-action="save" data-id="${id}">${icon('saved')}${saved ? 'Saved' : 'Save'}</button>
      ${safeUrl(j.url) && html`<a class="btn primary" href="${j.url}" target="_blank" rel="noopener noreferrer">Open application${icon('out')}</a>`}
    </header>
    <section><p class="label">${j.company}</p><h2>${j.title}</h2>
      <div class="meta"><span>${j.location || 'Location not stated'}</span></div>
      <div class="meta"><span>Stipend: ${j.pay || 'not stated'}</span><span>Duration: ${j.duration || 'not stated'}</span><span>Mode: ${j.mode || 'not stated'}</span><span>Deadline: ${date(j.deadline) || 'not stated'}</span></div>
      <p class="small soft" style="margin-top:8px">${links.map((s, i) => html`${i ? ' · ' : 'Listed on '}<a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.name}</a>`)}${board && html` · <a href="${board}" target="_blank" rel="noopener noreferrer">Company careers page</a>`}</p>
      ${j.excerptOnly && html`<p class="small warn" style="margin-top:8px">This source supplies only a short excerpt. Read the full posting before relying on the rating.</p>`}
    </section>
    <section><p class="label">Why this rating</p>
      ${m.score == null ? html`<p><b class="mono">Unrated.</b> <span class="soft">${m.excluded ? `This title is in an excluded family: ${m.excluded}.` : !m.relevant ? 'Nothing here matches your desks, role families or career areas.' : 'A rating needs duty evidence, your tracks or resume, and at least one skill or requirement to compare.'}</span></p>` : html`<p><span class="figure">${m.score}</span> <span class="faint mono">/ 100</span></p>`}
      ${m.parts.length > 0 && html`<div class="scroll"><table style="margin-top:10px"><thead><tr><th>Component</th><th>Weight</th><th>Met</th><th>Basis</th></tr></thead><tbody>${m.parts.map((x) => html`<tr><td>${partName[x.key]}</td><td class="mono">${weights[x.key]}</td><td class="mono">${Math.round(x.ratio * 100)}%</td><td class="soft">${x.detail}</td></tr>`)}</tbody></table></div>
      <p class="small faint" style="margin-top:8px">Weighted over the components that have data. It measures overlap with the posting, not your chance of being hired.</p>`}
    </section>
    <section><p class="label">Eligibility · ${m.status}</p>
      ${m.blockers.length > 0 && html`<p class="bad">Potential disqualifiers</p>${listOf(m.blockers)}`}
      ${m.checks.length > 0 && html`<p class="warn" style="margin-top:8px">Check before applying</p>${listOf(m.checks)}`}
      <p style="margin-top:8px">Matching qualifications</p>${listOf(m.qualifications, 'None confirmed from the posting.')}
      ${m.actuarial?.excerpt && html`<p class="quote">“${m.actuarial.excerpt}”</p>`}
    </section>
    <section><p class="label">Skills named in the description</p>
      <div class="marks">${m.matched.map((s) => html`<span class="mark ok">✓ ${s}</span>`)}${m.learning.map((s) => html`<span class="mark">Learning · ${s}</span>`)}${m.missing.map((s) => html`<span class="mark warn">Missing · ${s}</span>`)}${!(m.matched.length + m.learning.length + m.missing.length) && html`<span class="faint">No specific tools named.</span>`}</div>
      ${m.reasons.length > 0 && html`<p style="margin-top:12px">Reasons to look</p>${listOf(m.reasons)}`}
    </section>
    <section><p class="label">From the description</p>${m.proof.length ? m.proof.map((x) => html`<p class="quote" style="-webkit-line-clamp:6">“${x}”</p>`) : html`<p class="faint">No duty lines found.</p>`}</section>
    <section><p class="label">Application desk</p>
      <div class="row"><button data-action="tailor" data-id="${id}">Tailor resume</button><button data-action="letter" data-id="${id}">Cover letter</button><button data-action="compose" data-id="${id}">Write email</button><button data-action="apply" data-id="${id}">Mark applied</button></div>
      ${saved && html`<p class="small faint" style="margin-top:8px">Tracker stage: ${saved.stage}${saved.appliedAt ? `, applied ${date(saved.appliedAt)}` : ''}</p>`}
    </section>
    <section><p class="label">Recruiting contacts published in the listing</p>
      ${people.length ? people.map((c) => html`<div style="margin-bottom:12px"><p class="mono">${c.val}</p><p class="small faint">${c.around}</p><div class="row" style="margin-top:6px">${c.mail ? html`<button data-action="compose" data-id="${id}" data-to="${c.val}">Email</button>` : html`<a class="btn" href="tel:${c.val}">Call</a>${c.wa && html`<button data-action="whatsapp" data-id="${id}" data-to="${c.val}">WhatsApp draft</button>`}`}</div></div>`) : html`<p class="faint">None published. Use the application link; we do not guess addresses.</p>`}
    </section>
    <section><p class="label">AI second opinion</p><div id="ai">${ai}</div></section>
    <section><p class="label">Full description</p><div class="description">${j.body || 'This source did not include a description.'}</div></section>`
}

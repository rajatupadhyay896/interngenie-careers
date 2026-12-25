import { html, icon, safeUrl, date, ago, today } from '../ui.js'
import { tracks } from '../lib/tracks.js'
import { state, stages } from '../store.js'
import { feed, rank } from '../jobs.js'
import { codes, bestList, isNew, daysLeft, profileReady, ledger } from './listings.js'

const open = () => state.profile.saved.filter((s) => s.stage !== 'Saved')

export function notices() {
  const p = state.profile, out = []
  for (const s of p.saved) {
    if (s.stage === 'Applied' && s.followUp && s.followUp <= today()) out.push({ kind: 'Follow up', text: `${s.title} · ${s.company}`, when: date(s.followUp), to: 'applications', key: `f${s.url}${s.followUp}` })
    const left = daysLeft(s.deadline)
    if (s.stage === 'Saved' && left != null && left >= 0 && left <= 5) out.push({ kind: 'Deadline', text: `${s.title} · ${s.company}`, when: left ? `${left} days left` : 'Today', to: 'saved', key: `d${s.url}${s.deadline}` })
  }
  if (feed.jobs.length && profileReady(p)) {
    for (const j of bestList(p).filter((j) => isNew(j) && j.m.score >= 60).slice(0, 15)) out.push({ kind: 'New match', text: `${j.title} · ${j.company}`, when: `${j.m.score}/100`, to: 'matches', key: `n${j.url}` })
  }
  return out
}
export const unread = (list) => list.filter((n) => !(state.profile.seen || []).includes(n.key)).length

export function dashboardPage() {
  const all = rank(state.profile), relevant = all.filter((j) => j.m.relevant), best = profileReady(state.profile) ? bestList(state.profile) : []
  const byTrack = tracks.map((t, i) => [`${codes[i]} · ${t[0]}`, relevant.filter((j) => j.m.trackIds.includes(i)).length, i]).filter((x) => x[1]).sort((a, b) => b[1] - a[1])
  const bySource = Object.entries(all.reduce((o, j) => ((o[j.source] = (o[j.source] || 0) + 1), o), {})).sort((a, b) => b[1] - a[1])
  const bars = (rows) => { const max = Math.max(1, ...rows.map((r) => r[1])); return html`<div class="pad bars">${rows.map(([l, n]) => html`<span>${l}</span><span class="meter"><i style="width:${(n / max) * 100}%"></i></span><span class="mono">${n}</span>`)}</div>` }
  const due = notices().filter((n) => n.kind !== 'New match')
  const closing = relevant.filter((j) => { const d = daysLeft(j.deadline); return d != null && d >= 0 && d <= 7 }).sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 6)
  const cell = (label, value, sub) => html`<div class="cell"><p class="label">${label}</p><p class="figure">${value}</p><p class="small faint">${sub || '\u00a0'}</p></div>`
  return html`<div class="head"><div><p class="label">${feed.at ? `Updated ${ago(feed.at)}` : 'Loading'}</p><h1>Dashboard</h1></div></div>
  <div class="cells">
    ${cell('India listings', all.length, `+${all.filter(isNew).length} in 24h`)}
    ${cell('Finance & analytics', relevant.length, 'by described duties')}
    ${cell('Your matches', profileReady(state.profile) ? best.length : '—', profileReady(state.profile) ? '' : 'add a profile')}
    ${cell('Saved', state.profile.saved.filter((s) => s.stage === 'Saved').length)}
    ${cell('Applications', open().length, `${open().filter((s) => s.stage === 'Interview').length} at interview`)}
  </div>
  <div class="cols" style="margin-top:20px">
    <div class="panel"><div class="title"><h3>By desk</h3></div>${byTrack.length ? bars(byTrack.map((x) => [x[0], x[1]])) : html`<p class="pad faint">No data yet.</p>`}</div>
    <div class="stack">
      <div class="panel"><div class="title"><h3>Due now</h3></div>${due.length ? due.map((n) => html`<div class="line"><span><span class="label">${n.kind}</span><br>${n.text}</span><span class="mono small">${n.when}</span></div>`) : html`<p class="pad faint">No follow-ups or saved deadlines due.</p>`}</div>
      <div class="panel"><div class="title"><h3>Closing this week</h3></div>${closing.length ? closing.map((j) => html`<div class="line"><span>${j.title}<br><span class="small faint">${j.company}</span></span><span class="mono small">${date(j.deadline)}</span></div>`) : html`<p class="pad faint">No stated deadlines in the next 7 days.</p>`}</div>
      <div class="panel"><div class="title"><h3>By source</h3></div>${bySource.length ? bars(bySource) : html`<p class="pad faint">No data yet.</p>`}</div>
    </div></div>`
}

export const tracker = { stage: '' }
export function applicationsPage() {
  const saved = state.profile.saved, rows = saved.map((s, i) => [s, i]).filter(([s]) => (tracker.stage ? s.stage === tracker.stage : s.stage !== 'Saved'))
  return html`<div class="head"><div><p class="label">Pipeline</p><h1>Applications</h1><p>${open().length} tracked. Submitting happens on the employer’s site; record it here.</p></div>
    <div class="row"><button data-action="export-csv">Export CSV</button><button data-action="add-listing">${icon('plus')}Add</button></div></div>
  <div class="tabs">${[['', 'Active'], ...stages.slice(1).map((s) => [s, s])].map(([k, l]) => html`<button aria-selected="${tracker.stage === k}" data-action="stage-tab" data-stage="${k}">${l} <span class="mono">${saved.filter((s) => (k ? s.stage === k : s.stage !== 'Saved')).length}</span></button>`)}</div>
  ${rows.length ? html`<div class="panel scroll"><table><thead><tr><th>Role</th><th>Stage</th><th>Applied</th><th>Follow up</th><th>Notes</th><th></th></tr></thead><tbody>${rows.map(([s, i]) => html`<tr>
    <td style="min-width:200px">${safeUrl(s.url) ? html`<a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.title}</a>` : s.title}<br><span class="small faint">${s.company}</span>${(s.log || []).slice(-2).map((l) => html`<br><span class="small faint mono">${date(l.at)} · ${l.text}</span>`)}</td>
    <td><select aria-label="Stage" data-change="row" data-i="${i}" data-key="stage" style="width:120px">${stages.map((x) => html`<option ${s.stage === x ? 'selected' : ''}>${x}</option>`)}</select></td>
    <td class="mono small">${date(s.appliedAt) || '—'}</td>
    <td><input type="date" aria-label="Follow-up date" data-change="row" data-i="${i}" data-key="followUp" value="${s.followUp || ''}" style="width:150px"></td>
    <td><input aria-label="Notes" data-change="row" data-i="${i}" data-key="notes" value="${s.notes || ''}" maxlength="400" style="min-width:160px"></td>
    <td><div class="row" style="flex-wrap:nowrap"><button data-action="follow-up" data-i="${i}">Follow-up</button><button class="quiet icon" data-action="drop-row" data-i="${i}" aria-label="Remove">${icon('close')}</button></div></td></tr>`)}</tbody></table></div>`
    : html`<div class="panel empty"><h3>No applications here</h3><p>Open a role and choose “Mark applied” once you have submitted it.</p><button data-action="go" data-to="matches">Find roles</button></div>`}`
}

// [platform, key in source_health or null, how it is integrated]
export const platforms = [
  ['Greenhouse', 'greenhouse', 'Public job board API'], ['Lever', 'lever', 'Public postings API'], ['Ashby', 'ashby', 'Public job board API'],
  ['SmartRecruiters', 'smartrecruiters', 'Public postings API'], ['Workday', 'workday', 'Employer career-site feeds'], ['Workable', 'workable', 'Public widget API'], ['Unstop', 'unstop', 'Public listing endpoint'],
  ['Jobicy (remote)', 'jobicy', 'Public API'], ['Adzuna', 'adzuna', 'Official API, needs a free key'],
  ['LinkedIn', 'email-alerts', 'Job-alert email'], ['Naukri', 'email-alerts', 'Job-alert email'], ['Internshala', 'email-alerts', 'Job-alert email'],
  ['Indeed', 'email-alerts', 'Job-alert email'], ['Glassdoor', 'email-alerts', 'Job-alert email'], ['Foundit', 'email-alerts', 'Job-alert email'], ['Wellfound', 'email-alerts', 'Job-alert email'],
  ['Cutshort', null, 'Search link only'], ['iimjobs', null, 'Search link only'], ['Prosple', null, 'Search link only'], ['CFA Institute', null, 'Search link only'],
  ['Actuarial Careers', null, 'Search link only'], ['AICTE, NCS, RBI', null, 'Search link only'],
]
export function sourcesPage() {
  const h = feed.health
  const status = (k) => {
    if (!k) return html`<span class="mark">Not imported</span>`
    const s = h[k]
    if (!s) return html`<span class="mark">No run yet</span>`
    if (s.skipped) return html`<span class="mark warn">Not set up</span>`
    if (!s.boards) return html`<span class="mark">No mail yet</span>`
    return html`<span class="mark ${s.reached === s.boards ? 'ok' : s.reached ? 'warn' : 'bad'}">${s.reached === s.boards ? 'Healthy' : s.reached ? 'Partial' : 'Down'}</span>`
  }
  const errors = Object.entries(h).filter(([, s]) => s.errors?.length)
  return html`<div class="head"><div><p class="label">${feed.origin || 'Not loaded'}${feed.at ? ` · ${ago(feed.at)}` : ''}</p><h1>Job sources</h1><p>Collection runs every 4 hours on GitHub Actions. “Refresh” reloads the newest published results.</p></div>
    <div class="row"><button data-action="refresh">${icon('refresh')}Refresh</button><a class="btn" href="https://github.com/rajatupadhyay896/interngenie-careers/actions/workflows/collect.yml" target="_blank" rel="noopener noreferrer">Run history${icon('out')}</a></div></div>
  <div class="panel scroll"><table><thead><tr><th>Source</th><th>Method</th><th>Status</th><th>Boards</th><th>India roles</th><th>Last success</th></tr></thead><tbody>${platforms.map(([name, k, method]) => {
    const s = k && k !== 'email-alerts' ? h[k] : null
    return html`<tr><td>${name}</td><td class="soft">${method}</td><td>${status(k)}</td><td class="mono">${s ? `${s.reached}/${s.boards}` : '—'}</td><td class="mono">${s ? s.indiaListings : '—'}</td><td class="mono small">${s?.lastSuccess ? ago(s.lastSuccess) : '—'}</td></tr>`
  })}</tbody></table></div>
  ${errors.length > 0 && html`<div class="panel" style="margin-top:20px"><div class="title"><h3>Failures in the last run</h3></div>${errors.map(([k, s]) => html`<details class="pad"><summary>${k} · ${s.errors.length}</summary><p class="small mono faint">${s.errors.map((e) => `${e.board}: ${e.error}`).join(' · ')}</p></details>`)}</div>`}`
}

export function notificationsPage() {
  const list = notices(), seen = state.profile.seen || []
  const supported = 'Notification' in window
  return html`<div class="head"><div><p class="label">${unread(list)} unread</p><h1>Notifications</h1><p>New matches, deadlines and follow-ups. Browser alerts appear only while this site is open.</p></div>
    <div class="row">${supported && Notification.permission !== 'granted' && html`<button data-action="allow-notify">Turn on browser alerts</button>`}<button data-action="mark-seen">Mark all read</button></div></div>
  ${list.length ? html`<div class="panel">${list.map((n) => html`<div class="line"><span><span class="label ${seen.includes(n.key) ? '' : 'accent'}">${n.kind}</span><br>${n.text}</span><span class="row"><span class="mono small">${n.when}</span><button data-action="go" data-to="${n.to}">View</button></span></div>`)}</div>` : html`<div class="panel empty"><h3>Nothing to report</h3><p>Alerts appear when a strong new role lands, a saved role nears its deadline, or a follow-up is due.</p></div>`}`
}

export function settingsPage({ theme, ai, gmail }) {
  const line = (label, detail, control) => html`<div class="line"><span>${label}<br><span class="small faint">${detail}</span></span>${control}</div>`
  return html`<div class="head"><div><h1>Settings</h1></div></div><div class="stack" style="max-width:720px">
    <div class="panel">
      ${line('Theme', 'Dark ink, paper, or follow your device', html`<select aria-label="Theme" data-change="theme" style="width:140px">${[['dark', 'Dark'], ['paper', 'Light (paper)'], ['system', 'System']].map(([v, l]) => html`<option value="${v}" ${theme === v ? 'selected' : ''}>${l}</option>`)}</select>`)}
      ${line('Account', state.session ? state.session.user.email : 'Guest data stays in this browser', state.session ? html`<span class="row"><button data-action="change-password">Password</button><button data-action="sign-out">Sign out</button></span>` : html`<button class="primary" data-action="account">Sign in</button>`)}
      ${line('Your data', 'Download profile, saved roles and applications', html`<button data-action="export-data">Export JSON</button>`)}
      ${line('Import a profile', 'A JSON file from Export. Adds to what you have, after you confirm', html`<input type="file" accept=".json" data-change="import-file" aria-label="Profile file" style="width:230px">`)}
      ${!state.session && line('Clear this browser', 'Removes guest profile and saved roles', html`<button data-action="clear-guest">Clear</button>`)}
    </div>
    <div class="panel">
      ${line('Send through Gmail', gmail ? 'You confirm every message before it is sent' : 'Needs a Google OAuth client ID in config.js', html`<span class="mark ${gmail ? 'ok' : 'warn'}">${gmail ? 'Ready' : 'Not set up'}</span>`)}
      ${line('AI second opinion', ai ? 'Gemini. Sends your resume text and the job description when you ask' : 'Needs GEMINI_API_KEY in Netlify', html`<span class="mark ${ai ? 'ok' : 'warn'}">${ai ? 'Ready' : 'Not set up'}</span>`)}
      ${line('Browser extension', 'Load the extension/ folder from the repository in Chrome to save roles from any site', html`<a class="btn" href="https://github.com/rajatupadhyay896/interngenie-careers/tree/main/extension" target="_blank" rel="noopener noreferrer">Folder${icon('out')}</a>`)}
    </div>
    <p class="small faint">Keyboard: <span class="mono">/</span> search · <span class="mono">⌘K / Ctrl K</span> command bar · <span class="mono">g</span> then <span class="mono">m d s a</span> to jump · <span class="mono">t</span> theme · <span class="mono">Esc</span> close.</p>
  </div>`
}

import { html, icon, date } from '../ui.js'
import { tracks, skills } from '../lib/tracks.js'
import { families } from '../lib/match.js'
import { exams, statuses, examNames, catalogue, paperCount, cleared, actuarial } from '../lib/exams.js'
import { fields, resumeText, atsReport, tailor } from '../lib/resume.js'
import { state } from '../store.js'
import { codes } from './listings.js'

const field = (key, label, extra = '') => html`<label class="field"><span class="label">${label}</span><input data-change="profile-field" data-key="${key}" value="${state.profile[key] || ''}" placeholder="${extra}"></label>`
const check = (change, value, label, on) => html`<label class="check"><input type="checkbox" data-change="${change}" data-value="${value}" ${on ? 'checked' : ''}>${label}</label>`

export function profilePage() {
  const p = state.profile, src = p.resumeSource
  const kept = p.cv.slice(1).some((s) => String(s || '').trim())
  const where = !state.session ? 'kept in this browser' : p.resumeFile ? 'original file stored privately' : src?.fileFailed ? 'text saved, original file not stored' : 'saved to your account'
  return html`<div class="head"><div><p class="label">${state.session ? state.session.user.email : 'Guest · saved in this browser'}</p><h1>Profile</h1><p>What matching reads. Every extracted value is yours to correct.</p></div></div>
  <div class="stack">
    <div class="panel"><div class="title"><h3>Resume</h3><span class="label">PDF, DOCX, TXT · 5 MB</span></div><div class="pad stack">
      ${kept && html`<div class="row" id="resume-saved"><span class="mark ok">✓ Saved</span><span class="small soft">${src ? `${src.name} · ${date(src.at)} · ` : ''}${where}</span></div>
      <div class="saved-cv" tabindex="0" aria-label="Saved resume text">${resumeText(p.cv)}</div>`}
      <label class="field"><span class="label">${kept ? 'Replace with a newer file' : 'Upload your resume'}</span><input type="file" accept=".pdf,.docx,.txt" data-change="resume-file"></label>
      <div class="row"><button data-action="paste-resume">Paste text instead</button>${kept && html`<button data-action="go" data-to="resume">Edit in Resume studio</button>`}</div>
      <p class="small faint">Text is read on your device. ${state.session ? 'The reviewed text is saved to your account, and the file to your private storage folder.' : 'Sign in to keep it across devices.'}</p>
      <p id="read-status" role="status" class="small warn"></p></div></div>
    <div class="panel"><div class="title"><h3>Details</h3></div><div class="pad cols">
      ${field('name', 'Name')}${field('email', 'Email')}${field('phone', 'Phone')}${field('degree', 'Degree', 'e.g. B.Com, B.Tech, BBA')}${field('semester', 'Semester')}${field('gradYear', 'Expected graduation year', 'e.g. 2027')}${field('cgpa', 'CGPA (out of 10)')}${field('city', 'Preferred cities, comma separated', 'e.g. Pune, Bengaluru')}${field('languages', 'Languages', 'English, Hindi')}
    </div></div>
    <div class="panel"><div class="pad">${check('prefer-paid', '1', 'Prefer paid internships (unpaid ones sort lower)', p.preferPaid)}</div></div>
    <div class="panel"><div class="title"><h3>Desks you want</h3><span class="label">${p.faves.length} selected · ${p.primary.length} primary</span></div><div class="pad cols" style="gap:2px 20px">${tracks.map((t, i) => html`<div class="row between" style="flex-wrap:nowrap">${check('fave', i, html`<span class="mono faint">${codes[i]}</span> ${t[0]}`, p.faves.includes(i) || p.primary.includes(i))}<button class="quiet icon ${p.primary.includes(i) ? 'on' : ''}" data-action="primary" data-value="${i}" aria-pressed="${p.primary.includes(i)}" aria-label="Make ${t[0]} a primary desk" title="Primary desk">${icon('matches')}</button></div>`)}</div></div>
    <div class="panel"><div class="title"><h3>Your own career areas</h3><span class="label">Anything not listed above</span></div>
      ${p.custom.map((c, i) => html`<div class="line"><span>${c.name}<br><span class="small faint">${c.words}</span></span><button class="quiet icon" data-action="drop-area" data-i="${i}" aria-label="Remove ${c.name}">${icon('close')}</button></div>`)}
      <form class="pad cols" data-submit="add-area" style="gap:8px"><input name="name" aria-label="Area name" placeholder="Name, e.g. Climate finance" maxlength="40" required><input name="words" aria-label="Keywords" placeholder="Keywords: carbon, green bond" maxlength="200" required><button>Add area</button></form></div>
    <div class="panel"><div class="title"><h3>Role families to allow</h3><span class="label">Hidden unless ticked</span></div><div class="pad row" style="gap:18px">${Object.entries(families).map(([k, [name]]) => check('include', k, name, p.include.includes(k)))}</div></div>
    <div class="panel"><div class="title"><h3>Skills</h3><span class="label">${p.have.length} can show · ${p.learning.length} learning</span></div><div class="pad stack">
      <p class="small faint">Click to cycle: off, ✓ can show, ◌ learning. Learning counts half.</p>
      <div class="row">${[...new Set([...skills, ...p.have, ...p.learning])].map((s) => html`<button class="chip ${p.have.includes(s) ? 'have' : p.learning.includes(s) ? 'learn' : ''}" data-action="skill" data-value="${s}">${p.have.includes(s) ? '✓ ' : p.learning.includes(s) ? '◌ ' : ''}${s}</button>`)}</div>
      <form class="row" data-submit="add-skill" style="flex-wrap:nowrap"><input name="skill" aria-label="Add a skill" placeholder="Add any other skill" maxlength="40" required><button>Add</button></form></div></div>
  </div>`
}

export function reviewForm(r, p) {
  // What the user already has wins; a differing value from the file is shown next to it.
  const input = (key, label) => html`<label class="field"><span class="label">${label}</span><input name="${key}" value="${p[key] || r[key] || ''}">${p[key] && r[key] && p[key] !== r[key] && html`<span class="small faint">The file says ${r[key]}</span>`}</label>`
  const offered = r.skills.filter((s) => !p.learning.includes(s))
  return html`<form data-submit="apply-resume" class="stack">
    <p class="small soft">Your resume is saved. Fix anything that was read wrongly, then press Save changes.</p>
    <div class="cols">${input('name', 'Name')}${input('email', 'Email')}${input('phone', 'Phone')}${input('degree', 'Degree')}${input('semester', 'Semester')}${input('gradYear', 'Graduation year')}${input('cgpa', 'CGPA')}${input('city', 'City')}${input('languages', 'Languages')}</div>
    ${offered.length > 0 && html`<div><p class="label">Skills found · untick any you cannot show</p><div class="row" style="gap:14px">${offered.map((s) => html`<label class="check"><input type="checkbox" name="skill" value="${s}" checked>${s}</label><input type="hidden" name="offered" value="${s}">`)}</div></div>`}
    ${Object.keys(r.exams).length > 0 && html`<div><p class="label">Exams mentioned · confirm each one</p><div class="stack">${Object.entries(r.exams).map(([k, s]) => html`<label class="check"><input type="checkbox" name="exam" value="${k}|${s}">${k}: ${statuses[s]}</label>`)}</div></div>`}
    <div>${fields.map((f, i) => html`<details ${i === 2 || i === 4 ? 'open' : ''}><summary class="label" style="cursor:pointer;padding:6px 0">${f}</summary><textarea name="part${i}" aria-label="${f}" style="min-height:80px">${r.cv[i]}</textarea></details>`)}</div>
    <div class="actions"><button class="primary">Save changes</button><button type="button" data-action="close-modal">Close</button></div></form>`
}

const statusSelect = (k) => html`<select aria-label="Status for ${k}" data-change="exam" data-value="${k}" style="width:150px"><option value="">Not taken</option>${Object.entries(statuses).map(([v, l]) => html`<option value="${v}" ${state.profile.examStatus[k] === v ? 'selected' : ''}>${l}</option>`)}</select>`
export let examQuery = ''
export function examList(q = examQuery) {
  examQuery = q
  const p = state.profile, needle = q.trim().toLowerCase()
  const groups = { ...exams, ...(p.otherExams.length ? { Other: p.otherExams } : {}) }
  const out = Object.entries(groups).map(([name, list]) => {
    const hit = list.filter((k) => [k, ...examNames(k), name].join(' ').toLowerCase().includes(needle))
    if (!hit.length) return ''
    const held = list.filter((k) => p.examStatus[k]).length
    return html`<details class="panel" ${needle || held ? 'open' : ''}><summary class="title" style="cursor:pointer"><h3 style="display:inline">${name}</h3><span class="label">${held} of ${list.length} marked</span></summary>${hit.map((k) => html`<div class="line"><span>${k}</span>${statusSelect(k)}</div>`)}</details>`
  })
  return out.some(Boolean) ? out : html`<div class="panel empty"><p>No exam by that name. Add it below.</p></div>`
}

export function qualsPage() {
  const p = state.profile, done = cleared(p)
  return html`<div class="head"><div><p class="label">Only passed or exempted counts as cleared</p><h1>Professional qualifications</h1></div></div>
  <div class="cells">
    <div class="cell"><p class="label">Actuarial papers cleared</p><p class="figure">${paperCount(p)}</p></div>
    <div class="cell"><p class="label">NISM cleared</p><p class="figure">${done.filter((k) => k.startsWith('NISM')).length}</p></div>
    <div class="cell"><p class="label">All cleared</p><p class="figure">${done.length}</p></div>
    <div class="cell"><p class="label">In progress</p><p class="figure">${Object.values(p.examStatus).filter((s) => s === 'preparing' || s === 'registered').length}</p></div>
  </div>
  <div class="row" style="margin:18px 0 12px"><input type="search" aria-label="Find exam" placeholder="Try NISM 15, CS1 or CFA" data-input="exam-search" value="${examQuery}" style="max-width:360px"></div>
  <div class="stack" id="exam-list">${examList()}</div>
  <div class="panel" style="margin-top:14px"><div class="pad cols">
    <form data-submit="add-exam" class="row" style="flex-wrap:nowrap"><input name="exam" aria-label="Other qualification" placeholder="Other qualification" maxlength="75" required><button>Add</button></form>
    <label class="field"><span class="label">Actuarial passes not named above</span><input type="number" min="0" max="30" data-change="other-count" value="${p.otherCount || 0}"></label>
  </div><p class="small faint pad" style="padding-top:0">Check certificate validity on the issuer’s site; expiry is not tracked. <a href="https://www.nism.ac.in/certifications/" target="_blank" rel="noopener noreferrer">NISM catalogue</a></p></div>`
}

export const studio = { tab: 'build', job: '', text: '', cover: '' }
const jobOptions = () => html`<option value="">Paste a description, or pick a saved role</option>${state.profile.saved.map((j, i) => html`<option value="${i}" ${studio.job === String(i) ? 'selected' : ''}>${j.title} · ${j.company}</option>`)}`
const jobInput = () => html`<div class="stack"><select aria-label="Saved role" data-change="studio-job">${jobOptions()}</select><textarea aria-label="Job description" data-change="studio-text" placeholder="Job description">${studio.text}</textarea></div>`

function build() {
  const p = state.profile
  return html`<div class="cols">
    <div class="panel"><div class="title"><h3>Editor</h3></div><form class="pad stack" data-submit="save-cv" id="cvform">
      ${fields.map((f, i) => html`<label class="field"><span class="label">${f}</span>${i < 2 ? html`<input name="part${i}" data-change="cv-part" data-i="${i}" value="${p.cv[i] || ''}">` : html`<textarea name="part${i}" data-change="cv-part" data-i="${i}" style="min-height:90px">${p.cv[i] || ''}</textarea>`}</label>`)}
      <div class="actions"><button class="primary">Save resume</button><span class="small faint">Also saves each time you leave a box.</span></div></form></div>
    <div class="stack">
      <div class="panel"><div class="title"><h3>Preview</h3><div class="row"><button data-action="print-cv">Export PDF</button><button data-action="download-cv">.txt</button></div></div><div class="pad sheet-preview" id="preview">${resumeText(p.cv) || 'Nothing yet.'}</div></div>
      <div class="panel"><div class="title"><h3>Versions</h3><span class="label">Up to 8</span></div>
        <form class="pad row" data-submit="save-version" style="flex-wrap:nowrap"><input name="name" aria-label="Version name" placeholder="e.g. Equity research" maxlength="40" required><button>Keep copy</button></form>
        ${p.versions.map((v, i) => html`<div class="line"><span>${v.name} <span class="small faint">${date(v.at)}</span></span><span class="row"><button data-action="load-version" data-i="${i}">Load</button><button class="quiet" data-action="drop-version" data-i="${i}" aria-label="Delete ${v.name}">${icon('close')}</button></span></div>`)}
      </div>
    </div></div>`
}
function ats() {
  const r = atsReport(state.profile.cv, studio.text)
  return html`<div class="cols">
    <div class="panel"><div class="title"><h3>Parser checklist</h3><span class="label">${r.checks.filter((c) => c.ok).length} of ${r.checks.length} pass</span></div>${r.checks.map((c) => html`<div class="line"><span>${c.label}${!c.ok && html`<br><span class="small soft">${c.fix}</span>`}</span><span class="mark ${c.ok ? 'ok' : 'warn'}">${c.ok ? 'PASS' : 'FIX'}</span></div>`)}<p class="pad small faint">A checklist, not a score from any employer’s system.</p></div>
    <div class="panel"><div class="title"><h3>Against a job</h3></div><div class="pad stack">${jobInput()}
      ${r.job ? html`<p class="label">Skills</p><div class="marks">${r.job.matched.map((s) => html`<span class="mark ok">✓ ${s}</span>`)}${r.job.missing.map((s) => html`<span class="mark warn">Missing · ${s}</span>`)}</div>
        <p class="label">Frequent words in the description</p><div class="marks">${r.job.terms.map((t) => html`<span class="mark ${t.present ? 'ok' : ''}">${t.present ? '✓ ' : ''}${t.word}</span>`)}</div>
        <p class="small faint">Add a missing term only if you can back it up in an interview.</p>` : html`<p class="soft">Add a description to see missing keywords.</p>`}
    </div></div></div>`
}
function tailorTab(aiOn) {
  const cv = studio.text ? tailor(state.profile.cv, studio.text) : null
  return html`<div class="cols"><div class="panel"><div class="title"><h3>Target role</h3></div><div class="pad stack">${jobInput()}
      <p class="small faint">Reorders your own project and skill lines so the relevant ones come first. It never writes new claims.</p>
      <div class="row"><button class="primary" data-action="keep-tailored" ${cv ? '' : 'disabled'}>Keep as a version</button>${aiOn && html`<button data-action="ai-improve">AI suggestions</button>`}</div><div id="ai-out"></div></div></div>
    <div class="panel"><div class="title"><h3>Tailored preview</h3></div><div class="pad sheet-preview">${cv ? resumeText(cv) : 'Pick a role to see the reordered resume.'}</div></div></div>`
}
function coverTab(aiOn) {
  return html`<div class="cols"><div class="panel"><div class="title"><h3>Target role</h3></div><div class="pad stack">${jobInput()}
      <div class="row"><button class="primary" data-action="draft-cover">Draft from my profile</button>${aiOn && html`<button data-action="ai-cover">Draft with AI</button>`}</div>
      <p class="small faint">Fill every [bracket] before sending.</p></div></div>
    <div class="panel"><div class="title"><h3>Cover letter</h3><div class="row"><button data-action="copy-cover">Copy</button><button data-action="print-cover">PDF</button></div></div><div class="pad"><textarea id="cover" aria-label="Cover letter" data-change="cover-text" style="min-height:380px">${studio.cover}</textarea></div></div></div>`
}
export function resumePage(aiOn) {
  const tabs = [['build', 'Builder'], ['ats', 'ATS check'], ['tailor', 'Tailor'], ['cover', 'Cover letter']]
  return html`<div class="head"><div><p class="label">Your words only</p><h1>Resume studio</h1></div></div>
  <div class="tabs" role="tablist">${tabs.map(([k, l]) => html`<button role="tab" aria-selected="${studio.tab === k}" data-action="studio-tab" data-tab="${k}">${l}</button>`)}</div>
  ${studio.tab === 'build' ? build() : studio.tab === 'ats' ? ats() : studio.tab === 'tailor' ? tailorTab(aiOn) : coverTab(aiOn)}`
}

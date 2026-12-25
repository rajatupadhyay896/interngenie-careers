import { detect, skills } from './tracks.js'
import { catalogue, examNames } from './exams.js'
import { cityPattern } from './text.js'

// Index order is persisted in profile.cv, so only append.
export const fields = ['Name', 'Contact', 'Education', 'Experience', 'Projects', 'Skills', 'Certifications']

export function splitSections(text) {
  const lines = String(text).split(/\n/).map((x) => x.trim()).filter(Boolean)
  const groups = fields.map(() => [])
  let k = 1
  if (lines[0] && lines[0].length < 70 && !/@|resume|curriculum vitae|education|experience|skills/i.test(lines[0])) groups[0].push(lines.shift())
  for (let line of lines) {
    const m = line.match(/^(?:(?:relevant|professional|work|technical|academic|key|personal|core|additional) )?(education(?:al qualifications?)?|academics|qualifications|experiences?|employment(?: history)?|internships?|projects?|skills(?: and tools)?|competencies|certificat(?:ions?|es?)|credentials|awards|achievements|summary|objective|profile|contact)(?:\s*[:|–-]\s*(.*)|\s*)$/i)
    if (m) {
      const a = m[1].toLowerCase()
      k = /educ|academic|qualif/.test(a) ? 2 : /experience|employment|intern/.test(a) ? 3 : /project/.test(a) ? 4 : /skills|compet/.test(a) ? 5 : /cert|award|achievement|cred/.test(a) ? 6 : 1
      line = m[2] || ''
    }
    if (line) groups[k].push(line)
  }
  return groups.map((g) => g.join('\n'))
}

const spoken = ['English', 'Hindi', 'Marathi', 'Gujarati', 'Bengali', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Punjabi', 'Urdu', 'Odia', 'French', 'German', 'Spanish', 'Japanese', 'Mandarin']

// Proposals only: the user reviews every value before it is saved.
export function parseResume(text) {
  const cv = splitSections(text)
  const education = cv[2] || text
  const degree = education.match(/(?:b\.?\s?sc\.?|bachelor|b\.?\s?com|b\.?\s?tech|\bbba\b|\bbms\b|\bbaf\b|\bmba\b|\bpgdm\b|master|m\.?\s?sc|m\.?\s?com|integrated)\b[^\n|]{0,72}/i)?.[0]?.replace(/[,;(–-]?\s*\b(?:expected|graduat\w*|c?gpa|batch|20[2-3]\d)\b.*$/i, '').trim() || ''
  const years = [...education.matchAll(/\b(20[2-3]\d)\b/g)].map((m) => +m[1])
  const semester = /\bsemester\s*[:\-]?\s*(\d{1,2}|[ivx]+)\b|\b(\d{1,2})(?:st|nd|rd|th) semester\b/i.exec(text)
  const cgpa = /\bc?gpa\b\s*[:\-]?\s*(\d(?:\.\d{1,2})?)(?:\s*\/\s*10)?/i.exec(text)?.[1] || ''
  // Only exams written next to "passed/cleared/qualified" are proposed as passed.
  const exams = {}
  for (const line of String(text).split(/\n|;/)) {
    const state = /\bexempt/i.test(line) ? 'exempted' : /\b(?:pursuing|preparing|appearing|candidate|studying)\b/i.test(line) ? 'preparing' : /\bregistered|enrolled\b/i.test(line) ? 'registered' : /\b(?:passed|cleared|qualified|completed|certified)\b/i.test(line) ? 'passed' : null
    if (!state) continue
    for (const k of catalogue) {
      const hit = examNames(k).some((n) => new RegExp('(?<![\\w-])' + n.replace(/[()]/g, '\\$&').replace(/[ -]/g, '[\\s-]*(?:series[\\s-]*)?') + '(?![\\w-])', 'i').test(line))
      if (hit) exams[k] = state
    }
  }
  return {
    cv,
    name: cv[0].split('\n')[0] || '',
    email: text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '',
    phone: text.match(/(?<!\d)(?:\+?91[ -]?)?[6-9]\d{4}[ -]?\d{5}(?!\d)/)?.[0] || '',
    degree,
    semester: semester?.[1] || semester?.[2] || '',
    gradYear: years.length ? String(Math.max(...years)) : '',
    cgpa,
    city: text.match(cityPattern)?.[0]?.replace(/\b\w/g, (c) => c.toUpperCase()) || '',
    languages: spoken.filter((l) => new RegExp('\\b' + l + '\\b', 'i').test(text)).join(', '),
    skills: detect(text),
    exams,
  }
}

export const resumeText = (cv = []) => cv.map((v, i) => (String(v || '').trim() ? (i < 2 ? '' : fields[i].toUpperCase() + '\n') + String(v).trim() : '')).filter(Boolean).join('\n\n')

const actionVerb = /^(?:[-•*]\s*)?(?:analy[sz]ed|built|created|developed|designed|led|managed|prepared|modelled|modeled|valued|researched|automated|reduced|increased|improved|forecast\w*|reconciled|audited|implemented|evaluated|presented|wrote|conducted|organi[sz]ed|launched|delivered|performed|assisted|collected|cleaned|visuali[sz]ed|tested|estimated|compared|reviewed|monitored|drafted)\b/i
const stop = new Set('the and for with you your our are will this that from have has into who can all any per not but their they them was were been being also such other more than each may must should would about across within using use used work works working role team teams intern internship company candidate candidates ability strong good excellent knowledge experience skills skill including include includes well etc looking join opportunity responsibilities requirements qualifications preferred required'.split(' '))

export function keywords(text, n = 25) {
  const count = new Map()
  for (const w of String(text).toLowerCase().match(/[a-z][a-z&+.-]{2,}/g) || []) {
    const k = w.replace(/[.-]+$/, '')
    if (k.length > 2 && !stop.has(k)) count.set(k, (count.get(k) || 0) + 1)
  }
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => w)
}

// Checklist of things applicant tracking systems commonly stumble on. Not a vendor score.
export function atsReport(cv = [], jobText = '') {
  const text = resumeText(cv)
  const bullets = [cv[3], cv[4]].join('\n').split('\n').map((s) => s.trim()).filter((s) => s.length > 15)
  const words = text.split(/\s+/).filter(Boolean).length
  const checks = [
    ['Email address', /@[\w.-]+\.\w{2,}/.test(cv[1] || ''), 'Add an email to Contact.'],
    ['Phone number', /\d{5}[ -]?\d{5}/.test(cv[1] || ''), 'Add a 10-digit phone number to Contact.'],
    ['Education section', !!cv[2]?.trim(), 'List your degree, institution and graduation year.'],
    ['Skills section', !!cv[5]?.trim(), 'List tools and methods you can demonstrate.'],
    ['Experience or projects', !!(cv[3]?.trim() || cv[4]?.trim()), 'Add at least one project with what you did and what resulted.'],
    ['Bullets start with an action', !bullets.length || bullets.filter((b) => actionVerb.test(b)).length / bullets.length >= 0.6, 'Start lines with verbs such as Built, Analysed or Valued.'],
    ['Measurable results', bullets.some((b) => /\d+(?:\.\d+)?\s*(?:%|x\b|crore|lakh|rows|records|companies|hours|days)|₹\s*\d/i.test(b)), 'Where true, add numbers: size of data, companies covered, time saved.'],
    ['One to two pages', words >= 150 && words <= 900, `${words} words. Aim for roughly 250–800.`],
    ['Plain characters', !/[│┃■□★☆✓✔➤►]/.test(text), 'Replace decorative symbols and table borders.'],
  ].map(([label, ok, fix]) => ({ label, ok, fix }))
  let job = null
  if (jobText.trim()) {
    const wanted = detect(jobText), have = detect(text), low = text.toLowerCase()
    const terms = keywords(jobText).filter((w) => !skills.some((s) => s.toLowerCase() === w))
    job = {
      matched: wanted.filter((s) => have.includes(s)), missing: wanted.filter((s) => !have.includes(s)),
      terms: terms.map((w) => ({ word: w, present: low.includes(w) })),
    }
  }
  return { checks, job }
}

// Reorders the user's own lines by overlap with the job. Never adds or rewrites content.
export function tailor(cv = [], jobText = '') {
  const want = new Set([...keywords(jobText, 40), ...detect(jobText).map((s) => s.toLowerCase())])
  const hits = (s) => [...want].filter((w) => s.toLowerCase().includes(w)).length
  return cv.map((section, i) => {
    if (![4, 5].includes(i)) return section || ''
    const sep = i === 5 && !String(section).includes('\n') ? ', ' : '\n'
    const parts = String(section || '').split(sep === ', ' ? /,\s*/ : /\n(?=\s*[-•*]|[A-Z])/)
    return parts.map((p, n) => ({ p, n, h: hits(p) })).sort((a, b) => b.h - a.h || a.n - b.n).map((x) => x.p).join(sep)
  })
}

import { tracks, detect, assess } from './tracks.js'
import { catalogue, cleared, testCert, actuarialRequirement, actuarialFit } from './exams.js'
import { eligibility as readEligibility } from './extract.js'

// Role families hidden unless the user opts in. Judged from the title only.
export const families = {
  hr: ['HR & recruitment', /\b(hr|human resources?|talent|recruit\w*|people (?:partner|operations|ops|team))\b/i],
  sales: ['Sales & business development', /\b(sales|business development|bde?\b|inside sales|relationship (?:officer|executive))\b/i],
  marketing: ['Marketing & content', /\b(marketing|seo|social media|content|brand|campus ambassador|public relations)\b/i],
  telecalling: ['Telecalling & support', /\b(tele[- ]?call\w*|telesales|customer (?:support|service|care)|bpo|voice process)\b/i],
  software: ['Software development', /\b(software|developer|sde|full[- ]?stack|front[- ]?end|back[- ]?end|devops|web develop\w*|mobile app|android|ios|qa engineer|test engineer)\b/i],
  quant: ['Quantitative research', /\bquant(?:itative)?\b[- ]?(?:research\w*|trad\w*|develop\w*|analyst|strateg\w*)?/i],
}
export const excludedFamily = (title, include = []) =>
  Object.entries(families).find(([k, [, r]]) => !include.includes(k) && r.test(title))?.[1][0] || null

export const weights = { role: 40, skills: 35, eligibility: 15, location: 10 }
const degreeFamily = (d = '') => [
  ['Commerce', /com/i], ['Finance', /finance|bms|baf/i], ['Economics', /econom/i], ['Statistics / Maths', /statistic|math|actuar|data science/i],
  ['Engineering', /tech|engineer|b\.e\b/i], ['BBA / Management', /bba|business admin/i], ['MBA / PGDM', /mba|pgdm/i], ['CA', /chartered|\bca\b/i],
].filter(([, r]) => r.test(d)).map(([n]) => n)

// Everything that depends only on the listing. Cache it; it never changes per user.
export function analyseListing(job) {
  const d = assess(job.body), text = d.text
  const elig = job.eligibility || readEligibility(job.title + '\n' + (job.body || ''))
  return {
    trackIds: d.ids, proof: d.proof, offTarget: d.off,
    skills: detect(text + '\n' + (job.skills || []).join(', ')),
    exams: /\b(?:NISM|CFA|FRM|CS1|CS2|CM[12]|CB[123]|CP[123]|S[PA]\d|CA|ACCA|CMA|CSEET|CS |CFP|IFSCA)/i.test(text) ? catalogue.filter((k) => testCert(text, k)) : [],
    actuarial: d.ids.includes(2) || /actuar/i.test(job.title) ? actuarialRequirement(job.body) : null,
    eligibility: elig,
  }
}

export function match(job, profile, a = analyseListing(job)) {
  const family = excludedFamily(job.title, profile.include)
  // Opting into a family also lifts the duty-noise filter for it.
  const optedIn = (profile.include || []).some((k) => families[k]?.[1].test(job.title))
  const have = profile.have || [], faves = profile.faves || []
  const resume = (profile.cv || []).join(' ')
  const resumeTracks = tracks.map((t, i) => (t[2].test(resume) ? i : -1)).filter((i) => i >= 0)
  const wanted = faves.length ? faves : resumeTracks
  const relevant = !family && (a.trackIds.length > 0 || optedIn)

  const parts = [], reasons = [], blockers = [], checks = [], qualifications = []

  if (relevant && a.trackIds.length && wanted.length) {
    const hit = a.trackIds.filter((i) => wanted.includes(i))
    parts.push({ key: 'role', ratio: hit.length ? 1 : 0.25, detail: hit.length ? `Duties match ${hit.map((i) => tracks[i][0]).join(', ')}` : 'Finance duties, outside your chosen tracks' })
    if (hit.length) reasons.push(`The described work covers ${hit.slice(0, 3).map((i) => tracks[i][0].toLowerCase()).join(', ')}`)
  }

  const matched = a.skills.filter((s) => have.includes(s)), missing = a.skills.filter((s) => !have.includes(s))
  if (a.skills.length && have.length) {
    parts.push({ key: 'skills', ratio: matched.length / a.skills.length, detail: `${matched.length} of ${a.skills.length} skills named in the description` })
    if (matched.length) reasons.push(`You list ${matched.slice(0, 5).join(', ')}`)
  }

  const e = a.eligibility, checksDone = []
  const done = cleared(profile)
  for (const k of a.exams) if (done.includes(k)) qualifications.push(`${k.split(' · ')[0]} (${profile.examStatus[k]})`)
  const act = actuarialFit(a.actuarial, profile)
  if (act) {
    if (act.met) { checksDone.push(1); qualifications.push(act.label) } else {
      (a.actuarial.mandatory ? blockers : checks).push(act.label + (act.note ? `. ${act.note}` : ''))
      if (a.actuarial.mandatory) checksDone.push(0)
    }
  }
  if (e.years.length && profile.gradYear) {
    const ok = e.years.includes(+profile.gradYear)
    checksDone.push(ok ? 1 : 0)
    ;(ok ? qualifications : blockers).push(ok ? `Your ${profile.gradYear} graduation is listed` : `Asks for the ${e.years.join('/')} batch; yours is ${profile.gradYear}`)
  } else if (e.years.length) checks.push(`Asks for the ${e.years.join('/')} batch`)
  if (e.degrees.length) {
    const mine = degreeFamily(profile.degree)
    const ok = e.degrees.some((d) => mine.includes(d))
    if (ok) { checksDone.push(1); qualifications.push(`Degree: ${e.degrees.filter((d) => mine.includes(d)).join(', ')}`) }
    else checks.push(`Mentions ${e.degrees.join(', ')} backgrounds`)
  }
  if (e.cgpa) {
    if (profile.cgpa) { const ok = +profile.cgpa >= e.cgpa; checksDone.push(ok ? 1 : 0); (ok ? qualifications : blockers).push(`Minimum CGPA ${e.cgpa}; yours is ${profile.cgpa}`) }
    else checks.push(`Minimum CGPA ${e.cgpa}`)
  }
  if (e.experience >= 2) blockers.push(`Asks for ${e.experience}+ years of experience`)
  if (e.restricted) checks.push(`Restricted: “${e.restricted}”`)
  if (checksDone.length) parts.push({ key: 'eligibility', ratio: checksDone.reduce((x, y) => x + y, 0) / checksDone.length, detail: `${checksDone.filter(Boolean).length} of ${checksDone.length} stated requirements met` })

  const remote = job.mode === 'Remote' || /remote|work from home|online/i.test(job.location)
  if (profile.city && job.location) {
    const local = job.location.toLowerCase().includes(profile.city.toLowerCase())
    parts.push({ key: 'location', ratio: local || remote ? 1 : 0.2, detail: local ? `In ${profile.city}` : remote ? 'Remote' : `Outside ${profile.city}` })
    if (local || remote) reasons.push(local ? `Located in ${profile.city}` : 'Remote role')
  }

  // A percentage needs evidence of the work plus at least one comparable requirement.
  const enough = parts.some((p) => p.key === 'role') && parts.some((p) => p.key === 'skills' || p.key === 'eligibility')
  const total = parts.reduce((s, p) => s + weights[p.key], 0)
  const score = relevant && enough ? Math.round((parts.reduce((s, p) => s + weights[p.key] * p.ratio, 0) / total) * 100) : null

  const status = blockers.length ? 'Likely ineligible' : checks.length ? 'Check requirements' : checksDone.length ? 'Meets stated requirements' : 'Requirements not stated'
  return { ...a, relevant, excluded: family, score, parts, matched, missing, reasons, blockers, checks, qualifications, status }
}

export function compare(x, y) {
  const b = (m) => (m.blockers.length ? 1 : 0)
  return b(x.m) - b(y.m) || (y.m.score ?? -1) - (x.m.score ?? -1) || String(y.firstSeen || '').localeCompare(String(x.firstSeen || ''))
}

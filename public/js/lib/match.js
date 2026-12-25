import { tracks, detect, assess, skills as builtIn } from './tracks.js'
import { catalogue, cleared, testCert, actuarialRequirement, actuarialFit } from './exams.js'
import { eligibility as readEligibility } from './extract.js'

// Role families hidden unless the user opts in. Judged from the title only.
export const families = {
  hr: ['HR & recruitment', /\b(hr|human resources?|talent|recruit\w*|people (?:partner|operations|ops|team))\b/i],
  sales: ['Sales & business development', /\b(sales|business development|bde?\b|inside sales|relationship (?:officer|executive))\b/i],
  marketing: ['Marketing & content', /\b(marketing|seo|social media|content|brand|campus ambassador|public relations)\b/i],
  telecalling: ['Telecalling & support', /\b(tele[- ]?call\w*|telesales|customer (?:support|service|care)|bpo|voice process)\b/i],
  software: ['Software development', /\b(software|developer|sde|full[- ]?stack|front[- ]?end|back[- ]?end|devops|web develop\w*|application develop\w*|mobile app|android|ios|qa engineer|test engineer)\b/i],
  // Data, ML and financial engineering stay visible; they are judged on their duties.
  engineering: ['Engineering, IT & lab', /(?<!(?:data|learning|ml|ai|financial|analytics) )\bengineer(?:ing)?\b|\b(mechanical|civil|electrical|electronics|embedded|vlsi|dram|semiconductor|firmware|hardware|network(?:ing)?|security|cyber\w*|it (?:intern\w*|support)|research and development|r ?& ?d)\b/i],
  design: ['Design & video', /\b(designer|graphic|ui ?\/? ?ux|video edit\w*|videograph\w*|animat\w*|illustrat\w*|interior design|fashion design)\b/i],
  quant: ['Quantitative research', /\bquant(?:itative)?\b[- ]?(?:research\w*|trad\w*|develop\w*|analyst|strateg\w*)?/i],
}
export const excludedFamily = (title, include = []) =>
  Object.entries(families).find(([k, [, r]]) => !include.includes(k) && r.test(title))?.[1][0] || null

export const weights = { role: 40, skills: 35, eligibility: 15, location: 10 }
const degreeFamily = (d = '') => [
  ['Commerce', /commerce|\b[bm]\.?\s?com\b/i], ['Finance', /finance|bms|baf/i], ['Economics', /econom/i], ['Statistics / Maths', /statistic|math|actuar|data science/i],
  ['Engineering', /\b[bm]\.?\s?tech\b|engineer|\bb\.e\b/i], ['BBA / Management', /bba|business admin/i], ['MBA / PGDM', /mba|pgdm/i], ['CA', /chartered|\bca\b/i],
].filter(([, r]) => r.test(d)).map(([n]) => n)

// Everything that depends only on the listing. Cache it; it never changes per user.
export function analyseListing(job) {
  const d = assess(job.body), text = d.text
  // Read afresh so listings collected by an older version get the current rules.
  const elig = readEligibility(job.title + '\n' + (job.body || ''))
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
  const text = `${job.title}\n${job.body || ''}`.toLowerCase()
  const mentions = (w) => w && new RegExp('(?<![a-z0-9])' + w.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9])').test(text)
  // Career areas the user defined themselves, matched on their own keywords.
  const areas = (profile.custom || []).filter((c) => String(c.words || c.name).split(',').filter((w) => w.trim()).some(mentions))
  // Opting into a family also lifts the duty-noise filter for it.
  const optedFamily = (profile.include || []).find((k) => families[k]?.[1].test(job.title))
  const optedIn = !!optedFamily
  const have = profile.have || [], faves = profile.faves || []
  const resume = (profile.cv || []).join(' ')
  const resumeTracks = tracks.map((t, i) => (t[2].test(resume) ? i : -1)).filter((i) => i >= 0)
  const wanted = faves.length ? faves : resumeTracks
  const relevant = !family && (a.trackIds.length > 0 || optedIn || areas.length > 0)

  const parts = [], reasons = [], blockers = [], checks = [], qualifications = []

  const primary = profile.primary || []
  if (relevant && areas.length) {
    parts.push({ key: 'role', ratio: 1, detail: `Mentions your area: ${areas.map((c) => c.name).join(', ')}` })
    reasons.push(`Touches ${areas.map((c) => c.name).join(', ')}`)
  } else if (relevant && a.trackIds.length && (wanted.length || primary.length)) {
    const top = a.trackIds.filter((i) => primary.includes(i)), hit = a.trackIds.filter((i) => wanted.includes(i) || primary.includes(i))
    const ratio = top.length ? 1 : hit.length ? (primary.length ? 0.8 : 1) : 0.25
    parts.push({ key: 'role', ratio, detail: hit.length ? `Duties match ${(top.length ? top : hit).map((i) => tracks[i][0]).join(', ')}${top.length ? ' (primary)' : ''}` : 'Finance duties, outside your chosen desks' })
    if (hit.length) reasons.push(`The described work covers ${hit.slice(0, 3).map((i) => tracks[i][0]).join(', ')}`)
  } else if (relevant && optedIn) {
    parts.push({ key: 'role', ratio: 1, detail: `${families[optedFamily][0]}, a role family you turned on` })
    reasons.push(`You turned on ${families[optedFamily][0].toLowerCase()} roles`)
  }

  // Skills the user added themselves count when the posting names them.
  const own = [...have, ...(profile.learning || [])]
  // Outside finance the duty-text filter does not apply, so read the whole posting.
  const wide = optedIn || areas.length ? detect(`${job.body || ''}\n${(job.skills || []).join(', ')}`) : []
  const named = [...new Set([...a.skills, ...wide, ...own.filter((s) => !builtIn.includes(s) && mentions(s))])]
  const matched = named.filter((s) => have.includes(s)), learning = named.filter((s) => !have.includes(s) && (profile.learning || []).includes(s))
  const missing = named.filter((s) => !matched.includes(s) && !learning.includes(s))
  if (named.length && own.length) {
    parts.push({ key: 'skills', ratio: (matched.length + learning.length / 2) / named.length, detail: `${matched.length} of ${named.length} named skills${learning.length ? `, ${learning.length} more in progress (half credit)` : ''}` })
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
    // Blocks only when MBA is demanded, not when it is one option among several.
    const mbaOnly = /\b(?:mba|pgdm)\b/i.test(job.title) || /\b(?:mba|pgdm)(?: students?| candidates?)? only\b|\bonly (?:for )?(?:mba|pgdm)\b|\b(?:must be|should be|currently) (?:pursuing|enrolled in) (?:an? )?(?:mba|pgdm)\b(?!\s*(?:\/|,|or\b))/i.test(job.body || '')
    if (mbaOnly && profile.degree && e.degrees.every((d) => d === 'MBA / PGDM') && !mine.includes('MBA / PGDM')) blockers.push('Asks for MBA / PGDM students')
    const ok = e.degrees.some((d) => mine.includes(d))
    if (ok) { checksDone.push(1); qualifications.push(`Degree: ${e.degrees.filter((d) => mine.includes(d)).join(', ')}`) }
    else checks.push(`Mentions ${e.degrees.join(', ')} backgrounds`)
  }
  if (e.cgpa) {
    if (profile.cgpa) { const ok = +profile.cgpa >= e.cgpa; checksDone.push(ok ? 1 : 0); (ok ? qualifications : blockers).push(`Minimum CGPA ${e.cgpa}; yours is ${profile.cgpa}`) }
    else checks.push(`Minimum CGPA ${e.cgpa}`)
  }
  if (e.ca) {
    const levels = Object.keys(profile.examStatus || {}).filter((k) => /^CA /.test(k))
    if (levels.some((k) => /Inter|Final/.test(k) && done.includes(k))) qualifications.push('CA level cleared')
    else (levels.length || degreeFamily(profile.degree).includes('CA') ? checks : blockers).push('Asks for a CA candidate (articleship or qualified CA)')
  }
  if (e.postgrad) {
    const hasPg = /\b(?:mba|pgdm|master|m\.?\s?sc|m\.?\s?com|m\.?\s?tech|post[- ]?graduat)/i.test(profile.degree || '')
    if (!hasPg) (profile.degree ? blockers : checks).push('Asks for a postgraduate degree')
  }
  if (e.unconfirmed) checks.push('The listing says undergraduate eligibility is unconfirmed')
  if (e.experience >= 2) blockers.push(`Asks for ${e.experience}+ years of experience`)
  if (e.restricted) checks.push(`Restricted: “${e.restricted}”`)
  if (checksDone.length) parts.push({ key: 'eligibility', ratio: checksDone.reduce((x, y) => x + y, 0) / checksDone.length, detail: `${checksDone.filter(Boolean).length} of ${checksDone.length} stated requirements met` })

  const remote = job.mode === 'Remote' || /remote|work from home|online/i.test(job.location)
  const cities = String(profile.city || '').split(',').map((c) => c.trim()).filter(Boolean)
  if (cities.length && job.location) {
    const local = cities.find((c) => job.location.toLowerCase().includes(c.toLowerCase()))
    parts.push({ key: 'location', ratio: local || remote ? 1 : 0.2, detail: local ? `In ${local}` : remote ? 'Remote' : `Outside ${cities.join(', ')}` })
    if (local || remote) reasons.push(local ? `Located in ${local}` : 'Remote role')
  }

  // A percentage needs evidence of the work plus at least one comparable requirement.
  const enough = parts.some((p) => p.key === 'role') && parts.some((p) => p.key === 'skills' || p.key === 'eligibility')
  const total = parts.reduce((s, p) => s + weights[p.key], 0)
  const score = relevant && enough ? Math.round((parts.reduce((s, p) => s + weights[p.key] * p.ratio, 0) / total) * 100) : null

  const status = blockers.length ? 'Likely ineligible' : checks.length ? 'Check requirements' : checksDone.length ? 'Meets stated requirements' : 'Requirements not stated'
  return { ...a, relevant, excluded: family, score, parts, matched, learning, missing, reasons, blockers, checks, qualifications, status }
}

export function compare(x, y) {
  const b = (m) => (m.blockers.length ? 1 : 0)
  return b(x.m) - b(y.m) || (y.m.score ?? -1) - (x.m.score ?? -1) || String(y.firstSeen || '').localeCompare(String(x.firstSeen || ''))
}

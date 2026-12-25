// Structured facts pulled from listing text. Returns null when the text does not say.
const months = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }
const iso = (y, m, d) => {
  const t = new Date(Date.UTC(y, m, d))
  return t.getUTCMonth() === m && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null
}
const mon = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'

export function deadline(text = '') {
  const cue = /(?:apply (?:by|before|on or before)|last date(?: to apply| of application| for applications?)?|application deadline|deadline(?: to apply| for applications?)?|applications? close[sd]?(?: on| by)?|closing date)\s*(?:is|:|-|–)?\s*/i
  const m = cue.exec(text)
  if (!m) return null
  const s = text.slice(m.index + m[0].length, m.index + m[0].length + 40)
  let d
  if ((d = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) return iso(+d[1], d[2] - 1, +d[3])
  if ((d = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?[ -]+${mon},?[ '-]+(\\d{4})`, 'i').exec(s))) return iso(+d[3], months[d[2].toLowerCase()], +d[1])
  if ((d = new RegExp(`^${mon} +(\\d{1,2})(?:st|nd|rd|th)?,? +(\\d{4})`, 'i').exec(s))) return iso(+d[3], months[d[1].toLowerCase()], +d[2])
  // Indian convention: day/month/year
  if ((d = /^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/.exec(s))) return iso(+d[3], d[2] - 1, +d[1])
  return null
}

export function stipend(text = '') {
  if (/\bunpaid\b|no stipend/i.test(text)) return 'Unpaid'
  const money = '(?:₹|\\brs\\.?|\\binr\\b)\\s*[\\d,]+(?:\\.\\d+)?(?:\\s*(?:k\\b|lakhs?|lpa))?'
  const range = `${money}(?:\\s*(?:-|–|to)\\s*(?:(?:₹|rs\\.?|inr)\\s*)?[\\d,]+(?:\\s*k\\b)?)?(?:\\s*(?:\\/|per|a)\\s*(?:month|annum|week|year)|\\s*p\\.?m\\.?\\b)?`
  for (const m of text.matchAll(new RegExp(range, 'gi'))) {
    const around = text.slice(Math.max(0, m.index - 70), m.index + m[0].length + 40)
    if (/stipend|salary|compensation|remuneration|\bctc\b/i.test(around) || /month|\bp\.?m\b/i.test(m[0])) return m[0].trim()
  }
  return null
}

export function duration(text = '') {
  const n = '(\\d{1,2}(?:\\s*(?:-|–|to)\\s*\\d{1,2})?)'
  const m = new RegExp(`(?:duration|period|tenure)\\s*(?:of (?:the )?internship)?\\s*(?:is|:|-|–)?\\s*${n}\\s*(months?|weeks?)`, 'i').exec(text)
    || new RegExp(`${n}[ -](months?|weeks?)(?:['’]s?)?[ -](?:long )?(?:full[- ]time |paid |summer )?(?:internship|intern|program|apprenticeship|traineeship)`, 'i').exec(text)
    || new RegExp(`internship (?:for|of)\\s*${n}\\s*(months?|weeks?)`, 'i').exec(text)
  return m ? `${m[1].replace(/\s*(?:-|–|to)\s*/, '–')} ${m[2].toLowerCase().replace(/s?$/, m[1] === '1' ? '' : 's')}` : null
}

export function mode(location = '', text = '') {
  const s = location + ' ' + text.slice(0, 2500)
  if (/\bhybrid\b/i.test(s)) return 'Hybrid'
  if (/work from home|\bwfh\b|\bremote\b/i.test(location) || /\b(?:fully |100% )remote\b/i.test(s)) return 'Remote'
  if (/on[- ]?site|work from office|in[- ]office/i.test(s)) return 'On-site'
  return null
}

const degreePatterns = [
  ['Commerce', /\bb\.?\s?com\b|bachelor of commerce|m\.?\s?com\b|commerce (?:graduate|student|background)/i],
  ['Finance', /\b(?:degree|bachelor'?s?|b\.?sc\.?|background) (?:in |of )?finance\b|\bbms\b|\bbaf\b|\bbbi\b/i],
  ['Economics', /(?:degree|bachelor'?s?|master'?s?|b\.?sc\.?|b\.?a\.?|m\.?sc\.?|background|student)s? (?:in |of )?(?:\w+ (?:and|or) )?economics/i],
  ['Statistics / Maths', /(?:degree|bachelor'?s?|master'?s?|b\.?sc\.?|m\.?sc\.?|background) (?:in |of )?(?:\w+,? (?:and|or )?)?(?:statistics|mathematics|actuarial science|data science)/i],
  ['Engineering', /\bb\.?\s?tech\b|\bb\.e\.|engineering (?:degree|graduate|student)|degree in (?:computer science|engineering)/i],
  ['BBA / Management', /\bbba\b|bachelor of business/i],
  ['MBA / PGDM', /\bmba\b|\bpgdm\b/i],
  ['CA', /\bca[- ]?(?:inter|final|articleship|aspirants?|students?|candidates?)\b|chartered accountan/i],
]

export function eligibility(text = '') {
  const degrees = degreePatterns.filter(([, r]) => r.test(text)).map(([n]) => n)
  const years = [...new Set([...text.matchAll(/(?:batch(?: of)?|class of|graduating(?: in)?|passing out(?: in)?|graduation year(?: of)?)\D{0,12}(20[2-3]\d)(?:\s*(?:-|–|\/|,|or|and)\s*(20[2-3]\d))?/gi), ...text.matchAll(/\b(20[2-3]\d)(?:\s*(?:\/|,|or|and|&)\s*(20[2-3]\d))? (?:batch|pass[- ]?outs?|graduates)\b/gi)].flatMap((m) => [m[1], m[2]].filter(Boolean)).map(Number))].sort()
  const cgpa = /(?:minimum |min\.? )?(?:cgpa|gpa)\s*(?:of|:|>=|≥|above)?\s*(\d(?:\.\d{1,2})?)\s*(?:\/\s*10|\+|or above|and above)?/i.exec(text)?.[1]
  const exp = /(?:minimum|at least|min\.?)\s*(\d{1,2})\+?\s*years?(?: of)?[^.\n]{0,30}experience|\b(\d{1,2})\s*\+\s*years?(?: of)?[^.\n]{0,30}experience/i.exec(text)
  const restricted = /\b(?:only (?:for )?(?:persons?|people|candidates?) with disabilit\w*|pwd only|women only|female candidates only|only for women|female only|male candidates only)\b/i.exec(text)?.[0]
  // Phrases that make CA status a condition. "CA, CFA or MBA" style lists do not count.
  const ca = /\bcertified ca\b|\barticle\s?ship\b|\barticled? (?:trainee|assistant|clerk)\b|\bca article\w*|\b(?:pursuing|qualified|must be(?: an?)?) ca\b(?!\s*(?:[,\/&]|or\b))|\bchartered accountants? (?:only|required)\b/i.test(text)
  const postgrad = /\b(?:you have|requires?|required:?|must (?:have|hold))\s+(?:a |an )?(?:post[- ]?graduate|master.?s)\b(?![^.\n]{0,30}(?:preferred|plus))/i.test(text)
  const unconfirmed = /undergraduate eligibility (?:is )?(?:unconfirmed|not (?:stated|confirmed))/i.test(text)
  return { ca, postgrad, unconfirmed, degrees, years, cgpa: cgpa ? +cgpa : null, experience: exp ? +(exp[1] || exp[2]) : null, restricted: restricted || null }
}

export function enrich(job) {
  const t = job.body || ''
  return {
    ...job,
    deadline: job.deadline || deadline(t),
    pay: job.pay || stipend(t) || '',
    duration: job.duration || duration(t),
    mode: job.mode || mode(job.location, t),
    eligibility: eligibility(job.title + '\n' + t),
  }
}

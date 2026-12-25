export const actuarial = ['CS1','CS2','CM1','CM2','CB1','CB2','CB3','CP1','CP2','CP3','SP1','SP2','SP4','SP5','SP6','SP7','SP8','SP9','SA1','SA2','SA3','SA4','SA7']

export const exams = {
  Actuarial: actuarial,
  CFA: ['CFA Level I', 'CFA Level II', 'CFA Level III'],
  FRM: ['FRM Part I', 'FRM Part II'],
  CA: ['CA Foundation', 'CA Intermediate', 'CA Final'],
  ACCA: ['ACCA Applied Knowledge', 'ACCA Applied Skills', 'ACCA Strategic Professional'],
  CMA: ['CMA Foundation (ICMAI)', 'CMA Intermediate (ICMAI)', 'CMA Final (ICMAI)', 'US CMA Part 1', 'US CMA Part 2'],
  'CS (ICSI)': ['CSEET', 'CS Executive', 'CS Professional'],
  CFP: ['CFP'],
  NISM: ['I · Currency derivatives','II-A · Corporate registrars & transfer agents','II-B · Mutual fund registrars & transfer agents','III-A · Intermediary compliance (non-fund)','III-C · Intermediary compliance (fund)','IV · Interest rate derivatives','V-A · Mutual fund distribution','V-B · Mutual fund foundation','V-D · Specialized investment fund distribution','VI · Depository operations','VII · Securities operations & risk','VIII · Equity derivatives','IX · Merchant banking','X-A · Investment adviser 1','X-B · Investment adviser 2','X-C · Adviser renewal','XII · Securities markets foundation','XIII · Common derivatives','XV · Research analyst','XV-B · Research analyst renewal','XVI · Commodity derivatives','XVII · Retirement adviser','XIX-A · AIF distribution I & II','XIX-B · AIF distribution III','XIX-C · AIF management','XIX-D · AIF management I & II','XIX-E · AIF management III','XXI-A · PMS distribution','XXI-B · Portfolio management','XXIII · Social impact assessment','XXIV · AML & CFT','XXV-A · Research services support','XXV-B · Investment advice support'].map((x) => 'NISM ' + x),
  'NISM · IFSCA courses': ['IFSCA 01 · AML & counter-terrorist financing','IFSCA 02A · GIFT IFSC cyber resilience, basic','IFSCA 02B · GIFT IFSC cyber resilience, advanced'],
  'NISM · discontinued': ['III-B · Issuer compliance','V-C · Mutual fund distribution 2','XI · Equity sales','XIV · Stock broker internal audit','XVIII · Financial education','XX · Securities taxation','XXII · Fixed income'].map((x) => 'NISM ' + x + ' (legacy)'),
}
export const catalogue = Object.values(exams).flat()
export const statuses = { passed: 'Passed', exempted: 'Exempted', registered: 'Registered', preparing: 'Preparing' }

const roman = (s) => [...s].reduce((a, c, i, all) => {
  const n = { I: 1, V: 5, X: 10 }
  return a + (n[c] < n[all[i + 1]] ? -n[c] : n[c])
}, 0)
export function examNames(k) {
  const name = k.split(' · ')[0]
  return [...new Set([name, name.replace(/\b([IVX]+)\b/g, (_, r) => roman(r))])]
}
export function testCert(s, k) {
  if (!catalogue.includes(k)) return k.length >= 3 && s.toLowerCase().includes(k.toLowerCase())
  const t = s.toUpperCase().replace(/NISM[\s-]*(?:SERIES[\s-]*)?/g, 'NISM ').replace(/[-:]/g, ' ').replace(/\s+/g, ' ')
  return examNames(k).some((z) => new RegExp('\\b' + z.toUpperCase().replace(/[()]/g, '\\$&').replace(/[- ]/g, '\\s*') + '\\b' + (/^NISM/.test(k) && !k.split(' · ')[0].includes('-') ? '(?!\\s+[ABCDE]\\b)' : '')).test(t))
}

// Only passed or exempted count. Preparing and registered never do.
export const cleared = (profile) => Object.entries(profile.examStatus || {}).filter(([, s]) => s === 'passed' || s === 'exempted').map(([k]) => k)
export function paperCount(profile) {
  return cleared(profile).filter((k) => actuarial.includes(k)).length + (profile.otherCount || 0)
}

const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }
export function actuarialRequirement(text = '') {
  const x = String(text).toLowerCase().replace(/\b(one|two|three|four|five|six)\b/g, (v) => words[v])
  if (/no (?:prior )?(?:actuarial )?(?:papers?|exams?)(?: (?:are|is))? (?:required|needed|necessary|mandatory)|(?:papers?|exams?) (?:are |is )?not (?:required|mandatory|necessary)/.test(x))
    return { type: 'none', count: 0, codes: [], mandatory: false, excerpt: 'No papers required' }
  const sentences = x.split(/(?<=[.;!?])\s+|\n/).filter(Boolean)
  const codeRe = /\b(c[sm]\s?[12]|cb\s?[123]|cp\s?[123]|s[pa]\s?[1-9])\b/g
  const countRe = /\b(\d{1,2})(?:\s*[-–]\s*\d+)?\s*\+?\s*(?:(?:iai|ifoa|core|actuarial|professional|insurance|exam)\s+){0,3}(?:papers?|subjects?|exams?|examinations?)\b/
  const hits = sentences.filter((s) => (s.match(codeRe) || countRe.test(s)) && !/question papers?|research papers?/.test(s))
  if (!hits.length) return null
  const preferred = /preferred|desirable|advantage|optional|a plus|nice to have|good to have|beneficial/
  const required = hits.filter((s) => !preferred.test(s))
  const use = required.length ? required : hits
  const joined = use.join(' ')
  const codes = [...new Set([...joined.matchAll(codeRe)].map((m) => m[1].replace(/\s/g, '').toUpperCase()))]
  const count = +(countRe.exec(joined)?.[1] || 0)
  const anyOf = /\bor\b|any of|either/.test(joined)
  return { type: codes.length ? 'specific' : 'count', codes, count, anyOf, mandatory: required.length > 0, excerpt: use[0].trim().slice(0, 220) }
}

export function actuarialFit(req, profile) {
  if (!req) return null
  if (req.type === 'none') return { met: true, label: 'No papers required' }
  const have = cleared(profile), n = paperCount(profile)
  const codesOk = !req.codes.length || (req.anyOf ? req.codes.some((c) => have.includes(c)) : req.codes.every((c) => have.includes(c)))
  const countOk = n >= req.count
  const met = req.anyOf && req.codes.length && req.count ? req.codes.some((c) => have.includes(c)) || countOk : codesOk && countOk
  const need = [req.codes.join(req.anyOf ? ' or ' : ' + '), req.count ? `${req.count}+ paper${req.count > 1 ? 's' : ''}` : ''].filter(Boolean).join(req.anyOf ? ' or ' : ', ')
  const preparing = req.codes.filter((c) => ['preparing', 'registered'].includes(profile.examStatus?.[c]))
  return { met, label: `${need} ${req.mandatory ? 'required' : 'preferred'}`, note: !met && preparing.length ? `${preparing.join(', ')} is in progress, which does not count as cleared` : '' }
}

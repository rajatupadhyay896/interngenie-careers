import test from 'node:test'
import assert from 'node:assert/strict'
import { assess, detect } from '../public/js/lib/tracks.js'
import { exams, testCert, actuarialRequirement, actuarialFit, paperCount } from '../public/js/lib/exams.js'
import { contacts } from '../public/js/lib/contacts.js'
import { splitSections, parseResume, tailor } from '../public/js/lib/resume.js'
import { match } from '../public/js/lib/match.js'
import { merge, canonicalUrl } from '../public/js/lib/dedupe.js'
import { deadline, stipend, duration, eligibility } from '../public/js/lib/extract.js'
import { indiaEligible } from '../public/js/lib/text.js'
import { reconcile, idFor } from '../collector/run.mjs'
import { parseAlert } from '../collector/mail.mjs'
import { mapUnstop } from '../collector/sources.mjs'
import { verify } from '../netlify/functions/ai.mjs'
import { merge3 } from '../public/js/lib/sync.js'

const profile = (extra = {}) => ({ have: [], faves: [], include: [], cv: [], examStatus: {}, otherCount: 0, saved: [], ...extra })
const job = (body, title = 'Intern', extra = {}) => ({ title, body, company: 'Example', location: 'Navi Mumbai, India', url: 'https://x.example/1', ...extra })

test('duty evidence, not the title or employer industry, decides relevance', () => {
  for (const d of ['We are a leading fintech company. Recruit candidates for investment banking.', 'Source candidates and screen resumes for finance roles.', 'Requirements: SQL, Python and Excel.', 'Our company provides credit risk modelling to banks.', 'Salary advance and loan policies for any financial help.', ''])
    assert.equal(assess(d).ids.length, 0, d)
  assert.ok(assess('Work on M&A transactions and prepare comparable company valuations.').ids.includes(0))
  assert.ok(assess('Prepare financial statements and conduct variance analysis.').ids.includes(8))
  assert.ok(assess('Responsibilities:\nBuild SQL dashboards and perform data analysis.\nRequirements:\nSQL and Python').ids.includes(6))
})

test('generic intern with banking duties matches; talent acquisition at a fintech does not', () => {
  const p = profile({ faves: [0], have: ['Excel', 'Financial modelling'] })
  const ib = match(job('Build financial models for M&A transactions. Excel required.'), p)
  assert.ok(ib.relevant && ib.score > 60, JSON.stringify(ib.parts))
  const hr = match(job('Source candidates for our fintech investment banking clients.', 'Talent Acquisition Intern'), p)
  assert.ok(!hr.relevant && hr.score === null)
  assert.equal(hr.excluded, 'HR & recruitment')
})

test('quant research and software are excluded unless opted into', () => {
  const j = job('Research trading signals for equity markets.', 'Quantitative Research Intern')
  assert.equal(match(j, profile()).excluded, 'Quantitative research')
  assert.equal(match(j, profile({ include: ['quant'] })).excluded, null)
})

test('no percentage without something to compare', () => {
  assert.equal(match(job('Work on M&A transactions.'), profile()).score, null)
})

test('preparing never counts as cleared', () => {
  const req = actuarialRequirement('CS1 cleared is mandatory.')
  assert.ok(req.mandatory)
  const studying = profile({ examStatus: { CS1: 'preparing' } })
  assert.equal(actuarialFit(req, studying).met, false)
  assert.equal(paperCount(studying), 0)
  assert.equal(actuarialFit(req, profile({ examStatus: { CS1: 'passed' } })).met, true)
})

test('actuarial requirement kinds are told apart', () => {
  assert.equal(actuarialRequirement('No actuarial papers required.').type, 'none')
  assert.equal(actuarialRequirement('Minimum one actuarial paper.').count, 1)
  assert.equal(actuarialRequirement('Cleared at least three actuarial exams.').count, 3)
  assert.deepEqual(actuarialRequirement('CS1 and CM1 are preferred.').codes, ['CS1', 'CM1'])
  assert.equal(actuarialRequirement('CS1 and CM1 are preferred.').mandatory, false)
})

test('certificate names', () => {
  assert.ok(testCert('NISM Series XV required', exams.NISM.find((k) => k.startsWith('NISM XV ·'))))
  assert.ok(testCert('NISM 8 required', exams.NISM.find((k) => k.startsWith('NISM VIII ·'))))
  assert.ok(!testCert('NISM VIII', exams.NISM[0]))
  assert.ok(testCert('CFA Level 1', 'CFA Level I'))
  assert.ok(!testCert('CFA Level II', 'CFA Level I'))
})

test('contacts only when published for applications', () => {
  assert.equal(contacts({ body: 'Apply at jobs@sample.example. WhatsApp +91 98765 43210' }).length, 2)
  assert.equal(contacts({ body: 'For disability accommodation email jobs@example.com' }).length, 0)
})

test('resume parsing proposes, never assumes a pass', () => {
  const text = 'Test Name\ntest@mail.example | 98765 43210\nEducation\nB.Sc. Finance, 2028. CGPA: 8.4\nSkills\nSQL R Excel\nCertifications\nPursuing CFA Level I\nPassed CS1'
  assert.ok(splitSections(text)[5].includes('SQL'))
  const r = parseResume(text)
  assert.equal(r.gradYear, '2028')
  assert.equal(r.cgpa, '8.4')
  assert.equal(r.exams['CFA Level I'], 'preparing')
  assert.equal(r.exams.CS1, 'passed')
  assert.ok(detect(text).includes('SQL'))
})

test('tailoring only reorders the lines already there', () => {
  const cv = ['A', 'B', '', '', 'Built a cooking blog\nBuilt a DCF valuation model in Excel', 'Cooking, Excel', '']
  const out = tailor(cv, 'DCF valuation in Excel')
  assert.deepEqual(out[4].split('\n').sort(), cv[4].split('\n').sort())
  assert.match(out[4], /^Built a DCF/)
})

test('extraction returns null when the text does not say', () => {
  assert.equal(deadline('Apply by 15 January 2027'), '2027-01-15')
  assert.equal(deadline('Great role'), null)
  assert.equal(stipend('Stipend: ₹15,000 per month'), '₹15,000 per month')
  assert.equal(stipend('We manage ₹500 crore of assets'), null)
  assert.equal(duration('This is a 6 month internship'), '6 months')
  assert.deepEqual(eligibility('Open to 2027/2028 batch B.Com students').years, [2027, 2028])
})

test('India eligibility', () => {
  assert.ok(indiaEligible('Mumbai'))
  assert.ok(indiaEligible('Remote', 'Candidates based in India may apply'))
  assert.ok(!indiaEligible('Remote - US'))
  assert.ok(!indiaEligible('London'))
})

test('cross-platform copies merge and keep every link', () => {
  const out = merge([
    { title: 'Finance Intern', company: 'Acme Pvt Ltd', location: 'Mumbai', url: 'https://a.example/1?utm_source=x', source: 'A', body: 'short' },
    { title: 'Finance Internship', company: 'Acme', location: 'Mumbai, India', url: 'https://b.example/2', source: 'B', body: 'a longer description' },
  ])
  assert.equal(out.length, 1)
  assert.equal(out[0].sources.length, 2)
  assert.equal(canonicalUrl('https://a.example/1?utm_source=x#top'), 'https://a.example/1')
})

const unit = (jobs, error) => ({ units: [error ? { unit: 'x:acme', error } : { unit: 'x:acme', jobs }], jobs: error ? [] : jobs })
const listing = { unit: 'x:acme', title: 'Finance Intern', company: 'Acme', location: 'Mumbai', url: 'https://a.example/1', body: '' }

test('listings expire only after two successful runs without them', () => {
  const t = new Date('2026-12-01T00:00:00Z')
  let state = reconcile({}, { x: unit([listing]) }, t)
  assert.equal(state.records.length, 1)
  state = reconcile(state, { x: unit([], 'HTTP 500') }, t)
  state = reconcile(state, { x: unit([], 'HTTP 500') }, t)
  assert.equal(state.records.length, 1, 'failed runs never expire a listing')
  state = reconcile(state, { x: unit([]) }, t)
  assert.equal(state.records.length, 1)
  state = reconcile(state, { x: unit([]) }, t)
  assert.equal(state.records.length, 0)
  assert.equal(idFor('https://a.example/1'), idFor('https://a.example/1#x'))
})

test('past deadlines are dropped', () => {
  const out = reconcile({}, { x: unit([{ ...listing, deadline: '2026-01-01' }]) }, new Date('2026-12-01T00:00:00Z'))
  assert.equal(out.records.length, 0)
})

test('job-alert links are rebuilt without tracking tokens', () => {
  const [j] = parseAlert({ from: 'jobs-noreply@linkedin.com', html: '<a href="https://www.linkedin.com/comm/jobs/view/123?trackingId=SECRET"><div>Finance Intern</div><div>Acme · Mumbai</div></a><a href="https://evil.example/jobs/view/9">Intern</a>' })
  assert.equal(j.url, 'https://www.linkedin.com/jobs/view/123')
  assert.equal(j.company, 'Acme')
  assert.equal(parseAlert({ from: 'x@evil.example', html: '' }).length, 0)
})

test('Unstop mapping', () => {
  const j = mapUnstop({ title: 'Research', organisation: { name: 'Acme' }, public_url: 'internships/x', jobDetail: { locations: ['Pune'], min_salary: 10000, max_salary: 15000, pay_in: 'monthly' } })
  assert.equal(j.pay, '₹10,000–15,000/month')
  assert.match(j.title, /Intern/)
})

test('AI quotes that are not in the source are discarded', () => {
  const out = verify('match', { requirements: [
    { requirement: 'Excel', met: 'yes', mandatory: true, excerpt: 'advanced Excel needed', resumeEvidence: 'built Excel models' },
    { requirement: 'Invented', met: 'yes', mandatory: true, excerpt: 'not in the job at all', resumeEvidence: '' },
    { requirement: 'SQL', met: 'yes', mandatory: true, excerpt: 'SQL is required', resumeEvidence: 'ten years of SQL' },
  ] }, 'I built Excel models for class.', 'We need advanced Excel needed here. SQL is required.')
  assert.equal(out.requirements.length, 2)
  assert.equal(out.requirements[1].met, 'no')
  assert.equal(out.score, 50)
})

test('two students see different results from the same listings', async () => {
  const { match } = await import('../public/js/lib/match.js')
  const jobs = {
    risk: { title: 'Risk Intern', company: 'A', location: 'Pune', body: 'Build credit risk models, monitor portfolio risk exposure and validate PD models using Python and SQL.' },
    mkt: { title: 'Marketing Intern', company: 'B', location: 'Delhi', body: 'Plan social media campaigns and write content. Good communication needed.' },
    ux: { title: 'Design Intern', company: 'C', location: 'Remote', body: 'Create wireframes and run usability testing in Figma.' },
  }
  const blank = { have: [], learning: [], faves: [], primary: [], include: [], custom: [], cv: [], examStatus: {} }
  const finance = { ...blank, faves: [1], have: ['Python', 'SQL'] }
  const marketer = { ...blank, include: ['marketing'], have: ['Communication'] }
  const designer = { ...blank, custom: [{ name: 'UX design', words: 'wireframe, usability, wireframes' }], have: ['Figma'] }
  assert.ok(match(jobs.risk, finance).score > 0)
  assert.equal(match(jobs.mkt, finance).relevant, false)
  assert.ok(match(jobs.mkt, marketer).score > 0, 'an opted-in family can be scored')
  assert.ok(match(jobs.ux, designer).score > 0, 'a user-defined area and skill can be scored')
  assert.equal(match(jobs.ux, finance).relevant, false)
})

test('a computer science degree is not read as commerce', async () => {
  const { match } = await import('../public/js/lib/match.js')
  const job = { title: 'Analyst Intern', company: 'A', location: 'Pune', body: 'Open to commerce students. Perform financial analysis and prepare valuation models.' }
  const ok = (degree) => match(job, { degree, cv: [], examStatus: {} }).qualifications.some((q) => q.includes('Commerce'))
  assert.equal(ok('B.Tech Computer Science'), false)
  assert.equal(ok('B.Com (Hons.)'), true)
  assert.equal(ok('Bachelor of Commerce'), true)
})

test('engineering and design titles stay hidden unless a student opts in', async () => {
  const { excludedFamily } = await import('../public/js/lib/match.js')
  for (const t of ['Engineer - Trainee, Structures', 'DRAM Security Internship', 'Research and Development Internship', 'IT Internship', 'Graphic Design Intern', 'Ui/ux Designer – Internship', 'Web based Application Development Internship']) assert.ok(excludedFamily(t), t)
  for (const t of ['Data Engineer Internship', 'Machine Learning Engineer Internship', 'Summer Intern - Digital Risk Intern', 'Securities Analyst Intern', 'Business Analyst Internship']) assert.equal(excludedFamily(t), null, t)
  assert.equal(excludedFamily('DRAM Security Internship', ['engineering']), null)
})

test('CA and postgraduate conditions block students who lack them', async () => {
  const { match } = await import('../public/js/lib/match.js')
  const job = (title, body) => ({ title, company: 'A', location: 'Mumbai', body })
  const bsc = { degree: 'B.Sc. Finance', cv: [], examStatus: {} }
  const work = 'Perform financial analysis and maintain accounting records. '
  const blocked = (j, p = bsc) => match(j, p).blockers.length > 0
  assert.ok(blocked(job('CA Article Trainee Internship', work)))
  assert.ok(blocked(job('Finance Intern', work + 'Requirements: Certified CA requirement indicated.')))
  assert.ok(blocked(job('Accounting Intern', work + 'You have a postgraduate degree in Finance.')))
  assert.ok(!blocked(job('Finance Intern', work + 'Candidates pursuing CA, CFA or MBA may apply.')))
  assert.ok(!blocked(job('CA Article Trainee Internship', work), { ...bsc, examStatus: { 'CA Intermediate': 'passed' } }))
  assert.ok(!blocked(job('Accounting Intern', work + 'You have a postgraduate degree.'), { ...bsc, degree: 'MBA Finance' }))
})

test('merging keeps what each side changed', () => {
  const base = { name: 'A', city: 'Pune', saved: [{ url: 'u1', title: 'One' }, { url: 'u2', title: 'Two' }] }
  const here = { name: 'A B', city: 'Pune', saved: [{ url: 'u3', title: 'Three' }, { url: 'u1', title: 'One', notes: 'called' }] }
  const there = { name: 'A', city: 'Mumbai', saved: [{ url: 'u4', title: 'Four' }, { url: 'u1', title: 'One' }, { url: 'u2', title: 'Two' }] }
  const out = merge3(base, here, there)
  assert.equal(out.name, 'A B')
  assert.equal(out.city, 'Mumbai')
  // Removed here (u2) stays removed, added on either side stays, edits here win.
  assert.deepEqual(out.saved.map((s) => s.url), ['u3', 'u4', 'u1'])
  assert.equal(out.saved[2].notes, 'called')
})

test('merging never drops a resume the other side does not have', () => {
  const base = { cv: [] }
  assert.deepEqual(merge3(base, { cv: ['Asha', '', 'B.Com'] }, { cv: [], name: 'Asha' }), { cv: ['Asha', '', 'B.Com'], name: 'Asha' })
  assert.deepEqual(merge3(base, { cv: [] }, { cv: ['Asha'] }).cv, ['Asha'])
})

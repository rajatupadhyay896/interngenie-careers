// One-off check of public job feeds: robots.txt first, then one slow, honestly identified request.
const UA = 'InternGenie/2.0 (+https://github.com/rajatupadhyay896/interngenie-careers)'
const nap = (ms = 1500) => new Promise((r) => setTimeout(r, ms))
const seen = new Map()
const get = (url, init = {}) => fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...init.headers }, signal: AbortSignal.timeout(20000) })

async function allowed(url) {
  const u = new URL(url)
  if (!seen.has(u.host)) {
    let status = 0, text = ''
    try { const r = await get(`https://${u.host}/robots.txt`, { headers: { Accept: 'text/plain' } }); status = r.status; text = await r.text() } catch (e) { status = 599; text = e.message }
    const rules = []; let on = false, group = false
    for (const line of status === 200 ? text.split('\n') : []) {
      const m = line.replace(/#.*/, '').match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i)
      if (!m) continue
      if (/agent/i.test(m[1])) { on = group ? on || m[2] === '*' : m[2] === '*'; group = true; continue }
      group = false
      if (on && m[2]) rules.push([m[1].toLowerCase() === 'allow', m[2]])
    }
    console.log('  robots', u.host, status, JSON.stringify(rules.slice(0, 14)))
    seen.set(u.host, { status, rules })
  }
  const { status, rules } = seen.get(u.host)
  if (status >= 500) return false
  const path = u.pathname + u.search
  let best = null
  for (const [ok, p] of rules) {
    const re = new RegExp('^' + p.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$$/, '$'))
    if (re.test(path) && (!best || p.length > best[1].length || (p.length === best[1].length && ok))) best = [ok, p]
  }
  return !best || best[0]
}

async function probe(name, url, show) {
  console.log('## ' + name)
  try {
    if (!(await allowed(url))) return console.log('  disallowed by robots.txt, not requested')
    await nap()
    const r = await get(url)
    const text = await r.text()
    console.log('  status', r.status, r.headers.get('cf-mitigated') || '', (r.headers.get('content-type') || '').slice(0, 30))
    if (r.ok) await show(JSON.parse(text))
    else console.log('  ', text.replace(/\s+/g, ' ').slice(0, 140))
  } catch (e) { console.log('  failed:', e.message.slice(0, 120)) }
  await nap()
}

const oracle = (host, site) => probe(`oracle ${host} ${site}`,
  `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=${site},facetsList=LOCATIONS,limit=25,offset=0,keyword=intern,sortBy=POSTING_DATES_DESC`,
  async (d) => {
    const i = d.items?.[0] || {}
    const list = i.requisitionList || []
    console.log('  total', i.TotalJobsCount, 'page', list.length)
    console.log('  india facet', JSON.stringify((i.locationsFacet || []).filter((f) => /india/i.test(f.Name)).slice(0, 3)))
    console.log('  keys', Object.keys(list[0] || {}).join(','))
    for (const j of list.slice(0, 4)) console.log('  -', j.Id, j.Title, '|', j.PrimaryLocation, j.PrimaryLocationCountry, j.PostedDate)
    const india = (i.locationsFacet || []).find((f) => f.Name === 'India')
    if (!india) return
    await probe('  india only', `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=${site},limit=25,offset=0,keyword=intern,locationId=${india.Id},sortBy=POSTING_DATES_DESC`, async (e) => {
      const x = e.items?.[0] || {}
      console.log('  india total', x.TotalJobsCount)
      for (const j of (x.requisitionList || []).slice(0, 8)) console.log('  -', j.Id, j.Title, '|', j.PrimaryLocation)
      const first = x.requisitionList?.[0]
      if (first) await probe('  detail', `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22${first.Id}%22,siteNumber=${site}`, async (z) => {
        const q = z.items?.[0] || {}
        console.log('  detail keys', Object.keys(q).filter((k) => q[k]).join(','))
        console.log('  desc chars', (q.ExternalDescriptionStr || '').length, (q.ExternalQualificationsStr || '').length, 'end', q.ExternalPostedEndDate)
      })
    })
  })

const eightfold = (host, domain) => probe(`eightfold ${host}`, `https://${host}/api/apply/v2/jobs?domain=${domain}&start=0&num=20&query=intern&location=India`, (d) => {
  console.log('  count', d.count, 'keys', Object.keys(d.positions?.[0] || {}).join(','))
  for (const j of (d.positions || []).slice(0, 5)) console.log('  -', j.name, '|', j.location)
})

await oracle('jpmc.fa.oraclecloud.com', 'CX_1001')
await oracle('eeho.fa.us2.oraclecloud.com', 'CX_45001')
await oracle('eofe.fa.us2.oraclecloud.com', 'CX_1')
await probe('amazon', 'https://www.amazon.jobs/en/search.json?base_query=intern&country=IND&result_limit=100&offset=0', (d) => {
  console.log('  hits', d.hits, 'page', d.jobs.length, 'keys', Object.keys(d.jobs[0] || {}).join(','))
  for (const j of d.jobs.slice(0, 8)) console.log('  -', j.title, '|', j.normalized_location, '|', j.company_name, '|', j.posted_date)
})
await eightfold('aexp.eightfold.ai', 'aexp.com')
await eightfold('portal.careers.hsbc.com', 'hsbc.com')
await eightfold('morganstanley.eightfold.ai', 'morganstanley.com')

// Public job-board APIs: which further India-relevant employers have one?
const count = (name, url, list, title, place) => probe(name, url, (d) => {
  const all = list(d) || []
  const early = all.filter((j) => /\b(intern|internship|trainee|apprentice|graduate|analyst program)\b/i.test(title(j)))
  console.log('  jobs', all.length, 'early', early.length, 'india', all.filter((j) => /india|mumbai|bengaluru|bangalore|gurgaon|gurugram|pune|hyderabad|delhi|noida|chennai/i.test(place(j))).length)
})
for (const k of ['phonepe', 'razorpaysoftwareprivatelimited', 'postman', 'inmobi', 'slice', 'alphagrep', 'gravitonresearchcapital', 'trexquant', 'quantboxresearch', 'nkenergy'])
  await count('greenhouse ' + k, `https://boards-api.greenhouse.io/v1/boards/${k}/jobs`, (d) => d.jobs, (j) => j.title, (j) => j.location?.name || '')
for (const k of ['upstox', 'jupiter', 'niyo', 'smallcase', 'quadeye', 'dreamsports', 'hevodata', 'cars24'])
  await count('lever ' + k, `https://api.lever.co/v0/postings/${k}?mode=json`, (d) => d, (j) => j.text, (j) => j.categories?.location || '')
await probe('aicte', 'https://internship.aicte-india.org/recentlyposted.php', () => {})

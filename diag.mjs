// One slow, honestly identified request per Workday cluster, to see why the boards refuse.
const UA = 'InternGenie/2.0 (+https://github.com/rajatupadhyay896/interngenie-careers)'
const boards = [['blackrock.wd1.myworkdayjobs.com', 'blackrock', 'BlackRock_Professional'], ['db.wd3.myworkdayjobs.com', 'db', 'DBWebsite'], ['citi.wd5.myworkdayjobs.com', 'citi', '2'], ['united.wd108.myworkdayjobs.com', 'united', 'India_External']]
for (const [host, tenant, site] of boards) {
  const r = await fetch(`https://${host}/wday/cxs/${tenant}/${site}/jobs`, { method: 'POST', headers: { 'User-Agent': UA, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: 'intern India' }), signal: AbortSignal.timeout(20000) })
  const head = Object.fromEntries([...r.headers].filter(([k]) => !/cookie/i.test(k)))
  console.log(host, r.status, JSON.stringify(head), (await r.text()).replace(/\s+/g, ' ').slice(0, 160))
  await new Promise((s) => setTimeout(s, 25000))
}

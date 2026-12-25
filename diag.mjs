// Which further India-relevant employers publish an open job-board API? One request each, spaced out.
const UA = 'InternGenie/2.0 (+https://github.com/rajatupadhyay896/interngenie-careers)'
const have = new Set()
const india = /india|mumbai|bengaluru|bangalore|gurgaon|gurugram|pune|hyderabad|delhi|noida|chennai|kolkata|ahmedabad/i
const early = /\b(intern|internship|trainee|apprentice|graduate|off.?cycle|summer analyst)\b/i
const kinds = {
  greenhouse: [(k) => `https://boards-api.greenhouse.io/v1/boards/${k}/jobs`, (d) => d.jobs.map((j) => [j.title, j.location?.name])],
  lever: [(k) => `https://api.lever.co/v0/postings/${k}?mode=json`, (d) => d.map((j) => [j.text, [j.categories?.location, ...(j.categories?.allLocations || []), j.country === 'IN' ? 'India' : ''].join(' ')])],
  ashby: [(k) => `https://api.ashbyhq.com/posting-api/job-board/${k}`, (d) => d.jobs.map((j) => [j.title, `${j.location} ${j.address?.postalAddress?.addressCountry || ''}`])],
}
const candidates = {
  greenhouse: 'quberesearchandtechnology qube schonfeld bamfunds flowtraders mavensecurities trexquantinvestment alphagrepsecurities browserstack thoughtspot acko navi juspay observeai lambdatest chargebee icertis urbancompany indmoney angelone dezerv moneyview kreditbee pinelabs perfios epifi yubi cloudsek hackerrank mindtickle sprinklr confluent gitlab okta twilio',
  lever: 'porter zeta epifi jarapp stablemoney pinelabs credavenue khatabook zepto upgrad unacademy sharechat nykaa mpl games24x7 highlevel tworoads quantiphi sarvam saviynt',
  ashby: 'sarvam composio atomicwork spotdraft signzy krutrim emergent smallest rippling deel remote',
}
for (const [kind, list] of Object.entries(candidates)) {
  const [url, rows] = kinds[kind]
  for (const k of list.split(' ')) {
    try {
      const r = await fetch(url(k), { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) })
      if (r.ok) {
        const all = rows(await r.json())
        const here = all.filter(([, p]) => india.test(p || ''))
        if (all.length) console.log('OK', kind, k, 'jobs', all.length, 'india', here.length, 'early-india', here.filter(([t]) => early.test(t)).length, '|', here.filter(([t]) => early.test(t)).slice(0, 3).map(([t]) => t).join('; '))
      } else if (r.status !== 404) console.log('??', kind, k, r.status)
    } catch (e) { console.log('!!', kind, k, e.message.slice(0, 60)) }
    await new Promise((s) => setTimeout(s, 1000))
  }
}
console.log('done')

import { clean, early, indiaEligible } from '../public/js/lib/text.js'

const UA = 'InternGenie/2.0 (+https://github.com/rajatupadhyay896/interngenie-careers)'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function getJson(url, init = {}, tries = 2) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...init.headers }, signal: AbortSignal.timeout(20000) })
      if (r.ok) return await r.json()
      const e = new Error(`HTTP ${r.status}`); e.status = r.status; throw e
    } catch (e) {
      if (i >= tries || (e.status && e.status < 500 && e.status !== 429)) throw e
      await sleep(1500 * i)
    }
  }
}

async function pool(items, size, fn) {
  const out = []; let i = 0
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const n = i++; out[n] = await fn(items[n]) }
  }))
  return out
}

// Runs one adapter per board. A failing board never hides the others, and is reported.
async function boards(list, label, fn) {
  const results = await pool(list, 6, async (b) => {
    const unit = `${label}:${typeof b === 'string' ? b : b.company}`
    try { return { unit, jobs: (await fn(b)).map((j) => ({ ...j, unit })) } } catch (e) { return { unit, error: e.message } }
  })
  return { units: results, jobs: results.flatMap((r) => r.jobs || []) }
}

const title = (k) => k.replace(/(^|[-_])(\w)/g, (_, a, b) => (a ? ' ' : '') + b.toUpperCase())

export const greenhouse = (cfg) => boards(cfg.greenhouse, 'greenhouse', async (k) => {
  const { jobs } = await getJson(`https://boards-api.greenhouse.io/v1/boards/${k}/jobs?content=true`)
  return jobs.filter((j) => early.test(j.title)).map((j) => ({
    source: 'Greenhouse', company: j.company_name || title(k), title: j.title, url: j.absolute_url,
    location: [j.location?.name, ...(j.offices || []).map((o) => o.location)].filter(Boolean).join('; '),
    body: clean(j.content), posted: j.first_published || j.updated_at || null,
  }))
})

export const lever = (cfg) => boards(cfg.lever, 'lever', async (k) => {
  const v = await getJson(`https://api.lever.co/v0/postings/${k}?mode=json`)
  return v.filter((j) => early.test(j.text)).map((j) => ({
    source: 'Lever', company: title(k), title: j.text, url: j.hostedUrl,
    location: [...(j.categories?.allLocations || [j.categories?.location]), j.country === 'IN' ? 'India' : ''].filter(Boolean).join('; '),
    body: clean([j.descriptionPlain, ...(j.lists || []).map((x) => x.text + '\n' + x.content), j.additionalPlain].join('\n')),
    posted: j.createdAt ? new Date(j.createdAt).toISOString() : null,
  }))
})

export const ashby = (cfg) => boards(cfg.ashby, 'ashby', async (k) => {
  const v = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${k}`)
  return v.jobs.filter((j) => j.isListed !== false && early.test(j.title)).map((j) => ({
    source: 'Ashby', company: title(k), title: j.title, url: j.jobUrl,
    location: [j.location, j.address?.postalAddress?.addressCountry, ...(j.secondaryLocations || []).map((l) => l.location), j.isRemote ? 'Remote' : ''].filter(Boolean).join('; '),
    body: clean(j.descriptionHtml || j.descriptionPlain), posted: j.publishedAt || null,
  }))
})

export const smartrecruiters = (cfg) => boards(cfg.smartrecruiters, 'smartrecruiters', async (k) => {
  const base = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(k)}/postings`
  const found = []
  for (const q of ['intern', 'trainee']) {
    for (let offset = 0; offset < 300; offset += 100) {
      const v = await getJson(`${base}?country=in&limit=100&offset=${offset}&q=${q}`)
      found.push(...v.content)
      if (offset + 100 >= v.totalFound) break
    }
  }
  const list = [...new Map(found.map((j) => [j.id, j])).values()].filter((j) => early.test(j.name))
  return pool(list, 4, async (j) => {
    const d = await getJson(`${base}/${j.id}`).catch(() => null)
    const s = d?.jobAd?.sections || {}
    return {
      source: 'SmartRecruiters', company: j.company?.name || k, title: j.name,
      url: d?.postingUrl || `https://jobs.smartrecruiters.com/${k}/${j.id}`,
      location: [j.location?.city, j.location?.country?.toLowerCase() === 'in' ? 'India' : j.location?.country, j.location?.remote ? 'Remote' : ''].filter(Boolean).join(', '),
      body: clean(['Responsibilities', s.jobDescription?.text, 'Qualifications', s.qualifications?.text, 'Additional information', s.additionalInformation?.text].join('\n')),
      posted: j.releasedDate || null,
    }
  })
})

export const workday = (cfg) => boards(cfg.workday, 'workday', async ({ company, host, tenant, site }) => {
  const api = `https://${host}/wday/cxs/${tenant}/${site}`
  const found = []
  for (let offset = 0; offset < 200; offset += 20) {
    const v = await getJson(`${api}/jobs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText: 'intern India' }) })
    found.push(...v.jobPostings)
    // Workday only reports the total on the first page.
    if (v.jobPostings.length < 20) break
    await sleep(300)
  }
  return pool(found.filter((j) => j.externalPath && early.test(j.title)), 3, async (j) => {
    const { jobPostingInfo: d } = await getJson(api + j.externalPath)
    return {
      source: 'Workday', company, title: d.title, url: d.externalUrl || `https://${host}/${site}${j.externalPath}`,
      location: [d.location, ...(d.additionalLocations || []), d.country?.descriptor, d.remoteType].filter(Boolean).join('; '),
      body: clean(d.jobDescription), posted: d.startDate || null, deadline: d.endDate?.slice(0, 10) || null,
    }
  })
})

// Oracle Recruiting career sites (public candidate-experience API).
export const oracle = (cfg) => boards(cfg.oracle, 'oracle', async ({ company, host, site }) => {
  const api = `https://${host}/hcmRestApi/resources/latest`
  const found = []
  for (let offset = 0; offset < 200; offset += 25) {
    const v = await getJson(`${api}/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=${site},keyword=%22intern%22,limit=25,offset=${offset},sortBy=POSTING_DATES_DESC`)
    const list = v.items?.[0]?.requisitionList || []
    found.push(...list)
    if (list.length < 25) break
    await sleep(300)
  }
  const places = (j) => [j.PrimaryLocation, ...(j.secondaryLocations || []).map((l) => l.Name)].filter(Boolean).join('; ')
  return pool(found.filter((j) => early.test(j.Title) && indiaEligible(places(j))), 3, async (j) => {
    const v = await getJson(`${api}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22${j.Id}%22,siteNumber=${site}`).catch(() => null)
    const d = v?.items?.[0] || {}
    return {
      source: 'Oracle careers', company, title: j.Title, url: `https://${host}/hcmUI/CandidateExperience/en/sites/${site}/job/${j.Id}`,
      location: places(j),
      body: clean(['Responsibilities', d.ExternalDescriptionStr, d.ExternalResponsibilitiesStr, 'Qualifications', d.ExternalQualificationsStr].join('\n')) || clean(j.ShortDescriptionStr),
      posted: j.PostedDate || null, deadline: d.ExternalPostedEndDate?.slice(0, 10) || null,
    }
  })
})

export const workable = (cfg) => boards(cfg.workable, 'workable', async (k) => {
  const v = await getJson(`https://apply.workable.com/api/v1/widget/accounts/${k}?details=true`)
  return v.jobs.filter((j) => early.test(j.title)).map((j) => ({
    source: 'Workable', company: v.name || title(k), title: j.title, url: j.url,
    location: [j.city, j.state, j.country, j.telecommuting ? 'Remote' : ''].filter(Boolean).join('; '),
    body: clean(j.description), posted: j.published_on || null,
  }))
})

export function mapUnstop(j) {
  const d = j.jobDetail || {}
  const places = [...(d.locations || []), ...(j.locations || [])].map((l) => (typeof l === 'string' ? l : [l.city, l.state, l.country].filter(Boolean).join(', '))).filter(Boolean)
  const addr = j.address_with_country_logo || {}
  const remote = d.type === 'wfh' || j.region === 'online'
  if (!places.length && addr.city) places.push([addr.city, addr.state, addr.country].filter(Boolean).join(', '))
  const foreign = addr.country && !/india/i.test(addr.country)
  const amounts = [d.min_salary, d.max_salary].filter((n) => n > 0)
  const rupee = !d.currency || /rupee|inr/i.test(d.currency)
  const pay = d.paid_unpaid === 'unpaid' ? 'Unpaid'
    : amounts.length && !d.not_disclosed && rupee ? `₹${[...new Set(amounts)].map((n) => n.toLocaleString('en-IN')).join('–')}${d.pay_in === 'monthly' ? '/month' : ''}` : ''
  const skills = (j.required_skills || []).map((s) => s.skill || s.skill_name).filter(Boolean)
  const eligible = (j.filters || []).filter((f) => f.type === 'eligible').map((f) => f.name)
  return {
    source: 'Unstop', company: j.organisation?.name || 'Not stated', title: /intern|trainee|apprentice/i.test(j.title) ? j.title : `${j.title} Intern`,
    url: j.seo_url || `https://unstop.com/${j.public_url}`,
    location: [...new Set(places), remote ? 'Remote' : '', foreign ? '' : 'India'].filter(Boolean).join('; '),
    body: clean([j.details, skills.length ? 'Skills\n' + skills.join(', ') : '', eligible.length ? 'Eligibility\n' + eligible.join(', ') : ''].join('\n')),
    skills, pay, posted: j.approved_date ? new Date(j.approved_date.replace(' GMT', ' ')).toJSON() : null,
    deadline: (j.regnRequirements?.end_regn_dt || j.end_date)?.slice(0, 10) || null,
  }
}

export async function unstop(cfg) {
  const { enabled, maxPages, perPage } = cfg.unstop
  if (!enabled) return { units: [], jobs: [] }
  return boards([{ company: 'open internships' }], 'unstop', async () => {
    const out = []
    for (let page = 1; page <= maxPages; page++) {
      const { data } = await getJson(`https://unstop.com/api/public/opportunity/search-result?opportunity=internships&oppstatus=open&per_page=${perPage}&page=${page}`)
      out.push(...data.data.map(mapUnstop))
      if (page >= data.last_page) return out
      await sleep(700)
    }
    // Hitting the cap means the list is partial, so nothing may be expired from it.
    out.partial = true
    return out
  })
}

export const jobicy = (cfg) => (!cfg.jobicy.enabled ? { units: [], jobs: [] } : boards([{ company: 'remote' }], 'jobicy', async () => {
  const v = await getJson('https://jobicy.com/api/v2/remote-jobs?count=100')
  return v.jobs.filter((j) => early.test(j.jobTitle)).map((j) => ({
    source: 'Jobicy', company: j.companyName, title: j.jobTitle, url: j.url,
    location: `Remote; ${j.jobGeo}`, body: clean(j.jobDescription), posted: j.pubDate || null,
  }))
}))

export async function adzuna(cfg, env = process.env) {
  const { ADZUNA_APP_ID: id, ADZUNA_APP_KEY: key } = env
  if (!cfg.adzuna.enabled || !id || !key) return { units: [], jobs: [], skipped: 'Add ADZUNA_APP_ID and ADZUNA_APP_KEY secrets to enable' }
  return boards(cfg.adzuna.queries.map((q) => ({ company: q })), 'adzuna', async ({ company: q }) => {
    const v = await getJson(`https://api.adzuna.com/v1/api/jobs/in/search/1?app_id=${id}&app_key=${key}&results_per_page=50&max_days_old=30&what=${encodeURIComponent(q)}`)
    return v.results.filter((j) => early.test(j.title)).map((j) => ({
      source: 'Adzuna', company: j.company?.display_name || 'Not stated', title: clean(j.title), url: j.redirect_url,
      location: `${j.location?.display_name || ''}; India`, body: clean(j.description), excerptOnly: true, posted: j.created || null,
    }))
  })
}

export const forIndia = (j) => indiaEligible(j.location, j.body)

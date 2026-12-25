// Reads only the tab you click on, and only when you click.
const SITE = 'https://interngenie-careers.netlify.app/'

function readPage() {
  const clip = (s, n) => String(s || '').trim().slice(0, n)
  const strip = (s) => new DOMParser().parseFromString(String(s || ''), 'text/html').body.textContent
  let job
  for (const tag of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(tag.textContent)
      job = [data, ...(Array.isArray(data) ? data : data['@graph'] || [])].find((d) => [].concat(d?.['@type']).includes('JobPosting'))
    } catch {}
    if (job) break
  }
  const place = [].concat(job?.jobLocation || [])[0]?.address
  return {
    title: clip(job?.title || document.querySelector('h1')?.innerText || document.title, 200),
    company: clip(job?.hiringOrganization?.name, 200),
    location: clip([place?.addressLocality, place?.addressRegion].filter(Boolean).join(', '), 200),
    deadline: clip(job?.validThrough, 10),
    url: location.href.slice(0, 800),
    body: clip(String(getSelection()) || strip(job?.description) || document.querySelector('main, article')?.innerText || document.body.innerText, 6000),
  }
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!/^https?:/.test(tab.url || '')) return
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage })
  const bytes = new TextEncoder().encode(JSON.stringify(result))
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  const payload = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  // The fragment never leaves the browser, so the page text is not sent to any server.
  chrome.tabs.create({ url: `${SITE}#add=${payload}` })
})

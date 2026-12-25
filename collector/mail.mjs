// Reads job-alert emails from a dedicated mailbox the operator controls. This is the
// permitted route for platforms whose terms forbid scraping.
import { clean, early } from '../public/js/lib/text.js'

const platforms = [
  { name: 'LinkedIn', from: /@(?:.+\.)?linkedin\.com$/i, host: /(?:^|\.)linkedin\.com$/, path: /\/(?:comm\/)?jobs\/view\/(\d+)/, url: (m) => `https://www.linkedin.com/jobs/view/${m[1]}` },
  { name: 'Naukri', from: /@(?:.+\.)?naukri\.com$/i, host: /(?:^|\.)naukri\.com$/, path: /\/(job-listings-[\w-]+)/, url: (m) => `https://www.naukri.com/${m[1]}` },
  { name: 'Indeed', from: /@(?:.+\.)?indeed\.com$/i, host: /(?:^|\.)indeed\.com$/, query: 'jk', url: (m) => `https://in.indeed.com/viewjob?jk=${m[1]}` },
  { name: 'Internshala', from: /@(?:.+\.)?internshala\.com$/i, host: /(?:^|\.)internshala\.com$/, path: /\/internship\/detail\/([\w-]+)/, url: (m) => `https://internshala.com/internship/detail/${m[1]}` },
  { name: 'Glassdoor', from: /@(?:.+\.)?glassdoor\.(?:com|co\.in)$/i, host: /(?:^|\.)glassdoor\.(?:com|co\.in)$/, query: 'jl', url: (m) => `https://www.glassdoor.co.in/job-listing/?jl=${m[1]}` },
  { name: 'Foundit', from: /@(?:.+\.)?foundit\.in$/i, host: /(?:^|\.)foundit\.in$/, path: /\/(job\/[\w-]+)/, url: (m) => `https://www.foundit.in/${m[1]}` },
  { name: 'Wellfound', from: /@(?:.+\.)?wellfound\.com$/i, host: /(?:^|\.)wellfound\.com$/, path: /\/jobs\/([\w-]+)/, url: (m) => `https://wellfound.com/jobs/${m[1]}` },
]

// Tracking tokens identify the mailbox owner, so only a rebuilt public URL is kept.
export function parseAlert({ from, html }) {
  const p = platforms.find((x) => x.from.test(from))
  if (!p) return []
  const out = new Map()
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    let u
    try { u = new URL(m[1].replace(/&amp;/g, '&')) } catch { continue }
    if (u.protocol !== 'https:' || !p.host.test(u.hostname)) continue
    let id = p.query ? u.searchParams.get(p.query) : null
    const hit = p.query ? (/^[\w-]+$/.test(id || '') ? [id, id] : null) : p.path.exec(u.pathname)
    if (!hit) continue
    const lines = clean(m[2]).split(/\n|\s+·\s+/).map((s) => s.trim()).filter(Boolean)
    const head = lines.find((s) => early.test(s) && s.length < 160)
    if (!head) continue
    const rest = lines.slice(lines.indexOf(head) + 1)
    out.set(p.url(hit), {
      source: `${p.name} alert`, unit: `mail:${p.name}`, title: head, company: rest[0]?.slice(0, 100) || 'Not stated in alert',
      location: rest[1]?.slice(0, 100) || 'India', url: p.url(hit), body: '', posted: null,
    })
  }
  return [...out.values()]
}

export async function mail(env = process.env) {
  const { ALERTS_IMAP_USER: user, ALERTS_IMAP_PASS: pass, ALERTS_IMAP_HOST: host = 'imap.gmail.com' } = env
  if (!user || !pass) return { units: [], jobs: [], skipped: 'Add ALERTS_IMAP_USER and ALERTS_IMAP_PASS secrets to enable' }
  try {
    const [{ ImapFlow }, { simpleParser }] = await Promise.all([import('imapflow'), import('mailparser')])
    const client = new ImapFlow({ host, port: 993, secure: true, auth: { user, pass }, logger: false })
    await client.connect()
    const jobs = []
    const lock = await client.getMailboxLock('INBOX')
    try {
      const uids = await client.search({ since: new Date(Date.now() - 14 * 864e5) }, { uid: true })
      for await (const msg of client.fetch(uids.slice(-300), { source: true }, { uid: true })) {
        const m = await simpleParser(msg.source)
        // Require the receiving server's DKIM pass so a spoofed sender cannot inject listings.
        const auth = m.headerLines.filter((h) => h.key === 'authentication-results')[0]?.line || ''
        if (!/dkim=pass/i.test(auth)) continue
        const found = parseAlert({ from: m.from?.value?.[0]?.address || '', html: m.html || '' })
        jobs.push(...found.map((j) => ({ ...j, posted: m.date?.toISOString() || null })))
      }
    } finally { lock.release(); await client.logout() }
    const units = platforms.map((p) => ({ unit: `mail:${p.name}`, jobs: jobs.filter((j) => j.unit === `mail:${p.name}`) }))
    // Alerts only announce new roles, so absence never means closed.
    units.forEach((u) => (u.jobs.partial = true))
    return { units: units.filter((u) => u.jobs.length), jobs }
  } catch (e) {
    return { units: [{ unit: 'mail:mailbox', error: e.authenticationFailed ? 'Login failed' : e.message }], jobs: [] }
  }
}

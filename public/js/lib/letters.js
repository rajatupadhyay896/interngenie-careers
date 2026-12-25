// Templates built only from facts in the profile. Bracketed text marks what the user must supply.
const first = (s = '') => String(s).split('\n').map((x) => x.replace(/^[-•*]\s*/, '').trim()).find((x) => x.length > 20) || ''
const list = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0] || '')
const me = (p) => p.cv?.[0]?.split('\n')[0] || p.name || '[Your name]'

export function coverLetter(job, p, matched = []) {
  const project = first(p.cv?.[4]) || first(p.cv?.[3])
  return `Dear ${job.company} hiring team,

I am applying for the ${job.title} position.${p.degree ? ` I am studying ${p.degree}${p.gradYear ? ` and expect to graduate in ${p.gradYear}` : ''}.` : ''}${matched.length ? ` The role asks for ${list(matched.slice(0, 4))}, which I have worked with.` : ''}

${project ? 'One relevant piece of work: ' + project : '[Describe one relevant project: the question, what you did, and the result.]'}

[One sentence on why this employer and this role.]

Thank you for your time. I would welcome a conversation.

${me(p)}${p.phone ? '\n' + p.phone : ''}${p.email ? '\n' + p.email : ''}`
}

export function email(job, p, matched = []) {
  return {
    subject: `Application: ${job.title} – ${me(p)}`.replace(/[\r\n]+/g, ' ').slice(0, 150),
    body: `Hello,

I would like to apply for the ${job.title} position at ${job.company}${job.company.endsWith('.') ? '' : '.'}${p.degree ? ` I am studying ${p.degree}${p.gradYear ? ` and graduate in ${p.gradYear}` : ''}.` : ''}${matched.length ? ` My relevant skills include ${list(matched.slice(0, 4))}.` : ''} My resume is attached.

Could you let me know the next step?

Regards,
${me(p)}${p.phone ? '\n' + p.phone : ''}`,
  }
}

export const whatsapp = (job, p) => `Hello, I am ${me(p)}. I saw the ${job.title} opening at ${String(job.company).replace(/\.+$/, '')} and would like to apply. May I share my resume?`
export const followUp = (job, p) => ({
  subject: `Following up: ${job.title} application`.replace(/[\r\n]+/g, ' '),
  body: `Hello,\n\nI applied for the ${job.title} position at ${job.company} and wanted to check whether there is an update. I remain interested and can share anything further you need.\n\nRegards,\n${me(p)}`,
})

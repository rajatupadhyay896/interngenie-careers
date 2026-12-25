// html`` escapes every interpolation unless it is itself html`` output.
class Safe { constructor(s) { this.s = s } toString() { return this.s } }
export const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const render = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(render).join('') : v === false || v == null ? '' : esc(v))
export const html = (strings, ...values) => new Safe(strings.reduce((out, s, i) => out + s + (i < values.length ? render(values[i]) : ''), ''))
export const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '')

const paths = {
  matches: 'M8 1.8l1.8 3.8 4.1.5-3 2.9.8 4.1L8 11.1l-3.7 2 .8-4.1-3-2.9 4.1-.5z',
  dashboard: 'M2 14V2M2 14h12M5 11V8M8 11V5M11 11V7',
  discover: 'M7 12.5a5.5 5.5 0 100-11 5.5 5.5 0 000 11zM11 11l3.5 3.5',
  saved: 'M4 2h8v12l-4-3-4 3z',
  applications: 'M2 4h12M2 8h12M2 12h8',
  resume: 'M3.5 1.5h6l3 3v10h-9zM9.5 1.5v3h3M5.5 8h5M5.5 11h5',
  quals: 'M8 10a4 4 0 100-8 4 4 0 000 8zM5.5 9.5L4.5 14.5 8 13l3.5 1.5-1-5',
  profile: 'M8 8a3 3 0 100-6 3 3 0 000 6zM2.5 14c.5-3 2.7-4 5.500-4s5 1 5.500 4',
  sources: 'M3 13a10 10 0 0110-10M3 8a5 5 0 015-5M3 13h.01M8 13a5 5 0 015-5',
  bell: 'M4 11V7a4 4 0 018 0v4l1.5 1.5h-11zM6.5 14.5h3',
  settings: 'M2 4h7M12 4h2M2 12h2M7 12h7M10.5 5.500a1.500 1.500 0 100-3 1.500 1.500 0 000 3zM5.500 13.5a1.500 1.500 0 100-3 1.500 1.500 0 000 3z',
  refresh: 'M13.500 8a5.500 5.500 0 11-1.600-3.900M13.500 2v3h-3',
  close: 'M3.500 3.500l9 9M12.500 3.500l-9 9',
  menu: 'M2 4h12M2 8h12M2 12h12',
  panel: 'M2 2.500h12v11H2zM6 2.500v11',
  out: 'M9 2.500h4.500V7M13.500 2.500L7 9M12 9.500v4H2.500V4h4',
  plus: 'M8 3v10M3 8h10',
  mark: 'M4 12l8-8M6 4h6v6',
}
export const icon = (n) => new Safe(`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${paths[n]}"/></svg>`)

export const $ = (s, root = document) => root.querySelector(s)
export const $$ = (s, root = document) => [...root.querySelectorAll(s)]

let timer
export function toast(message) {
  $('#toast').innerHTML = html`<p>${message}</p>`
  clearTimeout(timer)
  timer = setTimeout(() => ($('#toast').innerHTML = ''), 4500)
}
export function modal(title, body) {
  const d = $('#modal')
  d.innerHTML = html`<div class="title"><h3>${title}</h3><button class="quiet icon" data-action="close-modal" aria-label="Close">${icon('close')}</button></div><div class="pad">${body}</div>`
  if (!d.open) d.showModal()
  return d
}
export const closeModal = () => $('#modal').close()

export const today = () => new Date().toLocaleDateString('en-CA')
export function ago(iso) {
  if (!iso) return ''
  const h = (Date.now() - new Date(iso)) / 36e5
  return h < 1 ? 'just now' : h < 24 ? `${Math.floor(h)}h ago` : `${Math.floor(h / 24)}d ago`
}
export const date = (iso) => (iso ? new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

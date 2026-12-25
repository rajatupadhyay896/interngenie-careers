// Public values only. Never put secrets in this file.
window.IG_CONFIG = {
  supabaseUrl: 'https://psjwrqkzawtksupwzyxh.supabase.co',
  supabaseKey: 'sb_publishable_igtRg7YVoIEeuAWJLANb5A_EzWpt0rg',
  snapshotUrl: 'https://raw.githubusercontent.com/rajatupadhyay896/interngenie-careers/data/jobs.json',
  // OAuth web client ID from Google Cloud, to enable sending through Gmail.
  googleClientId: '',
}
// Applies the saved theme before first paint.
try {
  const t = localStorage.getItem('ig.theme')
  if (t === 'paper' || (t === 'system' && matchMedia('(prefers-color-scheme: light)').matches)) document.documentElement.dataset.theme = 'paper'
} catch {}

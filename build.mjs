// Copies third-party browser files out of node_modules so the site serves everything itself.
import { copyFile, mkdir } from 'node:fs/promises'

const font = (pkg, file) => `node_modules/@fontsource${pkg}/files/${file}`
const files = {
  'public/pdf.min.mjs': 'node_modules/pdfjs-dist/legacy/build/pdf.min.mjs',
  'public/pdf.worker.min.mjs': 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  'public/mammoth.browser.min.js': 'node_modules/mammoth/mammoth.browser.min.js',
  'public/fonts/inter.woff2': font('-variable/inter', 'inter-latin-wght-normal.woff2'),
  'public/fonts/serif.woff2': font('/instrument-serif', 'instrument-serif-latin-400-normal.woff2'),
  'public/fonts/serif-italic.woff2': font('/instrument-serif', 'instrument-serif-latin-400-italic.woff2'),
  'public/fonts/mono.woff2': font('-variable/geist-mono', 'geist-mono-latin-wght-normal.woff2'),
}
await mkdir('public/fonts', { recursive: true })
for (const [to, from] of Object.entries(files)) await copyFile(from, to)

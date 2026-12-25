// Field-by-field three-way merge, so a save from another tab or an interrupted
// session never wipes what was changed here.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const id = (s) => s.url || [s.title, s.company, s.location].join('|').toLowerCase()

function mergeSaved(base = [], ours = [], theirs = []) {
  const had = new Set(base.map(id)), mine = new Map(ours.map((s) => [id(s), s])), yours = new Set(theirs.map(id))
  const kept = theirs.filter((s) => mine.has(id(s)) || !had.has(id(s))).map((s) => mine.get(id(s)) || s)
  const added = ours.filter((s) => !yours.has(id(s)) && !had.has(id(s)))
  return [...added, ...kept]
}

export function merge3(base, ours = {}, theirs = {}) {
  const from = base || {}, out = { ...theirs }
  for (const k of new Set([...Object.keys(ours), ...Object.keys(from)])) {
    if (same(ours[k], from[k])) continue // untouched here, so keep theirs
    out[k] = k === 'saved' ? mergeSaved(from.saved, ours.saved, theirs.saved) : ours[k]
  }
  return out
}

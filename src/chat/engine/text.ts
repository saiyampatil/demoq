// Turning a question into something a deterministic matcher can use: lower case, no punctuation, a simple stem, and a synonym map.
export const STOP = new Set(
  'a an the of to in on at is are was were do does did people person anyone anybody about what whats why how who which that this it its they them their there and or for with as by be been from have has had can could would will any me my you your show tell give find think mention say said thing things some many much number count flavour flavours'.split(' '),
)
// Words that mean the same thing for matching. The first word of a group is what the rest become.
const GROUPS = [
  ['price', 'cost', 'expensive', 'cheap', 'pay', 'paying', 'dollar', 'afford', 'cost'],
  ['kid', 'child', 'children', 'family', 'famili'],
  ['mango', 'lassi'],
  ['caramel', 'salted', 'swirl'],
  ['cookie', 'dough', 'crunch'],
  ['choose', 'chose', 'chosen', 'pick', 'picked', 'buy', 'bought', 'purchase'],
  ['go', 'went', 'return', 'revert'],
  ['sound', 'tone', 'delivery', 'voice', 'hesitat', 'hesitate', 'hesitant'],
]
const CANON = new Map<string, string>()
GROUPS.forEach((g) => g.forEach((w) => CANON.set(w, g[0])))

export function stem(w: string): string {
  let s = w.toLowerCase().replace(/[’']s$/, '')
  if (s.length > 4 && s.endsWith('ies')) s = `${s.slice(0, -3)}y`
  else if (s.length > 3 && s.endsWith('oes')) s = s.slice(0, -2)
  else if (s.length > 3 && s.endsWith('s') && !s.endsWith('ss')) s = s.slice(0, -1)
  if (s.length > 4 && s.endsWith('ing')) s = s.slice(0, -3)
  else if (s.length > 4 && s.endsWith('ed')) s = s.slice(0, -2)
  return s
}
/** Content tokens of a text, canonical and stemmed. Stop words are dropped. */
export function tokens(text: string): string[] {
  return (text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').match(/[a-z0-9]+/g) ?? []).map(stem).map((t) => CANON.get(t) ?? t).filter((t) => t.length > 1 && !STOP.has(t))
}
export const raw = (text: string) => text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
export const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)
export const mmss = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

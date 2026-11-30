// Breaks the deck on purpose, one rule at a time, and checks tests/export-deck.mjs notices. Each mutation edits real source, runs the deck test, and puts
// the file back (also if this script is stopped). A mutation the test does not catch is printed as SURVIVED and the script exits non-zero.
//   node tests/export-deck-mutations.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const F = { deck: 'src/export/deck.ts', plan: 'src/export/deckPlan.ts', fmt: 'src/state/reportExportFormat.ts' }
const original = Object.fromEntries(Object.entries(F).map(([k, p]) => [k, readFileSync(p, 'utf8')]))
const restore = () => { for (const [k, p] of Object.entries(F)) writeFileSync(p, original[k]) }
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130) }); process.on('SIGTERM', () => { restore(); process.exit(143) })

const M = [
  ['a quote is no longer italic', 'deck', "fontFace: FONT_QUOTE, fontSize: 18, italic: true", "fontFace: FONT_QUOTE, fontSize: 18, italic: false"],
  ['a quote is set in the body font, not Georgia', 'deck', "fontFace: FONT_QUOTE, fontSize: 18, italic: true", "fontFace: FONT_BODY, fontSize: 18, italic: true"],
  ['the tensions slide is dropped', 'plan', "textSlides('tensions', 'Tensions', m.tensions)", "void 0"],
  ['a findings slide may hold four questions', 'plan', "findingsColumns: 3,", "findingsColumns: 4,"],
  ['a quotes slide may hold four quotes', 'plan', "quotesPerSlide: 3,", "quotesPerSlide: 4,"],
  ['the speaker notes lose the AI-generated line', 'plan', "...(refs.length ? ['Sources:', ...refs.map(srcText)] : []), aiLine].join('\\n')", "...(refs.length ? ['Sources:', ...refs.map(srcText)] : [])].join('\\n')"],
  ['the footer source line is gone', 'plan', "return refs.length ? `Sources: ${refs.join(', ')}` : ''", "return ''"],
  ['the Sources slides list each source twice', 'plan', "const srcPages = chunk(m.refs, DECK_LIMITS.sourceRowsPerSlide)", "const srcPages = chunk([...m.refs, ...m.refs], DECK_LIMITS.sourceRowsPerSlide)"],
  ['the concept chart loses its count labels', 'deck', "showValue: true, dataLabelFormatCode: '0', dataLabelFontFace: FONT_BODY, dataLabelFontSize: 10,", "showValue: false, dataLabelFormatCode: '0', dataLabelFontFace: FONT_BODY, dataLabelFontSize: 10,"],
  ['the concept chart is stacked, not clustered', 'deck', "barGrouping: 'clustered', chartColors: [COLOUR.iris300, COLOUR.iris600, COLOUR.graphite]", "barGrouping: 'stacked', chartColors: [COLOUR.iris300, COLOUR.iris600, COLOUR.graphite]"],
  ['the theme chart labels lose "n of N"', 'plan', "categories: themes.map((t) => `${t.name} · ${t.n} of ${t.of}`)", "categories: themes.map((t) => `${t.name}`)"],
  ['a face reading puts the label before the cue', 'plan', "r(`${f.cue} · reads as ${f.label} · ${f.confidence} confidence", "r(`reads as ${f.label} · ${f.cue} · ${f.confidence} confidence"],
  ['the executive summary is not split to fit a slide', 'plan', "const count = Math.max(1, Math.ceil(total / DECK_LIMITS.execWords), Math.ceil(m.exec.sentences.length / DECK_LIMITS.execSentences))", "const count = 1"],
  ['a Directional tag is not printed', 'plan', "s.directional ? [r(' Directional', { small: true, grey: true })] : []", "[]"],
  ['the footer loses "AI-generated, accepted by"', 'plan', "· AI-generated, accepted by ${accepted}` }", "· Generated, accepted by ${accepted}` }"],
  ['times lose their leading zero (3:56)', 'fmt', "String(Math.floor(sec / 60)).padStart(2, '0')", "String(Math.floor(sec / 60))"],
  ['findings are not shared out evenly', 'plan', "let groups = even(m.questions, DECK_LIMITS.findingsColumns)", "let groups = chunk(m.questions, DECK_LIMITS.findingsColumns)"],
  ['a long part says "1 of 2" in its title', 'plan', "(i === 0 ? title : `${title}, continued`)", "(i === 0 ? `${title} (1 of 2)` : `${title}, continued`)"],
  ['the excluded count is left off the Who slide', 'plan', "...(h.excluded > 0 ? [{ big: String(h.excluded)", "...(false ? [{ big: String(h.excluded)"],
  ['the title slide names the client, not the study', 'plan', "slides.push({ kind: 'title', title: h.studyName,", "slides.push({ kind: 'title', title: h.client,"],
  ['a guide question loses its number', 'plan', "heading: `${q.number}. ${q.title}`", "heading: `${q.title}`"],
  ['only the first source of each slide is listed on the notes', 'plan', "const refs = [...new Set(sents.map((s) => s.ref))]\n    return [...sents.map", "const refs = [...new Set(sents.map((s) => s.ref))].slice(0, 1)\n    return [...sents.map"],
]

// An optional word on the command line runs only the mutations whose label contains it.
const only = process.argv[2]
let survived = 0
for (const [label, file, from, to] of M.filter((x) => !only || x[0].includes(only))) {
  const src = original[file]
  if (!src.includes(from)) { console.log(`ANCHOR MISSING  ${label}`); survived++; continue }
  writeFileSync(F[file], src.replace(from, to))
  const r = spawnSync('node', ['tests/export-deck.mjs'], { encoding: 'utf8', timeout: 240000 })
  restore()
  const failed = r.status !== 0
  const line = (r.stdout.match(/\d+ checks, \d+ failed/) ?? ['crashed'])[0]
  console.log(`${failed ? 'caught  ' : 'SURVIVED'}  ${label}   (${line})`)
  if (!failed) survived++
}
console.log(`${M.filter((x) => !only || x[0].includes(only)).length} mutations, ${survived} survived`)
process.exit(survived ? 1 : 0)

// Breaks the memo on purpose, one rule at a time, and checks tests/export-memo.mjs notices. Each mutation edits real source, runs the memo test, and puts
// the file back (also if this script is stopped). A mutation the test does not catch is printed as SURVIVED and the script exits non-zero.
//   node tests/export-memo-mutations.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const F = { memo: 'src/export/memo.ts', plan: 'src/export/memoPlan.ts', fmt: 'src/state/reportExportFormat.ts' }
const original = Object.fromEntries(Object.entries(F).map(([k, p]) => [k, readFileSync(p, 'utf8')]))
const restore = () => { for (const [k, p] of Object.entries(F)) writeFileSync(p, original[k]) }
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130) }); process.on('SIGTERM', () => { restore(); process.exit(143) })

const M = [
  ['a quote is no longer italic', 'memo', "italics: true, font: FONT_QUOTE", "italics: false, font: FONT_QUOTE"],
  ['a quote is set in the body font, not Georgia', 'memo', "italics: true, font: FONT_QUOTE", "italics: true, font: FONT_BODY"],
  ['the over-budget memo stops dropping second quotes', 'plan', "if (quotes[q.id] > 1) { quotes[q.id] = 1; plan = build(m, quotes) }", "if (false) { quotes[q.id] = 1; plan = build(m, quotes) }"],
  ['a memo over budget is made anyway', 'plan', "if (plan.words > budget) return { ok: false, reason: TOO_LONG }", "if (plan.words > budget + 1e9) return { ok: false, reason: TOO_LONG }"],
  ['a question may print three quotes', 'plan', "export const MAX_QUOTES_PER_QUESTION = 2", "export const MAX_QUOTES_PER_QUESTION = 3"],
  ['the quiet source line under each block is gone', 'plan', "const sourceLine = (b: ExBlock) => items.push({ t: 'sourceLine', text: `Sources: ${b.refs.join(', ')}` })", "const sourceLine = (_b: ExBlock) => 0"],
  ['the Sources table lists each source twice', 'plan', "rows: m.refs.map((x) => [String(x.ref)", "rows: [...m.refs, ...m.refs].map((x) => [String(x.ref)"],
  ['the footer loses "AI-generated, accepted by"', 'memo', "AI-generated, accepted by ${accepted}", "Generated, accepted by ${accepted}"],
  ['the header loses "Findings memo"', 'memo', "${m.header.studyName} · Findings memo`)] })] }) },", "${m.header.studyName} · Memo`)] })] }) },"],
  ['the footnotes are not written', 'memo', "footnotes: Object.fromEntries(plan.footnotes.map((f) => [f.id, { children: [new Paragraph({ children: [grey(f.text)] })] }])),", "footnotes: {},"],
  ['times lose their leading zero (3:56)', 'fmt', "String(Math.floor(sec / 60)).padStart(2, '0')", "String(Math.floor(sec / 60))"],
  ['the concept table shows a bare count, not "n of N"', 'plan', "(x ? `${x.n} of ${x.of}` : 'Not asked')", "(x ? `${x.n}` : 'Not asked')"],
  ['the title block names the client, not the study', 'plan', "items.push({ t: 'title', text: h.studyName })", "items.push({ t: 'title', text: h.client })"],
  ['the strength line drops its label (Strong, Thin)', 'plan', "· ${q.strength.label}${q.strength.notAsked", "${q.strength.notAsked"],
  ['quote attributions are counted as reading words', 'plan', "case 'quoteSource': case 'sourceLine': case 'chart': return 0", "case 'quoteSource': return words(i.text)\n    case 'sourceLine': case 'chart': return 0"],
  ['the page is not the PAGE_SIZE constant', 'memo', "page: { size: PAGE_SIZE,", "page: { size: { width: 12240, height: 15840 },"],
  ['a face reading prints without its cue first', 'plan', "r(`${f.cue} · reads as ${f.label}", "r(`reads as ${f.label}"],
  ['the first guide question loses its number', 'plan', "r(`${q.number}. ${q.title}`)", "r(`${q.title}`)"],
]

let survived = 0
for (const [label, file, from, to] of M) {
  const src = original[file]
  if (!src.includes(from)) { console.log(`ANCHOR MISSING  ${label}`); survived++; continue }
  writeFileSync(F[file], src.replace(from, to))
  const r = spawnSync('node', ['tests/export-memo.mjs'], { encoding: 'utf8', timeout: 240000 })
  restore()
  const failed = r.status !== 0
  const line = (r.stdout.match(/\d+ checks, \d+ failed/) ?? ['?'])[0]
  console.log(`${failed ? 'caught  ' : 'SURVIVED'}  ${label}   (${line})`)
  if (!failed) survived++
}
console.log(`${M.length} mutations, ${survived} survived`)
process.exit(survived ? 1 : 0)

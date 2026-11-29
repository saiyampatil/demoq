// Ice Cream's report prose: every number in it is a seed value, the stricter validator rules hold, the executive summary uses only accepted
// items, word counts are in range, and every other study is untouched.   node tests/a3-prose.mjs
import { createServer } from 'vite'
import { readFileSync } from 'node:fs'
const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' })
const m = (p) => vite.ssrLoadModule(p)
const cb = await m('/src/state/codebook.ts'), sess = await m('/src/mock/sessions.ts'), sd = await m('/src/state/seedDecisions.ts'), rb = await m('/src/state/reportBlocks.ts'), ri = await m('/src/state/reportInputs.ts'), rs = await m('/src/state/reportSummary.ts'), rp = await m('/src/state/reportProse.ts'), fx = await m('/src/state/reportFixture.ts'), ice = await m('/src/mock/iceCream.ts'), sa = await m('/src/mock/studyAnalysis.ts')
await m('/src/mock/iceCream/report.ts'); await m('/src/mock/report.ts')
const sg = await m('/src/state/signals.ts'), cnm = await m('/src/state/concepts.ts'), pet = await m('/src/mock/petFood.ts')
const failures = []; let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail)})`) }
const S = 'ice-cream-flavours'
const seed = ice.seedIceCream()
const acc = sess.STUDY_SEEDS[S].filter((s) => s.variant === 'done' && s.review.status === 'Accepted').map((s) => ({ id: sess.sessionIdOf(s), participantId: s.participant }))
const basis = cb.basisOf(acc)
const fresh = () => { cb.resetCodebook(); cb.ensureCodebook(S, acc.map((a) => a.id)); sd.ensureSeedDecisions(S, basis); return cb.getCodebook(S) }
const model = () => rb.reportModel({ studyId: S, doc: cb.getCodebook(S), basis, inputs: ri.reportInputs({ studyId: S, client: ice.ICE_RECORD.client, brief: seed.brief, guide: seed.guide, basis, excluded: 2 }) })
const words = (t) => t.trim().split(/\s+/).length
const text = (ls) => ls.map((l) => l.text).join(' ')

// ═══ every number in the question prose is a seed value ═══
fresh()
const d = model(); const doc = cb.getCodebook(S)
const parentsOf = (p) => sa.segmentOf(p) === 'Parent'
for (const b of d.blocks.filter((x) => x.kind === 'question')) {
  const q = d.rows.find((r) => `q:${r.id}` === b.id)
  const codes = doc.codes.filter((c) => c.questionId === q.id && c.status === 'Accepted')
  const nums = new Set()
  nums.add(q.n); nums.add(q.of); nums.add(q.notAsked); nums.add(8); nums.add(12)
  for (const c of codes) { const ppl = [...cb.peopleOf(c, basis)]; nums.add(ppl.length); nums.add(cb.denominator(c, basis)); nums.add(ppl.filter(parentsOf).length); nums.add(ppl.length - ppl.filter(parentsOf).length); nums.add([...cb.askedOf(c, basis)].filter(parentsOf).length); nums.add([...cb.askedOf(c, basis)].filter((p) => !parentsOf(p)).length); doc.themes.filter((t) => t.codeIds.includes(c.id)).forEach((t) => nums.add(cb.themePeople(doc, t, basis).size)) }
  const used = (text(b.lines).replace(/“[^”]*”/g, '').match(/\d+/g) ?? []).map(Number)
  ok(`question ${b.number}: every number in the paragraph is a seed value`, used.every((u) => nums.has(u)), { used, allowed: [...nums] })
}
ok('the pick paragraph states what the seed has: 8 Salted Caramel, 7 Cookie, 5 Mango; parents 5 Cookie of 8; adults 6 Caramel of 12', (() => { const t = text(d.blocks.find((b) => b.id === 'q:iq-pick').lines); return /All 20 people picked a flavour first/.test(t) && /8 picked Salted Caramel Swirl, 7 picked Cookie Dough Crunch and 5 picked Mango Lassi/.test(t) && /Among the 8 parents, 5 picked Cookie Dough Crunch first/.test(t) && /Among the 12 adults without children, 6 picked Salted Caramel Swirl first/.test(t) })())
ok('price: the 19 base is stated, and one person not asked is stated', /7 of 19 people asked/.test(text(d.blocks.find((b) => b.id === 'q:iq-price').lines)) && /1 person was not asked/.test(text(d.blocks.find((b) => b.id === 'q:iq-price').lines)))
ok('thin and unanswered questions are one or two sentences, flagged', d.blocks.filter((b) => b.strength?.label !== 'Strong' && b.kind === 'question').every((b) => b.lines.length >= 1 && b.lines.length <= 2 && !!b.flag))
ok('every other question is a paragraph of 3 to 5 sentences', d.blocks.filter((b) => b.kind === 'question' && b.strength.label === 'Strong').every((b) => b.lines.length >= 3 && b.lines.length <= 5), d.blocks.filter((b) => b.kind === 'question').map((b) => b.lines.length))
ok('at most 2 quotes under a question', d.blocks.filter((b) => b.kind === 'question').every((b) => (b.quotes?.length ?? 0) <= 2))

// ═══ validator: each rule ═══
const L = (text, over = {}) => ({ text, tag: 'Analysis', source: { type: 'brief', section: 'objective' }, facts: ['x'], ...over })
const bad = (t, o) => rs.checkLine(L(t, o), { prose: true }).length > 0
const good = (t) => rs.checkLine(L(t), { prose: true }).length === 0
ok('prose: a clean sentence passes', good('7 of 20 people chose Cookie Dough Crunch to take home.'))
ok('prose: sentences may run to 30 words, not 31', good(Array(30).fill('word').join(' ')) && bad(Array(31).fill('word').join(' ')))
ok('prose: several counts over one base are allowed', good('4 of 20 people said “A” and 6 of 20 people said “B”.'))
ok('prose: two bases in one sentence are not', bad('4 of 20 people said “A” and 3 of 8 parents said “B”.'))
ok('prose: every sentence has fact IDs', bad('7 of 20 people chose it.', { facts: [] }) && bad('7 of 20 people chose it.', { facts: undefined }))
for (const w of ['suggests', 'shows that', 'indicates', 'implies', 'likely', 'therefore', 'because', 'which means']) ok(`prose: inference wording “${w}” is banned`, bad(`7 of 20 people chose it, which ${w} the thing.`.replace('which which means', 'which means')) || bad(`This ${w} it.`))
ok('prose: inference words are fine inside quoted respondent words', good('3 of 20 people said “Cookie dough, because the kids finish it”.'))
ok('prose: “yet”, “only” and “but” cannot join two bases', bad('7 of 20 chose it but 3 of 8 parents did not.') && bad('Only 7 of 20 people did, yet 2 of those 5 did not.') && good('Only 7 of 20 people answered.'))
ok('prose: no percentages, no advice, no face labels, “most” only above half', bad('Half, 50%, said it.') && bad('They should launch it.') && bad('It reads as Delight.') && bad('Most people said it: 3 of 10.') && good('Most people said it: 6 of 10.'))
ok('the old rules are unchanged without prose: 25 words, one figure', rs.checkLine(L(Array(26).fill('word').join(' '))).length > 0 && rs.checkLine(L('3 of 7 people said it and 4 of 7 people said another.')).length > 0)
ok('every sentence of the Ice Cream summary and question paragraphs passes the prose validator and carries fact IDs', d.blocks.filter((b) => b.kind === 'exec' || b.kind === 'question').flatMap((b) => b.lines).every((l) => l.facts?.length && rs.checkLine(l, { prose: true }).length === 0) && d.summary.blocked.length === 0, d.summary.blocked)

// ═══ the executive summary ═══
{
  const s = d.summary
  ok('default: three paragraphs of sentences, no bullets, no run-in labels', ['study', 'who', 'found', 'firm'].every((k) => s.lines.some((l) => l.part === k)) && !s.lines.some((l) => /^[A-Z ]+:/.test(l.text)))
  ok('default: only the accepted items are used (Cookie concept, the locked-answer tension, “safe choice”)', /Cookie Dough Crunch/.test(text(s.lines)) && /locked survey/.test(text(s.lines)) && /safe choice/.test(text(s.lines)) && !/Salted Caramel Swirl, \d+ of 20 people said/.test(text(s.lines)) && !/Mango Lassi, \d+ of/.test(text(s.lines)) && !/Parents choose/.test(text(s.lines)))
  ok('default: fewer accepted items, so a shorter summary, within the hard cap', s.words < rp.PROSE_SUMMARY.aim[0] && s.words <= rp.PROSE_SUMMARY.cap, s.words)
  const p1 = text(s.lines.filter((l) => l.part === 'study' || l.part === 'who'))
  ok('paragraph one: client, the decision phrase, what was tested, who took part, what each person did', /Scoop & Co is deciding which of three new tub ice cream flavours/.test(p1) && /tested Salted Caramel Swirl, Mango Lassi and Cookie Dough Crunch/.test(p1) && /20 people took part in AI-led interviews, 8 parents and 12 adults without children/.test(p1) && /first reaction to 3 concepts, chose one to take home in a choice task and answered 2 short surveys/.test(p1), p1)
  ok('contrasts are separate sentences: said, did and showed are three sentences for a concept', ['said they would pick', 'to take home', 'warmest first reaction at Cookie Dough Crunch'].every((k) => s.lines.some((l) => l.text.includes(k))))
  ok('the implications are not part of the summary', !s.lines.some((l) => /implication/i.test(l.text)))
}
{
  fx.applyA2Accepted(S, basis, 'Maya Ortiz')
  const f = model(); const s = f.summary
  ok('fixture: the summary is 250 to 350 words and under the hard cap', s.words >= rp.PROSE_SUMMARY.aim[0] && s.words <= rp.PROSE_SUMMARY.aim[1] && s.words <= rp.PROSE_SUMMARY.cap, s.words)
  ok('fixture: every “n of N” in the findings is a seed value (concept measures, tension sides, theme snapshots)', (() => {
    const cn = cnm.conceptRows(cb.getCodebook(S), basis)
    const allowed = new Set()
    const add = (a, b) => allowed.add(`${a} of ${b}`)
    for (const r of cn.rows) { for (const x of [r.said, r.did, r.showed]) if (x) add(x.n, x.of) }
    for (const t of sg.tensionsOf(cb.getCodebook(S), basis)) for (const sd2 of t.sides) add(sd2.n, sd2.of)
    for (const t of sg.themeSignals(cb.getCodebook(S), basis)) if (t.now?.snap) { add(t.now.snap.n, t.now.snap.of); const k = t.now.snap.text.match(/(\d+) of those (\d+)/); if (k) add(k[1], k[2]) }
    const used = s.lines.filter((l) => l.part === 'found').flatMap((l) => [...l.text.matchAll(/(\d+) of (?:those )?(\d+)/g)].map((x) => `${x[1]} of ${x[2]}`))
    return used.length >= 12 && used.every((u) => allowed.has(u))
  })())
  ok('fixture: all three concepts appear, with the Caramel 10 of 20 / 1 of 15 split and Mango 3 of 20 / 9 of 15', /10 of 20 people chose Salted Caramel Swirl to take home/.test(text(s.lines)) && /1 of 15 people on video had their warmest first reaction at Salted Caramel Swirl/.test(text(s.lines)) && /3 of 20 people chose Mango Lassi to take home/.test(text(s.lines)) && /9 of 15 people on video had their warmest first reaction at Mango Lassi/.test(text(s.lines)))
  ok('fixture: strong guide questions are 60 to 110 words', f.blocks.filter((b) => b.kind === 'question' && b.strength.label === 'Strong').every((b) => words(text(b.lines)) >= 60 && words(text(b.lines)) <= 110), f.blocks.filter((b) => b.kind === 'question').map((b) => words(text(b.lines))))
  ok('the firmness paragraph names the thin and unanswered questions and the small groups', /On what they would expect to pay, only 7 of 20 people answered/.test(text(s.lines)) && /On when they would eat it, no one answered/.test(text(s.lines)) && /4 tensions rest on groups of fewer than 10 people/.test(text(s.lines)))
}

// ═══ nothing else changed: Pet Food's report is byte-identical to the snapshot taken before the prose was written ═══
{
  const PET = 'pet-food-churn'
  const ps = pet.seedPetFood()
  const pacc = sess.STUDY_SEEDS[PET].filter((x) => x.variant === 'done' && x.review.status === 'Accepted').map((x) => ({ id: sess.sessionIdOf(x), participantId: x.participant }))
  const pb = cb.basisOf(pacc); cb.ensureCodebook(PET, pacc.map((a) => a.id)); sd.ensureSeedDecisions(PET, pb)
  const mm = rb.reportModel({ studyId: PET, doc: cb.getCodebook(PET), basis: pb, inputs: ri.reportInputs({ studyId: PET, client: pet.PET_RECORD?.client, brief: ps.brief, guide: ps.guide, basis: pb, excluded: 0 }) })
  const now = JSON.stringify(mm.blocks.map((b) => ({ ...b, decision: undefined })), null, 1)
  ok('Pet Food’s blocks, lines and fingerprints are byte-identical to before', now === readFileSync('tests/fixtures/pet-report-before-prose.json', 'utf8'))
  ok('Pet Food is not in prose mode', !mm.inputs.prose && mm.blocks.every((b) => !b.prose))
}
await vite.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('A3 PROSE FAILED:'); failures.forEach((f) => console.log(' - ' + f)); process.exit(1) }
console.log('A3 prose: all checks passed')

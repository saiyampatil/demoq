// Ice Cream's report prose: every number in it is a seed value, the stricter validator rules hold, the executive summary uses only accepted
// items, word counts are in range, and every other study is untouched.   node tests/a3-prose.mjs
import { createServer } from 'vite'
import { readFileSync } from 'node:fs'
const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' })
const m = (p) => vite.ssrLoadModule(p)
const cb = await m('/src/state/codebook.ts'), sess = await m('/src/mock/sessions.ts'), sd = await m('/src/state/seedDecisions.ts'), rb = await m('/src/state/reportBlocks.ts'), ri = await m('/src/state/reportInputs.ts'), rs = await m('/src/state/reportSummary.ts'), rp = await m('/src/state/reportProse.ts'), fx = await m('/src/state/reportFixture.ts'), ice = await m('/src/mock/iceCream.ts'), sa = await m('/src/mock/studyAnalysis.ts')
await m('/src/mock/iceCream/report.ts'); await m('/src/mock/report.ts')
const sg = await m('/src/state/signals.ts'), cnm = await m('/src/state/concepts.ts'), pet = await m('/src/mock/petFood.ts')
const rpS = await m('/src/state/report.ts')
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
ok('the pick paragraph states what the seed has: the leader in words, 8 / 7 / 5 over one base of 20, parents 5 Cookie, adults 6 Caramel', (() => { const t = text(d.blocks.find((b) => b.id === 'q:iq-pick').lines); return /Salted Caramel Swirl was picked first by more people than any other flavour/.test(t) && /Of the 20 people, 8 picked Salted Caramel Swirl first, 7 Cookie Dough Crunch and 5 Mango Lassi/.test(t) && /Among the 8 parents, 5 picked Cookie Dough Crunch first/.test(t) && /Among the 12 adults without children, 6 picked Salted Caramel Swirl first/.test(t) })())
ok('a guide paragraph carries at most 5 “n of N” figures', d.blocks.filter((b) => b.kind === 'question').every((b) => rs.figureCount(text(b.lines)) <= 5))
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
const figuresIn = (ls) => ls.reduce((c, l) => c + rs.figureCount(l.text), 0)
{
  const s = d.summary
  const part = (k) => s.lines.filter((l) => l.part === k)
  ok('default: the sections are the study, what we found and how firm this is (no headline, because no leading flavour is accepted yet)', part('headline').length === 0 && part('study').length === 3 && part('found').length >= 1 && part('firm').length === 2, s.lines.map((l) => l.part))
  ok('default: only the accepted items are used: Cookie by rank, “safe choice”; no Caramel or Mango sentence', /Cookie Dough Crunch ranked second on all three measures/.test(text(s.lines)) && /safe choice/.test(text(s.lines)) && !/Salted Caramel Swirl ranked/.test(text(s.lines)) && !/Mango Lassi ranked/.test(text(s.lines)) && !/Parents choose/.test(text(s.lines)))
  ok('default: fewer accepted items, so a shorter summary, within the hard cap', s.words < rp.PROSE_SUMMARY.aim[0] && s.words <= rp.PROSE_SUMMARY.cap, s.words)
  const study = text(part('study'))
  ok('the study: client and decision, what was tested with N, mode and groups, what each person did', study === 'Scoop & Co is deciding which of three new tub ice cream flavours to pick first for a spring launch. The study tested Salted Caramel Swirl, Mango Lassi and Cookie Dough Crunch with 20 people in AI-led interviews, 8 parents and 12 adults without children. Each person gave a first reaction to all three, chose one to take home and answered two short surveys.', study)
  ok('how firm this is: the thin questions by name, and that comparisons are directional, with no figures', text(part('firm')) === 'Two of the eight guide questions have too little evidence to report: what they would expect to pay and when they would eat it. The comparisons between groups rest on fewer than 10 people each and are directional.' && figuresIn(part('firm')) === 0, text(part('firm')))
  ok('the implications are not part of the summary', !s.lines.some((l) => /implication/i.test(l.text)))
}
{
  fx.applyA2Accepted(S, basis, 'Maya Ortiz')
  const f = model(); const s = f.summary
  const part = (k) => s.lines.filter((l) => l.part === k)
  const rows = cnm.conceptRows(cb.getCodebook(S), basis).rows
  ok('fixture: the summary is 200 to 280 words and under the hard cap', s.words >= rp.PROSE_SUMMARY.aim[0] && s.words <= rp.PROSE_SUMMARY.aim[1] && s.words <= rp.PROSE_SUMMARY.cap, s.words)
  const head = part('headline')[0]
  ok('the headline is one sentence of at most 30 words, with no digits and no label', part('headline').length === 1 && words(head.text) <= 30 && !/\d/.test(head.text), head?.text)
  ok('the headline names the flavour that leads on first picks and on the choice to take home, and the one that leads on warmest reactions', (() => { const lead = (m) => rows.filter((r) => r.ranks[m] === 1).map((r) => r.name); return head.text === `${lead('said')[0]} was picked first and chosen to take home more often than any other flavour, while ${lead('showed')[0]} drew the warmest first reactions on video.` && lead('said')[0] === lead('did')[0] })(), head?.text)
  ok('every rank sentence matches the ranks computed from the numbers', (() => {
    const sentences = part('found').filter((l) => / ranked /.test(l.text))
    if (sentences.length !== 3) return false
    return rows.every((r) => { const l = sentences.find((x) => x.text.startsWith(r.name)); const want = rp.rankSentence(rows, r); return l && want && l.text === want.text })
  })())
  ok('the rank words are right: Caramel first, first, last; Mango last, last, first; Cookie second on all three', (() => { const t = text(part('found')); return /Salted Caramel Swirl ranked first on first picks and on the choice to take home, and last on warmest first reactions among people on video\./.test(t) && /Mango Lassi ranked first on warmest first reactions among people on video, and last on first picks and on the choice to take home\./.test(t) && /Cookie Dough Crunch ranked second on all three measures\./.test(t) })())
  ok('a tie says tied', (() => { const fake = rows.map((r, i) => ({ ...r, ranks: { ...r.ranks, said: i < 2 ? 1 : 3 } })); return /tied for first on first picks/.test(rp.rankSentence(fake, fake[0]).text) && /and last on first picks/.test(rp.rankSentence(fake, fake[2]).text) })())
  ok('the digits budget: what we found carries at most 2 “n of N” figures, and the firmness paragraph none', figuresIn(part('found')) <= 2 && figuresIn(part('firm')) === 0, figuresIn(part('found')))
  ok('at most one theme sentence and one group-comparison sentence', part('found').filter((l) => l.source.type === 'theme').length <= 1 && part('found').filter((l) => l.source.type === 'tension').length <= 1)
  ok('a group comparison is stated in words', /Parents and adults without children picked different flavours first\./.test(text(part('found'))))
  ok('the generator trims a paragraph that is over the digits budget or the hard cap, and always keeps one', (() => { const ln = (t) => ({ id: t, text: t }); const three = [ln('3 of 7 people said it.'), ln('4 of 9 people said it.'), ln('1 of 5 people said it.')]; const long = [ln(Array(120).fill('w').join(' ')), ln(Array(120).fill('w').join(' '))]; return rp.trimFound([...three], 0).length === 2 && rp.trimFound([...long], 100).length === 1 && rp.trimFound([...long], 0).length === 2 && rp.trimFound([ln('3 of 7 x.')], 0, 1, 0).length === 1 })())
  ok('a headline over 30 words is blocked, not shown', (() => { const acc = { ...f.accepted, concepts: f.accepted.concepts.map((c) => ({ ...c, name: Array(20).fill('Long').join(' ') + ' ' + c.name })) }; const rws = rows.map((r) => ({ ...r, name: Array(20).fill('Long').join(' ') + ' ' + r.name })); const r = rp.proseSummary(f.inputs, acc, f.rows, { choice: true, concepts: rws }); return !r.lines.some((l) => l.part === 'headline') && r.blocked.some((x) => x.id === 'exec-headline' && x.problems.some((p) => /Over 30 words/.test(p))) })())
  ok('the digits budget is enforced: a paragraph over it is flagged', rs.overBudget([{ text: '3 of 7 people said it.' }, { text: '4 of 9 people said it.' }, { text: '1 of 5 people said it.' }], 2) && !rs.overBudget([{ text: '3 of 7 people said it.' }], 2))
  ok('sentences with no digits may use “and”, “while” and “but”', rs.checkLine({ text: 'Caramel led on first picks, while Mango led on reactions, but both were close.', tag: 'Analysis', source: { type: 'brief', section: 'objective' }, facts: ['x'] }, { prose: true }).length === 0)
  ok('rank words must come from the numbers: no sentence is made from a measure that is not there', rp.rankSentence(rows.map((r) => ({ ...r, ranks: {} })), rows[0]) === undefined)
}

// ═══ what an approval stands on: facts, not wording ═══
{
  const L = (text, over = {}) => ({ id: 'a', text, parts: [], tag: 'Analysis', source: { type: 'concept', id: 'x', name: 'x' }, ...over })
  const fp = (lines) => rb.blockFingerprint({ kind: 'concepts', lines })
  ok('changing the template wording does not change the fingerprint', fp([L('7 of 20 people chose Cookie to take home.')]) === fp([L('For Cookie Dough Crunch, 7 of 20 people chose it to take home.')]) && fp([L('Cookie ranked second on all three measures.', { values: 'said:2' })]) === fp([L('Cookie Dough Crunch came second on every measure.', { values: 'said:2' })]))
  ok('changing a fact value changes the fingerprint', fp([L('10 of 20 chose it.')]) !== fp([L('9 of 20 chose it.')]) && fp([L('x', { values: 'said:1' })]) !== fp([L('x', { values: 'said:2' })]))
  ok('adding or removing a sentence changes it, and the Researcher’s own wording does count', fp([L('a 1')]) !== fp([L('a 1'), L('b 2', { id: 'b' })]) && fp([L('mine', { edited: true })]) !== fp([L('mine changed', { edited: true })]))
  // Through the real model: approve, then reword the generator's output only.
  fresh(); const m1 = model(); let rep = rpS.approveBlock(rpS.newReport(S), m1.blocks[0], { by: 'x' })
  const reworded = rb.reportModel({ studyId: S, doc: cb.getCodebook(S), basis, inputs: ri.reportInputs({ studyId: S, client: 'Scoop and Co', brief: seed.brief, guide: seed.guide, basis, excluded: 2 }), report: rep })
  ok('a different client spelling (wording only) leaves an approved summary Approved', reworded.blocks[0].status === 'Approved' && reworded.blocks[0].newerDraft === true, [reworded.blocks[0].status, reworded.blocks[0].newerDraft])
  const changed = (() => { fx.applyA2Accepted(S, basis, 'x'); return model() })()
  rep = rpS.approveBlock(rpS.newReport(S), (() => { fresh(); return model() })().blocks[1], { by: 'x' })
  ok('a changed fact marks it Out of date, and only the changed sentences are listed', (() => { fx.applyA2Accepted(S, basis, 'x'); const mm = rb.reportModel({ studyId: S, doc: cb.getCodebook(S), basis, inputs: ri.reportInputs({ studyId: S, client: ice.ICE_RECORD.client, brief: seed.brief, guide: seed.guide, basis, excluded: 2 }), report: rep }); const b = mm.blocks.find((x) => x.id === 'concepts'); const ch = rb.changedLines(b.was, b.lines); return b.status === 'Out of date' && ch.length === 2 && ch.every((c) => c.now && !c.was) })())
  void changed
}

// ═══ nothing else changed: Pet Food's report is byte-identical to the snapshot taken before the prose was written ═══
{
  const PET = 'pet-food-churn'
  const ps = pet.seedPetFood()
  const pacc = sess.STUDY_SEEDS[PET].filter((x) => x.variant === 'done' && x.review.status === 'Accepted').map((x) => ({ id: sess.sessionIdOf(x), participantId: x.participant }))
  const pb = cb.basisOf(pacc); cb.ensureCodebook(PET, pacc.map((a) => a.id)); sd.ensureSeedDecisions(PET, pb)
  const mm = rb.reportModel({ studyId: PET, doc: cb.getCodebook(PET), basis: pb, inputs: ri.reportInputs({ studyId: PET, client: pet.PET_RECORD?.client, brief: ps.brief, guide: ps.guide, basis: pb, excluded: 0 }) })
  // Fingerprints now hash facts, not wording, for every study, so they are left out; every word of every block is compared.
  const strip = (bs) => JSON.stringify(bs.map((b) => ({ ...b, decision: undefined, fingerprint: undefined, newerDraft: undefined })), null, 1)
  ok('Pet Food’s blocks and lines are byte-identical to before (everything but the fingerprint)', strip(mm.blocks) === strip(JSON.parse(readFileSync('tests/fixtures/pet-report-before-prose.json', 'utf8'))))
  ok('Pet Food is not in prose mode', !mm.inputs.prose && mm.blocks.every((b) => !b.prose))
}
await vite.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('A3 PROSE FAILED:'); failures.forEach((f) => console.log(' - ' + f)); process.exit(1) }
console.log('A3 prose: all checks passed')

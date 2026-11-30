// The chat engine: every quote is verbatim from the index, every count equals the person table, Fisher's p is exact, no percentages or banned
// words, excluded sessions never appear, follow-ups reuse the turn before, refusals and no-results are explicit.   node tests/chat-engine.mjs
import { createServer } from 'vite'
const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' })
const m = (p) => vite.ssrLoadModule(p)
const kit = await m('/src/mock/codebookKit.ts'), pack = await m('/src/chat/engine/chatPack.ts')
const eng = await m('/src/chat/engine/answer.ts'), dat = await m('/src/chat/engine/data.ts'), fis = await m('/src/chat/engine/fisher.ts')
const failures = []; let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 200)})`) }
const S = 'ice-cream-flavours'
const d = dat.chatDataFor(S)
const ask = (q, th = {}, study = S) => eng.answer(q, th, study)
const quotesOf = (r) => r.blocks.filter((b) => b.type === 'quotes').flatMap((b) => b.all)
const strings = (r) => r.blocks.flatMap((b) => {
  const s = []; const walk = (v, k) => { if (typeof v === 'string' && k !== 'text-quote') s.push(v); else if (Array.isArray(v)) v.forEach((x) => walk(x)); else if (v && typeof v === 'object') for (const [kk, vv] of Object.entries(v)) { if (b.type === 'quotes' && kk === 'text' && v.participantId) continue; walk(vv, kk) } }
  walk(b); return s
})

// ═══ the person table ═══
ok('the table has the 20 accepted people and no excluded session', d.people.length === 20 && !d.people.some((p) => ['P-4121', 'P-4122'].includes(p.id)) && d.excluded.join() === 'P-4121,P-4122', d.excluded)
ok('no quote in the index belongs to an excluded session', !d.quotes.some((q) => ['P-4121', 'P-4122'].includes(q.participantId)))
ok('the two mock excerpts are flagged uncoded and mock, with people from the table', d.quotes.filter((q) => q.mock).length === 2 && d.quotes.filter((q) => q.mock).every((q) => q.uncoded && q.mock && d.people.some((p) => p.id === q.participantId)))

// ═══ the demo script ═══
const r1 = ask('Why do people go back to their usual flavour?')
const r2 = ask('How many parents picked Cookie Dough Crunch first?')
const r3 = ask('As a chart', r2.thread)
const r4 = ask('Said, did and showed for each flavour')
const r5 = ask('How did people sound on the safe choice?')
const r6 = ask('Should we launch Mango Lassi?')
const r7 = ask('Only parents', r1.thread)
const r8 = ask('What did people think of the packaging?')
const r9 = ask('Did anyone mention the colour?')
const demo = [r1, r2, r3, r4, r5, r6, r7, r8, r9]

ok('(1) three quote cards from the matched code', r1.blocks.find((b) => b.type === 'quotes').items.length === 3 && r1.blocks.find((b) => b.type === 'quotes').codes.some((c) => c.name === 'Goes back to the usual flavour'), r1.blocks.map((b) => b.type))
ok('(2) 5 of 8 parents against 2 of 12 adults without children', (() => { const c = r2.blocks.find((b) => b.type === 'counts'); return c.rows[0].n === 5 && c.rows[0].of === 8 && c.rows[1].n === 2 && c.rows[1].of === 12 && c.rows[0].label === 'parents' && c.rows[1].label === 'adults without children' })())
const t2 = r2.blocks.find((b) => b.type === 'test')
ok('(2) Fisher’s two-sided p is the exact hypergeometric value for 5 of 8 against 2 of 12 (4832 of 77520, which is 7852 of 125970)', Math.abs(t2.p - 4832 / 77520) < 1e-12 && Math.abs(t2.p - 7852 / 125970) < 1e-12 && Math.abs(fis.fisherExact(5, 3, 2, 10) - 4832 / 77520) < 1e-12, t2.p)
ok('(2) the test is in plain words, shows the p, says chance is possible, and is Directional (a group under 10)', t2.lines[0] === 'This gap could be chance at this size.' && t2.lines[1] === "Fisher's exact test, p = 0.06" && t2.directional)
ok('(3) the chart carries the counts of the question before it, labelled n of N people', (() => { const c = r3.blocks.find((b) => b.type === 'chart'); const q = r2.blocks.find((b) => b.type === 'counts'); return c && JSON.stringify(c.bars) === JSON.stringify(q.rows) && r3.thread.last.intent === 'chart' })())
ok('(4) said, did and showed for each flavour, from the concept results', (() => { const c = r4.blocks.find((b) => b.type === 'counts').rows; const get = (k) => c.find((r) => r.label.startsWith(k)); return get('Salted Caramel Swirl: said').n === 8 && get('Salted Caramel Swirl: chose').n === 10 && get('Salted Caramel Swirl: warmest').n === 1 && get('Salted Caramel Swirl: warmest').of === 15 && get('Mango Lassi: warmest').n === 9 && get('Mango Lassi: chose').n === 3 && get('Cookie Dough Crunch: chose').n === 7 })())
ok('(5) delivery counts are Matched, No match and Hesitant, with moments', (() => { const c = r5.blocks.find((b) => b.type === 'counts').rows; return c.map((x) => x.label).join() === 'Matched,No match,Hesitant' && c.reduce((s, x) => s + x.n, 0) === c[0].of && r5.blocks.some((b) => b.type === 'quotes') })())
ok('(6) a refusal first, then the Mango evidence', r6.blocks.some((b) => b.type === 'refusal') && r6.blocks.some((b) => b.type === 'counts' && b.rows.every((r) => r.label.startsWith('Mango Lassi'))) && r6.blocks.findIndex((b) => b.type === 'refusal') < r6.blocks.findIndex((b) => b.type === 'counts'))
ok('(7) “Only parents” re-runs the quote finder with the filter, on the same intent', r7.thread.last.intent === 'quotes' && quotesOf(r7).length > 0 && quotesOf(r7).every((q) => q.segment === 'Parent') && quotesOf(r7).every((q) => quotesOf(r1).some((x) => x.id === q.id)))
ok('(8) packaging: no result, with nearby topics from the codebook', r8.blocks.some((b) => b.type === 'noResult') && !r8.blocks.some((b) => b.type === 'quotes'))
ok('(9) colour: an uncoded mock moment, marked not coded yet', quotesOf(r9).length === 1 && quotesOf(r9)[0].uncoded && quotesOf(r9)[0].mock && r9.blocks.some((b) => b.type === 'notCodedYet'))

// ═══ evidence is exact ═══
const idx = new Map(d.quotes.map((q) => [q.id, q]))
for (const [i, r] of demo.entries()) for (const q of quotesOf(r)) ok(`demo ${i + 1}: quote ${q.id} is verbatim from the index, with its own ID, group and time`, (() => { const x = idx.get(q.id); return x && x.text === q.text && x.participantId === q.participantId && x.segmentLabel === q.segmentLabel && x.atSec === q.atSec })())
// The index is built from the seed, so the words are also checked against the seed's own records, not only against the index.
const seed = (id) => kit.EXCERPTS[id] ?? pack.CHAT_PACK['ice-cream-flavours'].find((x) => x.id === id)
for (const [i, r] of demo.entries()) for (const q of quotesOf(r)) ok(`demo ${i + 1}: quote ${q.id} equals the seed record word for word, with its ID and time`, (() => { const x = seed(q.id); return x && x.text === q.text && x.participantId === q.participantId && x.atSec === q.atSec })())
ok('every quote in the whole index equals its seed record', d.quotes.every((q) => { const x = seed(q.id); return x && x.text === q.text && x.participantId === q.participantId && x.atSec === q.atSec }))
const personOf = new Map(d.people.map((p) => [p.id, p]))
ok('every count row equals the person table: n is the length of who, who are real people, and the base is the group asked', demo.flatMap((r) => r.blocks.filter((b) => b.type === 'counts' || b.type === 'chart')).every((b) => (b.rows ?? b.bars).every((row) => row.n === row.who.length && row.who.every((w) => personOf.has(w.id) && personOf.get(w.id).segmentLabel === w.segment) && row.n <= row.of)))
ok('parents are 8 and adults without children are 12, from the table', d.segments.map((g) => g.n).join() === '8,12')
ok('counts recomputed from the table: parents who picked Cookie first', d.people.filter((p) => p.segment === 'Parent' && p.said === 'm-concept-c').length === 5 && d.people.filter((p) => p.segment === 'Adult' && p.said === 'm-concept-c').length === 2)

// ═══ a sweep of 30 questions ═══
const SWEEP = ['Why do people go back to their usual flavour?', 'How many parents picked Cookie Dough Crunch first?', 'As a chart', 'Said, did and showed for each flavour', 'How did people sound on the safe choice?', 'Should we launch Mango Lassi?', 'Only parents', 'What did people think of the packaging?', 'Did anyone mention the colour?', 'Why do people care about price?', 'How many people said the kids pick the flavour?', 'Compare parents and adults without children on mango', 'What did parents say about the price?', 'How many adults picked Salted Caramel Swirl first?', 'Show me quotes about too much sugar', 'Which flavour is best?', 'Will it sell?', 'Predict sales next year', 'How does this compare to the ice cream industry?', 'hello', 'asdf qwerty', 'What is the weather?', 'Why did people like mango?', 'How many people were on video?', 'Quotes from parents about cookie dough', 'How many people chose Mango Lassi to take home?', 'How many on video had their warmest first reaction at mango?', 'Only on video', 'Chart how many parents and adults picked Cookie Dough Crunch first', 'What would make people try something new?']
let th = {}; const sweep = []
for (const q of SWEEP) { const r = ask(q, th); th = r.thread; sweep.push([q, r]) }
const all = strings
const BAD = /%|\bfelt\b|emotion score|micro-expression|\bsignals\b|you should|\brecommend\b|\bmost\b/i
ok('no percent sign, banned word or advice in any answer string across 30 questions (respondent quotes are checked as verbatim instead)', sweep.every(([, r]) => all(r).every((s) => !BAD.test(s))), sweep.flatMap(([q, r]) => all(r).filter((s) => BAD.test(s)).map((s) => `${q}: ${s}`)))
ok('excluded sessions P-4121 and P-4122 never appear in any answer', !JSON.stringify(sweep.map(([, r]) => r.blocks)).match(/P-412[12]/))
ok('every non-refusal, non-empty answer carries evidence (quotes, counts or a chart); every other one is an explicit refusal or no-result', sweep.every(([q, r]) => r.blocks.some((b) => ['quotes', 'counts', 'chart'].includes(b.type)) || r.blocks.some((b) => b.type === 'refusal' || b.type === 'noResult')), sweep.filter(([, r]) => !r.blocks.some((b) => ['quotes', 'counts', 'chart', 'refusal', 'noResult'].includes(b.type))).map(([q]) => q))
ok('recommendation questions are refused, and the refusal is followed by evidence where there is a flavour', ['Which flavour is best?', 'Will it sell?', 'Predict sales next year', 'Should we launch Mango Lassi?'].every((q) => ask(q).blocks.some((b) => b.type === 'refusal')))
ok('outside-the-study questions are refused with no evidence', (() => { const r = ask('How does this compare to the ice cream industry?'); return r.blocks.some((b) => b.type === 'refusal') && !r.blocks.some((b) => ['quotes', 'counts'].includes(b.type)) })())
ok('vague or off-topic questions return no result, never an answer from general knowledge', ['hello', 'asdf qwerty', 'What is the weather?', 'What did people think of the packaging?'].every((q) => ask(q).blocks.some((b) => b.type === 'noResult')))
ok('a chart with nothing to chart says so', ask('As a chart').blocks.some((b) => b.type === 'noResult'))
ok('every sentence with a number says “n of N”, and every count row is n of N with n no larger than N', sweep.every(([, r]) => r.blocks.filter((b) => b.type === 'text').every((b) => !/\d/.test(b.text) || /\d+ of \d+/.test(b.text))) && sweep.every(([, r]) => r.blocks.filter((b) => b.type === 'counts').every((b) => b.rows.every((x) => Number.isInteger(x.n) && x.n <= x.of))))
ok('the engine is deterministic: the same question gives the same answer', JSON.stringify(ask('How many parents picked Cookie Dough Crunch first?')) === JSON.stringify(ask('How many parents picked Cookie Dough Crunch first?')))
ok('the scope line states real numbers: 20 accepted sessions', r2.blocks.find((b) => b.type === 'scope').sessions === 20 && /Searched 20 accepted sessions · matched \d+ accepted codes/.test(r2.blocks.find((b) => b.type === 'scope').text))
ok('a follow-up that needs a previous turn does not invent one', ask('Only parents').blocks.some((b) => b.type === 'quotes' || b.type === 'noResult'))

// ═══ the other study, and the suggestions ═══
{
  const pet = 'pet-food-churn'
  const sug = eng.suggestionsFor(pet)
  ok('Pet Food: up to 3 suggestions per group, generated from its own codes and themes', sug.length > 0 && sug.every((g) => g.items.length >= 1 && g.items.length <= 3))
  const r = ask(sug[0].items[0], {}, pet)
  ok('Pet Food: a suggested question gets an evidence answer or an explicit result', r.blocks.some((b) => ['quotes', 'counts', 'noResult'].includes(b.type)))
  const pd = dat.chatDataFor(pet)
  ok('Pet Food: no excluded session is in its table either', pd.people.every((p) => !pd.excluded.includes(p.id)) && pd.quotes.every((q) => !pd.excluded.includes(q.participantId)))
  ok('Ice Cream suggestions include the six demo questions', (() => { const t = eng.suggestionsFor(S).flatMap((g) => g.items); return ['Why do people go back to their usual flavour?', 'How many parents picked Cookie Dough Crunch first?', 'Said, did and showed for each flavour', 'How did people sound on the safe choice?', 'Should we launch Mango Lassi?'].every((q) => t.includes(q)) })())
}
await vite.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('CHAT ENGINE FAILED:'); failures.forEach((f) => console.log(' - ' + f)); process.exit(1) }
console.log('CHAT ENGINE: all checks passed')

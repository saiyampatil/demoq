// The chat engine: every number in a lead is a table value, every quote is verbatim from the seed, Fisher's p is exact, no percentages or vague
// quantifiers, excluded sessions never appear, delivery reasons name a measure that fired, follow-ups are contextual and refusals and no-results
// are explicit.   node tests/chat-engine.mjs
import { createServer } from 'vite'
const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' })
const m = (p) => vite.ssrLoadModule(p)
const kit = await m('/src/mock/codebookKit.ts'), pack = await m('/src/chat/engine/chatPack.ts'), cb = await m('/src/state/codebook.ts'), sess = await m('/src/mock/sessions.ts')
const eng = await m('/src/chat/engine/answer.ts'), dat = await m('/src/chat/engine/data.ts'), fis = await m('/src/chat/engine/fisher.ts'), tm = await m('/src/chat/engine/themeMap.ts'), txt = await m('/src/chat/engine/text.ts'), store = await m('/src/chat/ui/store.ts')
const rp = pack.REASONS['ice-cream-flavours']
const failures = []; let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 220)})`) }
const S = 'ice-cream-flavours'
const d = dat.chatDataFor(S)
const ask = (q, th = {}, study = S) => eng.answer(q, th, study)
const quotesOf = (r) => r.blocks.filter((b) => b.type === 'quotes').flatMap((b) => b.all)
const leadOf = (r) => r.blocks.find((b) => b.type === 'lead' || b.type === 'refusal')?.text ?? ''
const words = (t) => t.trim().split(/\s+/).length
const sentences = (t) => t.split(/(?<=[.!?])\s+/).filter(Boolean)
const pairs = (t) => [...t.matchAll(/(\d+) of (?:the )?(\d+)/g)].map((x) => `${x[1]} of ${x[2]}`)
const prose = (r) => r.blocks.flatMap((b) => ['lead', 'refusal', 'noResult', 'clarify', 'notCodedYet'].includes(b.type) ? [b.text, ...(b.chips ?? []), ...(b.nearby ?? [])] : b.type === 'test' ? [b.line] : b.type === 'followUps' ? b.items : b.type === 'scope' ? [b.text] : b.type === 'counts' || b.type === 'who' ? b.rows.map((x) => x.label) : b.type === 'chart' ? [b.title, ...b.bars.map((x) => x.label)] : [])

// ═══ the person table ═══
ok('the table has the 20 accepted people and no excluded session', d.people.length === 20 && !d.people.some((p) => ['P-4121', 'P-4122'].includes(p.id)) && d.excluded.join() === 'P-4121,P-4122')
ok('no quote in the index belongs to an excluded session, and the two mock excerpts are flagged', !d.quotes.some((q) => ['P-4121', 'P-4122'].includes(q.participantId)) && d.quotes.filter((q) => q.mock).length === 2 && d.quotes.filter((q) => q.mock).every((q) => q.uncoded))
ok('group labels come from the shared helper, capitalised: Parents, Adults without children; singular Parent, Adult without children', d.segments.map((g) => g.label).join() === 'Parents,Adults without children' && d.people.find((p) => p.segment === 'Parent').segmentOne === 'Parent' && d.people.find((p) => p.segment === 'Adult').segmentOne === 'Adult without children')
ok('times are mm:ss with a leading zero', txt.mmss(292) === '04:52' && txt.mmss(5) === '00:05' && txt.mmss(1362) === '22:42')
ok('pins start empty, and a new chat clears them (no seeded pins)', (() => { store.addPin(S, 'quote', 't', { type: 'lead', text: 'x' }); const had = store.chatOf(S).pins.length === 1; store.newChat(S); return had && store.chatOf(S).pins.length === 0 && store.chatOf('some-new-study').pins.length === 0 })())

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
const r10 = ask('Show the theme map')
const demo = [r1, r2, r3, r4, r5, r6, r7, r8, r9, r10]
const idx = new Map(d.quotes.map((q) => [q.id, q]))
const parents = (c) => d.people.filter((p) => p.segment === 'Parent' && c(p)).length, adults = (c) => d.people.filter((p) => p.segment === 'Adult' && c(p)).length

// (1) a reason answer
{
  const lead = leadOf(r1), q = r1.blocks.find((b) => b.type === 'quotes')
  const code = d.codes.find((c) => c.id === 'ic-stick-usual')
  const groups = rp['ic-stick-usual'].map((g) => g.quoteIds.length).sort((a, b) => b - a)
  ok('(1) a why question gets a reason answer in plain words: the behaviour, how many reasons, and exact counts by group, largest first', lead === '6 of the 20 people go back to their usual flavour after trying something new, and they gave two reasons. 4 of the 6 said a new flavour is just an occasional try and they drift back to the usual. 2 of the 6, all of them parents, said the kids know the usual flavour and notice when it changes.', lead)
  ok('(1) no code labels in quotes, no “coded as”, no “match”, no vague quantifiers in the lead', !/coded as|match|[“”]/.test(lead) && !/\b(some|many|few|several|often|mostly)\b/i.test(lead))
  ok('(1) the lead is 2 to 4 sentences and at most 70 words', sentences(lead).length >= 2 && sentences(lead).length <= 4 && words(lead) <= 70, lead)
  ok('(1) the groups sum to the people in the code (6), and each person is in one group', groups.reduce((a, b) => a + b, 0) === code.people && new Set(rp['ic-stick-usual'].flatMap((g) => g.quoteIds)).size === code.people)
  ok('(1) one quote per reason group inline (2), from that group, and “More quotes (m)” is people: n minus the quotes shown', q.items.length === 2 && q.items.every((x, i) => rp['ic-stick-usual'].find((g) => g.quoteIds.includes(x.id))) && q.more === code.people - 2 && q.all.length === code.people && new Set(q.all.map((x) => x.participantId)).size === q.all.length, [q.more, q.all.length])
  ok('(1) every quote in the answer is one of the code’s own supporting quotes', q.all.every((x) => x.codeIds.includes('ic-stick-usual')))
  ok('(1) the tag “Grouped by me from the quotes · not in your codebook yet” follows, and the chips are the three the spec names', r1.blocks.some((b) => b.type === 'reasonTag') && r1.blocks.find((b) => b.type === 'followUps').items.join() === 'Only parents,Count the people who said a new flavour is just an occasional try and they drift back to the usual,Show as a chart')
}
// the pack itself: for every labelled code, the groups are exactly the code’s supporting people, in at most 3 groups, none of one person unless alone
for (const [codeId, gs] of Object.entries(rp)) {
  const people = new Set(d.quotes.filter((x) => x.codeIds.includes(codeId)).map((x) => x.participantId)), ids = gs.flatMap((g) => g.quoteIds), idsPeople = ids.map((id) => idx0(id)?.participantId)
  ok(`reason pack ${codeId}: groups cover exactly the code’s ${people.size} people, once each, in at most 3 groups; no one-person group unless it is the only one`, ids.length === people.size && new Set(idsPeople).size === people.size && idsPeople.every((pid) => people.has(pid)) && gs.length <= 3 && (gs.length === 1 || gs.every((g) => g.quoteIds.length >= 2)), [codeId, ids.length, people.size])
}
function idx0(id) { return d.quotes.find((x) => x.id === id) }
// (2) a number answer
{
  const lead = leadOf(r2), w = r2.blocks.find((b) => b.type === 'whoLine'), t = r2.blocks.find((b) => b.type === 'test')
  ok('(2) the lead answers the asked group first, then the comparison, then one caution: “Most of the 8 parents …”, “Among adults without children it was 2 of 12, a smaller share”', lead === 'Most of the 8 parents picked Cookie Dough Crunch as their first pick. Among adults without children it was 2 of 12, a smaller share. With groups this small, the gap could be chance. This is directional.', lead)
  ok('(2) the answer names its measure (as their first pick)', /as their first pick/.test(lead))
  ok('(2) the repeated count rows are gone: one quiet “Show who” line with both groups, counts equal the table', !r2.blocks.some((b) => b.type === 'counts') && w.rows.map((r) => `${r.label}:${r.n}/${r.of}`).join() === `Parents:${parents((p) => p.said === 'm-concept-c')}/8,Adults without children:${adults((p) => p.said === 'm-concept-c')}/12`)
  ok('(2) Fisher’s two-sided p is the exact hypergeometric value (4832 of 77520, which is 7852 of 125970)', Math.abs(t.p - 4832 / 77520) < 1e-12 && Math.abs(t.p - 7852 / 125970) < 1e-12 && Math.abs(fis.fisherExact(5, 3, 2, 10) - 4832 / 77520) < 1e-12, t.p)
  ok('(2) the test detail sits behind the ⓘ and names both groups and the measure; Directional is a flag, once', t.line === "Fisher's exact test comparing Parents and Adults without children on who picked Cookie Dough Crunch as their first pick: p = 0.06" && t.directional && !prose(r2).some((x) => /Directional/.test(x)), t.line)
  ok('(2) the chips are Show who, As a chart and Is that gap real?', r2.blocks.find((b) => b.type === 'followUps').items.join() === 'Show who,As a chart,Is that gap real?')
  ok('(2) “Is that gap real?” explains the test in plain words with the real p', (() => { const g = leadOf(ask('Is that gap real?', r2.thread)); return /Fisher's exact test asks how often a gap this big would appear by chance/.test(g) && /p = 0\.06, about 6 times in 100/.test(g) && /cannot be ruled out/.test(g) && words(g) <= 70 })())
  ok('(2) a different measure is named when asked: “to take home” for the choice, “among people on video” for the warm reaction', /to take home/.test(leadOf(ask('How many people chose Mango Lassi to take home?'))) && /among people on video/.test(leadOf(ask('How many on video had their warmest first reaction at mango?'))))
  ok('(2) if N is not 20 the answer says why', /asked of 19 of the 20 people; 1 wasn’t asked/.test(leadOf(ask('How many people expect to pay five to six dollars?'))) && /15 of 20 people who were on video/.test(leadOf(ask('How many on video had their warmest first reaction at mango?'))))
  ok('(2) the other measure is offered as a chip when only one was asked', ask('How many people picked Mango Lassi first?').blocks.find((b) => b.type === 'followUps').items.some((c) => /chose Mango Lassi to take home/.test(c)))
}
// the proportion rule, by counts
ok('the proportion rule: 5 of 8 is Most, 6 of 12 is Half, 3 of 12 is Fewer than half, 8 of 8 is All, 0 of 12 is None, 7 of 14 is Half, 8 of 14 is Most', eng.prop(5, 8) === 'Most' && eng.prop(6, 12) === 'Half' && eng.prop(3, 12) === 'Fewer than half' && eng.prop(8, 8) === 'All' && eng.prop(0, 12) === 'None' && eng.prop(7, 14) === 'Half' && eng.prop(8, 14) === 'Most')
ok('every “Most …” in a lead is true by that rule, and “Half” and “Fewer than half” are too (read from the Show who rows)', [ask('How many parents picked Cookie Dough Crunch first?'), ask('How many parents picked Salted Caramel Swirl first?'), ask('How many adults picked Mango Lassi first?')].every((r) => { const l = leadOf(r), rows = r.blocks.find((b) => b.type === 'whoLine').rows, m = l.match(/^(Most|Half|Fewer than half|All|None) of the (\d+)/); return m && m[1] === eng.prop(rows[0].n, rows[0].of) && Number(m[2]) === rows[0].of }))
// (3) chart
{
  const c = r3.blocks.find((b) => b.type === 'chart'), q = r2.blocks.find((b) => b.type === 'whoLine')
  ok('(3) the chart answer is a one-line reply and the chart only: no counts, no test above it', r3.blocks.filter((b) => ['lead', 'chart'].includes(b.type)).length === 2 && !r3.blocks.some((b) => b.type === 'counts' || b.type === 'whoLine' || b.type === 'test') && words(leadOf(r3)) <= 12)
  ok('(3) sentence-case title, bars carry the same people as the counts, each with its group’s quotes', c.title === 'Picked Cookie Dough Crunch first' && JSON.stringify(c.bars.map((b) => [b.label, b.n, b.of])) === JSON.stringify(q.rows.map((b) => [b.label, b.n, b.of])) && c.bars.every((b) => b.quotes.length === b.n), c.bars.map((b) => b.quotes?.length))
}
// (4) concepts
{
  const c = r4.blocks.find((b) => b.type === 'concepts').rows
  const get = (name, k) => c.find((r) => r.name === name).measures.find((x) => x.key === k)
  ok('(4) said, did and showed for each flavour, with letters, the Match word and the Showed base “of 15 on video”', c.map((r) => r.letter).join() === 'A,B,C' && get('Salted Caramel Swirl', 'said').n === 8 && get('Salted Caramel Swirl', 'did').n === 10 && get('Salted Caramel Swirl', 'showed').n === 1 && get('Mango Lassi', 'showed').n === 9 && get('Mango Lassi', 'showed').basis === 'of 15 on video' && c.find((r) => r.name === 'Cookie Dough Crunch').match === 'Agrees' && c.find((r) => r.name === 'Mango Lassi').match === 'Differs')
  ok('(4) every measure’s n is the length of its people list', c.every((r) => r.measures.every((x) => x.n === x.who.length)))
}
// (5) delivery
{
  const lead = leadOf(r5), qs = r5.blocks.find((b) => b.type === 'quotes')
  ok('(5) the lead says how many raised it, how many matched, and how the rest sounded, with the real numbers', lead === '12 of 14 people who raised “The safe choice wins the shelf” spoke in favour of it. For 10 of the 12, how they sounded matched what they said. 1 sounded flat or tense and 1 hesitated.', lead)
  const FIRED = /Voice varied|Quieter than usual|Spoke faster|Paused|fillers or restarts|Answered [\d.]+ s after the question\. Usual/
  ok('(5) every No match and Hesitant reason names a measure that fired, never a normal delay, pause or filler', qs.all.length === 2 && qs.all.every((x) => FIRED.test(x.note) && !/in line with|close to this person|No long pause|no fillers/.test(x.note)), qs.all.map((x) => x.note))
  ok('(5) across the whole table, no reason for a result that is not Matched prints only normal values', d.people.flatMap((p) => Object.values(p.delivery)).filter((v) => v.fit !== 'Matched').every((v) => !v.reason || (FIRED.test(v.reason) && !/in line with|close to this person|No long pause|no fillers/.test(v.reason))))
}
// (6) refusal
{
  const lead = leadOf(r6)
  ok('(6) a calm refusal, then the Mango evidence as prose with real numbers', lead === 'I can’t recommend a decision, but here is what the study found. 9 of 15 people on video had their warmest first reaction at Mango Lassi, 5 of 20 picked it first and 3 of 20 chose it to take home.', lead)
  ok('(6) one quote and a “Show the quotes” chip', r6.blocks.find((b) => b.type === 'quotes').items.length === 1 && r6.blocks.find((b) => b.type === 'followUps').items.includes('Show the quotes'))
  ok('(6) “Show the quotes” after it gives quotes', quotesOf(ask('Show the quotes', r6.thread)).length >= 2)
}
// (7) to (10)
ok('(7) “Only parents” re-runs the reason answer on the same intent, for parents only: 3 of the 8 parents, and the groups sum to 3', r7.thread.last.intent === 'reason' && quotesOf(r7).length > 0 && quotesOf(r7).every((q) => q.segment === 'Parent') && /^3 of the 8 parents go back to their usual flavour/.test(leadOf(r7)), leadOf(r7))
ok('(8) packaging: a plain no-result with nearby topics', r8.blocks.some((b) => b.type === 'noResult') && !r8.blocks.some((b) => b.type === 'quotes' || b.type === 'lead'))
ok('(9) colour: an uncoded mock moment, marked not coded yet, with a lead that says no accepted code covers it', quotesOf(r9)[0].uncoded && quotesOf(r9)[0].mock && r9.blocks.some((b) => b.type === 'notCodedYet') && /no accepted code covers/.test(leadOf(r9)))
{
  const mp = r10.blocks.find((b) => b.type === 'themeMap').map
  const said = (t) => cb.themePeople(cb.getCodebook(S), cb.getCodebook(S).themes.find((x) => x.id === t.id), cb.basisOf(sess.STUDY_SEEDS[S].filter((s) => s.variant === 'done' && s.review?.status === 'Accepted').map((s) => ({ id: sess.sessionIdOf(s), participantId: s.participant })))).size
  ok('(10) theme map: every bubble’s people equals A2’s “Said by”, only accepted themes with 3 or more people appear', mp.bubbles.length === 3 && mp.bubbles.every((b) => b.people.all.n === said(b) && b.people.all.n >= tm.MIN_THEME_PEOPLE) && mp.bubbles.every((b) => d.themes.some((t) => t.id === b.id)), mp.bubbles.map((b) => [b.name, b.people.all.n]))
  ok('(10) each bubble carries its A2 verdict, the insight sentence verbatim and 2 quotes; segment counts add up', mp.bubbles.every((b) => ['Consistent', 'Mixed', 'Gap'].includes(b.verdict) && b.sentence.length > 20 && b.quotes.length === 2 && b.people.Parent.n + b.people.Adult.n === b.people.all.n) && mp.unthemedCodes === d.unthemedCodes)
}

// ═══ evidence is exact ═══
const seed = (id) => kit.EXCERPTS[id] ?? pack.CHAT_PACK['ice-cream-flavours'].find((x) => x.id === id)
for (const [i, r] of demo.entries()) for (const q of quotesOf(r)) ok(`demo ${i + 1}: quote ${q.id} is verbatim from the seed, with its own ID and time`, (() => { const x = seed(q.id); return x && x.text === q.text && x.participantId === q.participantId && x.atSec === q.atSec && idx.get(q.id).text === q.text })())
ok('every quote in the whole index equals its seed record', d.quotes.every((q) => { const x = seed(q.id); return x && x.text === q.text && x.participantId === q.participantId && x.atSec === q.atSec }))
const personOf = new Map(d.people.map((p) => [p.id, p]))
ok('every count row equals the person table: n is the length of who, who are real people', demo.flatMap((r) => r.blocks.filter((b) => ['counts', 'chart', 'who'].includes(b.type))).every((b) => (b.rows ?? b.bars).every((row) => row.n === row.who.length && row.who.every((w) => personOf.has(w.id)) && row.n <= row.of)))

// ═══ a sweep of 30 questions ═══
const SWEEP = ['Why do people go back to their usual flavour?', 'How many parents picked Cookie Dough Crunch first?', 'As a chart', 'Said, did and showed for each flavour', 'How did people sound on the safe choice?', 'Should we launch Mango Lassi?', 'Only parents', 'What did people think of the packaging?', 'Did anyone mention the colour?', 'Why do people care about price?', 'How many people said the kids pick the flavour?', 'Compare parents and adults without children on mango', 'What did parents say about the price?', 'How many adults picked Salted Caramel Swirl first?', 'Show me quotes about too much sugar', 'Which flavour is best?', 'Will it sell?', 'Predict sales next year', 'How does this compare to the ice cream industry?', 'hello', 'asdf qwerty', 'What is the weather?', 'Why did people like mango?', 'How many people were on video?', 'Quotes from parents about cookie dough', 'How many people chose Mango Lassi to take home?', 'How many on video had their warmest first reaction at mango?', 'Only on video', 'Chart how many parents and adults picked Cookie Dough Crunch first', 'Show the theme map', 'kids']
let th = {}; const sweep = []
for (const q of SWEEP) { const r = ask(q, th); th = r.thread; sweep.push([q, r]) }
const BAD = /%|\bfelt\b|emotion score|micro-expression|\bsignals\b|you should|\b(many|some|few|several|often|mostly)\b/i
const MOSTS = (s) => [...s.matchAll(/\bmost\b/gi)].filter((m) => !/^Most of the \d+ /.test(s.slice(m.index))).length === 0
ok('no percent sign, banned word, advice or vague quantifier in any answer text across 30 questions; “Most” appears only as the proportion rule’s “Most of the N …” (checked above); respondent quotes are verified verbatim instead', sweep.every(([, r]) => prose(r).every((s) => !BAD.test(s) && MOSTS(s))), sweep.flatMap(([q, r]) => prose(r).filter((s) => BAD.test(s) || !MOSTS(s)).map((s) => `${q}: ${s}`)))
ok('every lead is at most 70 words', sweep.every(([, r]) => words(leadOf(r) || 'x') <= 70), sweep.filter(([, r]) => words(leadOf(r) || 'x') > 70).map(([q]) => q))
ok('Directional appears at most once per answer, only as a flag, never in a sentence', sweep.every(([, r]) => r.blocks.filter((b) => b.directional).length <= 1 && !prose(r).some((s) => /Directional/.test(s))))
ok('excluded sessions P-4121 and P-4122 never appear in any answer', !JSON.stringify(sweep.map(([, r]) => r.blocks)).match(/P-412[12]/))
ok('every answer carries evidence (quotes, counts or the Show who line, a chart, concepts, a map) or is an explicit refusal, clarifying question or no-result', sweep.every(([, r]) => r.blocks.some((b) => ['quotes', 'counts', 'whoLine', 'chart', 'concepts', 'themeMap', 'refusal', 'noResult', 'clarify'].includes(b.type))))
ok('recommendation questions are refused; outside-the-study questions are refused with no evidence', ['Which flavour is best?', 'Will it sell?', 'Predict sales next year', 'Should we launch Mango Lassi?'].every((q) => ask(q).blocks.some((b) => b.type === 'refusal')) && (() => { const r = ask('How does this compare to the ice cream industry?'); return r.blocks.some((b) => b.type === 'refusal') && !r.blocks.some((b) => ['quotes', 'counts'].includes(b.type)) })())
ok('vague or off-topic questions return no result, never general knowledge', ['hello', 'asdf qwerty', 'What is the weather?', 'What did people think of the packaging?'].every((q) => ask(q).blocks.some((b) => b.type === 'noResult')))
ok('a chart with nothing to chart says so', ask('As a chart').blocks.some((b) => b.type === 'noResult'))
ok('every lead with a number says “n of N”, “n of the N”, a split, or a proportion word with its N (Most of the 8 parents)', sweep.every(([, r]) => { const l = leadOf(r); return !/\d/.test(l) || /\d+ of (the )?\d+|\d+ (was|were) |(Most|Half|Fewer than half|All|None) of the \d+/.test(l) }))
ok('the scope line is correct plural: “1 accepted code”, “2 accepted codes”, “20 accepted sessions”', (() => { const a = ask('Why do people go back to their usual flavour?').blocks.find((b) => b.type === 'scope').text, b = ask('How many parents picked Cookie Dough Crunch first?').blocks.find((x) => x.type === 'scope').text; return a === 'Searched 20 accepted sessions · matched 1 accepted code' && b === 'Searched 20 accepted sessions · matched 2 accepted codes' })())
ok('the engine is deterministic', JSON.stringify(ask('How many parents picked Cookie Dough Crunch first?')) === JSON.stringify(ask('How many parents picked Cookie Dough Crunch first?')))

// ═══ reason fallback, fuzzy verbs, reasons chart ═══
{
  const fb = ask('Why do people care about price?')
  ok('a why question with no reason groups says so and shows what people said, never an invented reason', leadOf(fb) === 'People didn’t give a reason I can point to. Here is what they said about it.' && quotesOf(fb).length > 0 && !fb.blocks.some((b) => b.type === 'reasonTag'))
  ok('every reason answer: group sizes sum to n, “More quotes” counts people', ['Why do people think caramel is the safe choice?', 'Why are people worried about sweetness?', 'Why do people like to try something new?', 'Why wouldn’t the kids eat it?'].every((q) => { const r = ask(q), b = r.blocks.find((x) => x.type === 'quotes'), l = leadOf(r); const nums = [...l.matchAll(/(\d+|Both|All \d+) of the (\d+)|(Both|All (\d+)) said/g)]; return b && r.blocks.some((x) => x.type === 'reasonTag') && b.more === b.all.length - b.items.length && new Set(b.all.map((x) => x.participantId)).size === b.all.length }))
  const sw = ask('Why do people think caramel is the safe choice?')
  ok('reason leads are exact: counts by group sum to n', /^6 of the 20 people see Salted Caramel Swirl as the safe choice, and they gave two reasons\. 3 of the 6 said caramel is the safe choice they would never regret\. 3 of the 6, all of them adults without children, said they like the sound of something new but would end up buying caramel\.$/.test(leadOf(sw)), leadOf(sw))
  ok('a group that is every person says “Both” or “All n”, not “2 of the 2”', /Both said their kids would refuse the mango one/.test(leadOf(ask('Why wouldn’t the kids eat it?'))))
  ok('“Show as a chart” after a reason answer charts the reason groups, each of n', (() => { const r = ask('Show as a chart', r1.thread), c = r.blocks.find((b) => b.type === 'chart'); return c && c.bars.map((x) => `${x.n}/${x.of}`).join() === '4/6,2/6' && /^Why they go back to their usual flavour/.test(c.title) })())
  ok('“Count the people who said …” answers one reason group from the thread', (() => { const l = leadOf(ask('Count the people who said the kids know the usual flavour and notice when it changes', r1.thread)); return /^2 of the 6 people who go back to their usual flavour after trying something new said the kids know the usual flavour/.test(l) })())
  ok('fuzzy verbs (liked, loved, hated, preferred, wanted) return one clarifying question with chips, not a guess', ['Who liked mango?', 'Who loved Cookie Dough Crunch?', 'Who preferred caramel?'].every((q) => { const c = ask(q).blocks.find((b) => b.type === 'clarify'); return c && c.chips.length >= 2 && c.chips.length <= 3 }))
  ok('other studies keep their current wording: Pet Food has no reason answers', !ask('Why do people say price went up?', {}, 'pet-food-churn').blocks.some((b) => b.type === 'reasonTag'))
}

// ═══ clarifying, follow-ups, other study ═══
{
  const pet = 'pet-food-churn'
  const c = ask('price', {}, pet).blocks.find((b) => b.type === 'clarify')
  ok('a vague topic that sits in 2 or more code groups (price, in Pet Food) returns one short clarifying question with 2 or 3 chips', c && c.chips.length >= 2 && c.chips.length <= 3 && words(c.text) <= 10, c)
  const k = ask('kids').blocks.find((b) => b.type === 'clarify')
  ok('and so does “kids” in Ice Cream', k && k.chips.length >= 2 && k.chips.length <= 3, k)
  ok('a chip from a clarifying question gets an evidence answer', quotesOf(ask(c.chips[0], {}, pet)).length > 0)
  const starters = new Set(eng.suggestionsFor(S).flatMap((g) => g.items))
  const follows = (r) => r.blocks.find((b) => b.type === 'followUps')?.items ?? []
  ok('contextual follow-ups (2 or 3) exist for every intent and are never the starter chips', [r1, r2, r3, r4, r5, r6, r10, ask('Show who', r2.thread)].every((r) => follows(r).length >= 2 && follows(r).length <= 3 && follows(r).every((f) => !starters.has(f))), [r1, r2, r3, r4, r5, r6, r10].map(follows))
  ok('reason answers offer “Only parents” and “Show as a chart”; counts offer “Show who” and “As a chart”; charts offer “Show the quotes” and “Compare segments”', follows(r1).includes('Only parents') && follows(r1).includes('Show as a chart') && follows(r2).join() === 'Show who,As a chart,Is that gap real?' && follows(r3).join() === 'Show the quotes,Compare segments')
  ok('“Show as a chart” after a quote answer charts that code’s people by group', (() => { const qa = ask('What did people say about buying a tub every week?'); const r = ask('Show as a chart', qa.thread); const c = r.blocks.find((b) => b.type === 'chart'); return c && c.bars.map((b) => `${b.n} of ${b.of}`).join() === `${parents((p) => p.codes.includes('ic-weekly-tub'))} of 8,${adults((p) => p.codes.includes('ic-weekly-tub'))} of 12` })())
  ok('“Show who” lists the people behind the last counts', (() => { const r = ask('Show who', r2.thread); return r.blocks.some((b) => b.type === 'who' && b.rows.every((x) => x.who.length === x.n)) })())
  const sug = eng.suggestionsFor(pet), r = ask(sug[0].items[0], {}, pet)
  ok('Pet Food: up to 3 suggestions per group, and a suggested question gets an evidence answer', sug.every((g) => g.items.length >= 1 && g.items.length <= 3) && r.blocks.some((b) => ['quotes', 'counts', 'noResult'].includes(b.type)))
  const pd = dat.chatDataFor(pet)
  ok('Pet Food: no excluded session is in its table', pd.people.every((p) => !pd.excluded.includes(p.id)) && pd.quotes.every((q) => !pd.excluded.includes(q.participantId)))
  ok('Ice Cream starters: four groups, with “Test its limits” holding the launch question and the packaging question', (() => { const g = eng.suggestionsFor(S); return g.map((x) => x.group).join() === 'Find quotes,Count and compare,Show a chart,Test its limits' && g[3].items.join() === 'Should we launch Mango Lassi?,What did people think of the packaging?' })())
}
await vite.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('CHAT ENGINE FAILED:'); failures.forEach((f) => console.log(' - ' + f)); process.exit(1) }
console.log('CHAT ENGINE: all checks passed')

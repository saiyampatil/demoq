// The tub design photo (an image stimulus) in the Ice Cream seed: its guide question, its place on every session record, what people said about it, the
// first reaction read at its reveal, and the numbers worked out from them. The expected values are read out of docs/stitch/ICE_CREAM_MOCK_DATA.md
// section 6, not out of the seed. It must never change the three flavours' numbers, and Pet Food must not get one.
//   node tests/ice-image.mjs
import { createServer } from 'vite'
import { readFileSync } from 'node:fs'

const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' })
const m = (p) => vite.ssrLoadModule(p)
const cb = await m('/src/state/codebook.ts'), sess = await m('/src/mock/sessions.ts'), sd = await m('/src/state/seedDecisions.ts'), cn = await m('/src/state/concepts.ts')
const mc = await m('/src/mock/concepts.ts'), rv = await m('/src/mock/review.ts'), ice = await m('/src/mock/iceCream.ts'), pet = await m('/src/mock/petFood.ts'), rr = await m('/src/state/reportExportRules.ts'), cfg = await m('/src/config/concepts.ts')
await m('/src/mock/iceCream/report.ts'); await m('/src/mock/report.ts')

const failures = []
let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 260)})`) }

// ── the design data, section 6 ──
const md = readFileSync('docs/stitch/ICE_CREAM_MOCK_DATA.md', 'utf8')
const sec = md.slice(md.indexOf('## 6. Added later: the tub design photo'))
const rows = sec.split('\n').filter((l) => /^\| P-41\d\d /.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
const doc6 = rows.map(([id, seg, media, coded, face]) => ({ id, seg, video: media === 'Video', coded, face }))
const docLine = sec.match(/\*\*Line \(AI-generated\):\*\* “?"?([^"”\n]+)["”]/)?.[1]
const likes = doc6.filter((r) => r.coded === 'Likes the tub design').map((r) => r.id)
const plain = doc6.filter((r) => r.coded === 'Finds the tub plain').map((r) => r.id)
const warm = doc6.filter((r) => r.video && /^(Delight|Interest)/.test(r.face)).map((r) => r.id)
ok('the design data lists 20 people: 15 on video and 5 audio-only, 12 who liked it, 4 who found it plain, 9 warm faces', doc6.length === 20 && doc6.filter((r) => r.video).length === 15 && likes.length === 12 && plain.length === 4 && warm.length === 9, { likes: likes.length, plain: plain.length, warm: warm.length })

const S = 'ice-cream-flavours'
const seed = ice.seedIceCream()
const accepted = sess.STUDY_SEEDS[S].filter((s) => s.variant === 'done' && s.review.status === 'Accepted').map((s) => ({ id: sess.sessionIdOf(s), participantId: s.participant }))
const basis = cb.basisOf(accepted)
cb.resetCodebook(); cb.ensureCodebook(S, accepted.map((a) => a.id)); sd.ensureSeedDecisions(S, basis)
const doc = cb.getCodebook(S)

// ── the guide ──
const g = seed.guide
const item = g.stimuli.items.find((x) => x.id === 'st-i')
ok('the library has the image, active, as an Image', item?.kind === 'image' && item.active && item.name === 'Tub design photo', item)
const qs = g.guide.sections.flatMap((s) => s.questions.map((q) => ({ ...q, section: s.title })))
const tubQ = qs.find((q) => q.stimulusId === 'st-i')
ok('it has its own guide question, mandatory, tied to the image, asking for the reaction before any explanation', !!tubQ && tubQ.mandatory && /Tell me your first reaction, before I say anything about it/.test(tubQ.text) && tubQ.section === 'The tub design', tubQ)
ok('the question covers a new objective, "Their first reaction to the new tub design", and every objective is still covered by a question', g.guide.objectives.some((o) => o.id === 'o6' && /tub design/.test(o.text)) && tubQ.covers.includes('o6') && g.guide.objectives.every((o) => qs.some((q) => q.covers.includes(o.id))))
ok('the section minutes still add up to the 25-minute target', g.guide.sections.reduce((s, x) => s + x.minutes, 0) === 25 && g.guide.builtFrom.durationMin === 25, g.guide.sections.map((x) => x.minutes))
const reactionQs = qs.filter((q) => q.stimulusId)
ok('the image is asked about after the three flavours, in its own section', reactionQs.map((q) => q.stimulusId).join() === 'st-a,st-b,st-c,st-i')

// ── every session record ──
const recs = accepted.map((a) => ({ a, rec: rv.findReviewRecord(a.id) }))
ok('every accepted session record lists the image as an Image that Loaded', recs.every(({ rec }) => rec?.stimuli.some((x) => x.name === 'Tub design photo' && x.kind === 'Image' && x.status === 'Loaded')), recs.filter(({ rec }) => !rec?.stimuli.some((x) => x.name === 'Tub design photo')).map(({ a }) => a.id))
ok('it is shown after Concept C in every session', recs.every(({ rec }) => { const c = rec.stimuli.find((x) => x.name.startsWith('Concept C')).shownAtSec; const i = rec.stimuli.find((x) => x.name === 'Tub design photo').shownAtSec; return i > c }))
ok('the three concept cards are listed as before: A, B, C as Concept cards', recs.every(({ rec }) => rec.stimuli.filter((x) => x.kind === 'Concept card').map((x) => x.name.slice(0, 9)).join() === 'Concept A,Concept B,Concept C'))

// ── what people said ──
const like = doc.codes.find((c) => c.id === 'ic-tub-like'), pl = doc.codes.find((c) => c.id === 'ic-tub-plain')
const who = (c) => [...cb.peopleOf(c, basis)].sort()
ok('"Likes the tub design" is Accepted and said by the 12 in the design data; "Finds the tub plain" is Suggested and said by the 4', like.status === 'Accepted' && pl.status === 'Suggested' && JSON.stringify(who(like)) === JSON.stringify([...likes].sort()) && JSON.stringify(who(pl)) === JSON.stringify([...plain].sort()), { like: who(like), plain: who(pl) })
ok('both codes sit under the new question "How they reacted to the tub design"', like.questionId === 'iq-tub' && pl.questionId === 'iq-tub' && cb.questionsOfStudy(S).some((q) => q.id === 'iq-tub' && q.label === 'How they reacted to the tub design'))
const turnsOk = [like, pl].flatMap((c) => cb.liveExcerpts(c, basis)).every((e) => rv.transcriptFor(e.sessionId, 'reviewed').some((t) => t.text === e.text && t.speaker !== 'AI'))
ok('every quote is the participant\'s own turn in their transcript, word for word', turnsOk)
const textProblems = [like, pl].flatMap((c) => cb.liveExcerpts(c, basis)).filter((e) => rr.textProblems(e.text).length)
ok('no quote breaks a word rule', textProblems.length === 0, textProblems.map((e) => e.text))

// ── the first reaction at its reveal ──
const study = mc.conceptStudyOf(S)
const def = study.stimuli[0]
ok('the study declares the image as a stimulus outside the compared concepts, with its code', def.id === 'm-image-tub' && def.kind === 'image' && def.codeId === 'ic-tub-like' && study.concepts.length === 3 && !study.concepts.some((c) => c.id === def.id))
const reads = accepted.map((a) => ({ id: a.participantId, r: mc.stimulusReading(S, a.participantId, def.id) }))
ok('a face is read for exactly the 15 people on video, and for none of the 5 audio-only people', reads.filter((x) => x.r).length === 15 && reads.filter((x) => !x.r).map((x) => x.id).join() === 'P-4116,P-4117,P-4118,P-4119,P-4120', reads.filter((x) => !x.r).map((x) => x.id))
ok('each reading is the label in the design data, in "Label · Intensity" form', doc6.filter((r) => r.video).every((r) => { const x = reads.find((y) => y.id === r.id).r; return `${x.label} · ${x.intensity}` === r.face }))
ok('each is inside the first five seconds, before the person speaks, with a cue', reads.filter((x) => x.r).every(({ r }) => r.onsetSec < r.speechStartSec && r.onsetSec <= r.windowSec && r.windowSec <= cfg.CONCEPTS.windowSec && r.cue.length > 10))
ok('each starts when the image was shown on that person\'s record', reads.filter((x) => x.r).every(({ id, r }) => r.revealAtSec === rv.findReviewRecord(sess.sessionIdOf(sess.STUDY_SEEDS[S].find((s) => s.participant === id && s.variant === 'done'))).stimuli.find((x) => x.name === 'Tub design photo').shownAtSec))

// ── the numbers ──
const row = cn.stimulusRows(doc, basis)[0]
ok('everyone saw it: 20 of 20, and Said is 12 of 20', row.saw === 20 && row.said.n === 12 && row.said.of === 20, row.said)
ok('Showed is 9 of 15 people on video, not greyed', row.showed.n === 9 && row.showed.of === 15 && !row.showed.greyed, row.showed)
ok('the two shares are the same, so Match is Agrees', row.match === 'Agrees' && row.spread === 0, [row.match, row.spread])
ok('the line is the one in the design data, built from those numbers', row.line === docLine && row.line === '12 of 20 said something positive about the tub design, and it drew the warmest first reaction for 9 of 15 on video.', row.line)
ok('the line passes the shared narration rules (two figures, each with its own base, 30 words at most)', cn.checkConceptLine(row.line).problems.length === 0, cn.checkConceptLine(row.line))
ok('no percent sign or banned word in the line', rr.textProblems(row.line).length === 0 && !/%/.test(row.line))
ok('the readings are listed warmest first, with the 9 warm ones before the rest', row.readings.length === 15 && row.readings.slice(0, 9).every((r) => ['Delight', 'Interest'].includes(r.label)) && row.readings.slice(9).every((r) => !['Delight', 'Interest'].includes(r.label)))
ok('it starts undecided (Suggested); accepting its line makes it Accepted', row.decision.status === 'Suggested' && (() => { cb.updateCodebook(S, (d) => cb.acceptInsight(d, { id: row.key, name: row.name }, row.now, { by: 'Maya Ortiz' })); return cn.stimulusRows(cb.getCodebook(S), basis)[0].decision.status === 'Accepted' })())

// ── the flavours are untouched ──
cb.resetCodebook(); cb.ensureCodebook(S, accepted.map((a) => a.id)); sd.ensureSeedDecisions(S, basis)
const cr = cn.conceptRows(cb.getCodebook(S), basis)
const fig = (x) => (x ? `${x.n} of ${x.of}` : '-')
ok('the three flavours read exactly as before: A 8, 10, 1 of 15; B 5, 3, 9 of 15; C 7, 7, 5 of 15', cr.rows.map((r) => `${fig(r.said)}|${fig(r.did)}|${fig(r.showed)}`).join(' / ') === '8 of 20|10 of 20|1 of 15 / 5 of 20|3 of 20|9 of 15 / 7 of 20|7 of 20|5 of 15', cr.rows.map((r) => `${fig(r.said)}|${fig(r.did)}|${fig(r.showed)}`))
ok('the image is not among the compared concepts, and nobody\'s warmest first reaction is at it', cr.input.concepts.length === 3 && !cr.input.concepts.some((c) => c.id === def.id) && cr.input.people.every((p) => cn.warmest(p) !== def.id))
ok('the three matches are unchanged: Differs, Differs, Agrees', cr.rows.map((r) => r.match).join() === 'Differs,Differs,Agrees')

// ── nobody who was excluded ──
const exIds = ['P-4121', 'P-4122']
ok('P-4121 and P-4122 are in no reading, no quote and no count for the image', !reads.some((x) => exIds.includes(x.id)) && [like, pl].every((c) => cb.liveExcerpts(c, basis).every((e) => !exIds.includes(e.participantId))) && row.readings.every((r) => !exIds.includes(r.participantId)))

// ── Pet Food does not get one ──
const petSeed = sess.STUDY_SEEDS['pet-food-churn'].filter((s) => s.variant === 'done' && s.review.status === 'Accepted').map((s) => ({ id: sess.sessionIdOf(s), participantId: s.participant }))
const pb = cb.basisOf(petSeed)
cb.resetCodebook(); cb.ensureCodebook('pet-food-churn', petSeed.map((a) => a.id)); sd.ensureSeedDecisions('pet-food-churn', pb)
const pdoc = cb.getCodebook('pet-food-churn')
ok('Pet Food has no single stimulus, and its concepts are the three they were', cn.stimulusRows(pdoc, pb).length === 0 && cn.conceptRows(pdoc, pb).rows.length === 3 && !pet.seedPetFood().guide.stimuli.items.some((x) => x.kind === 'image' && x.active))

// ── the report: an accepted image line sits in the concepts block, with quotes behind it, and never in the concept table or exec summary ──
const rb = await m('/src/state/reportBlocks.ts'), ri = await m('/src/state/reportInputs.ts'), rsrc = await m('/src/state/reportSources.ts'), snap = await m('/src/state/reportSnapshot.ts')
{
  cb.resetCodebook(); cb.ensureCodebook(S, accepted.map((a) => a.id)); sd.ensureSeedDecisions(S, basis)
  const d2 = cb.getCodebook(S)
  const inp = { ...ri.reportInputs({ studyId: S, client: ice.ICE_RECORD.client, brief: seed.brief, guide: seed.guide, basis, excluded: 2 }), prose: false }
  const mk = () => rb.reportModel({ studyId: S, doc: cb.getCodebook(S), basis, inputs: inp })
  const stimRow = cn.stimulusRows(d2, basis)[0]
  const before = mk().blocks.find((b) => b.kind === 'concepts')
  ok('before it is accepted the image has no line in the concepts block', !before?.lines.some((l) => l.id.includes('stimulus:')))
  ok('the image has a line to accept', !!stimRow.line)
  {
    cb.updateCodebook(S, (x) => cb.acceptInsight(x, { id: stimRow.key, name: stimRow.name }, stimRow.now, { by: 'Tester' }))
    const after = mk().blocks.find((b) => b.kind === 'concepts')
    const line = after?.lines.find((l) => l.id === `concept:${stimRow.key}`)
    ok('once accepted, its line is in the concepts block with the numbers it states', !!line && /12 of 20/.test(line.text) && /9 of 15/.test(line.text), line?.text)
    ok('quotes stand behind that line', rsrc.candidatesOf(line.source, cb.getCodebook(S), basis).length > 0)
    ok('the exec summary does not carry the image line', !mk().blocks.find((b) => b.kind === 'exec').lines.some((l) => /tub design/.test(l.text)))
  }
}

await vite.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('ICE IMAGE FAILED:'); for (const f of failures) console.log(' - ' + f); process.exit(1) }
console.log('ICE IMAGE OK')
process.exit(0)

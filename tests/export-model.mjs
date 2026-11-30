// Export model, logic only (no page): the published version (schema 6), the model built from it, and the validator every file passes.
// Ice Cream and Pet Food. Runs the real modules through Vite's SSR loader:   node tests/export-model.mjs
import { createServer } from 'vite'

const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' })
const m = (p) => vite.ssrLoadModule(p)
const cb = await m('/src/state/codebook.ts'), sess = await m('/src/mock/sessions.ts'), sd = await m('/src/state/seedDecisions.ts'), cn = await m('/src/state/concepts.ts')
const rb = await m('/src/state/reportBlocks.ts'), ri = await m('/src/state/reportInputs.ts'), rp = await m('/src/state/report.ts'), fx = await m('/src/state/reportFixture.ts'), rl = await m('/src/state/reportLogic.ts')
const rx = await m('/src/state/reportExport.ts'), rsn = await m('/src/state/reportSnapshot.ts'), fmt = await m('/src/state/reportExportFormat.ts'), sa = await m('/src/mock/studyAnalysis.ts')
const rr = await m('/src/state/reportExportRules.ts'), rsrc = await m('/src/state/reportSources.ts')
const a2ui = await m('/src/apps/researcher/analysis/a2/ui.tsx')
const ice = await m('/src/mock/iceCream.ts'), pet = await m('/src/mock/petFood.ts')
await m('/src/mock/iceCream/report.ts'); await m('/src/mock/report.ts')

const failures = []
let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 260)})`) }
const WHO = { by: 'Maya Ortiz' }
const norm = (s) => s.normalize('NFKC').replace(/\s+/g, ' ').trim()

const STUDIES = {
  'ice-cream-flavours': { seed: () => ice.seedIceCream(), record: ice.ICE_RECORD, name: 'Ice Cream' },
  'pet-food-churn': { seed: () => pet.seedPetFood(), record: pet.PET_RECORD, name: 'Pet Food' },
}

function setup(STUDY) {
  const S = STUDIES[STUDY]
  const seed = S.seed()
  const seeds = sess.STUDY_SEEDS[STUDY].filter((s) => s.variant === 'done')
  const accepted = seeds.filter((s) => s.review.status === 'Accepted').map((s) => ({ id: sess.sessionIdOf(s), participantId: s.participant }))
  const excluded = seeds.filter((s) => s.review.status === 'Excluded').map((s) => s.participant)
  const basis = cb.basisOf(accepted)
  const fresh = () => { cb.resetCodebook(); cb.ensureCodebook(STUDY, accepted.map((a) => a.id)); sd.ensureSeedDecisions(STUDY, basis); fx.applyA2Accepted(STUDY, basis, WHO.by); return cb.getCodebook(STUDY) }
  const inputs = () => ri.reportInputs({ studyId: STUDY, client: S.record.client, brief: seed.brief, guide: seed.guide, basis, excluded: excluded.length })
  const model = (report) => rb.reportModel({ studyId: STUDY, doc: cb.getCodebook(STUDY), basis, inputs: inputs(), report })
  const study = { name: S.record.name, client: S.record.client, release: S.record.releaseVersion }
  const approveAll = (report, only) => { let d = report; for (const b of model(d).blocks) if (!only || only.includes(b.id)) d = rp.approveBlock(d, b, WHO); return d }
  const publish = (report) => {
    const md = model(report)
    const extras = rsn.snapshotExtras({ doc: cb.getCodebook(STUDY), basis, inputs: inputs(), blocks: md.blocks, study })
    return rp.publishReport(report, md.blocks, WHO, extras)
  }
  const seedQuotes = () => new Set(cb.getCodebook(STUDY).codes.flatMap((c) => c.excerpts.map((e) => norm(cb.excerpt(typeof e === 'string' ? e : e.id).text))))
  return { STUDY, S, basis, accepted, excluded, fresh, inputs, model, study, approveAll, publish, seedQuotes }
}

const textOf = (model) => rx.exportStrings(model).join('\n')

function suite(STUDY) {
  const T = setup(STUDY)
  const tag = `${T.S.name}`
  T.fresh()
  let report = rp.newReport(STUDY)
  // No sentence a study's report can print breaks a word or number rule, so a file never meets a refusal at export time (the validator itself is
  // proved on synthetic bad models below).
  const offenders = T.model(report).blocks.filter((b) => b.lines.some((l) => rr.textProblems(l.text).length || rr.mostProblem(l.text))).map((b) => b.id)
  ok(`${tag}: no sentence in any block breaks a word or number rule`, offenders.length === 0, offenders)
  const everything = T.model(report).blocks.map((b) => b.id)
  const all = everything
  report = T.approveAll(report, all)
  const published = T.publish(report)
  const v = published.published.at(-1)
  const model = rx.buildExportModel(v)

  // ═══ the snapshot ═══
  ok(`${tag}: a report saved with schema 5 is dropped, schema 6 is current`, rp.isCurrentReport({ schema: 5 }) === false && rp.isCurrentReport({ schema: 6 }) === true && rp.newReport(STUDY).schema === 6)
  ok(`${tag}: publishing with every block approved freezes every block, in report order`, v.blocks.map((b) => b.id).join() === all.join() && v.version === 1, { want: all, got: v.blocks.map((b) => b.id) })
  ok(`${tag}: every published block has its kind, and a source (label and quotes) for every sentence`, v.blocks.every((b) => b.kind && b.lines.every((l) => b.sources[l.id]?.label && Array.isArray(b.sources[l.id].quotes))), v.blocks.filter((b) => !b.lines.every((l) => b.sources[l.id]?.label)).map((b) => b.id))
  ok(`${tag}: a sentence shows at most 3 quotes, each with person, segment, session and time`, v.blocks.every((b) => Object.values(b.sources).every((s) => s.quotes.length <= 3 && s.quotes.every((q) => q.text && /^P-\d{4}$/.test(q.participantId) && q.segment && q.sessionId && q.atSec >= 0))))
  ok(`${tag}: a quote's segment is the study's own label for that person (Parent, Cat owner...), never a raw key`, v.blocks.flatMap((b) => Object.values(b.sources).flatMap((s) => s.quotes)).every((q) => q.segment === sa.segmentName(q.participantId) && q.segment.length > 2))
  const qs = v.blocks.filter((b) => b.kind === 'question')
  ok(`${tag}: each guide-question block keeps its strength (Strong, Thin or Unanswered, on n of N) and up to 2 representative quotes`, qs.length >= 5 && qs.every((b) => b.strength && ['Strong', 'Thin', 'Unanswered'].includes(b.strength.label) && b.strength.n <= b.strength.of && (b.quotes ?? []).length <= 2), qs.map((b) => b.strength))
  const seedQ = T.seedQuotes()
  const allQuotes = [...v.blocks.flatMap((b) => b.quotes ?? []), ...v.blocks.flatMap((b) => Object.values(b.sources).flatMap((s) => s.quotes))]
  ok(`${tag}: no quote that would break a word rule is printed: it is left out, never changed`, allQuotes.every((q) => rr.isPrintable(q.text)))
  const hasFelt = [...T.seedQuotes()].some((q) => !rr.isPrintable(q))
  ok(`${tag}: ${hasFelt ? 'the seed has a quote that breaks a word rule ("felt like a fix"), and it is in no file' : 'the seed has no quote that breaks a word rule'}`, STUDY === 'ice-cream-flavours' ? !hasFelt : hasFelt && !JSON.stringify(v).includes('felt like a fix'))
  ok(`${tag}: every quote kept is a seed quote, word for word`, allQuotes.length > 10 && allQuotes.every((q) => seedQ.has(norm(q.text))), allQuotes.filter((q) => !seedQ.has(norm(q.text))).map((q) => q.text))
  // The pick: the first three quotes a file may print, from every candidate of the same source (not the drawer's first three, minus the bad ones).
  const D = cb.getCodebook(STUDY)
  const lineOf = new Map(T.model(report).blocks.flatMap((bl) => bl.lines.map((l) => [l.id, l])))
  let lines = 0, replaced = 0
  const wrong = []
  for (const bl of v.blocks) for (const l of bl.lines) {
    const cands = rsrc.candidatesOf(lineOf.get(l.id).source, D, T.basis)
    const want = cands.filter((q) => rr.isPrintable(q.text)).slice(0, 3).map((q) => `${q.sessionId}|${q.atSec}|${q.text}`)
    const got = bl.sources[l.id].quotes.map((q) => `${q.sessionId}|${q.atSec}|${q.text}`)
    lines++
    if (want.join('\n') !== got.join('\n')) wrong.push(l.id)
    if (cands.slice(0, 3).some((q) => !rr.isPrintable(q.text)) && want.length === 3) replaced++
  }
  ok(`${tag}: every sentence keeps the first three quotes a file may print from all of its source's candidates, and fewer only when no more exist`, lines > 20 && wrong.length === 0, wrong)
  ok(`${tag}: ${STUDY === 'ice-cream-flavours' ? 'nothing needed replacing' : 'a sentence whose first three included the bad quote still shows three, the bad one replaced by the next'}`, STUDY === 'ice-cream-flavours' ? replaced === 0 : replaced >= 1, replaced)
  const qOrig = T.model(report).blocks.filter((bl) => bl.kind === 'question')
  ok(`${tag}: a question's quotes are the block's own picks, and any that cannot be printed are replaced from the same codes so it keeps its count when a clean one exists`, qOrig.every((bl) => { const pub = v.blocks.find((x) => x.id === bl.id); const o = bl.quotes.map((id) => cb.excerpt(id).text); return (pub.quotes ?? []).length === o.length && (pub.quotes ?? []).every((q) => rr.isPrintable(q.text)) && (o.every(rr.isPrintable) ? pub.quotes.map((q) => q.text).join() === o.join() : true) }), qOrig.map((bl) => [bl.id, bl.quotes.length]))
  // The picker itself, proved on a case the seed may not have: the best quote of a code is made ineligible and the next one of the same code stands in.
  const multi = D.codes.find((c) => c.status === 'Accepted' && new Set(cb.liveExcerpts(c, T.basis).filter((e) => e.confidence >= 0.5).map((e) => e.participantId)).size >= 2)
  const first = rl.representativeQuotes([multi], T.basis, 1)[0]
  const next = rl.representativeQuotes([multi], T.basis, 1, (e) => e.id !== first.excerpt.id)[0]
  ok(`${tag}: with the best quote of a code ruled out, the next best of the same code takes its place`, first && next && next.excerpt.id !== first.excerpt.id && cb.liveExcerpts(multi, T.basis).some((e) => e.id === next.excerpt.id), [first?.excerpt.id, next?.excerpt.id])
  // Every seed quote of an accepted code is either printable or in no file.
  const model0 = rx.buildExportModel(v)
  const unprintable = D.codes.filter((c) => c.status === 'Accepted').flatMap((c) => cb.liveExcerpts(c, T.basis)).filter((e) => !rr.isPrintable(e.text)).map((e) => e.text)
  ok(`${tag}: no seed quote of an accepted code that fails the rules is in the model, and the model still validates`, unprintable.every((t) => !textOf(model0).includes(t)) && rx.validateExport(model0).length === 0, unprintable)

  const concepts = v.blocks.find((b) => b.kind === 'concepts')
  if (concepts) {
    const rows = cn.conceptRows(cb.getCodebook(STUDY), T.basis).rows
    ok(`${tag}: concept data has one row for each accepted concept line, with said, chose and showed counts equal to the Concepts table`, concepts.concepts.length === concepts.lines.length && concepts.concepts.every((c) => { const r = rows.find((x) => x.id === c.id); return r && JSON.stringify(c.said) === JSON.stringify(r.said) && JSON.stringify(c.did) === JSON.stringify(r.did) && c.showed.n === r.showed.n && c.showed.of === r.showed.of }), concepts.concepts.map((c) => c.id))
    const faces = concepts.concepts.flatMap((c) => c.faces)
    ok(`${tag}: a face reading's time is when it happened in the interview (reveal time plus onset), as the Concepts panel shows it, not seconds after the reveal`, concepts.concepts.every((c) => { const live = cn.clipsOf(cn.conceptRows(cb.getCodebook(STUDY), T.basis).input, c.id, 3).clips; return c.faces.every((f) => { const l = live.find((x) => x.participantId === f.participantId); return l && f.atSec === Math.floor(l.reading.revealAtSec + l.reading.onsetSec) && f.atSec > 60 }) }), concepts.concepts.flatMap((c) => c.faces.map((f) => f.atSec)))
    ok(`${tag}: face readings are on Concepts only, at most 3 a concept, each with cue, label and confidence (High, Medium or Low) and no thumbnail`, faces.length > 0 && concepts.concepts.every((c) => c.faces.length <= 3) && faces.every((f) => f.cue && f.label && ['High', 'Medium', 'Low'].includes(f.confidence) && !('image' in f) && !('thumb' in f)), faces.slice(0, 2))
  } else ok(`${tag}: (no concept block in this study)`, true)
  const sounded = v.blocks.find((b) => b.kind === 'sounded')
  if (sounded) ok(`${tag}: theme chart data is n of N people for each accepted theme insight, as the report counts them`, sounded.themes.length >= 1 && sounded.themes.every((t) => { const x = rl.numbersOf(t.id, { doc: cb.getCodebook(STUDY), basis: T.basis }); return x && x.n === t.n && x.of === t.of }), sounded.themes)
  ok(`${tag}: the facts: people, groups that add up, the excluded count, the study, client and release, and the accepted people`, v.facts.people === T.accepted.length && v.facts.segments.reduce((s, g) => s + g.n, 0) === v.facts.people && v.facts.excluded === T.excluded.length && v.facts.studyName === T.study.name && v.facts.client === T.study.client && v.facts.release === T.study.release && v.facts.acceptedPeople.length === T.accepted.length, v.facts)
  ok(`${tag}: nobody excluded appears anywhere in the published version, only their number`, T.excluded.every((p) => !JSON.stringify(v).includes(p)), T.excluded)
  ok(`${tag}: every block records who approved it`, v.blocks.every((b) => b.approvedBy === WHO.by))

  // ═══ the model ═══
  ok(`${tag}: the model is built from the published version alone: same blocks, same sentences, same words`, model.blockIds.join() === all.join() && [model.exec, model.concepts, ...model.questions, model.sounded, model.tensions, model.thin].filter(Boolean).flatMap((x) => x.sentences).length === v.blocks.reduce((s, b) => s + b.lines.length, 0))
  ok(`${tag}: sentences keep the published wording exactly`, v.blocks.every((b) => { const sec = b.kind === 'exec' ? model.exec : b.kind === 'concepts' ? model.concepts : b.kind === 'question' ? model.questions.find((q) => 'q:' + q.id === b.id) : b.kind === 'sounded' ? model.sounded : b.kind === 'tensions' ? model.tensions : model.thin; return sec.sentences.map((s) => s.text).join('|') === b.lines.map((l) => l.text).join('|') }))
  ok(`${tag}: sources are numbered in reading order from 1 with no gaps, and sentences with the same sources share a number`, model.refs.every((r, i) => r.ref === i + 1) && new Set(model.refs.map((r) => JSON.stringify(r.source))).size === model.refs.length)
  const blocksOf = [model.exec, model.concepts, ...model.questions, model.sounded, model.tensions, model.thin].filter(Boolean)
  ok(`${tag}: each block lists its distinct sources once (its quiet source line), never one number per sentence`, blocksOf.every((x) => new Set(x.refs).size === x.refs.length && x.refs.every((r) => model.refs.some((y) => y.ref === r)) && x.refs.join() === [...new Set(x.sentences.map((s) => s.ref))].join()) && blocksOf.some((x) => x.sentences.length > x.refs.length), blocksOf.map((x) => [x.sentences.length, x.refs.length]))
  ok(`${tag}: the sources table lists each source once`, new Set(model.refs.map((r) => JSON.stringify(r.source))).size === model.refs.length)
  ok(`${tag}: guide questions keep the guide's own numbers, in guide order (a question left out leaves a gap, never a renumbering)`, model.questions.every((q, i) => q.number === T.model(report).blocks.find((b) => b.id === 'q:' + q.id).number && (i === 0 || q.number > model.questions[i - 1].number)), model.questions.map((q) => q.number))
  ok(`${tag}: the validator passes the real model`, rx.validateExport(model).length === 0, rx.validateExport(model))
  ok(`${tag}: no percent sign and no banned word in anything the model would print`, !/%|percent/i.test(textOf(model)) && !rx.BANNED.some((b) => b.test(textOf(model))))
  ok(`${tag}: nobody excluded is in the model`, T.excluded.every((p) => !JSON.stringify(model).includes(p)))
  ok(`${tag}: face readings appear in the concepts section only`, (JSON.stringify({ ...model, concepts: undefined }).match(/"cue"/g) ?? []).length === 0)
  ok(`${tag}: times print mm:ss with a leading zero (03:56)`, fmt.mmss(236) === '03:56' && fmt.mmss(5) === '00:05' && fmt.mmss(1362) === '22:42')

  // ═══ Only approved, frozen ═══
  const d0 = T.model(report)
    ok(`${tag}: nothing is approved on a fresh report, so a version published then holds no blocks`, rx.buildExportModel(T.publish(rp.newReport(STUDY)).published.at(-1)).blockIds.length === 0)
  // implications and notes are the Researcher's own words, and are never in a file
  let withNotes = rp.setImplications(rp.setNote(report, 'exec', 'NOTE-MARKER-ZX81'), 'IMPLICATIONS-MARKER-QJ42')
  const vN = T.publish(withNotes).published.at(-1)
  ok(`${tag}: the Researcher's implications and block notes are in no file: not in the model, its text or its strings`, !JSON.stringify(rx.buildExportModel(vN)).includes('MARKER') && !textOf(rx.buildExportModel(vN)).includes('MARKER') && vN.implications === 'IMPLICATIONS-MARKER-QJ42', 'the snapshot may keep the implications for the client preview, but no file reads them')
  // left out and not approved
  const some = d0.blocks.filter((b) => b.kind === 'question').slice(0, 2).map((b) => b.id)
  const partial = T.approveAll(rp.newReport(STUDY), some)
  const vP = T.publish(partial).published.at(-1)
  const mP = rx.buildExportModel(vP)
  ok(`${tag}: a version with only some blocks approved gives a model with only those, and no executive summary if it was not approved`, mP.blockIds.join() === some.join() && !mP.exec && !mP.concepts && mP.questions.length === 2 && !mP.sounded && !mP.tensions && !mP.thin, mP.blockIds)
  const leaveOne = rp.leaveOutBlock(T.approveAll(rp.newReport(STUDY), all.filter((id) => id !== 'q:' + (d0.blocks.find((b) => b.kind === 'question').id.slice(2)))), d0.blocks.find((b) => b.kind === 'question'), WHO, 'not for the client')
  const vL = T.publish(leaveOne).published.at(-1)
  const leftText = d0.blocks.find((b) => b.kind === 'question').lines.map((l) => l.text)
  ok(`${tag}: a block that was left out never appears, and none of its sentences or quotes are in the model`, !vL.blocks.some((b) => b.id === d0.blocks.find((b2) => b2.kind === 'question').id) && leftText.every((t) => !textOf(rx.buildExportModel(vL)).includes(t)))
  // out of date: change an input after approving
  const vBefore = JSON.stringify(rx.buildExportModel(v))
  const theme = cb.getCodebook(STUDY).themes.find((t) => cb.themeCodes(cb.getCodebook(STUDY), t).length >= 2 && !t.tensionId)
  const code = cb.themeCodes(cb.getCodebook(STUDY), theme).at(-1)
  cb.updateCodebook(STUDY, (d) => cb.moveCode(d, code.id, null, WHO))
  const after = T.model(report)
  const stale = after.blocks.filter((b) => b.status === 'Out of date')
  ok(`${tag}: changing an input after approval makes blocks Out of date (the state this test needs)`, stale.length >= 1, after.blocks.map((b) => [b.id, b.status]))
  const v2 = T.publish(report).published.at(-1)
  const m2 = rx.buildExportModel(v2)
  ok(`${tag}: a version published now leaves every Out of date block out, with none of its sentences`, stale.every((b) => !m2.blockIds.includes(b.id) && b.lines.every((l) => !textOf(m2).includes(l.text))), { stale: stale.map((b) => b.id), got: m2.blockIds })
  ok(`${tag}: the earlier version is frozen: its model is exactly what it was before the change`, JSON.stringify(rx.buildExportModel(v)) === vBefore)

  // ═══ gating ═══
  ok(`${tag}: before the first publish, exports are not allowed and say why`, rx.exportGate(undefined).ok === false && rx.exportGate(undefined).reason === 'Publish first. Exports use the frozen version.' && rx.exportGate(rp.newReport(STUDY)).reason === rx.NOT_PUBLISHED)
  const g = rx.exportGate(published)
  ok(`${tag}: after Publish they are, from the latest version, with no change note when nothing changed`, g.ok && g.version.version === 1 && !g.changed)
  const g2 = rx.exportGate(published, ['Executive summary has changed'])
  ok(`${tag}: if the live report has moved on, the note says so: "Changes since v1; the file uses v1"`, g2.ok && g2.changed === 'Changes since v1; the file uses v1', g2.changed)
  ok(`${tag}: a published version with nothing approved cannot be exported`, rx.exportGate(T.publish(rp.newReport(STUDY))).ok === false && rx.exportGate(T.publish(rp.newReport(STUDY))).reason === rx.NOTHING_APPROVED)
  ok(`${tag}: republishing makes version 2, and exports use the newest`, rx.exportGate(rp.publishReport(published, T.model(report).blocks, WHO, undefined)).version?.version === 2)

  // ═══ the validator refuses what the rules refuse ═══
  const bad = (edit, label) => { const mm = JSON.parse(JSON.stringify(model)); edit(mm); const p = rx.validateExport(mm); ok(`${tag}: the validator refuses ${label}`, p.length > 0, p) }
  const firstSentence = (mm) => mm.exec?.sentences[0] ?? mm.questions[0].sentences[0]
  bad((mm) => { firstSentence(mm).text += ' That is 40% of them.' }, 'a percent sign')
  bad((mm) => { firstSentence(mm).text += ' About ten percent.' }, 'the word percent')
  bad((mm) => { firstSentence(mm).text += ' It felt right.' }, 'the word felt, and says which word in plain terms')
  ok(`${tag}: the refusal names the word in plain words`, (() => { const mm = JSON.parse(JSON.stringify(model)); (mm.exec?.sentences[0] ?? mm.questions[0].sentences[0]).text += ' It felt right.'; return rx.validateExport(mm).some((p) => p.startsWith('it says “felt”, a word we never print')) })())
  for (const w of ['felt', 'emotion score', 'high emotion', 'micro-expression', 'signals', 'telemetry', 'pulled against', 'argued for', 'complained', 'uncertain', 'fits']) bad((mm) => { firstSentence(mm).text += ` The ${w} here.` }, `the banned word “${w}”`)
  bad((mm) => { firstSentence(mm).text += ' Pulls against the words.' }, 'a raw fit key (Pulls against)')
  bad((mm) => { firstSentence(mm).text = 'Most people, 5 of 10, said it.' }, '“most” with exactly half')
  bad((mm) => { firstSentence(mm).text = 'Most people said it.' }, '“most” with no figure to check it')
  bad((mm) => { firstSentence(mm).text = 'It was {n:c-x} of {of:c-x}.' }, 'an unresolved template')
  bad((mm) => { mm.questions[0].quotes = [{ text: 'x', participantId: T.excluded[0], segment: 'Parent', sessionId: 's', atSec: 1 }] }, 'a quote from an excluded person')
  bad((mm) => { firstSentence(mm).text += ` See ${T.excluded[0]}.` }, 'an excluded person named in a sentence')
  bad((mm) => { firstSentence(mm).text = 'The cat reads as Interest at the reveal.' }, 'a face reading outside Concept results')
  bad((mm) => { mm.refs[0].source.label = '' }, 'a sentence with no source')
  bad((mm) => { const q = mm.refs.find((r) => r.source.quotes.length).source.quotes[0]; q.sessionId = '' }, 'a quote with no session ID')
  bad((mm) => { const q = mm.refs.find((r) => r.source.quotes.length).source.quotes[0]; q.text = ' ' + q.text }, 'a padded quote')
  bad((mm) => { mm.blockIds = []; }, 'a version with nothing in it')
  bad((mm) => { mm.acceptedBy = [] }, 'a version nobody accepted')
  if (model.concepts?.rows[0]?.faces[0]) bad((mm) => { mm.concepts.rows[0].faces[0].cue = '' }, 'a face reading with no cue')
  return T
}

const ICE = suite('ice-cream-flavours')
suite('pet-food-churn')

// ═══ shared rules ═══
ok('the confidence words match the A2 face chip for every value', [0, 0.1, 0.59, 0.6, 0.79, 0.8, 0.95, 1].every((c) => rsn.confidenceWord(c) === a2ui.confidenceWord(c)))
ok('Ice Cream: the two excluded people are P-4121 and P-4122, and neither is in the accepted people', ICE.excluded.join() === 'P-4121,P-4122' && !ICE.accepted.some((a) => ICE.excluded.includes(a.participantId)))

await vite.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('EXPORT MODEL FAILED:'); for (const f of failures) console.log(' - ' + f); process.exit(1) }
console.log('EXPORT MODEL: all checks passed')
process.exit(0)

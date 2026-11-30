// Writes the Memo and the PowerPoint for Ice Cream and Pet Food, everything approved and published, for opening in Word and PowerPoint.
//   node scripts/export-samples.mjs <folder>
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createServer } from 'vite'

const out = process.argv[2]
if (!out) { console.error('usage: node scripts/export-samples.mjs <folder>'); process.exit(1) }
mkdirSync(out, { recursive: true })
const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' })
const m = (p) => vite.ssrLoadModule(p)
const cb = await m('/src/state/codebook.ts'), sess = await m('/src/mock/sessions.ts'), sd = await m('/src/state/seedDecisions.ts')
const rb = await m('/src/state/reportBlocks.ts'), ri = await m('/src/state/reportInputs.ts'), rp = await m('/src/state/report.ts'), fx = await m('/src/state/reportFixture.ts')
const rx = await m('/src/state/reportExport.ts'), rsn = await m('/src/state/reportSnapshot.ts'), memo = await m('/src/export/memo.ts'), mp = await m('/src/export/memoPlan.ts'), deck = await m('/src/export/deck.ts'), dp = await m('/src/export/deckPlan.ts')
const ice = await m('/src/mock/iceCream.ts'), pet = await m('/src/mock/petFood.ts')
await m('/src/mock/iceCream/report.ts'); await m('/src/mock/report.ts')
const by = 'Maya Ortiz'
for (const [STUDY, rec, seedf] of [['ice-cream-flavours', ice.ICE_RECORD, ice.seedIceCream], ['pet-food-churn', pet.PET_RECORD, pet.seedPetFood]]) {
  const seed = seedf()
  const accepted = sess.STUDY_SEEDS[STUDY].filter((s) => s.variant === 'done' && s.review.status === 'Accepted').map((s) => ({ id: sess.sessionIdOf(s), participantId: s.participant }))
  const basis = cb.basisOf(accepted)
  cb.resetCodebook(); cb.ensureCodebook(STUDY, accepted.map((a) => a.id)); sd.ensureSeedDecisions(STUDY, basis); fx.applyA2Accepted(STUDY, basis, by)
  const inputs = ri.reportInputs({ studyId: STUDY, client: rec.client, brief: seed.brief, guide: seed.guide, basis, excluded: 2 })
  let r = rp.newReport(STUDY)
  for (const b of rb.reportModel({ studyId: STUDY, doc: cb.getCodebook(STUDY), basis, inputs }).blocks) r = rp.approveBlock(r, b, { by })
  const md = rb.reportModel({ studyId: STUDY, doc: cb.getCodebook(STUDY), basis, inputs, report: r })
  const v = rp.publishReport(r, md.blocks, { by }, rsn.snapshotExtras({ doc: cb.getCodebook(STUDY), basis, inputs, blocks: md.blocks, study: { name: rec.name, client: rec.client, release: rec.releaseVersion } })).published.at(-1)
  const M = rx.buildExportModel(v)
  const res = mp.planMemo(M)
  writeFileSync(join(out, memo.memoFileName(M)), Buffer.from(await memo.buildMemoDocx(M)))
  const dplan = dp.planDeck(M)
  writeFileSync(join(out, deck.deckFileName(M)), Buffer.from(await deck.buildDeckPptx(M, dplan)))
  console.log(`${rec.name}: memo ${res.plan.words} of ${res.plan.budget} words, quotes ${JSON.stringify(res.plan.quotes)}; deck ${dplan.slides.length} slides`)
}
await vite.close()
process.exit(0)

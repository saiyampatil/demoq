// Writes the two spike files (docx and pptx) from the Ice Cream export model, for opening in Word and PowerPoint.
//   node scripts/export-spike.mjs <folder>
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createServer } from 'vite'

const out = process.argv[2]
if (!out) { console.error('usage: node scripts/export-spike.mjs <folder>'); process.exit(1) }
mkdirSync(out, { recursive: true })
const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' })
const m = (p) => vite.ssrLoadModule(p)
const cb = await m('/src/state/codebook.ts'), sess = await m('/src/mock/sessions.ts'), sd = await m('/src/state/seedDecisions.ts')
const rb = await m('/src/state/reportBlocks.ts'), ri = await m('/src/state/reportInputs.ts'), rp = await m('/src/state/report.ts'), fx = await m('/src/state/reportFixture.ts')
const rx = await m('/src/state/reportExport.ts'), rsn = await m('/src/state/reportSnapshot.ts'), fmt = await m('/src/state/reportExportFormat.ts'), ice = await m('/src/mock/iceCream.ts')
const spike = await m('/src/export/spike.ts')
await m('/src/mock/iceCream/report.ts'); await m('/src/mock/report.ts')

const STUDY = 'ice-cream-flavours', by = 'Maya Ortiz'
const seed = ice.seedIceCream()
const accepted = sess.STUDY_SEEDS[STUDY].filter((s) => s.variant === 'done' && s.review.status === 'Accepted').map((s) => ({ id: sess.sessionIdOf(s), participantId: s.participant }))
const basis = cb.basisOf(accepted)
cb.resetCodebook(); cb.ensureCodebook(STUDY, accepted.map((a) => a.id)); sd.ensureSeedDecisions(STUDY, basis); fx.applyA2Accepted(STUDY, basis, by)
const inputs = ri.reportInputs({ studyId: STUDY, client: ice.ICE_RECORD.client, brief: seed.brief, guide: seed.guide, basis, excluded: 2 })
const model0 = () => rb.reportModel({ studyId: STUDY, doc: cb.getCodebook(STUDY), basis, inputs })
let r = rp.newReport(STUDY)
for (const b of model0().blocks) r = rp.approveBlock(r, b, { by })
const md = rb.reportModel({ studyId: STUDY, doc: cb.getCodebook(STUDY), basis, inputs, report: r })
const v = rp.publishReport(r, md.blocks, { by }, rsn.snapshotExtras({ doc: cb.getCodebook(STUDY), basis, inputs, blocks: md.blocks, study: { name: ice.ICE_RECORD.name, client: ice.ICE_RECORD.client, release: ice.ICE_RECORD.releaseVersion } })).published.at(-1)
const M = rx.buildExportModel(v)
if (rx.validateExport(M).length) throw new Error('the model does not validate')

const q = M.questions[0], quote = q.quotes[0], s0 = M.concepts.sentences[0]
const src = M.refs.find((x) => x.ref === s0.ref).source
const data = {
  title: `${M.header.studyName} · Findings memo`,
  subtitle: `${M.header.client} · ${M.header.release} · Published v${M.version} · ${M.header.people} people`,
  concepts: M.concepts.rows.map((c) => ({ name: c.name, said: c.said?.n ?? 0, did: c.did?.n ?? 0 })),
  quote: { text: quote.text, source: `${quote.participantId} · ${quote.segment} · ${fmt.mmss(quote.atSec)} · session ${quote.sessionId}` },
  sentence: s0.text,
  footnote: `Source: ${src.label}. ${src.quotes.map((x) => `${x.sessionId} ${fmt.mmss(x.atSec)}`).join('; ')}`,
  footer: `${M.header.client} · ${M.header.release} · Published v${M.version} · AI-generated, accepted by ${M.acceptedBy.join(', ')}`,
  notes: `${s0.text} Sources: ${src.label}; ${src.quotes.map((x) => `${x.participantId} ${fmt.mmss(x.atSec)} (${x.sessionId})`).join('; ')}. AI-generated, accepted by ${M.acceptedBy.join(', ')}, version ${M.version}.`,
}
writeFileSync(join(out, 'spike.docx'), Buffer.from(await spike.buildSpikeDocx(data)))
writeFileSync(join(out, 'spike.pptx'), Buffer.from(await spike.buildSpikePptx(data)))
writeFileSync(join(out, 'spike-data.json'), JSON.stringify(data, null, 2))
console.log('written to', out)
await vite.close()
process.exit(0)

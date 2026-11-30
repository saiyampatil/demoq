// The Memo (.docx), tested on the FILE. The report is approved and published through the real functions, the memo is written, unzipped with fflate, and
// every check reads the file's own parts (document, footnotes, header, footer, chart, workbook, properties), never the code that wrote it. What the file
// should say comes from the seed and from the live report. Ice Cream and Pet Food.   node tests/export-memo.mjs
import { createServer } from 'vite'
import { strFromU8, unzipSync } from 'fflate'

const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' })
const m = (p) => vite.ssrLoadModule(p)
const cb = await m('/src/state/codebook.ts'), sess = await m('/src/mock/sessions.ts'), sd = await m('/src/state/seedDecisions.ts'), cn = await m('/src/state/concepts.ts')
const rb = await m('/src/state/reportBlocks.ts'), ri = await m('/src/state/reportInputs.ts'), rp = await m('/src/state/report.ts'), fx = await m('/src/state/reportFixture.ts')
const rx = await m('/src/state/reportExport.ts'), rsn = await m('/src/state/reportSnapshot.ts'), fmt = await m('/src/state/reportExportFormat.ts'), sa = await m('/src/mock/studyAnalysis.ts')
const mp = await m('/src/export/memoPlan.ts'), memo = await m('/src/export/memo.ts'), kc = await m('/src/export/constants.ts'), prep = await m('/src/export/prepare.ts')
const ice = await m('/src/mock/iceCream.ts'), pet = await m('/src/mock/petFood.ts')
await m('/src/mock/iceCream/report.ts'); await m('/src/mock/report.ts')

const failures = []
let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 300)})`) }
const WHO = { by: 'Maya Ortiz' }
const norm = (s) => s.normalize('NFKC').replace(/\s+/g, ' ').trim()
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const BANNED = /\b(felt|emotion score|high emotion|micro-?expressions?|signals?|telemetry|pulled against|argued for|complained|uncertain|fits)\b/i

const STUDIES = { 'ice-cream-flavours': { seed: ice.seedIceCream, record: ice.ICE_RECORD, name: 'Ice Cream' }, 'pet-food-churn': { seed: pet.seedPetFood, record: pet.PET_RECORD, name: 'Pet Food' } }

function setup(STUDY) {
  const S = STUDIES[STUDY]
  const seed = S.seed()
  const seeds = sess.STUDY_SEEDS[STUDY].filter((x) => x.variant === 'done')
  const accepted = seeds.filter((x) => x.review.status === 'Accepted').map((x) => ({ id: sess.sessionIdOf(x), participantId: x.participant }))
  const excluded = seeds.filter((x) => x.review.status === 'Excluded').map((x) => x.participant)
  const basis = cb.basisOf(accepted)
  const fresh = () => { cb.resetCodebook(); cb.ensureCodebook(STUDY, accepted.map((a) => a.id)); sd.ensureSeedDecisions(STUDY, basis); fx.applyA2Accepted(STUDY, basis, WHO.by); return cb.getCodebook(STUDY) }
  const inputs = () => ri.reportInputs({ studyId: STUDY, client: S.record.client, brief: seed.brief, guide: seed.guide, basis, excluded: excluded.length })
  const model = (report) => rb.reportModel({ studyId: STUDY, doc: cb.getCodebook(STUDY), basis, inputs: inputs(), report })
  const study = { name: S.record.name, client: S.record.client, release: S.record.releaseVersion }
  const approveAll = (report, only, leaveOut = []) => { let d = report; for (const b of model(d).blocks) { if (leaveOut.includes(b.id)) d = rp.leaveOutBlock(d, b, WHO, 'not for the client'); else if (!only || only.includes(b.id)) d = rp.approveBlock(d, b, WHO) } return d }
  const publish = (report) => { const md = model(report); return rp.publishReport(report, md.blocks, WHO, rsn.snapshotExtras({ doc: cb.getCodebook(STUDY), basis, inputs: inputs(), blocks: md.blocks, study })) }
  const seedQuotes = () => new Set(cb.getCodebook(STUDY).codes.flatMap((c) => c.excerpts.map((e) => norm(cb.excerpt(typeof e === 'string' ? e : e.id).text))))
  return { STUDY, S, basis, accepted, excluded, fresh, model, study, approveAll, publish, seedQuotes }
}

/** The parts of a docx as text, and its body as paragraphs and tables with their run formatting. */
function read(bytes) {
  const z = unzipSync(new Uint8Array(bytes))
  const text = (p) => (z[p] ? strFromU8(z[p]) : '')
  const parts = Object.keys(z).filter((k) => /\.(xml|rels)$/.test(k))
  // Text of every part, with the embedded workbook(s) opened too.
  const all = parts.map((k) => strFromU8(z[k]))
  for (const k of Object.keys(z).filter((x) => /\.xlsx$/.test(x))) { const inner = unzipSync(z[k]); for (const kk of Object.keys(inner).filter((x) => /\.xml$/.test(x))) all.push(strFromU8(inner[kk])) }
  const doc = text('word/document.xml')
  const tables = [...doc.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)].map((t) => [...t[0].matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map((r) => [...r[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map((c) => ({ text: unesc([...c[0].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((x) => x[1]).join('')), sz: Number(c[0].match(/<w:sz w:val="(\d+)"/)?.[1] ?? 0) }))))
  const body = doc.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, '')
  const paras = [...body.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map((p) => {
    const runs = [...p[0].matchAll(/<w:r>[\s\S]*?<\/w:r>/g)].map((r) => ({ text: unesc([...r[0].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((x) => x[1]).join('')), italic: /<w:i\/>|<w:i w:val="(true|1)"/.test(r[0]), font: r[0].match(/w:ascii="([^"]*)"/)?.[1], sz: Number(r[0].match(/<w:sz w:val="(\d+)"/)?.[1] ?? 0), foot: r[0].match(/<w:footnoteReference w:id="(\d+)"/)?.[1] }))
    return { style: p[0].match(/<w:pStyle w:val="([^"]*)"/)?.[1], bullet: /<w:numPr>/.test(p[0]), chart: /<c:chart /.test(p[0]), runs, text: runs.map((r) => r.text).join('') }
  })
  return { z, text, all, doc, tables, paras, plain: all.map((x) => unesc(x.replace(/<[^>]*>/g, ' '))).join('\n') }
}

async function suite(STUDY) {
  const T = setup(STUDY)
  const tag = T.S.name
  T.fresh()
  let report = T.approveAll(rp.newReport(STUDY))
  const live = T.model(report).blocks
  const published = T.publish(report)
  const v = published.published.at(-1)
  const M = rx.buildExportModel(v)
  const res = mp.planMemo(M)
  ok(`${tag}: the memo is made (the validator passes and it fits the budget)`, rx.validateExport(M).length === 0 && res.ok, res.reason)
  const bytes = await memo.buildMemoDocx(M)
  const f = read(bytes)
  const seedQ = T.seedQuotes()
  const plan = res.plan

  // ═══ the file ═══
  ok(`${tag}: it is a Word file with a body, styles, header, footer and footnotes`, ['word/document.xml', 'word/styles.xml', 'word/footnotes.xml', 'docProps/core.xml'].every((p) => f.z[p]) && Object.keys(f.z).some((k) => /^word\/header\d*\.xml$/.test(k)) && Object.keys(f.z).some((k) => /^word\/footer\d*\.xml$/.test(k)))
  ok(`${tag}: the page is the constant PAGE_SIZE (A4)`, f.doc.includes(`<w:pgSz w:w="${kc.PAGE_SIZE.width}" w:h="${kc.PAGE_SIZE.height}"`) && kc.PAGE_SIZE.width === 11906 && kc.PAGE_SIZE.height === 16838)
  ok(`${tag}: no image of any kind (no media files)`, !Object.keys(f.z).some((k) => /^word\/media\//.test(k) && !k.endsWith('/')))

  // ═══ sections, in order ═══
  const heads = f.paras.filter((p) => /^Heading[12]$/.test(p.style ?? '')).map((p) => `${p.style === 'Heading1' ? '#' : '##'} ${p.text}`)
  const kinds = v.blocks.map((b) => b.kind)
  const wantHeads = [
    ...(kinds.includes('exec') ? ['# Executive summary'] : []), ...(kinds.includes('concepts') ? ['# Concept results'] : []),
    ...(kinds.includes('question') ? ['# Findings by guide question', ...v.blocks.filter((b) => b.kind === 'question').map((b) => `## ${b.number}. ${b.title}`)] : []),
    ...(kinds.includes('sounded') ? ['# How people sounded'] : []), ...(kinds.includes('tensions') ? ['# Tensions'] : []), ...(kinds.includes('thin') ? ['# Where the evidence is thin'] : []), '# Sources',
  ]
  ok(`${tag}: the sections are there in order, each question under its own heading with the guide's number and words`, JSON.stringify(heads) === JSON.stringify(wantHeads), { got: heads, want: wantHeads })
  ok(`${tag}: the title block names the study, the client, the release, the published version and date, and who it is built on`, f.paras[0].text === T.study.name && f.paras[1].text.includes(`Findings memo · ${T.study.client} · ${T.study.release} · Published v1, ${new Date(v.at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`) && f.paras[2].text.startsWith(`Built on ${v.facts.people} people (${v.facts.segments.map((g) => `${g.n} ${g.noun}`).join(', ')}).`) && f.paras[2].text.includes(`${v.facts.excluded} sessions excluded in Review are left out.`), f.paras.slice(0, 3).map((p) => p.text))

  // ═══ header and footer ═══
  const header = Object.keys(f.z).filter((k) => /^word\/header\d*\.xml$/.test(k)).map((k) => unesc(f.text(k).replace(/<[^>]*>/g, ''))).join('')
  const footer = Object.keys(f.z).filter((k) => /^word\/footer\d*\.xml$/.test(k)).map((k) => f.text(k)).join('')
  ok(`${tag}: the header is "{study} · Findings memo"`, header === `${T.study.name} · Findings memo`, header)
  ok(`${tag}: the footer is "{client} · Release · Published v{n} · AI-generated, accepted by {name} · Page n of N", with live page fields`, unesc(footer.replace(/<[^>]*>/g, '')).startsWith(`${T.study.client} · ${T.study.release} · Published v1 · AI-generated, accepted by ${WHO.by} · Page`) && footer.includes('PAGE') && footer.includes('NUMPAGES'), unesc(footer.replace(/<[^>]*>/g, '')))

  // ═══ words ═══
  const sentenceTexts = v.blocks.flatMap((b) => b.lines.map((l) => norm(l.text)))
  const bodyText = norm(f.paras.map((p) => p.text).join('\n'))
  ok(`${tag}: every approved sentence is in the memo, word for word`, sentenceTexts.every((t) => bodyText.includes(t)), sentenceTexts.filter((t) => !bodyText.includes(t)))
  const liveTexts = live.flatMap((b) => b.lines.map((l) => norm(l.text)))
  ok(`${tag}: the memo's sentences are the live report's, so the numbers match the Report screen`, liveTexts.every((t) => bodyText.includes(t)) && liveTexts.length === sentenceTexts.length)
  // Every "n of N" in the body is one the report holds: a sentence, a strength, a concept row, or the study's own counts.
  const liveFigs = new Set([...live.flatMap((b) => [...b.lines.map((l) => l.text), ...(b.strength ? [`${b.strength.n} of ${b.strength.of}`] : []), ...(b.footnote ? [b.footnote] : [])]).join(' ').matchAll(/(\d+) of (?:the |those )?(\d+)/g)].map((x) => `${x[1]} of ${x[2]}`))
  for (const r of cn.conceptRows(cb.getCodebook(STUDY), T.basis)?.rows ?? []) for (const k of ['said', 'did', 'showed']) if (r[k]) liveFigs.add(`${r[k].n} of ${r[k].of}`)
  const docFigs = [...new Set([...f.paras.map((p) => p.text).join(' ').matchAll(/(\d+) of (?:the |those )?(\d+)/g)].map((x) => `${x[1]} of ${x[2]}`))]
  ok(`${tag}: every "n of N" in the memo is one the live report holds`, docFigs.length > 10 && docFigs.every((x) => liveFigs.has(x)), docFigs.filter((x) => !liveFigs.has(x)))

  // ═══ quotes ═══
  const quoteParas = f.paras.filter((p) => p.runs.length === 1 && p.runs[0].italic && p.runs[0].font === 'Georgia')
  ok(`${tag}: every respondent quote is one italic Georgia run, in quotation marks`, quoteParas.length > 5 && quoteParas.every((p) => /^“.*”$/.test(p.text)))
  const printedQuotes = quoteParas.map((p) => p.text.slice(1, -1))
  ok(`${tag}: every quote in the memo is a seed quote, word for word`, printedQuotes.every((q) => seedQ.has(norm(q))), printedQuotes.filter((q) => !seedQ.has(norm(q))))
  ok(`${tag}: no other run in the memo is italic Georgia, and quotes appear nowhere else`, f.paras.every((p) => p.runs.every((r) => !(r.italic && r.font === 'Georgia') || quoteParas.includes(p))))
  // The quotes under each question are that question's own, in order, with a grey attribution line (person, group, mm:ss, session) under each.
  let perQ = []
  const qBlocks = v.blocks.filter((b) => b.kind === 'question')
  qBlocks.forEach((b) => {
    const at = f.paras.findIndex((p) => p.style === 'Heading2' && p.text === `${b.number}. ${b.title}`)
    const next = f.paras.findIndex((p, i) => i > at && /^Heading[12]$/.test(p.style ?? ''))
    const slice = f.paras.slice(at + 1, next === -1 ? undefined : next)
    const got = slice.filter((p) => quoteParas.includes(p)).map((p) => p.text.slice(1, -1))
    const wantAll = (b.quotes ?? []).map((q) => q.text)
    perQ.push({ id: b.id, got: got.length, avail: wantAll.length })
    ok(`${tag}: ${b.id}: its quotes are the first ${got.length} of its own ${wantAll.length}, in order`, got.length >= Math.min(1, wantAll.length) && got.join('|') === wantAll.slice(0, got.length).join('|'), { got, wantAll })
    ok(`${tag}: ${b.id}: each quote has its grey attribution (person · group · mm:ss · session)`, (b.quotes ?? []).slice(0, got.length).every((q) => slice.some((p) => p.text === `${q.participantId} · ${q.segment} · ${fmt.mmss(q.atSec)} · session ${q.sessionId}` && p.runs[0].sz <= 16)))
    ok(`${tag}: ${b.id}: its strength line reads "n of N people · Strong/Thin/Unanswered"`, slice.some((p) => p.text.startsWith(`${b.strength.n} of ${b.strength.of} people · ${b.strength.label}`)))
  })
  // Quotes drop from 2 to 1 only from the last question back, and only when the budget needs it.
  const fullWords = mp.planMemo(M, 1e9).plan.words
  const reduced = perQ.filter((q) => q.avail >= 2 && q.got === 1).map((q) => q.id)
  const firstReduced = perQ.findIndex((q) => q.avail >= 2 && q.got === 1)
  ok(`${tag}: ${fullWords > mp.MEMO_WORD_BUDGET ? `over the budget at ${fullWords} words, so second quotes went, last question first: ${reduced.join()}` : 'inside the budget, so every question keeps up to two quotes'}`, fullWords > mp.MEMO_WORD_BUDGET ? reduced.length >= 1 && perQ.slice(firstReduced).every((q) => q.avail < 2 || q.got === 1) && perQ.slice(0, firstReduced).every((q) => q.got === Math.min(2, q.avail)) : perQ.every((q) => q.got === Math.min(2, q.avail)), perQ)

  // ═══ numbers in the concept table and chart ═══
  const rows = cn.conceptRows(cb.getCodebook(STUDY), T.basis)?.rows ?? []
  const cp = v.blocks.find((b) => b.kind === 'concepts')
  if (cp) {
    const t = f.tables[0]
    const of = (x) => (x ? `${x.n} of ${x.of}` : 'Not asked')
    ok(`${tag}: the concept table has one row for each accepted concept, with said, chose and warmest-on-video as "n of N", equal to the Concepts screen`, t.length === 1 + cp.concepts.length && cp.concepts.every((c, i) => { const r = rows.find((x) => x.id === c.id); return t[i + 1].map((x) => x.text).join('|') === [r.name, of(r.said), of(r.did), of(r.showed)].join('|') }) && t[0].map((x) => x.text).join('|') === 'Concept|Said first|Chose to take home|Warmest first reaction, on video', t.map((r) => r.map((x) => x.text)))
    const chart = f.text('word/charts/chart1.xml')
    ok(`${tag}: a native chart with its workbook holds the people counts`, !!chart && Object.keys(f.z).some((k) => /^word\/embeddings\/.*\.xlsx$/.test(k)) && cp.concepts.every((c) => chart.includes(`<c:v>${c.name}</c:v>`)) && cp.concepts.every((c) => [c.said?.n, c.did?.n].every((x) => chart.includes(`<c:v>${x ?? 0}</c:v>`))) && f.paras.some((p) => p.chart))
    const faceParas = f.paras.filter((p) => / reads as /.test(p.text))
    ok(`${tag}: face readings are on Concepts only, cue first, as "reads as {label} · {confidence} confidence", with person, time and session`, faceParas.length === cp.concepts.filter((c) => c.faces.length).length && faceParas.every((p) => /^[^:]+: .+ · reads as \w+ · (High|Medium|Low) confidence \(P-\d{4}, \d\d:\d\d, session P-\d{4}-\d\)$/.test(p.text)) && f.paras.filter((p) => /reads as/.test(p.text)).length === faceParas.length, faceParas.map((p) => p.text))
  } else ok(`${tag}: (no concepts block)`, true)

  // ═══ sources ═══
  const srcLines = f.paras.filter((p) => /^Sources: /.test(p.text))
  const blocksPrinted = v.blocks.length
  ok(`${tag}: one quiet source line under each block (${blocksPrinted}), in small grey print`, srcLines.length === blocksPrinted && srcLines.every((p) => p.runs[0].sz <= 16), srcLines.length)
  const st = f.tables.at(-1)
  ok(`${tag}: the Sources table lists each numbered source once, numbered 1 to ${M.refs.length}, with its label and its session and time`, st.length === 1 + M.refs.length && M.refs.every((r, i) => st[i + 1][0].text === String(r.ref) && st[i + 1][1].text === r.source.label && st[i + 1][2].text === (r.source.quotes.map((q) => `${q.sessionId} · ${fmt.mmss(q.atSec)}`).join('; ') || '—')) && new Set(st.slice(1).map((r) => r[0].text)).size === M.refs.length)
  ok(`${tag}: every number on a source line is in the Sources table, and no number is repeated sentence by sentence`, srcLines.every((p) => p.text.replace('Sources: ', '').split(', ').every((x) => st.some((r) => r[0].text === x))) && !f.paras.some((p) => p.runs.some((r) => /^\[\d+\]$/.test(r.text) || (r.sz && r.sz < 16 && /^\d+$/.test(r.text)))))
  const sentenceCount = v.blocks.reduce((s, b) => s + b.lines.length, 0)
  ok(`${tag}: the source lines hold fewer numbers than the memo has sentences: one line a block, not a number a sentence`, srcLines.reduce((s, p) => s + p.text.replace('Sources: ', '').split(', ').length, 0) < sentenceCount)

  // ═══ footnotes ═══
  const fn = f.text('word/footnotes.xml')
  const fnText = unesc(fn.replace(/<[^>]*>/g, ' '))
  const refs = [...f.doc.matchAll(/<w:footnoteReference w:id="(\d+)"/g)].map((x) => x[1])
  ok(`${tag}: real footnotes: each referenced once, with the coverage note, the counting note and (if there are directional tensions) the directional note`, refs.length === new Set(refs).size && refs.length === plan.footnotes.length && plan.footnotes.every((x) => fnText.includes(x.text)) && (!cp?.footnote || fnText.includes(cp.footnote)) && fnText.includes(mp.FOOT_METHOD) && (!M.tensions?.sentences.some((s) => s.directional) || fnText.includes(mp.FOOT_DIRECTIONAL)), { refs, notes: plan.footnotes.map((x) => x.text) })

  // ═══ length: counted again from the file ═══
  const smallOrNot = (r) => r.sz > 16
  const docWords = f.paras.reduce((s, p) => s + p.runs.filter(smallOrNot).map((r) => r.text).join(' ').trim().split(/\s+/).filter(Boolean).length, 0) + f.tables.slice(0, -1).flat(2).filter((c) => c.sz > 16).reduce((s, c) => s + c.text.trim().split(/\s+/).filter(Boolean).length, 0)
  ok(`${tag}: the words a reader reads, counted from the file (small print left out), are the plan's ${plan.words} and within the ${mp.MEMO_WORD_BUDGET} budget`, docWords === plan.words && docWords <= mp.MEMO_WORD_BUDGET, { docWords, plan: plan.words })

  // ═══ rules over every part of the file ═══
  const everything = f.plain
  ok(`${tag}: no percent sign and no "percent" in any part (body, header, footer, footnotes, chart, workbook, properties)`, !/%|\bpercent\b/i.test(everything))
  ok(`${tag}: none of the banned words in any part`, !BANNED.test(everything.replace(/Microsoft Excel|ExcelWorksheet/g, '')), everything.match(BANNED)?.[0])
  ok(`${tag}: nobody excluded appears in any part`, T.excluded.every((p) => !everything.includes(p)), T.excluded)
  ok(`${tag}: the properties name the author and the title, and nothing from the Researcher's notes or implications`, f.text('docProps/core.xml').includes('PulseAI Qual') && f.text('docProps/core.xml').includes(`${T.study.name} - findings memo`))
  ok(`${tag}: every person named is from an accepted session`, [...new Set(everything.match(/P-\d{4}(?!-)/g) ?? [])].every((p) => T.accepted.some((a) => a.participantId === p)))

  // ═══ the Researcher's own words stay out ═══
  const withNotes = rp.setImplications(rp.setNote(report, 'exec', 'NOTE-MARKER-ZX81'), 'IMPLICATIONS-MARKER-QJ42')
  const vN = T.publish(withNotes).published.at(-1)
  const fN = read(await memo.buildMemoDocx(rx.buildExportModel(vN)))
  ok(`${tag}: implications and block notes never reach the memo`, !fN.plain.includes('MARKER'))

  // ═══ only approved, and frozen ═══
  // (Word ids for drawings count up between files, so the body is compared by its text and tables, not its raw XML.)
  const bodyOf = (x) => JSON.stringify([x.paras.map((p) => [p.style, p.text, p.runs.map((r) => [r.italic, r.font, r.sz])]), x.tables])
  const vBefore = bodyOf(f)
  const theme = cb.getCodebook(STUDY).themes.find((t) => cb.themeCodes(cb.getCodebook(STUDY), t).length >= 2 && !t.tensionId)
  const code = cb.themeCodes(cb.getCodebook(STUDY), theme).at(-1)
  cb.updateCodebook(STUDY, (d) => cb.moveCode(d, code.id, null, WHO))
  const stale = T.model(report).blocks.filter((b) => b.status === 'Out of date')
  ok(`${tag}: changing an input makes blocks Out of date (the state this needs)`, stale.length >= 1, T.model(report).blocks.map((b) => [b.id, b.status]))
  const v2 = T.publish(report).published.at(-1)
  const f2 = read(await memo.buildMemoDocx(rx.buildExportModel(v2)))
  const body2 = norm(f2.paras.map((p) => p.text).join('\n'))
  ok(`${tag}: a memo from a version published now has no Out of date block: none of its sentences are in it`, stale.every((b) => b.lines.every((l) => !body2.includes(norm(l.text)))), stale.map((b) => b.id))
  ok(`${tag}: the earlier version's memo is frozen: written again after the change, it is the same`, bodyOf(read(await memo.buildMemoDocx(rx.buildExportModel(v)))) === vBefore)
  // left out and unapproved
  cb.resetCodebook(); T.fresh()
  const q0 = T.model(rp.newReport(STUDY)).blocks.find((b) => b.kind === 'question')
  const vL = T.publish(T.approveAll(rp.newReport(STUDY), undefined, [q0.id])).published.at(-1)
  const bodyL = norm(read(await memo.buildMemoDocx(rx.buildExportModel(vL))).paras.map((p) => p.text).join('\n'))
  ok(`${tag}: a block that was left out never appears in the memo`, q0.lines.every((l) => !bodyL.includes(norm(l.text))) && !bodyL.includes(norm(q0.title)))
  // only some blocks
  const some = T.model(rp.newReport(STUDY)).blocks.filter((b) => b.kind === 'question').slice(0, 2).map((b) => b.id)
  const vP = T.publish(T.approveAll(rp.newReport(STUDY), some)).published.at(-1)
  const fP = read(await memo.buildMemoDocx(rx.buildExportModel(vP)))
  const headsP = fP.paras.filter((p) => /^Heading[12]$/.test(p.style ?? '')).map((p) => p.text)
  ok(`${tag}: a version with only some blocks gives a memo with only those blocks, and a Sources table for just them`, headsP.length === 4 && headsP[0] === 'Findings by guide question' && headsP.at(-1) === 'Sources' && !headsP.includes('Executive summary') && fP.tables.at(-1).length - 1 === rx.buildExportModel(vP).refs.length, headsP)
  ok(`${tag}: with nothing approved there is no memo, and the reason says so`, (() => { const empty = T.publish(rp.newReport(STUDY)).published.at(-1); const e = prep.prepareExport(empty); const p = mp.planMemo(rx.buildExportModel(empty)); return !e.ok && /Nothing is approved/.test(e.reason) && !p.ok && p.reason === 'Nothing is approved in the published version.' })())

  // ═══ the budget itself ═══
  const full = mp.planMemo(M, 1e9)
  ok(`${tag}: with room to spare every question keeps up to two quotes and every sentence is kept`, M.questions.every((q) => full.plan.quotes[q.id] === Math.min(2, q.quotes.length)) && full.plan.items.filter((i) => i.t === 'bullet' || i.t === 'para').length > 20)
  const tight = mp.planMemo(M, full.plan.words - 1)
  const lastTwo = [...M.questions].reverse().find((q) => q.quotes.length >= 2)
  ok(`${tag}: one word over the budget costs one second quote: the last question's that has two`, !lastTwo || (tight.ok && tight.plan.quotes[lastTwo.id] === 1 && M.questions.filter((q) => q.id !== lastTwo.id).every((q) => tight.plan.quotes[q.id] === full.plan.quotes[q.id])), tight.plan?.quotes)
  const floor = Math.min(...[...M.questions].map(() => 0)) // placeholder to keep the shape clear
  void floor
  // A model that offers three quotes for a question still prints at most two.
  const three = JSON.parse(JSON.stringify(M)); const q3 = three.questions.find((q) => q.quotes.length >= 2)
  if (q3) { q3.quotes.push({ ...q3.quotes[0], text: q3.quotes[0].text + ' (extra)' }); const p3 = mp.planMemo(three, 1e9); ok(`${tag}: a question offered three quotes prints two at most`, p3.ok && p3.plan.quotes[q3.id] === 2 && p3.plan.items.filter((i) => i.t === 'quote' && i.text.endsWith('(extra)')).length === 0) }
  const noMore = mp.planMemo(M, 400)
  ok(`${tag}: when cutting second quotes is not enough there is no memo (no sentence is ever cut), and the reason says so`, !noMore.ok && noMore.reason === mp.TOO_LONG)
  ok(`${tag}: however tight the budget, a question that prints a quote prints at least one and never more than two`, [1349, 1300, 1200, 1100].every((b) => { const r = mp.planMemo(M, b); return !r.ok || Object.entries(r.plan.quotes).every(([id, k]) => k >= Math.min(1, M.questions.find((q) => q.id === id).quotes.length) && k <= 2) }))
  return { T, M, f }
}

await suite('ice-cream-flavours')
await suite('pet-food-churn')

// ═══ the file name ═══
const fake = { version: 3, header: { studyName: 'A/B: "test" study' } }
ok('the file is named "{study} - memo - v{n} - {date}.docx", with characters a file name cannot hold replaced', memo.memoFileName(fake, new Date(2026, 10, 3)) === 'A-B- -test- study - memo - v3 - 2026-11-03.docx', memo.memoFileName(fake, new Date(2026, 10, 3)))
ok('and for Ice Cream: "Ice Cream Flavour Concept Test - memo - v1 - 2026-11-03.docx"', memo.memoFileName({ version: 1, header: { studyName: ice.ICE_RECORD.name } }, new Date(2026, 10, 3)) === 'Ice Cream Flavour Concept Test - memo - v1 - 2026-11-03.docx')
ok('the document type is the Word one', memo.DOCX_TYPE === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')

await vite.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('EXPORT MEMO FAILED:'); for (const x of failures) console.log(' - ' + x); process.exit(1) }
console.log('EXPORT MEMO: all checks passed')
process.exit(0)

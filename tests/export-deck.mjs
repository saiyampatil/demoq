// The PowerPoint (.pptx), tested on the FILE. The report is approved and published through the real functions, the deck is written, unzipped with fflate,
// and every check reads the file's own parts (slides, notes, charts, workbooks, relationships, properties), never the code that wrote it. What the file
// should say comes from the seed and from the live report. Ice Cream and Pet Food.   node tests/export-deck.mjs
import { createServer } from 'vite'
import { strFromU8, unzipSync } from 'fflate'

const vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' })
const m = (p) => vite.ssrLoadModule(p)
const cb = await m('/src/state/codebook.ts'), sess = await m('/src/mock/sessions.ts'), sd = await m('/src/state/seedDecisions.ts'), cn = await m('/src/state/concepts.ts')
const rb = await m('/src/state/reportBlocks.ts'), ri = await m('/src/state/reportInputs.ts'), rp = await m('/src/state/report.ts'), fx = await m('/src/state/reportFixture.ts'), rl = await m('/src/state/reportLogic.ts')
const rx = await m('/src/state/reportExport.ts'), rsn = await m('/src/state/reportSnapshot.ts'), fmt = await m('/src/state/reportExportFormat.ts')
const dp = await m('/src/export/deckPlan.ts'), dk = await m('/src/export/deck.ts'), prep = await m('/src/export/prepare.ts')
const ice = await m('/src/mock/iceCream.ts'), pet = await m('/src/mock/petFood.ts')
await m('/src/mock/iceCream/report.ts'); await m('/src/mock/report.ts')

const failures = []
let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 300)})`) }
const WHO = { by: 'Maya Ortiz' }
const norm = (s) => s.normalize('NFKC').replace(/\s+/g, ' ').trim()
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
// The limits, written out here and not read from the code under test: three quotes and three questions to a slide (the brief for this phase), and the
// design's own caps for the rest.
const LIM = { quotes: 3, columns: 3, execMax: 140, bullets: 5, sourceRows: 11, colWords: { 3: 115, 2: 170, 1: 260 } }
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

/** A pptx as slides (text, runs, tables, charts, notes) and as every part's text. */
function read(bytes) {
  const z = unzipSync(new Uint8Array(bytes))
  const text = (p) => (z[p] ? strFromU8(z[p]) : '')
  const all = Object.keys(z).filter((k) => /\.(xml|rels)$/.test(k)).map((k) => strFromU8(z[k]))
  const workbooks = Object.keys(z).filter((k) => /\.xlsx$/.test(k))
  for (const k of workbooks) { const inner = unzipSync(z[k]); for (const kk of Object.keys(inner).filter((x) => /\.xml$/.test(x))) all.push(strFromU8(inner[kk])) }
  const slideNames = Object.keys(z).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => Number(a.match(/(\d+)\.xml/)[1]) - Number(b.match(/(\d+)\.xml/)[1]))
  const tOf = (xml) => [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((x) => unesc(x[1]))
  const slides = slideNames.map((name) => {
    const xml = text(name)
    const rels = text(name.replace('slides/', 'slides/_rels/') + '.rels')
    const target = (re) => rels.match(new RegExp(`Target="\\.\\./${re}/([^"]+)"`))?.[1]
    const notesFile = target('notesSlides')
    const chartFiles = [...rels.matchAll(/Target="(?:\.\.|\/ppt)\/charts\/([^"]+)"/g)].map((x) => x[1])
    const runs = [...xml.matchAll(/<a:r>([\s\S]*?)<\/a:r>/g)].map((r) => ({ text: unesc((r[1].match(/<a:t>([^<]*)<\/a:t>/)?.[1]) ?? ''), italic: /<a:rPr[^>]*\bi="1"/.test(r[1]), font: r[1].match(/<a:latin typeface="([^"]*)"/)?.[1], sz: Number(r[1].match(/<a:rPr[^>]*\bsz="(\d+)"/)?.[1] ?? 0) }))
    const tables = [...xml.matchAll(/<a:tbl>[\s\S]*?<\/a:tbl>/g)].map((t) => [...t[0].matchAll(/<a:tr[ >][\s\S]*?<\/a:tr>/g)].map((r) => [...r[0].matchAll(/<a:tc[ >][\s\S]*?<\/a:tc>/g)].map((c) => tOf(c[0]).join(''))))
    const paras = [...xml.replace(/<a:tbl>[\s\S]*?<\/a:tbl>/g, '').matchAll(/<a:p>[\s\S]*?<\/a:p>/g)].map((p) => tOf(p[0]).join('')).filter(Boolean)
    const charts = chartFiles.map((f) => {
      const cx = text(`ppt/charts/${f}`)
      const series = [...cx.matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map((s) => ({
        name: unesc(s[0].match(/<c:tx>[\s\S]*?<c:v>([^<]*)<\/c:v>/)?.[1] ?? ''),
        cats: [...(s[0].match(/<c:cat>[\s\S]*?<\/c:cat>/)?.[0] ?? '').matchAll(/<c:v>([^<]*)<\/c:v>/g)].map((x) => unesc(x[1])),
        vals: [...(s[0].match(/<c:val>[\s\S]*?<\/c:val>/)?.[0] ?? '').matchAll(/<c:v>([^<]*)<\/c:v>/g)].map((x) => Number(x[1])),
      }))
      return { file: f, xml: cx, series, dir: cx.match(/<c:barDir val="(\w+)"/)?.[1], grouping: cx.match(/<c:grouping val="(\w+)"/)?.[1], labels: /<c:showVal val="1"\/>/.test(cx), alt: unesc(xml.match(/descr="([^"]*)"/)?.[1] ?? ''), hasWorkbook: /Target="[^"]*embeddings\/[^"]+\.xlsx"/.test(text(`ppt/charts/_rels/${f}.rels`)) }
    })
    return { name, xml, runs, tables, paras, charts, text: paras.join('\n') + '\n' + tables.flat(2).join(' '), notes: notesFile ? tOf(text(`ppt/notesSlides/${notesFile}`)).filter((l) => !/^\d+$/.test(l.trim())).join('\n') : null, hasPic: /<p:pic>/.test(xml) }
  })
  return { z, text, all, slides, plain: all.map((x) => unesc(x.replace(/<[^>]*>/g, ' '))).join('\n') }
}

const titleOf = (s) => s.paras[0] ?? ''
const baseTitle = (t) => t.replace(/, continued$/, '')

async function suite(STUDY) {
  const T = setup(STUDY)
  const tag = T.S.name
  T.fresh()
  let report = T.approveAll(rp.newReport(STUDY))
  const live = T.model(report).blocks
  const v = T.publish(report).published.at(-1)
  const M = rx.buildExportModel(v)
  const plan = dp.planDeck(M)
  ok(`${tag}: the deck is planned from a version that passes the validator`, rx.validateExport(M).length === 0 && plan.slides.length > 5, rx.validateExport(M))
  const bytes = await dk.buildDeckPptx(M)
  const f = read(bytes)
  const S = f.slides
  const seedQ = T.seedQuotes()
  const accepted = WHO.by
  const kinds = new Set(v.blocks.map((b) => b.kind))

  // ═══ the file ═══
  ok(`${tag}: a 16:9 presentation with ${plan.slides.length} slides, the plan's count`, S.length === plan.slides.length && f.text('ppt/presentation.xml').includes('<p:sldSz cx="12192000" cy="6858000"'), { slides: S.length, plan: plan.slides.length })
  ok(`${tag}: no image of any kind: no media files, no picture on any slide`, !Object.keys(f.z).some((k) => /^ppt\/media\//.test(k) && !k.endsWith('/')) && S.every((s) => !s.hasPic))
  ok(`${tag}: every slide has speaker notes`, S.every((s) => s.notes && s.notes.length > 20), S.map((s) => !!s.notes))

  // ═══ which slides, in order ═══
  const titles = S.map((s, i) => (i === 0 ? 'title' : baseTitle(titleOf(s))))
  const order = ['title', 'Who we spoke to', 'Executive summary', 'Concept results', 'Findings by guide question', 'How people sounded', 'In their words', 'Tensions', 'Where the evidence is thin', 'Sources']
  const rank = (t) => order.indexOf(t)
  ok(`${tag}: slides come in the planned order: title, who we spoke to, executive summary, concepts, findings, themes, quotes, tensions, thin, sources`, titles.every((t, i) => rank(t) >= 0 && (i === 0 || rank(t) >= rank(titles[i - 1]))), titles)
  const has = (t) => titles.includes(t)
  ok(`${tag}: a slide for a block exists only if that block was approved and published`, has('Executive summary') === kinds.has('exec') && has('Concept results') === kinds.has('concepts') && has('Findings by guide question') === kinds.has('question') && has('How people sounded') === kinds.has('sounded') && has('Tensions') === kinds.has('tensions') && has('Where the evidence is thin') === kinds.has('thin') && has('In their words') === v.blocks.some((b) => (b.quotes ?? []).length), titles)
  ok(`${tag}: a part that runs over several slides says "continued" on every slide after the first, never "1 of 2" (which would read as a count of people)`, [...new Set(titles)].every((t) => { const idx = S.map((x, i) => [i, titleOf(x)]).filter(([i, x]) => i > 0 && baseTitle(x) === t).map(([, x]) => x); return idx.every((x, i) => x === (i === 0 ? t : `${t}, continued`)) }) && S.every((x) => !/ \(\d+ of \d+\)$/.test(titleOf(x))))

  // ═══ title and who ═══
  ok(`${tag}: the title slide names the study, the client, the release, the published version and date, and who it is built on`, S[0].paras[0] === T.study.name && S[0].paras.some((p) => p === `Findings · ${T.study.client}`) && S[0].paras.some((p) => p === `${T.study.release} · Published v1, ${new Date(v.at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`) && S[0].paras.some((p) => p.startsWith(`Built on ${v.facts.people} people (${v.facts.segments.map((g) => `${g.n} ${g.noun}`).join(', ')}).`)), S[0].paras)
  const who = S[1].text
  ok(`${tag}: "Who we spoke to" shows the study's own counts: people, each group, the excluded, the mode`, who.includes(String(v.facts.people)) && v.facts.segments.every((g) => S[1].paras.includes(String(g.n)) && S[1].paras.includes(g.noun)) && (v.facts.excluded === 0 || (S[1].paras.includes(String(v.facts.excluded)) && S[1].paras.includes(v.facts.excluded === 1 ? 'excluded session, left out' : 'excluded sessions, left out'))) && S[1].paras.includes(v.facts.mode === 'ai' ? 'AI-led' : 'Human-led'), S[1].paras)

  // ═══ sentences ═══
  const allText = norm(S.map((s) => s.text).join('\n'))
  const sentences = v.blocks.flatMap((b) => b.lines.map((l) => ({ id: l.id, text: norm(l.text), lead: l.lead, block: b.id })))
  ok(`${tag}: every approved sentence is on a slide, word for word`, sentences.every((s) => allText.includes(s.text)), sentences.filter((s) => !allText.includes(s.text)).map((s) => s.text))
  const liveTexts = live.flatMap((b) => b.lines.map((l) => norm(l.text)))
  ok(`${tag}: the slides' sentences are the live report's, so the numbers match the Report screen`, liveTexts.every((t) => allText.includes(t)) && liveTexts.length === sentences.length)
  const liveFigs = new Set([...live.flatMap((b) => [...b.lines.map((l) => l.text), ...(b.strength ? [`${b.strength.n} of ${b.strength.of}`] : []), ...(b.footnote ? [b.footnote] : [])]).join(' ').matchAll(/(\d+) of (?:the |those )?(\d+)/g)].map((x) => `${x[1]} of ${x[2]}`))
  for (const r of cn.conceptRows(cb.getCodebook(STUDY), T.basis)?.rows ?? []) for (const k of ['said', 'did', 'showed']) if (r[k]) liveFigs.add(`${r[k].n} of ${r[k].of}`)
  for (const t of v.blocks.flatMap((b) => b.themes ?? [])) liveFigs.add(`${t.n} of ${t.of}`)
  const slideFigs = [...new Set([...S.map((s) => s.paras.join(' ') + ' ' + s.tables.flat(2).join(' ')).join(' ').matchAll(/(\d+) of (?:the |those )?(\d+)/g)].map((x) => `${x[1]} of ${x[2]}`))]
  ok(`${tag}: every "n of N" on a slide is one the live report holds`, slideFigs.length > 8 && slideFigs.every((x) => liveFigs.has(x)), slideFigs.filter((x) => !liveFigs.has(x)))
  const execSlides = S.filter((s) => baseTitle(titleOf(s)) === 'Executive summary')
  ok(`${tag}: the executive summary is sentences or paragraphs of them, and no slide holds more than ${LIM.execMax} words`, execSlides.every((s) => s.paras.slice(1, -3).join(' ').split(/\s+/).length <= LIM.execMax) && plan.slides.filter((x) => x.kind === 'exec').every((x) => dp.slideWords(x) <= LIM.execMax), plan.slides.filter((x) => x.kind === 'exec').map((x) => dp.slideWords(x)))

  // ═══ findings: all of a question's sentences, up to three columns ═══
  const qBlocks = v.blocks.filter((b) => b.kind === 'question')
  const fSlides = S.filter((s) => baseTitle(titleOf(s)) === 'Findings by guide question')
  const headsOnSlides = fSlides.flatMap((s) => qBlocks.filter((b) => s.paras.includes(`${b.number}. ${b.title}`)).map((b) => b.id))
  ok(`${tag}: every guide question is on exactly one findings slide, in guide order, with its number, words and "n of N people · Strong/Thin/Unanswered" line`, JSON.stringify(headsOnSlides) === JSON.stringify(qBlocks.map((b) => b.id)) && qBlocks.every((b) => fSlides.some((s) => s.paras.some((p) => p.startsWith(`${b.strength.n} of ${b.strength.of} people · ${b.strength.label}`)))), headsOnSlides)
  ok(`${tag}: no findings slide has more than ${LIM.columns} questions, and none is over its column capacity`, plan.slides.filter((x) => x.kind === 'findings').every((x) => x.body.columns.length <= LIM.columns && x.body.columns.every((c) => { const w = c.heading.split(/\s+/).length + (c.strength ?? '').split(/\s+/).length + c.bullets.reduce((a, p) => a + p.map((r) => r.text).join(' ').split(/\s+/).length, 0); return w <= LIM.colWords[x.body.columns.length] || x.body.columns.length === 1 })))
  ok(`${tag}: findings slides are shared out evenly (no slide holds one question while another holds three, unless capacity forces it)`, (() => { const sizes = plan.slides.filter((x) => x.kind === 'findings').map((x) => x.body.columns.length); return Math.max(...sizes) - Math.min(...sizes) <= 1 })(), plan.slides.filter((x) => x.kind === 'findings').map((x) => x.body.columns.length))

  // ═══ quotes ═══
  const qSlides = S.filter((s) => baseTitle(titleOf(s)) === 'In their words')
  const quoteRuns = S.flatMap((s) => s.runs.filter((r) => r.italic && r.font === 'Georgia').map((r) => ({ slide: s, ...r })))
  ok(`${tag}: every respondent quote is italic Georgia in quotation marks, and every one is a seed quote, word for word`, quoteRuns.length >= 3 && quoteRuns.every((r) => /^“.*”$/.test(r.text) && seedQ.has(norm(r.text.slice(1, -1)))), quoteRuns.filter((r) => !seedQ.has(norm(r.text.slice(1, -1)))).map((r) => r.text))
  ok(`${tag}: quotes appear only on "In their words" slides (nothing else is italic Georgia)`, quoteRuns.every((r) => qSlides.includes(r.slide)))
  const wantQuotes = qBlocks.flatMap((b) => (b.quotes ?? []).slice(0, 1).map((q) => ({ n: b.number, q })))
  ok(`${tag}: one quote for each guide question that has one (its first), in guide order, ${LIM.quotes} to a slide at most`, JSON.stringify(quoteRuns.map((r) => norm(r.text.slice(1, -1)))) === JSON.stringify(wantQuotes.map((x) => norm(x.q.text))) && qSlides.every((s) => s.runs.filter((r) => r.italic && r.font === 'Georgia').length <= LIM.quotes), qSlides.map((s) => s.runs.filter((r) => r.italic && r.font === 'Georgia').length))
  ok(`${tag}: each quote has its grey attribution (person · group · mm:ss · session) and its question`, wantQuotes.every((x) => qSlides.some((s) => s.paras.includes(`${x.q.participantId} · ${x.q.segment} · ${fmt.mmss(x.q.atSec)} · session ${x.q.sessionId}`) && s.paras.includes(`Question ${x.n}`))))

  // ═══ charts and tables ═══
  const cp = v.blocks.find((b) => b.kind === 'concepts')
  const chartSlides = S.filter((s) => s.charts.length)
  ok(`${tag}: ${(cp ? 1 : 0) + (v.blocks.some((b) => b.kind === 'sounded') ? 1 : 0)} native chart(s), each its own part with an embedded workbook (Edit Data), described for screen readers, with the counts shown as labels`, chartSlides.flatMap((s) => s.charts).length === (cp ? 1 : 0) + (v.blocks.some((b) => b.kind === 'sounded') ? 1 : 0) && chartSlides.flatMap((s) => s.charts).every((c) => c.hasWorkbook && c.labels && c.alt.length > 20), chartSlides.flatMap((s) => s.charts).map((c) => [c.file, c.hasWorkbook, c.labels]))
  if (cp) {
    const rows = cn.conceptRows(cb.getCodebook(STUDY), T.basis)?.rows ?? []
    const cs = S.find((s) => baseTitle(titleOf(s)) === 'Concept results')
    const ch = cs.charts[0]
    ok(`${tag}: the concept chart is a clustered column chart of people: said first, chose to take home, warmest first reaction on video, with the Concepts screen's counts`, ch.dir === 'col' && ch.grouping === 'clustered' && ch.series.map((x) => x.name).join('|') === 'Said first|Chose to take home|Warmest first reaction, on video' && cp.concepts.every((c, i) => { const r = rows.find((x) => x.id === c.id); return ch.series.every((s) => s.cats[i] === r.name) && ch.series[0].vals[i] === (r.said?.n ?? 0) && ch.series[1].vals[i] === (r.did?.n ?? 0) && ch.series[2].vals[i] === r.showed.n }), ch.series)
    const of = (x) => (x ? `${x.n} of ${x.of}` : 'Not asked')
    ok(`${tag}: beside it, a table of "n of N" for each concept, equal to the Concepts screen`, JSON.stringify(cs.tables[0]) === JSON.stringify([['Concept', 'Said first', 'Chose to take home', 'Warmest first reaction, on video'], ...cp.concepts.map((c) => { const r = rows.find((x) => x.id === c.id); return [r.name, of(r.said), of(r.did), of(r.showed)] })]), cs.tables[0])
    const faceLines = cs.paras.filter((p) => / reads as /.test(p))
    ok(`${tag}: face readings are on the concepts slide only, cue first, "reads as {label} · {confidence} confidence", with person, time and session`, faceLines.length === cp.concepts.filter((c) => c.faces.length).length && faceLines.every((p) => /^[^:]+: .+ · reads as \w+ · (High|Medium|Low) confidence \(P-\d{4}, \d\d:\d\d, session P-\d{4}-\d\)$/.test(p)) && S.filter((s) => s !== cs).every((s) => !/reads as/.test(s.text + (s.notes ?? ''))), faceLines)
  }
  const th = v.blocks.find((b) => b.kind === 'sounded')
  if (th) {
    const ts = S.find((s) => baseTitle(titleOf(s)) === 'How people sounded')
    const ch = ts.charts[0]
    const want = th.themes.map((t) => ({ cat: `${t.name} · ${t.n} of ${t.of}`, n: t.n, live: rl.numbersOf(t.id, { doc: cb.getCodebook(STUDY), basis: T.basis }) }))
    ok(`${tag}: the theme chart is a bar chart of people for each theme with an accepted insight, each labelled "n of N", equal to the report's counts`, ch.dir === 'bar' && want.every((w) => w.live && w.live.n === w.n && w.cat.endsWith(`${w.live.n} of ${w.live.of}`)) && JSON.stringify([...ch.series[0].cats].reverse()) === JSON.stringify(want.map((w) => w.cat)) && JSON.stringify([...ch.series[0].vals].reverse()) === JSON.stringify(want.map((w) => w.n)), ch.series[0])
  }

  // ═══ sources ═══
  const srcSlides = S.filter((s) => baseTitle(titleOf(s)) === 'Sources')
  const rows = srcSlides.flatMap((s) => s.tables[0].slice(1))
  ok(`${tag}: the Sources slides list each numbered source once, 1 to ${M.refs.length}, with its label and its session IDs and times`, rows.length === M.refs.length && M.refs.every((r, i) => rows[i][0] === String(r.ref) && rows[i][1] === r.source.label && rows[i][2] === (r.source.quotes.map((q) => `${q.sessionId} · ${fmt.mmss(q.atSec)}`).join('; ') || '—')) && srcSlides.every((s) => s.tables[0].length - 1 <= LIM.sourceRows), rows.length)
  const lines = S.flatMap((s) => s.paras.filter((p) => /^Sources: \d/.test(p)))
  ok(`${tag}: a short source line in the footer of each slide that makes claims, and every number on it is in the Sources table`, lines.length >= S.filter((s) => ['Executive summary', 'Concept results', 'Findings by guide question', 'How people sounded', 'Tensions', 'Where the evidence is thin'].includes(baseTitle(titleOf(s)))).length && lines.every((l) => l.replace('Sources: ', '').split(', ').every((x) => rows.some((r) => r[0] === x))), lines)
  ok(`${tag}: the footer on every slide after the title is "{client} · {release} · Published v{n} · AI-generated, accepted by {name}"`, S.slice(1).every((s) => s.paras.includes(`${T.study.client} · ${T.study.release} · Published v1 · AI-generated, accepted by ${accepted}`)) && S[0].paras.includes(`${T.study.client} · ${T.study.release} · Published v1 · AI-generated, accepted by ${accepted}`))

  // ═══ notes: full sentences, every source, who accepted ═══
  const sentenceSlides = S.filter((s) => ['Executive summary', 'Concept results', 'Findings by guide question', 'How people sounded', 'Tensions', 'Where the evidence is thin'].includes(baseTitle(titleOf(s))))
  ok(`${tag}: the speaker notes end with "AI-generated, accepted by {name}, version {n}." on every slide`, S.every((s) => s.notes.trim().endsWith(`AI-generated, accepted by ${accepted}, version 1.`)))
  ok(`${tag}: the notes of a slide hold every sentence on it, in full`, sentenceSlides.every((s) => { const on = sentences.filter((x) => s.text.includes(x.text)); return on.length > 0 && on.every((x) => norm(s.notes).includes(x.text)) }))
  ok(`${tag}: the notes hold every source of those sentences: label, person, mm:ss and session`, sentenceSlides.every((s) => { const refs = (s.paras.find((p) => /^Sources: \d/.test(p)) ?? '').replace('Sources: ', '').split(', ').filter(Boolean).map(Number); return refs.length > 0 && refs.every((rn) => { const r = M.refs.find((x) => x.ref === rn); return s.notes.includes(`${rn}. ${r.source.label}`) && r.source.quotes.every((q) => s.notes.includes(`${q.participantId} ${fmt.mmss(q.atSec)} (session ${q.sessionId})`)) }) }))

  ok(`${tag}: a tensions or thin-evidence slide holds at most ${LIM.bullets} bullets`, S.filter((s) => ['Tensions', 'Where the evidence is thin'].includes(baseTitle(titleOf(s)))).every((s) => s.runs.filter((r) => r.text && s.paras.length).length > 0 && plan.slides.filter((x) => x.kind === 'tensions' || x.kind === 'thin').every((x) => x.body.paras.length <= LIM.bullets)))
  // ═══ tensions: the Directional tag ═══
  const tn = S.filter((s) => baseTitle(titleOf(s)) === 'Tensions')
  const directional = M.tensions?.sentences.some((s) => s.directional)
  ok(`${tag}: a Directional tag follows each directional tension, with its one-line meaning on the slide`, !M.tensions || (M.tensions.sentences.filter((s) => s.directional).length === tn.flatMap((s) => s.runs.filter((r) => r.text === ' Directional')).length && (!directional || tn.some((s) => s.paras.includes('Directional: a group under 10 people.')))))

  // ═══ rules over every part of the file ═══
  const everything = f.plain
  ok(`${tag}: no percent sign and no "percent" in any part (slides, notes, charts, workbooks, properties)`, !/%|\bpercent\b/i.test(everything))
  ok(`${tag}: none of the banned words in any part`, !BANNED.test(everything.replace(/Microsoft Excel|ExcelWorksheet/g, '')), everything.match(BANNED)?.[0])
  ok(`${tag}: nobody excluded appears in any part, and everyone named is from an accepted session`, T.excluded.every((p) => !everything.includes(p)) && [...new Set(everything.match(/P-\d{4}(?!-)/g) ?? [])].every((p) => T.accepted.some((a) => a.participantId === p)), T.excluded)
  ok(`${tag}: the properties name the author and the title`, f.text('docProps/core.xml').includes('PulseAI Qual') && f.text('docProps/core.xml').includes(`${T.study.name} - findings`))

  // ═══ the Researcher's own words stay out ═══
  const vN = T.publish(rp.setImplications(rp.setNote(report, 'exec', 'NOTE-MARKER-ZX81'), 'IMPLICATIONS-MARKER-QJ42')).published.at(-1)
  ok(`${tag}: implications and block notes never reach the deck`, !read(await dk.buildDeckPptx(rx.buildExportModel(vN))).plain.includes('MARKER'))

  // ═══ only approved, and frozen ═══
  const bodyOf = (x) => JSON.stringify(x.slides.map((s) => [s.paras, s.tables, s.notes, s.charts.map((c) => c.series)]))
  const before = bodyOf(f)
  const theme = cb.getCodebook(STUDY).themes.find((t) => cb.themeCodes(cb.getCodebook(STUDY), t).length >= 2 && !t.tensionId)
  const code = cb.themeCodes(cb.getCodebook(STUDY), theme).at(-1)
  cb.updateCodebook(STUDY, (d) => cb.moveCode(d, code.id, null, WHO))
  const stale = T.model(report).blocks.filter((b) => b.status === 'Out of date')
  ok(`${tag}: changing an input makes blocks Out of date (the state this needs)`, stale.length >= 1)
  const v2 = T.publish(report).published.at(-1)
  const f2 = read(await dk.buildDeckPptx(rx.buildExportModel(v2)))
  const body2 = norm(f2.slides.map((s) => s.text + '\n' + s.notes).join('\n'))
  ok(`${tag}: a deck from a version published now has no Out of date block: none of its sentences are on a slide or in its notes`, stale.every((b) => b.lines.every((l) => !body2.includes(norm(l.text)))), stale.map((b) => b.id))
  ok(`${tag}: the earlier version's deck is frozen: written again after the change, it is the same`, bodyOf(read(await dk.buildDeckPptx(rx.buildExportModel(v)))) === before)
  cb.resetCodebook(); T.fresh()
  const q0 = T.model(rp.newReport(STUDY)).blocks.find((b) => b.kind === 'question')
  const vL = T.publish(T.approveAll(rp.newReport(STUDY), undefined, [q0.id])).published.at(-1)
  const fL = read(await dk.buildDeckPptx(rx.buildExportModel(vL)))
  const bodyL = norm(fL.slides.map((s) => s.text + '\n' + s.notes).join('\n'))
  ok(`${tag}: a block that was left out never appears: not its sentences, its title or its quotes`, q0.lines.every((l) => !bodyL.includes(norm(l.text))) && !bodyL.includes(norm(q0.title)))
  const some = T.model(rp.newReport(STUDY)).blocks.filter((b) => b.kind === 'question').slice(0, 2).map((b) => b.id)
  const vP = T.publish(T.approveAll(rp.newReport(STUDY), some)).published.at(-1)
  const mP = rx.buildExportModel(vP)
  const fP = read(await dk.buildDeckPptx(mP))
  const tP = fP.slides.map((s, i) => (i === 0 ? 'title' : baseTitle(titleOf(s))))
  ok(`${tag}: a version with only some blocks gives only title, who, those findings, their quotes and the sources, and no chart`, JSON.stringify(tP.filter((t, i, a) => a.indexOf(t) === i)) === JSON.stringify(['title', 'Who we spoke to', 'Findings by guide question', 'In their words', 'Sources']) && fP.slides.every((s) => !s.charts.length) && fP.slides.find((s) => s.tables.length && baseTitle(titleOf(s)) === 'Sources').tables[0].length - 1 === mP.refs.length, tP)
  ok(`${tag}: with nothing approved there is no deck, and the reason says so`, (() => { const empty = T.publish(rp.newReport(STUDY)).published.at(-1); const e = prep.prepareExport(empty); return !e.ok && /Nothing is approved/.test(e.reason) })())
}

await suite('ice-cream-flavours')
await suite('pet-food-churn')

const fake = { version: 3, header: { studyName: 'A/B: "test" study' } }
ok('the file is named "{study} - deck - v{n} - {date}.pptx", with characters a file name cannot hold replaced', dk.deckFileName(fake, new Date(2026, 10, 3)) === 'A-B- -test- study - deck - v3 - 2026-11-03.pptx', dk.deckFileName(fake, new Date(2026, 10, 3)))
ok('and for Ice Cream: "Ice Cream Flavour Concept Test - deck - v1 - 2026-11-03.pptx"', dk.deckFileName({ version: 1, header: { studyName: ice.ICE_RECORD.name } }, new Date(2026, 10, 3)) === 'Ice Cream Flavour Concept Test - deck - v1 - 2026-11-03.pptx')
ok('the type is the PowerPoint one', dk.PPTX_TYPE === 'application/vnd.openxmlformats-officedocument.presentationml.presentation')

await vite.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('EXPORT DECK FAILED:'); for (const x of failures) console.log(' - ' + x); process.exit(1) }
console.log('EXPORT DECK: all checks passed')
process.exit(0)

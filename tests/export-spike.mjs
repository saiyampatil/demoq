// Phase 1 spike, in the browser: both libraries load on demand under Vite, build a file, and the file has the parts the plan relies on.
// The files are made by the page itself (the way the Exports dialog will make them), then unzipped here with fflate.
//   npx vite --port 5199 --strictPort &   then   node tests/export-spike.mjs
import { unzipSync, strFromU8 } from 'fflate'
import { launch } from './cdp.mjs'

const b = await launch()
const failures = []
let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 240)})`) }
const DATA = {
  title: 'Spike study · Findings memo', subtitle: 'A client · Release v1.0 · Published v1 · 20 people',
  concepts: [{ name: 'Concept A', said: 8, did: 10 }, { name: 'Concept B', said: 5, did: 3 }, { name: 'Concept C', said: 7, did: 7 }],
  quote: { text: 'Quote words, exactly as said.', source: 'P-0001 · Parent · 03:36 · session P-0001-1' },
  sentence: '10 of 20 chose Concept A to take home.', footnote: 'Source: Concept line. P-0001-1 03:36', footer: 'A client · Release v1.0 · Published v1 · AI-generated, accepted by A Person', notes: 'Notes. AI-generated, accepted by A Person, version 1.',
}
const B64 = (u8) => Buffer.from(u8).toString('base64')
const files = {}
try {
  await b.goto('/researcher')
  // The first import of a new dependency makes the dev server optimise it and reload the page, which loses that call: so the call is repeated.
  let res
  for (let i = 0; i < 4 && !res; i++) {
    res = await b.evaluate(`(async()=>{
    const sp = await import('/src/export/spike.ts'); const k = await import('/src/export/constants.ts')
    const enc = (buf) => { let s=''; const u=new Uint8Array(buf); for (let i=0;i<u.length;i+=0x8000) s+=String.fromCharCode(...u.subarray(i,i+0x8000)); return btoa(s) }
    const t0 = performance.now(); const d = await sp.buildSpikeDocx(${JSON.stringify(DATA)}); const t1 = performance.now(); const p = await sp.buildSpikePptx(${JSON.stringify(DATA)}); const t2 = performance.now()
    return { docx: enc(d), pptx: enc(p), page: k.PAGE_SIZE, ms: [Math.round(t1-t0), Math.round(t2-t1)] }
  })()`).catch(() => undefined)
    if (!res) await b.sleep(4000)
  }
  if (!res) throw new Error('the files were not built')
  files.docx = unzipSync(new Uint8Array(Buffer.from(res.docx, 'base64')))
  files.pptx = unzipSync(new Uint8Array(Buffer.from(res.pptx, 'base64')))
  const txt = (z, p) => (z[p] ? strFromU8(z[p]) : '')
  const names = (z) => Object.keys(z)
  ok('both files are built in the browser, from libraries loaded on demand', Object.keys(files.docx).length > 10 && Object.keys(files.pptx).length > 10, { docx: names(files.docx).length, pptx: names(files.pptx).length, ms: res.ms })

  // Word
  const doc = txt(files.docx, 'word/document.xml')
  ok('docx: a native chart part with its own embedded workbook (Edit Data opens it)', !!files.docx['word/charts/chart1.xml'] && names(files.docx).some((x) => /^word\/embeddings\/.*\.xlsx$/.test(x)) && doc.includes('<c:chart '))
  const chart = txt(files.docx, 'word/charts/chart1.xml')
  ok('docx: the chart holds the counts as numbers, with the series and category names', ['Said first', 'Chose to take home', 'Concept A', 'Concept B', 'Concept C'].every((x) => chart.includes(`<c:v>${x}</c:v>`)) && ['8', '5', '7', '10', '3'].every((x) => chart.includes(`<c:v>${x}</c:v>`)))
  ok('docx: a real footnote with its text, referenced from the sentence', txt(files.docx, 'word/footnotes.xml').includes(DATA.footnote) && doc.includes('<w:footnoteReference'))
  const foot = names(files.docx).filter((x) => /^word\/footer\d*\.xml$/.test(x)).map((x) => txt(files.docx, x)).join('')
  ok('docx: a footer with the text and live page number fields (Page n of N)', foot.includes('AI-generated, accepted by A Person') && foot.includes('PAGE') && foot.includes('NUMPAGES'))
  ok('docx: the page is the constant PAGE_SIZE (A4 by default)', doc.includes(`<w:pgSz w:w="${res.page.width}" w:h="${res.page.height}"`), res.page)
  ok('docx: a respondent quote is italic Georgia in quotation marks; body text is Calibri', /<w:i\/>/.test(doc) && doc.includes('w:ascii="Georgia"') && txt(files.docx, 'word/styles.xml').includes('w:ascii="Calibri"') && doc.includes('“Quote words, exactly as said.”'))
  ok('docx: no image of any kind (no media folder)', !names(files.docx).some((x) => x.startsWith('word/media/')))

  // PowerPoint
  const slide = txt(files.pptx, 'ppt/slides/slide1.xml')
  ok('pptx: one slide, 16:9', names(files.pptx).filter((x) => /^ppt\/slides\/slide\d+\.xml$/.test(x)).length === 1 && txt(files.pptx, 'ppt/presentation.xml').includes('cx="12192000" cy="6858000"'))
  const pc = txt(files.pptx, 'ppt/charts/chart1.xml')
  ok('pptx: a native clustered column chart with its embedded workbook, holding the counts', pc.includes('<c:barDir val="col"/>') && pc.includes('<c:grouping val="clustered"/>') && names(files.pptx).some((x) => /^ppt\/embeddings\/.*\.xlsx$/.test(x)) && ['8', '5', '7', '10', '3'].every((x) => pc.includes(`<c:v>${x}</c:v>`)))
  ok('pptx: speaker notes with the sources and the AI line', txt(files.pptx, 'ppt/notesSlides/notesSlide1.xml').includes('AI-generated, accepted by A Person, version 1.'))
  ok('pptx: the quote is italic Georgia in quotation marks, with its source line, and the footer source line is there', slide.includes('typeface="Georgia"') && slide.includes('i="1"') && slide.includes('“Quote words, exactly as said.”') && slide.includes(DATA.quote.source) && slide.includes(DATA.footnote))
  ok('pptx: no image of any kind (no media files)', !names(files.pptx).some((x) => x.startsWith('ppt/media/') && !x.endsWith('/')))

  // Both
  const all = [...Object.entries(files.docx), ...Object.entries(files.pptx)].filter(([k]) => /\.xml$/.test(k)).map(([, v]) => strFromU8(v)).join('\n')
  ok('neither file has a percent sign', !all.includes('%'))
  ok('neither names a banned word', !/\b(felt|emotion score|high emotion|micro-?expression|signals?|telemetry|pulled against|argued for|complained|uncertain|fits)\b/i.test(all.replace(/<[^>]*>/g, ' ')))
} catch (e) {
  failures.push(`stopped: ${e.message}`)
}
b.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('EXPORT SPIKE FAILED:'); for (const f of failures) console.log(' - ' + f); process.exit(1) }
console.log('EXPORT SPIKE OK')
process.exit(0)

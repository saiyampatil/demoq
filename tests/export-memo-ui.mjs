// The Exports dialog and the Memo download, in the browser, as a researcher uses them: nothing before Publish, the memo after it, the change note, the
// frozen version, a republish. The memo is the file Chrome actually downloads, opened with fflate.
//   npx vite --port 5199 --strictPort &   then   node tests/export-memo-ui.mjs
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { launch } from './cdp.mjs'

const b = await launch()
const dl = mkdtempSync(join(tmpdir(), 'memo-dl-'))
const failures = []
let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 300)})`) }
const q = (s) => JSON.stringify(s)
const norm = (s) => s.normalize('NFKC').replace(/\s+/g, ' ').trim()
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const click = async (sel) => { const done = await b.poll(`(()=>{const e=document.querySelector(${q(sel)});if(!e||e.disabled)return false;e.click();return true})()`, 5000); if (!done) throw new Error(`nothing to click for ${sel}`); await b.sleep(250) }
const text = (sel) => b.evaluate(`document.querySelector(${q(sel)})?.innerText.replace(/\\s+/g,' ').trim() ?? null`)
const MOD = `window.__mod = (path) => import(performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes(path + '.ts')).pop() ?? path + '.ts')`
const today = new Date()
const isoLocal = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
const STUDY = 'ice-cream-flavours'
const NAME = 'Ice Cream Flavour Concept Test'
const URL = `/researcher/studies/${STUDY}/analysis/report?fixture=a2-accepted`

/** Clicks Download on the memo row and returns the file Chrome saved: its name and its text (paragraphs). */
async function download(button = 'export-memo', ext = '.docx') {
  for (const f of readdirSync(dl)) rmSync(join(dl, f))
  await click(`[data-testid=${button}]`)
  let name
  for (let i = 0; i < 60 && !name; i++) { await b.sleep(250); name = readdirSync(dl).find((f) => f.endsWith(ext)) }
  if (!name) throw new Error(`no ${ext} file was downloaded`)
  await b.sleep(300)
  const z = unzipSync(new Uint8Array(readFileSync(join(dl, name))))
  if (ext === '.pptx') {
    const slides = Object.keys(z).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    const body = norm(slides.map((k) => [...strFromU8(z[k]).matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((x) => unesc(x[1])).join('\n')).join('\n'))
    return { name, slides: slides.length, body, z }
  }
  const doc = strFromU8(z['word/document.xml'])
  const paras = [...doc.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, '').matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map((p) => unesc([...p[0].matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((x) => x[1]).join('')))
  return { name, paras, body: norm(paras.join('\n')), z }
}
const openDialog = async () => { await click('[data-testid=exports]'); await b.poll(`!!document.querySelector('[data-testid=exports-dialog]')`, 4000); await b.sleep(300) }
const closeDialog = async () => { await click('[data-testid=exports-close]'); await b.sleep(250) }

try {
  await b.viewport(1280, 900)
  await b.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl, eventsEnabled: true })
  await b.goto('/researcher'); await b.evaluate('localStorage.clear(); sessionStorage.clear(); true')
  await b.goto(URL); await b.waitFor('Built on'); await b.sleep(2500)

  // ═══ before the first Publish ═══
  await openDialog()
  ok('the dialog is titled Exports and lists the memo, the PowerPoint, the Excel codebook, and the Storyboard and Showreel', await b.evaluate(`['memo','pptx','excel','video'].every(k=>!!document.querySelector('[data-testid=row-'+k+']'))`) && (await text('[role=dialog]'))?.startsWith('Exports'))
  ok('before Publish the memo is disabled, and says: "Publish first. Exports use the frozen version."', (await b.evaluate(`document.querySelector('[data-testid=export-memo]').disabled`)) && (await text('[data-testid=reason-memo]')) === 'Publish first. Exports use the frozen version.')
  ok('the PowerPoint is disabled too, with the same reason', (await b.evaluate(`document.querySelector('[data-testid=export-pptx]').disabled`)) && (await text('[data-testid=reason-pptx]')) === 'Publish first. Exports use the frozen version.')
  ok('the quiet line is there: "Prototype data. Check respondent consent before sending real studies."', (await text('[data-testid=exports-note]')) === 'Prototype data. Check respondent consent before sending real studies.')
  ok('the Excel codebook row links to the Codebook, where the existing export is, and the Storyboard row to Theme videos', (await b.evaluate(`document.querySelector('[data-testid=export-excel-link]').getAttribute('href')`)).endsWith('/analysis/codebook') && (await b.evaluate(`document.querySelector('[data-testid=export-video-link]').getAttribute('href')`)).endsWith('/analysis/report/videos'))
  ok('the rows not made from a published version say so (live codebook; default video versions), and no change note shows', /not tied to a published version/.test(await text('[data-testid=detail-excel]')) && /not tied to a published version/.test(await text('[data-testid=detail-video]')) && !(await b.evaluate(`!!document.querySelector('[data-testid=exports-changed]')`)))
  await closeDialog()

  // ═══ approve everything and Publish ═══
  for (let i = 0; i < 16; i++) { if (!(await b.evaluate(`(()=>{const e=document.querySelector('[data-testid=approve]'); if(!e||e.disabled) return false; e.click(); return true})()`))) break; await b.sleep(150) }
  await click('[data-testid=publish]'); await click('[data-testid=publish-confirm]'); await b.sleep(700)
  await openDialog()
  ok('after Publish the memo row says "From published v1" and is enabled, with no reason and no change note', /From published v1/.test(await text('[data-testid=detail-memo]')) && !(await b.evaluate(`document.querySelector('[data-testid=export-memo]').disabled`)) && (await text('[data-testid=reason-memo]')) === null && !(await b.evaluate(`!!document.querySelector('[data-testid=exports-changed]')`)))
  ok('the PowerPoint row is enabled too, says "From published v1" and how many slides it has', !(await b.evaluate(`document.querySelector('[data-testid=export-pptx]').disabled`)) && /^From published v1 · \d+ slides$/.test((await text('[data-testid=detail-pptx]')) ?? ''), await text('[data-testid=detail-pptx]'))
  const slidesSaid = Number((await text('[data-testid=detail-pptx]')).match(/(\d+) slides/)[1])
  const d1 = await download('export-pptx', '.pptx')
  ok(`the deck is named "{study} - deck - v1 - {date}.pptx": ${d1.name}`, d1.name === `${NAME} - deck - v1 - ${isoLocal}.pptx`, d1.name)
  ok('the deck has the number of slides the dialog promised', d1.slides === slidesSaid, { file: d1.slides, said: slidesSaid })

  // ═══ the download ═══
  const m1 = await download()
  ok(`the file is named "{study} - memo - v1 - {date}.docx": ${m1.name}`, m1.name === `${NAME} - memo - v1 - ${isoLocal}.docx`, m1.name)
  const snap = await b.evaluate(`JSON.parse(localStorage.getItem('pulseai-qual:report'))[${q(STUDY)}].published.at(-1)`)
  ok('the file is the published version: every published sentence is in it, word for word', snap.blocks.flatMap((x) => x.lines.map((l) => norm(l.text))).every((t) => m1.body.includes(t)))
  ok('the deck is the published version too: every published sentence is on a slide, word for word', snap.blocks.flatMap((x) => x.lines.map((l) => norm(l.text))).every((t) => d1.body.includes(t)))
  await closeDialog()

  // The memo says what the Report screen says: every sentence on the screen, and every figure.
  await b.evaluate(`document.querySelector('[data-testid=findings-toggle]')?.getAttribute('aria-expanded')==='false' && document.querySelector('[data-testid=findings-toggle]').click(); true`); await b.sleep(400)
  const blocks = await b.evaluate(`[...document.querySelectorAll('[data-block]')].map(e=>e.dataset.block)`)
  for (const id of blocks) { await b.evaluate(`(()=>{const t=document.querySelector('[data-block=\\"${id}\\"] [data-testid=block-toggle]'); if(t && t.getAttribute('aria-expanded')==='false') t.click(); return true})()`); await b.sleep(150) }
  const screen = await b.evaluate(`[...document.querySelectorAll('[data-testid=sentence-btn]')].map(e=>e.innerText)`)
  // On the screen a quiet lead-in (the theme or tension name) runs into its sentence; the memo prints it as "lead — sentence".
  const leads = snap.blocks.flatMap((x) => x.lines.flatMap((l) => (l.lead ? [l.lead] : [])))
  // The Directional tag runs into the sentence on the screen too; the memo prints it after the sentence, in small grey type.
  const withLead = (t0) => { const t = t0.replace(/([.!?])Directional$/, '$1 Directional'); const l = leads.find((x) => t.startsWith(x)); return l ? `${l} — ${t.slice(l.length).trimStart()}` : t }
  ok('every sentence on the Report screen is in the memo, word for word', screen.length > 25 && screen.every((t) => m1.body.includes(norm(withLead(t)))), screen.filter((t) => !m1.body.includes(norm(withLead(t)))))
  const figs = (s) => [...new Set([...s.matchAll(/(\d+) of (?:the |those )?(\d+)/g)].map((x) => `${x[1]} of ${x[2]}`))]
  const screenFigs = figs(screen.map(withLead).join(' '))
  ok('every "n of N" on the Report screen is in the memo', screenFigs.length > 10 && screenFigs.every((x) => figs(m1.body).includes(x)), screenFigs.filter((x) => !figs(m1.body).includes(x)))

  // ═══ a change to the implications alone is not a change to the files ═══
  await b.evaluate(`(async()=>{${MOD}; const rp=await window.__mod('/src/state/report'); rp.updateReport(${q(STUDY)}, d=>rp.setImplications(d,'A note for myself.')); return true})()`); await b.sleep(700)
  ok('the Report footer lists the implications change (so the report did move)', /implications/.test((await text('[data-testid=changes]')) ?? ''))
  await openDialog()
  ok('but the dialog shows no change note, because implications never reach a file', !(await b.evaluate(`!!document.querySelector('[data-testid=exports-changed]')`)))
  await closeDialog()

  // ═══ the report moves on: the file does not ═══
  await b.evaluate(`(async()=>{${MOD}; const cb=await window.__mod('/src/state/codebook'); const doc=cb.getCodebook(${q(STUDY)}); const t=doc.themes.find(x=>cb.themeCodes(doc,x).length>=2 && !x.tensionId); const c=cb.themeCodes(doc,t).at(-1); cb.updateCodebook(${q(STUDY)}, d=>cb.moveCode(d,c.id,null,{by:'Maya Ortiz'})); return true})()`); await b.sleep(900)
  ok('the Report footer shows the changes since v1, now including a changed block', /changed|no longer approved|not in version/.test((await text('[data-testid=changes]')) ?? ''))
  await openDialog()
  ok('the dialog says "Changes since v1; the file uses v1"', (await text('[data-testid=exports-changed]')) === 'Changes since v1; the file uses v1')
  const m1b = await download()
  ok('the memo downloaded now is the v1 memo, unchanged', m1b.body === m1.body && m1b.name.startsWith(`${NAME} - memo - v1 - `))
  await closeDialog()

  // ═══ republish: the next version is what the files use ═══
  for (let i = 0; i < 16; i++) { if (!(await b.evaluate(`(()=>{const e=document.querySelector('[data-testid=approve]'); if(!e||e.disabled) return false; e.click(); return true})()`))) break; await b.sleep(150) }
  await click('[data-testid=publish]'); await click('[data-testid=publish-confirm]'); await b.sleep(700)
  await openDialog()
  ok('after republishing the row says "From published v2" and the change note is gone', /From published v2/.test(await text('[data-testid=detail-memo]')) && !(await b.evaluate(`!!document.querySelector('[data-testid=exports-changed]')`)))
  const m2 = await download()
  ok('the second memo is named v2 and is a different file from v1, built from the new version', m2.name === `${NAME} - memo - v2 - ${isoLocal}.docx` && m2.body !== m1.body, m2.name)
  const snap2 = await b.evaluate(`JSON.parse(localStorage.getItem('pulseai-qual:report'))[${q(STUDY)}].published.at(-1)`)
  ok('and it holds the new version\'s sentences, all of them', snap2.version === 2 && snap2.blocks.flatMap((x) => x.lines.map((l) => norm(l.text))).every((t) => m2.body.includes(t)))
  await closeDialog()
  // ═══ a frozen version that breaks a rule can be replaced ═══
  // An old published version (made before a wording was fixed) is frozen with its words. No file can be made from it, and "no changes since" must not
  // be the end of the road: the footer and a banner offer Republish, and the dialog says why.
  await b.goto('/researcher'); await b.evaluate('localStorage.clear(); sessionStorage.clear(); true')
  await b.goto(URL); await b.waitFor('Built on'); await b.sleep(2500)
  for (let i = 0; i < 16; i++) { if (!(await b.evaluate(`(()=>{const e=document.querySelector('[data-testid=approve]'); if(!e||e.disabled) return false; e.click(); return true})()`))) break; await b.sleep(150) }
  await click('[data-testid=publish]'); await click('[data-testid=publish-confirm]'); await b.sleep(700)
  await b.poll(`!!document.querySelector('[data-testid=published-note]')`, 6000)
  ok('a good version: "Published v1, no changes since", no refusal banner, no Republish button', (await b.evaluate(`!!document.querySelector('[data-testid=published-note]')`)) && !(await b.evaluate(`!!document.querySelector('[data-testid=refused]') || !!document.querySelector('[data-testid=publish]')`)))
  await b.evaluate(`(()=>{const k='pulseai-qual:report'; const d=JSON.parse(localStorage.getItem(k)); const v=d[${q(STUDY)}].published.at(-1); v.blocks.find(x=>x.kind==='question').lines[0].text += ' It felt right to them.'; localStorage.setItem(k, JSON.stringify(d)); return true})()`)
  await b.goto(`/researcher/studies/${STUDY}/analysis/report`); await b.waitFor('Built on'); await b.sleep(2500)
  ok('a frozen version with a banned word is not "no changes since": a banner says version 1 can\'t be exported, and why', !(await b.evaluate(`!!document.querySelector('[data-testid=published-note]')`)) && /can’t be exported/.test((await text('[role=alert], [data-testid=refused]')) ?? '') || /felt/.test((await text('[data-testid=refused]')) ?? ''), await text('[data-testid=refused]'))
  ok('the reason names the word and says to publish again', /“felt”/.test((await text('[data-testid=refused]')) ?? '') && /Publish again to replace it\./.test((await text('[data-testid=refused]')) ?? ''), await text('[data-testid=refused]'))
  ok('and the footer offers "Republish as version 2"', /Republish as version 2/.test((await text('[data-testid=publish]')) ?? ''))
  await openDialog()
  ok('the dialog keeps the memo disabled and gives the same reason', (await b.evaluate(`document.querySelector('[data-testid=export-memo]').disabled`)) && /“felt”/.test((await text('[data-testid=reason-memo]')) ?? ''), await text('[data-testid=reason-memo]'))
  await closeDialog()
  await click('[data-testid=republish-refused]'); await click('[data-testid=publish-confirm]'); await b.sleep(800)
  await b.poll(`!!document.querySelector('[data-testid=published-note]')`, 6000)
  ok('after republishing there is no refusal and the note is back', !(await b.evaluate(`!!document.querySelector('[data-testid=refused]')`)) && (await b.evaluate(`!!document.querySelector('[data-testid=published-note]')`)))
  await openDialog()
  const m3 = await download()
  ok('the memo downloads from version 2, without the tampered sentence', m3.name.includes('memo - v2 - ') && !m3.body.includes('felt right'), m3.name)
  await closeDialog()
} catch (e) {
  failures.push(`stopped: ${e.message}`)
}
rmSync(dl, { recursive: true, force: true })
b.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('EXPORT MEMO UI FAILED:'); for (const f of failures) console.log(' - ' + f.slice(0, 700)); process.exit(1) }
console.log('EXPORT MEMO UI OK')
process.exit(0)

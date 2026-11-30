// Parity: the sources a published version keeps for each sentence are the quotes the Sources drawer shows for it, in the same order, and a guide
// question's kept quotes are the ones the block shows. Run in the browser, on the real report: approve every block, Publish, then open the drawer for
// every sentence and compare it with the published version.   npx vite --port 5199 --strictPort &   then   node tests/export-sources.mjs
// The one allowed difference: a respondent's words are never edited, so a quote that would break a word rule (state/reportExportRules.ts) is left out of
// the file. The drawer still shows it, so it is dropped from the drawer's list before comparing.
import { launch } from './cdp.mjs'

const b = await launch()
const failures = []
let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 300)})`) }
const q = (s) => JSON.stringify(s)
const click = async (sel) => { const done = await b.poll(`(()=>{const e=document.querySelector(${q(sel)});if(!e||e.disabled)return false;e.click();return true})()`, 4000); if (!done) throw new Error(`nothing to click for ${sel}`); await b.sleep(200) }
const MOD = `window.__mod = (path) => import(performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes(path + '.ts')).pop() ?? path + '.ts')`
const norm = (s) => s.normalize('NFKC').replace(/\s+/g, ' ').trim()

/** The rows of quotes in the page right now (the drawer's, or a block's), as plain data, with the rule applied. */
const ROWS = (scope) => `(async()=>{${MOD}; const rr=await window.__mod('/src/state/reportExportRules'); const root=document.querySelector(${q(scope)}); if(!root) return null;
  return [...root.querySelectorAll('[data-testid=quote-row]')].map(r=>{const meta=r.querySelector('[data-testid=quote-meta]').innerText.trim().split(' · '); const t=r.innerText.split('\\n')[0].replace(/^[“"]|[”"]$/g,'').trim(); const tm=meta.at(-1).split(':'); return {text:t, participantId:meta[0], atSec:Number(tm[0])*60+Number(tm[1]), sessionId:r.dataset.session, printable:rr.isPrintable(t)}})})()`
const key = (x) => `${x.sessionId}|${x.participantId}|${x.atSec}|${norm(x.text)}`

async function suite(STUDY, name) {
  await b.goto('/researcher'); await b.evaluate('localStorage.clear(); sessionStorage.clear(); true')
  await b.goto(`/researcher/studies/${STUDY}/analysis/report?fixture=a2-accepted`); await b.waitFor('Built on'); await b.sleep(2500)
  for (let i = 0; i < 16; i++) { if (!(await b.evaluate(`(()=>{const e=document.querySelector('[data-testid=approve]'); if(!e||e.disabled) return false; e.click(); return true})()`))) break; await b.sleep(150) }
  await click('[data-testid=publish]'); await click('[data-testid=publish-confirm]'); await b.sleep(600)
  const snap = await b.evaluate(`JSON.parse(localStorage.getItem('pulseai-qual:report'))[${q(STUDY)}].published.at(-1)`)
  ok(`${name}: every block was approved and published`, snap.blocks.length >= 8, snap.blocks.map((x) => x.id))
  await b.goto(`/researcher/studies/${STUDY}/analysis/report?fixture=a2-accepted`); await b.waitFor('Built on'); await b.sleep(2000)
  await b.evaluate(`document.querySelector('[data-testid=findings-toggle]')?.getAttribute('aria-expanded')==='false' && document.querySelector('[data-testid=findings-toggle]').click(); true`); await b.sleep(400)
  let compared = 0
  let withQuotes = 0
  for (const blk of snap.blocks) {
    // Open the block if it is collapsed.
    await b.evaluate(`(()=>{const t=document.querySelector('[data-block=\"${blk.id}\"] [data-testid=block-toggle]'); if(t && t.getAttribute('aria-expanded')==='false') t.click(); return true})()`); await b.sleep(250)
    const count = await b.evaluate(`document.querySelectorAll('[data-block="${blk.id}"] [data-testid=sentence-btn]').length`)
    ok(`${name}: ${blk.id}: every published sentence is a clickable sentence on the page (${blk.lines.length})`, count === blk.lines.length, { buttons: count, lines: blk.lines.length })
    for (let i = 0; i < count; i++) {
      await b.evaluate(`document.querySelectorAll('[data-block="${blk.id}"] [data-testid=sentence-btn]')[${i}].click(); true`); await b.sleep(200)
      const shown = await b.evaluate(`document.querySelector('[data-testid=drawer-sentence]')?.innerText`)
      const line = blk.lines.find((l) => norm(l.text) === norm(shown ?? ''))
      if (!line) { ok(`${name}: ${blk.id}: sentence ${i + 1} opens its own drawer`, false, { shown }); continue }
      const rows = (await b.evaluate(ROWS('[data-testid=sources-drawer]'))).filter((r) => r.printable)
      const want = blk.sources[line.id].quotes
      compared++
      if (want.length) withQuotes++
      // The drawer's printable quotes lead the published ones, in order. A file may add the next quotes of the same source when the drawer showed fewer than three.
      ok(`${name}: ${blk.id}: “${line.text.slice(0, 40)}…”: the drawer's quotes are the published sources, in order`, want.slice(0, rows.length).map(key).join('\n') === rows.map(key).join('\n') && (rows.length < 3 || want.length === rows.length), { drawer: rows.map(key), published: want.map(key) })
    }
    await b.evaluate(`document.querySelector('[data-testid=drawer-close]')?.click(); true`)
    if (blk.kind === 'question') {
      const rows = (await b.evaluate(ROWS(`[data-block="${blk.id}"] [data-testid=quotes]`))) ?? []
      // Every quote the block shows that a file may print is in the published quotes; a quote that may not be printed is replaced from the same codes, so the count holds.
      const pub = (blk.quotes ?? []).map(key)
      ok(`${name}: ${blk.id}: the block's printable quotes are all published, and the published count is the block's`, rows.filter((r) => r.printable).every((r) => pub.includes(key(r))) && pub.length === rows.length, { block: rows.map(key), published: pub })
    }
  }
  ok(`${name}: sentences were compared, and many have quotes behind them`, compared >= 15 && withQuotes >= 8, { compared, withQuotes })
}

try {
  await b.viewport(1280, 900)
  await suite('ice-cream-flavours', 'Ice Cream')
  await suite('pet-food-churn', 'Pet Food')
} catch (e) {
  failures.push(`stopped: ${e.message}`)
}
b.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('EXPORT SOURCES FAILED:'); for (const f of failures) console.log(' - ' + f.slice(0, 700)); process.exit(1) }
console.log('EXPORT SOURCES OK')
process.exit(0)

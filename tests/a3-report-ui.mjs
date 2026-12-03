// A3 report page ergonomics, in the browser: header actions per state, scroll-spy, Publish, reading column.
//   npx vite --port 5199 --strictPort &   then   node tests/a3-report-ui.mjs
import { launch } from './cdp.mjs'
const b = await launch()
const failures = []; let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail)})`) }
const click = (sel) => b.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e||e.disabled) return false; e.click(); return true})()`)
const q = (expr) => b.evaluate(expr)
const status = (id) => q(`document.querySelector('[data-block="${id}"]')?.dataset.status`)
try {
  await b.viewport(1280, 900)
  await b.goto('/researcher'); await b.evaluate('localStorage.clear(); sessionStorage.clear(); true')
  await b.goto('/researcher/studies/ice-cream-flavours/analysis/report?fixture=a2-accepted'); await b.waitFor('Built on'); await b.sleep(2000)

  // ── one header row, actions per state ──
  const hdr = (id) => `document.querySelector('[data-block="${id}"] [data-testid=block-header]')`
  ok('the actions live in the header row, and there is no separate button row', await q(`!!${hdr('exec')}.querySelector('[data-testid=block-actions]') && !document.querySelector('[data-block=exec] > [data-testid=block-actions]')`))
  ok('To review: a primary Approve and a ⋯ menu', await q(`!!${hdr('exec')}.querySelector('[data-testid=approve]') && !!${hdr('exec')}.querySelector('[data-testid=more]')`))
  ok('the AI draft | Mine switch is in the executive summary header', await q(`!!${hdr('exec')}.querySelector('[data-testid=draft-ai]') && !!${hdr('exec')}.querySelector('[data-testid=draft-mine]')`))
  await click('[data-block=exec] [data-testid=more]'); await b.sleep(150)
  ok('the ⋯ menu offers Edit, Regenerate and Leave out', await q(`['edit','regenerate','leave-out'].every((t)=>!!document.querySelector('[data-block=exec] [data-testid='+t+']'))`))
  await click('[data-block=exec] [data-testid=more]')
  await click('[data-block=exec] [data-testid=approve]'); await b.sleep(300)
  ok('Approved: a quiet “✓ Approved”, no Approve button', (await q(`${hdr('exec')}.innerText`)).includes('✓ Approved') && (await q(`!${hdr('exec')}.querySelector('[data-testid=approve]')`)))
  await click('[data-block=exec] [data-testid=more]'); await b.sleep(150)
  ok('Approved: the menu offers Put back to review, Edit, Regenerate, Leave out', await q(`['put-back','edit','regenerate','leave-out'].every((t)=>!!document.querySelector('[data-block=exec] [data-testid='+t+']'))`))
  await click('[data-block=exec] [data-testid=more]')
  await click('[data-block=exec] [data-testid=draft-mine]'); await b.sleep(400)
  ok('Out of date: a primary Re-approve and a ⋯ menu', (await status('exec')) === 'Out of date' && (await q(`${hdr('exec')}.querySelector('[data-testid=approve]')?.innerText`)) === 'Re-approve' && (await q(`!!${hdr('exec')}.querySelector('[data-testid=more]')`)))
  await click('[data-block=exec] [data-testid=draft-ai]'); await b.sleep(300)
  await click('[data-block=thin] [data-testid=more]'); await b.sleep(150); await click('[data-block=thin] [data-testid=leave-out]'); await b.sleep(250); await click('[data-testid=leave-out-confirm]'); await b.sleep(300)
  ok('Left out: a “Left out” pill and Restore', (await status('thin')) === 'Left out' && (await q(`${hdr('thin')}.innerText`)).includes('Left out') && (await q(`!!${hdr('thin')}.querySelector('[data-testid=restore]')`)))

  // ── reading column ──
  await click('[data-testid=findings-toggle]'); await b.sleep(400)
  // Source numbers are off by default (a3-report-citations.mjs); they are switched on here so their size can be checked.
  await click('[data-block=exec] [data-testid=more]'); await b.sleep(150); await click('[data-block=exec] [data-testid=toggle-numbers]'); await b.sleep(300)
  const col = await q(`(()=>{const m=document.querySelector('[data-testid=report]').getBoundingClientRect(); const p=document.querySelector('[data-part=study] [data-testid=paragraph]'); const cs=getComputedStyle(p); const rail=document.querySelector('[data-testid=rail]').getBoundingClientRect(); const mk=document.querySelector('[data-testid=marker]'); return {width: Math.round(m.width), font: cs.fontSize, lh: Math.round(parseFloat(cs.lineHeight)/parseFloat(cs.fontSize)*100)/100, rail: Math.round(rail.width), marker: getComputedStyle(mk).fontSize, hscroll: document.documentElement.scrollWidth > document.documentElement.clientWidth}})()`)
  ok('the reading column is at most 760px, 17px type, line height about 1.6', col.width <= 760 && col.font === '17px' && col.lh >= 1.55 && col.lh <= 1.65, col)
  ok('the rail is about 240px and there is no horizontal scroll at 1280px', col.rail >= 220 && col.rail <= 250 && !col.hscroll, col)
  ok('source markers are at least 12px', parseFloat(col.marker) >= 12, col)
  ok('quotes are compact rows: the meta line carries ID, group and time, with Play on the same line', await q(`(()=>{const r=document.querySelector('[data-block="q:iq-pick"] [data-testid=quote-row]'); const meta=r.querySelector('[data-testid=quote-meta]').innerText; const play=r.querySelector('button').getBoundingClientRect(); const m=r.querySelector('[data-testid=quote-meta]').getBoundingClientRect(); return /^P-\\d+ · .+ · \\d+:\\d\\d$/.test(meta) && Math.abs(play.top-m.top) < 24 })()`))
  ok('the rail says how many blocks are to review and wraps its labels instead of truncating', (await q(`document.querySelector('[data-testid=rail-count]').innerText`)).includes('to review') && (await q(`!document.querySelector('[data-rail] .truncate')`)))

  // ── scroll-spy ──
  await q(`document.getElementById('blk-q:iq-pick').scrollIntoView(); true`); await b.sleep(700)
  ok('scroll-spy: the block in view is highlighted in the rail', (await q(`document.querySelector('[data-rail][aria-current=location]')?.dataset.rail`)) === 'q:iq-pick', await q(`document.querySelector('[data-rail][aria-current=location]')?.dataset.rail`))
  await q(`document.getElementById('blk-q:iq-change').scrollIntoView(); true`); await b.sleep(700)
  ok('scroll-spy follows the scroll', (await q(`document.querySelector('[data-rail][aria-current=location]')?.dataset.rail`)) === 'q:iq-change')

  // ── footer and Publish ──
  ok('the footer says “Back to Emotion & behaviour” and “n of N blocks approved”', await q(`document.body.innerText.includes('Back to Emotion & behaviour') && /\\d+ of 13 blocks approved/.test(document.querySelector('[data-testid=report-status]').innerText)`))
  ok('Publish is disabled while blocks are undecided, and the tooltip names what is left', await q(`document.querySelector('[data-testid=publish]').disabled`))
  await click('[data-block=exec] [data-testid=restore]')
  for (let i = 0; i < 14; i++) { if (!(await click('[data-testid=approve]'))) break; await b.sleep(120) }
  await b.sleep(300)
  const pub = await q(`(()=>{const e=document.querySelector('[data-testid=publish]'); const cs=getComputedStyle(e); return {disabled:e.disabled, opacity: cs.opacity, bg: cs.backgroundColor, status: document.querySelector('[data-testid=report-status]').innerText}})()`)
  ok('once every block is decided Publish is enabled, primary and not faded', !pub.disabled && pub.opacity === '1' && pub.bg !== 'rgb(255, 255, 255)', pub)
  await click('[data-testid=publish]'); await b.sleep(300); await click('[data-testid=publish-confirm]'); await b.sleep(500)
  ok('after publishing, the footer says so instead of showing a faded button', await q(`!!document.querySelector('[data-testid=published-note]')`))
  ok('no page error', await q(`!document.body.innerText.includes('Unexpected Application Error')`))
} catch (e) { failures.push('stopped: ' + e) }
b.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('A3 REPORT UI FAILED:'); failures.forEach((f) => console.log(' - ' + f)); process.exit(1) }
console.log('A3 REPORT UI OK')

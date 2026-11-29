// A3 quieter citations and the slim Out of date bar, in the browser.   npx vite --port 5199 --strictPort &   then   node tests/a3-report-citations.mjs
import { launch } from './cdp.mjs'
const b = await launch()
const failures = []; let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail)})`) }
const click = (sel) => b.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e||e.disabled) return false; e.click(); return true})()`)
const q = (expr) => b.evaluate(expr)
const URL = '/researcher/studies/ice-cream-flavours/analysis/report'
try {
  await b.viewport(1280, 900)
  await b.goto('/researcher'); await b.evaluate('localStorage.clear(); sessionStorage.clear(); true')
  await b.goto(`${URL}?fixture=a2-accepted`); await b.waitFor('Built on'); await b.sleep(2000)

  // ── no superscripts by default; the toggle brings them back ──
  ok('no source numbers by default, in the summary, guide paragraphs and bullets', await q(`document.querySelectorAll('[data-testid=marker]').length === 0 && document.querySelectorAll('sup').length === 0`))
  ok('a one-time hint says sentences are clickable', await q(`document.querySelector('[data-testid=hint]')?.innerText.includes('Click any sentence to see where it comes from.')`))
  ok('no inline Directional chip in the executive summary, but the Tensions block keeps them', await q(`document.querySelectorAll('[data-block=exec] [data-testid=directional]').length === 0 && document.querySelectorAll('[data-block=tensions] [data-testid=directional]').length === 4`))
  ok('type is consistent: the block title (20px) outranks every paragraph (17px, same weight, headline included); labels are quiet 13px; no figures in the firmness paragraph', await q(`(()=>{const h=document.querySelector('[data-part=headline] [data-testid=paragraph]'); const body=document.querySelector('[data-part=study] [data-testid=paragraph]'); const t=document.querySelector('[data-block=exec] [data-testid=block-title]'); const l=document.querySelector('[data-part=found] h3'); const firm=document.querySelector('[data-part=firm]').innerText; return getComputedStyle(h).fontSize==='17px' && getComputedStyle(h).fontWeight===getComputedStyle(body).fontWeight && parseFloat(getComputedStyle(t).fontSize) > 17 && parseFloat(getComputedStyle(t).fontWeight) > parseFloat(getComputedStyle(h).fontWeight) && getComputedStyle(l).fontSize==='13px' && !/\\d+ of \\d+/.test(firm)})()`))
  await click('[data-block=exec] [data-testid=more]'); await b.sleep(150)
  ok('the ⋯ menu has “Show source numbers”', await q(`document.querySelector('[data-block=exec] [data-testid=toggle-numbers]')?.innerText === 'Show source numbers'`))
  await click('[data-block=exec] [data-testid=toggle-numbers]'); await b.sleep(300)
  ok('turned on, source numbers appear (and are remembered)', await q(`document.querySelectorAll('[data-testid=marker]').length > 5 && localStorage.getItem('a3-source-numbers') === '1'`))
  await click('[data-block=exec] [data-testid=more]'); await b.sleep(150); await click('[data-block=exec] [data-testid=toggle-numbers]'); await b.sleep(300)
  ok('turned off again, they go', await q(`document.querySelectorAll('[data-testid=marker]').length === 0`))

  // ── a sentence opens its sources; the paragraph chip lists them ──
  await click('[data-block=exec] [data-part=study] [data-testid=sentence-btn]:nth-of-type(1)'); await b.sleep(400)
  ok('clicking a sentence opens the Sources drawer for it', await q(`document.querySelector('[data-testid=drawer-sentence]')?.innerText.startsWith('Scoop & Co is deciding')`))
  ok('each sentence is a button (role, focusable) with an aria-label and a tooltip', await q(`(()=>{const e=document.querySelector('[data-testid=sentence-btn]'); return (e.tagName==='BUTTON' || e.getAttribute('role')==='button') && e.tabIndex===0 && /Where this comes from/.test(e.getAttribute('aria-label')) && e.title==='Where this comes from'})()`))
  ok('the sentences of a paragraph run on as text, not one per line', await q(`(()=>{const p=document.querySelector('[data-part=study] [data-testid=paragraph]'); const lines=new Set([...p.querySelectorAll('[data-testid=sentence-btn]')].map((e)=>Math.round(e.getBoundingClientRect().bottom))); return p.querySelectorAll('[data-testid=sentence-btn]').length===3 && lines.size <= 3 && getComputedStyle(p.querySelector('[data-testid=sentence-btn]')).display==='inline'})()`))
  await click('[data-testid=drawer-close]')
  const chip = await q(`(()=>{const c=document.querySelector('[data-block=exec] [data-part=study] [data-testid=sources-chip]'); return c?.innerText})()`)
  ok('the study paragraph chip counts its distinct sources: the brief, and the study set-up (three sentences, two sources)', chip === 'Sources · 2', chip)
  await click('[data-block=exec] [data-part=study] [data-testid=sources-chip]'); await b.sleep(400)
  ok('the chip opens the drawer with every sentence listed in order', await q(`document.querySelectorAll('[data-testid=sources-drawer] ul li').length >= 3 && /Brief/.test(document.querySelector('[data-testid=sources-drawer]').innerText)`))
  await click('[data-testid=drawer-close]')
  // arrow keys
  await q(`document.querySelector('[data-block=exec] [data-testid=sentence-btn]').focus(); true`)
  await b.send?.('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 })
  await b.sleep(150)
  ok('arrow keys move between sentences', await q(`document.activeElement?.dataset.testid === 'sentence-btn' && document.activeElement !== document.querySelector('[data-block=exec] [data-testid=sentence-btn]')`))

  // ── Out of date: a slim amber bar, collapsed, only changed sentences ──
  await b.goto('/researcher'); await b.evaluate('localStorage.clear(); sessionStorage.clear(); true')
  await b.goto(URL); await b.waitFor('Built on'); await b.sleep(1500)
  await click('[data-block=concepts] [data-testid=approve]'); await b.sleep(300)
  await b.goto(`${URL}?fixture=a2-accepted`); await b.waitFor('Built on'); await b.sleep(2000)
  ok('a block approved before its facts grew is Out of date', (await q(`document.querySelector('[data-block=concepts]').dataset.status`)) === 'Out of date')
  const bar = await q(`(()=>{const e=document.querySelector('[data-block=concepts] [data-testid=out-of-date]'); const cs=getComputedStyle(e); return {text: document.querySelector('[data-block=concepts] [data-testid=ood-summary]').innerText, listOpen: !!document.querySelector('[data-block=concepts] [data-testid=ood-list]'), bg: cs.backgroundColor, h: Math.round(e.getBoundingClientRect().height)}})()`)
  ok('the bar is slim, collapsed by default, and says how many sentences changed', bar.h < 60 && !bar.listOpen && /Out of date · 2 sentences changed since you approved this\./.test(bar.text), bar)
  ok('the bar uses the amber “pending” colours, not red', await q(`(()=>{const e=document.querySelector('[data-block=concepts] [data-testid=out-of-date]'); const t=document.createElement('div'); t.className='bg-pending-bg'; document.body.appendChild(t); const want=getComputedStyle(t).backgroundColor; t.remove(); const r=document.createElement('div'); r.className='bg-negative-bg'; document.body.appendChild(r); const red=getComputedStyle(r).backgroundColor; r.remove(); return getComputedStyle(e).backgroundColor===want && want!==red})()`))
  await click('[data-block=concepts] [data-testid=ood-toggle]'); await b.sleep(250)
  const list = await q(`(()=>{const l=document.querySelector('[data-block=concepts] [data-testid=ood-list]'); return {n: l.querySelectorAll('[data-testid=ood-change]').length, text: l.innerText, max: getComputedStyle(l).maxHeight}})()`)
  ok('expanded, only the changed sentences are listed (the two new concept lines, not the unchanged Cookie one), in a list capped at 240px', list.n === 2 && !/Cookie Dough Crunch drew/.test(list.text) && list.max === '240px', list)
  ok('Re-approve is in the header, and the block body shows the current text', (await q(`document.querySelector('[data-block=concepts] [data-testid=block-header] [data-testid=approve]')?.innerText`)) === 'Re-approve' && (await q(`document.querySelector('[data-block=concepts]').innerText.includes('Salted Caramel Swirl')`)))

  // ── client preview: no markers, sentences still clickable ──
  await click('[data-testid=toggle-numbers]')
  await click('[data-block=exec] [data-testid=approve]'); await b.sleep(200)
  await click('[data-testid=client-preview]'); await b.sleep(500)
  ok('client preview: no source markers or chips, sentences still open sources', await q(`document.querySelectorAll('[data-testid=marker], [data-testid=sources-chip]').length === 0 && document.querySelectorAll('[data-testid=sentence-btn]').length > 0`))
  ok('no page error', await q(`!document.body.innerText.includes('Unexpected Application Error')`))
} catch (e) { failures.push('stopped: ' + e) }
b.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('A3 CITATIONS FAILED:'); failures.forEach((f) => console.log(' - ' + f)); process.exit(1) }
console.log('A3 CITATIONS OK')

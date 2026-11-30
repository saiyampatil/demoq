// The chat launcher and drawer, in the browser.   npx vite --port 5199 --strictPort &   then   node tests/chat-ui.mjs
import { launch } from './cdp.mjs'
const b = await launch()
const failures = []; let n = 0
const ok = (label, cond, detail) => { n++; if (!cond) failures.push(detail === undefined ? label : `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail)})`) }
const q = (e) => b.evaluate(e)
const click = (sel) => q(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e||e.disabled) return false; e.click(); return true})()`)
const count = (sel) => q(`document.querySelectorAll(${JSON.stringify(sel)}).length`)
const key = (k, code, vk) => b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, text: k.length === 1 ? k : undefined })
const URL = '/researcher/studies/ice-cream-flavours/analysis/report?fixture=a2-accepted'
const type = async (text) => { await q(`(()=>{const e=document.querySelector('[data-testid=chat-input]'); const s=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set; s.call(e, ${JSON.stringify(text)}); e.dispatchEvent(new Event('input',{bubbles:true})); e.focus(); return true})()`) }
const answered = (k) => b.poll(`document.querySelectorAll('[data-testid=chat-answer]').length >= ${k}`, 8000)
try {
  await b.viewport(1280, 900)
  await b.goto('/researcher'); await b.evaluate('localStorage.clear(); sessionStorage.clear(); true')
  ok('no launcher outside a study’s Analysis pages', (await count('[data-testid=chat-launcher]')) === 0)
  await b.goto(URL); await b.waitFor('Built on'); await b.sleep(1500)

  // ── launcher ──
  const geo = await q(`(()=>{const l=document.querySelector('[data-testid=chat-launcher]').getBoundingClientRect(); const f=document.querySelector('.sticky.bottom-0').getBoundingClientRect(); const btns=[...document.querySelectorAll('.sticky.bottom-0 button, .sticky.bottom-0 a')].map(x=>x.getBoundingClientRect()); const hit=btns.some(r=>!(l.right<r.left||l.left>r.right||l.bottom<r.top||l.top>r.bottom)); return {size: Math.round(l.width), gap: Math.round(f.top - l.bottom), hit, right: Math.round(window.innerWidth - l.right)}})()`)
  ok('the launcher is a 56px circle, at least 24px above the sticky footer, and covers none of its buttons', geo.size === 56 && geo.gap >= 24 && !geo.hit, geo)
  await click('[data-testid=chat-launcher]'); await b.sleep(300)
  ok('it opens a right-hand drawer with an empty state and suggested chips in three groups', (await count('[data-testid=chat-drawer]')) === 1 && (await count('[data-testid=chat-empty]')) === 1 && (await count('[data-testid=chat-chip]')) >= 6, await count('[data-testid=chat-chip]'))
  ok('the header states the scope, and the footer note and prototype tag are there', await q(`(()=>{const t=document.querySelector('[data-testid=chat-drawer]').innerText; return /20 accepted sessions · accepted codes only/.test(t) && /Answers use only your accepted study data\\./.test(t) && !!document.querySelector('[data-testid=chat-proto]')})()`))
  ok('the drawer is an overlay: the page behind did not shift, and it is about 440px wide', await q(`(()=>{const d=document.querySelector('[data-testid=chat-drawer]').getBoundingClientRect(); return Math.round(d.width) <= 440 && Math.round(d.width) >= 400 && getComputedStyle(document.querySelector('[data-testid=chat-drawer]')).position==='fixed' && document.documentElement.scrollWidth <= document.documentElement.clientWidth})()`))

  // ── a chip sends and answers ──
  await click('[data-testid=chat-chip]'); await answered(1); await b.sleep(300)
  ok('a chip sends its question and renders three quote cards with ID · group · time, and the scope line', (await count('[data-testid=chat-quote]')) === 3 && /^P-\d+ · .+ · \d+:\d\d/.test(await q(`document.querySelector('[data-testid=chat-quote-meta]').innerText`)) && (await count('[data-testid=chat-scope]')) === 1)
  ok('quote cards offer Play, Copy with citation and Pin', await q(`(()=>{const t=document.querySelector('[data-testid=chat-quote]').innerText; return /Play/.test(t) && /Copy with citation/.test(t) && /Pin/.test(t)})()`))
  await click('[data-testid=chat-pin]'); await b.sleep(300)
  ok('pinning raises the badge on the launcher once the drawer is closed, and Pinned (1) shows', (await q(`document.querySelector('[data-testid=chat-pinned]').innerText`)) === 'Pinned (1)')

  // ── counts, the test, who, chart, refusal ──
  await type('How many parents picked Cookie Dough Crunch first?'); await key('Enter', 'Enter', 13); await answered(2); await b.sleep(300)
  const t = await q(`document.querySelectorAll('[data-testid=chat-answer]')[1].innerText`)
  ok('counts: 5 of 8 parents against 2 of 12, the test line and its p', /5 of 8 people/.test(t) && /2 of 12 people/.test(t) && /This gap could be chance at this size\./.test(t) && /Fisher's exact test, p = 0\.06/.test(t) && /Directional/.test(t), t.slice(0, 200))
  await click('[data-testid=show-who]'); await b.sleep(200)
  ok('Show who replaces the answer with a list and a back link', (await count('[data-testid=chat-who]')) === 1 && /Back to the answer/.test(await q(`document.querySelector('[data-testid=chat-who]').innerText`)))
  await q(`[...document.querySelectorAll('[data-testid=chat-who] button')].find(x=>/Back/.test(x.innerText)).click(); true`); await b.sleep(150)
  await type('As a chart'); await key('Enter', 'Enter', 13); await answered(3); await b.sleep(300)
  ok('“As a chart” follows up with bars labelled n of N people, not percentages', (await count('[data-testid=chat-chart]')) === 1 && (await q(`[...document.querySelectorAll('[data-testid=chart-label]')].map(x=>x.innerText).join('|')`)) === '5 of 8 people|2 of 12 people' && !(await q(`document.querySelector('[data-testid=chat-drawer]').innerText.includes('%')`)))
  await type('Should we launch Mango Lassi?'); await key('Enter', 'Enter', 13); await answered(4); await b.sleep(300)
  ok('a recommendation question gets a refusal and then the evidence', (await count('[data-testid=chat-refusal]')) === 1 && (await q(`document.querySelectorAll('[data-testid=chat-answer]')[3].innerText.includes('Mango Lassi: chose it to take home')`)))
  await type('What did people think of the packaging?'); await key('Enter', 'Enter', 13); await answered(5); await b.sleep(300)
  ok('an unknown question shows a no-result with nearby topics', (await count('[data-testid=chat-noresult]')) === 1)
  ok('Shift+Enter adds a line and does not send', await (async () => { await type('a'); await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 8 }); await b.sleep(150); return (await count('[data-testid=chat-answer]')) === 5 })())
  await type('')

  // ── Esc, persistence ──
  await q(`document.querySelector('[data-testid=chat-input]').blur(); true`)
  await key('Escape', 'Escape', 27); await b.sleep(250)
  ok('Esc closes the drawer', (await count('[data-testid=chat-drawer]')) === 0 && (await count('[data-testid=chat-launcher]')) === 1)
  ok('the launcher shows the pinned count', (await q(`document.querySelector('[data-testid=chat-badge]')?.innerText`)) === '1')
  await b.goto(URL); await b.waitFor('Built on'); await b.sleep(1200)
  await key('/', 'Slash', 191); await b.sleep(400)
  ok('“/” opens the chat, and the thread is still there after a reload', (await count('[data-testid=chat-drawer]')) === 1 && (await count('[data-testid=chat-answer]')) === 5 && (await count('[data-testid=chat-user]')) === 5)
  ok('New chat clears the thread and keeps the pins', await (async () => { await click('[data-testid=chat-new]'); await b.sleep(250); return (await count('[data-testid=chat-answer]')) === 0 && (await q(`document.querySelector('[data-testid=chat-pinned]').innerText`)) === 'Pinned (1)' })())
  await click('[data-testid=chat-expand]'); await b.sleep(200)
  ok('Expand widens the drawer to about 720px', await q(`Math.round(document.querySelector('[data-testid=chat-drawer]').getBoundingClientRect().width) >= 700`))

  // ── one right overlay at a time ──
  await key('Escape', 'Escape', 27); await b.sleep(250)
  await q(`document.querySelector('[data-block=exec] [data-testid=sentence-btn]').click(); true`); await b.sleep(500)
  ok('the Sources drawer opens', (await count('[data-testid=sources-drawer]')) === 1)
  await click('[data-testid=chat-launcher]'); await b.sleep(500)
  ok('opening the chat closes the Sources drawer', (await count('[data-testid=chat-drawer]')) === 1 && (await count('[data-testid=sources-drawer]')) === 0)
  await q(`document.querySelector('[data-block=exec] [data-testid=sentence-btn]').click(); true`); await b.sleep(500)
  ok('opening Sources closes the chat', (await count('[data-testid=sources-drawer]')) === 1 && (await count('[data-testid=chat-drawer]')) === 0)
  ok('no page error and no horizontal scroll', await q(`!document.body.innerText.includes('Unexpected Application Error') && document.documentElement.scrollWidth <= document.documentElement.clientWidth`))
} catch (e) { failures.push('stopped: ' + e) }
b.close()
console.log(`${n} checks, ${failures.length} failed`)
if (failures.length) { console.log('CHAT UI FAILED:'); failures.forEach((f) => console.log(' - ' + f)); process.exit(1) }
console.log('CHAT UI OK')

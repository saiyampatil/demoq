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
const answered = (k) => b.poll(`document.querySelectorAll('[data-testid=chat-answer]').length >= ${k} && !document.querySelector('[data-testid=chat-typing]')`, 10000)
const settled = async (k) => { await answered(k); await b.poll(`document.querySelectorAll('[data-testid=chat-reply-foot]').length >= ${k}`, 12000); await b.sleep(400) }
const say = async (text, k) => { await type(text); await key('Enter', 'Enter', 13); await settled(k) }
try {
  await b.viewport(1280, 900)
  await b.goto('/researcher'); await b.evaluate('localStorage.clear(); sessionStorage.clear(); true')
  ok('no launcher outside a study’s Analysis pages', (await count('[data-testid=chat-launcher]')) === 0)
  await b.goto(URL); await b.waitFor('Built on'); await b.sleep(1500)

  const geo = await q(`(()=>{const l=document.querySelector('[data-testid=chat-launcher]').getBoundingClientRect(); const f=document.querySelector('.sticky.bottom-0').getBoundingClientRect(); const btns=[...document.querySelectorAll('.sticky.bottom-0 button, .sticky.bottom-0 a')].map(x=>x.getBoundingClientRect()); const hit=btns.some(r=>!(l.right<r.left||l.left>r.right||l.bottom<r.top||l.top>r.bottom)); return {size: Math.round(l.width), gap: Math.round(f.top - l.bottom), hit}})()`)
  ok('the launcher is a 56px circle, at least 24px above the sticky footer, and covers none of its buttons', geo.size === 56 && geo.gap >= 24 && !geo.hit, geo)
  await click('[data-testid=chat-launcher]'); await b.sleep(300)
  ok('it opens a right-hand drawer with a greeting and six full-width suggestion cards', (await count('[data-testid=chat-drawer]')) === 1 && (await count('[data-testid=chat-empty]')) === 1 && (await count('[data-testid=chat-chip]')) === 6 && /^Hi, Maya\.\s*What would you like to know about this study\?/.test(await q(`document.querySelector('[data-testid=chat-empty] h3').innerText`)), await count('[data-testid=chat-chip]'))
  ok('the header is just the sparkle mark and four icon buttons (New chat, Pinned, Expand, Close); there is no title, scope line or pill up there', await q(`(()=>{const h=document.querySelector('[data-testid=chat-header]'); return !!h.querySelector('[data-testid=chat-logo]') && h.querySelectorAll('button').length === 4 && ['New chat','Pinned (0)','Expand','Close chat'].every((l)=>!!h.querySelector('[aria-label="'+l+'"]')) && (() => { const c = h.cloneNode(true); c.querySelectorAll('[role=tooltip]').forEach((t) => t.remove()); return c.textContent.trim() === '' })() && !h.querySelector('h2, [data-testid=chat-proto], [data-testid=chat-header-scope]')})()`))
  ok('the launch question and the starters carry a sparkle icon, with no group headings', await q(`(()=>{const e=document.querySelector('[data-testid=chat-empty]'); return /Should we launch Mango Lassi\?/.test(e.innerText) && !/FIND QUOTES|COUNT AND COMPARE|TEST ITS LIMITS/i.test(e.innerText) && [...e.querySelectorAll('[data-testid=chat-chip]')].every((c)=>!!c.querySelector('svg'))})()`))
  ok('the footer is one disclaimer line with the prototype note, and the composer is one rounded box', await q(`(()=>{const f=document.querySelector('[data-testid=chat-drawer] footer'); const p=f.querySelector('p').innerText; return /Answers use only your accepted study data\./.test(p) && /Prototype · scripted from study data/.test(p) && f.querySelectorAll('form').length === 1})()`))
  ok('the drawer is an overlay of about 440px: the page behind did not shift', await q(`(()=>{const d=document.querySelector('[data-testid=chat-drawer]').getBoundingClientRect(); return Math.round(d.width) <= 440 && Math.round(d.width) >= 400 && getComputedStyle(document.querySelector('[data-testid=chat-drawer]')).position==='fixed' && document.documentElement.scrollWidth <= document.documentElement.clientWidth})()`))
  ok('the composer is at least 44px and Send is an icon button', await q(`document.querySelector('[data-testid=chat-input]').getBoundingClientRect().height >= 44 && document.querySelector('[data-testid=chat-send]').getAttribute('aria-label') === 'Send'`))

  // ── a chip answers; chips only after the latest reply ──
  await click('[data-testid=chat-chip]')
  ok('while the reply is coming there are three dots and no chips', await b.poll(`!!document.querySelector('[data-testid=chat-typing]') || document.querySelectorAll('[data-testid=chat-answer]').length > 0`, 3000))
  await settled(1)
  ok('the Why reply opens with the reasons in plain words, then two inline quotes (one per reason) with ID · group · mm:ss', /^6 of the 20 people go back to their usual flavour after trying something new, and they gave two reasons\./.test(await q(`document.querySelector('[data-testid=chat-lead]').innerText`)) && /2 of the 6, all of them parents, said the kids know/.test(await q(`document.querySelector('[data-testid=chat-lead]').innerText`)) && (await count('[data-testid=chat-quote]')) === 2 && /^P-\d+ · (Parent|Adult without children) · \d\d:\d\d$/.test(await q(`document.querySelector('[data-testid=chat-quote-meta]').innerText`)))
  ok('quotes are inline, not cards: Play, Copy and Pin are icon buttons with labels', await q(`(()=>{const e=document.querySelector('[data-testid=chat-quote]'); return !getComputedStyle(e).borderTopWidth.startsWith('1') && ['Play','Copy with citation','Pin'].every((l)=>!!e.querySelector('[aria-label="'+l+'"]'))})()`))
  ok('“More quotes (4)” counts the other people: 6 in the code, 2 shown', (await q(`document.querySelector('[data-testid=more-quotes]').innerText`)) === 'More quotes (4)')
  ok('the reasons carry the tag “Grouped by me from the quotes · not in your codebook yet” and an “Add as codes” link to the codebook', /Grouped by me from the quotes · not in your codebook yet/.test(await q(`document.querySelector('[data-testid=chat-reasontag]').innerText`)) && /analysis\/codebook/.test(await q(`document.querySelector('[data-testid=add-as-codes]').getAttribute('href')`)))
  ok('the avatar is the sparkle and sits fully inside the drawer; numerals use the same font as the text', await q(`(()=>{const a=document.querySelector('[data-testid=chat-avatar]').getBoundingClientRect(); const d=document.querySelector('[data-testid=chat-drawer]').getBoundingClientRect(); const lead=getComputedStyle(document.querySelector('[data-testid=chat-lead]')); const meta=getComputedStyle(document.querySelector('[data-testid=chat-quote-meta]')); return a.left >= d.left + 8 && a.width >= 24 && !!document.querySelector('[data-testid=chat-avatar] svg') && lead.fontFamily === meta.fontFamily && meta.fontVariantNumeric === 'normal'})()`))
  ok('there is a Source link, an ⓘ with the scope in its tooltip, and the old step list and scope line are gone', (await count('[data-testid=source-link]')) === 1 && /Searched 20 accepted sessions · matched 1 accepted code/.test(await q(`document.querySelector('[data-testid=chat-scope]').getAttribute('aria-label')`)) && !(await q(`[...document.querySelectorAll('[data-testid=chat-thread] p')].some((p)=>p.innerText.startsWith('Searched'))`)))
  ok('chips appear once, as one scrollable line, after the latest reply and only while the composer is empty', (await count('[data-testid=chat-followchips]')) === 1 && (await count('[data-testid=chat-followchip]')) >= 2 && (await q(`(()=>{const e=document.querySelector('[data-testid=chat-followchips]'); const cs=getComputedStyle(e); return cs.overflowX==='auto' && cs.whiteSpace==='nowrap'})()`)))
  await type('abc'); await b.sleep(150)
  ok('chips hide while typing', (await count('[data-testid=chat-followchips]')) === 0)
  await type(''); await b.sleep(150)
  await click('[data-testid=chat-pin]'); await b.sleep(300)
  ok('Pinned (1) shows after pinning', (await q(`document.querySelector('[data-testid=chat-pinned]').getAttribute('aria-label')`)) === 'Pinned (1)')

  // ── counts, then a chart that does not repeat them ──
  await say('How many parents picked Cookie Dough Crunch first?', 2)
  const t = await q(`document.querySelectorAll('[data-testid=chat-answer]')[1].innerText`)
  ok('the number answer: the asked group first, then the comparison, then one caution; no repeated count rows', /^Most of the 8 parents picked Cookie Dough Crunch as their first pick\. Among adults without children it was 2 of 12, a smaller share\. With groups this small, the gap could be chance\. This is directional\./.test(t) && (await count('[data-testid=chat-counts]')) === 0 && (await q(`document.querySelectorAll('[data-testid=chat-answer]')[1].querySelectorAll('[data-testid=chat-wholine]').length`)) === 1 && /Show who:\s*Parents\s*·\s*Adults without children/.test(t), t.slice(0, 260))
  ok('the test detail is behind an ⓘ, and Directional appears once, as a tag', /Fisher's exact test comparing Parents and Adults without children on who picked Cookie Dough Crunch as their first pick: p = 0\.06/.test(await q(`document.querySelector('[data-testid=chat-test-info]').getAttribute('aria-label')`)) && (t.match(/Directional/g) ?? []).length === 1)
  await click('[data-testid=show-who]'); await b.sleep(200)
  ok('a group in the Show who line opens its list with “Parents · 5 of 8 people” and a back link', (await count('[data-testid=chat-who]')) === 1 && /Parents · 5 of 8 people/.test(await q(`document.querySelector('[data-testid=chat-who]').innerText`)))
  await q(`[...document.querySelectorAll('[data-testid=chat-who] button')].find(x=>/Back/.test(x.innerText)).click(); true`); await b.sleep(150)
  await q(`[...document.querySelectorAll('[data-testid=chat-followchip]')].find(x=>x.innerText==='As a chart').click(); true`); await settled(3)
  ok('the chart answer is a one-line reply and the chart only: it does not repeat the counts or the test', await q(`(()=>{const a=document.querySelectorAll('[data-testid=chat-answer]')[2]; return !!a.querySelector('[data-testid=chat-chart]') && !a.querySelector('[data-testid=chat-counts]') && !a.querySelector('[data-testid=chat-wholine]') && !a.querySelector('[data-testid=chat-test]') && a.querySelector('[data-testid=chat-lead]').innerText.length < 60})()`))
  ok('the bars read “n of N people” and none is a percentage', (await q(`[...document.querySelectorAll('[data-testid=chart-label]')].map(x=>x.innerText).join('|')`)) === '5 of 8 people|2 of 12 people' && !(await q(`document.querySelector('[data-testid=chat-drawer]').innerText.includes('%')`)))
  await click('[data-testid=chat-chart] button'); await b.sleep(300)
  ok('a bar opens that group’s people and quotes', (await count('[data-testid=chat-who]')) === 1 && (await count('[data-testid=chat-who] [data-testid=chat-quote]')) === 5)
  await q(`[...document.querySelectorAll('[data-testid=chat-who] button')].find(x=>/Back/.test(x.innerText)).click(); true`); await b.sleep(150)

  // ── the theme map, the refusal, a no-result ──
  await say('Show the theme map', 4)
  ok('the theme map shows accepted themes as bubbles with “n of N people”, real names and a legend, never “14/20”', (await count('[data-testid=map-bubble]')) === 3 && /14 of 20 people/.test(await q(`document.querySelector('[data-testid=chat-thememap]').innerText`)) && !/\d+\/\d+/.test(await q(`document.querySelector('[data-testid=chat-thememap]').innerText`)) && /The safe choice wins the shelf/.test(await q(`document.querySelector('[data-testid=chat-thememap]').innerText`)))
  await click('[data-testid=seg-Parent]'); await b.sleep(200)
  ok('the Parents chip changes the sizes and bases and adds Directional (a base under 10)', (await count('[data-testid=map-directional]')) === 1 && /of 8 people/.test(await q(`document.querySelector('[data-testid=map-bubbles]').innerText`)))
  await click('[data-testid=map-bubble]'); await b.sleep(200)
  ok('tapping a bubble shows its insight sentence and quotes', (await q(`document.querySelector('[data-testid=map-sentence]').innerText.length`)) > 20 && (await count('[data-testid=map-detail] [data-testid=chat-quote]')) === 2)
  ok('“Not in a theme · n codes” and “Open full theme map” are there', /Not in a theme · \d+ codes/.test(await q(`document.querySelector('[data-testid=map-foot]').innerText`)) && (await count('[data-testid=open-theme-map]')) === 1)
  await say('Should we launch Mango Lassi?', 5)
  ok('a recommendation question gets a calm refusal in normal text with the evidence in prose', (await count('[data-testid=chat-refusal]')) === 1 && /3 of 20 chose it to take home/.test(await q(`document.querySelector('[data-testid=chat-refusal]').innerText`)) && !(await q(`(()=>{const e=document.querySelector('[data-testid=chat-refusal]'); return /pending|amber/.test(e.className)})()`)))
  await say('What did people think of the packaging?', 6)
  ok('an unknown question shows a plain no-result with nearby topics', (await count('[data-testid=chat-noresult]')) === 1)
  ok('Shift+Enter adds a line and does not send', await (async () => { await type('a'); await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, modifiers: 8 }); await b.sleep(150); return (await count('[data-testid=chat-answer]')) === 6 })())
  await type('')

  // ── wrong or missing ──
  await q(`document.querySelectorAll('[data-testid=wrong-missing]')[0].click(); true`); await b.sleep(150)
  await q(`[...document.querySelectorAll('[role=dialog] button')].find(x=>x.innerText==='Wrong number').click(); true`); await b.sleep(100)
  await click('[data-testid=fb-send]'); await b.sleep(300)
  ok('“Wrong or missing?” writes to a local log and says thanks', (await q(`JSON.parse(localStorage.getItem('pulseai-qual:chat:feedback:v1')||'[]').length`)) === 1 && /Thanks, sent to the team/.test(await q(`document.body.innerText`)))

  // ── a source click collapses the panel, scrolls and highlights; the pill restores the chat ──
  await click('[data-testid=chat-new]'); await b.sleep(250)
  await click('[data-testid=chat-chip]'); await settled(1)
  const before = await count('[data-testid=chat-answer]')
  await click('[data-testid=source-link]'); await b.sleep(200)
  ok('several sources open a small menu of links that resolve (the guide question’s report block, and quote moments)', (await count('[data-testid=source-item]')) >= 2 && /Guide question/.test(await q(`document.querySelector('[data-testid=source-item]').innerText`)))
  await click('[data-testid=source-item]'); await b.sleep(1200)
  const tgt = await q(`(()=>{const e=document.querySelector('[data-block="q:iq-choose"]'); const r=e.getBoundingClientRect(); return {inView: r.top >= 0 && r.top < window.innerHeight*0.7 && r.bottom > 80, outline: e.style.outline, open: e.querySelector('[data-testid=block-toggle]').getAttribute('aria-expanded')}})()`)
  ok('clicking a source collapses the chat to a “Back to answer” pill and keeps the page usable', (await count('[data-testid=chat-drawer]')) === 0 && (await count('[data-testid=chat-back]')) === 1)
  ok('the target report block is expanded, in view and highlighted', tgt.inView && /iris/.test(tgt.outline) && tgt.open === 'true', tgt)
  await b.sleep(2300)
  ok('the highlight goes after about two seconds', (await q(`document.querySelector('[data-block="q:iq-choose"]').style.outline`)) === '')
  await click('[data-testid=chat-back]'); await b.sleep(400)
  ok('the pill brings the chat back with the thread intact', (await count('[data-testid=chat-drawer]')) === 1 && (await count('[data-testid=chat-answer]')) === before)

  // ── Esc, persistence, overlays ──
  await q(`document.querySelector('[data-testid=chat-input]').blur(); true`)
  await key('Escape', 'Escape', 27); await b.sleep(250)
  ok('Esc closes the drawer', (await count('[data-testid=chat-drawer]')) === 0 && (await count('[data-testid=chat-launcher]')) === 1)
  await b.goto(URL); await b.waitFor('Built on'); await b.sleep(1200)
  await key('/', 'Slash', 191); await b.sleep(400)
  ok('“/” opens the chat, and the thread is still there after a reload', (await count('[data-testid=chat-drawer]')) === 1 && (await count('[data-testid=chat-answer]')) === before)
  ok('New chat clears the thread and the pins', await (async () => { await click('[data-testid=chat-new]'); await b.sleep(250); return (await count('[data-testid=chat-answer]')) === 0 && (await q(`document.querySelector('[data-testid=chat-pinned]').getAttribute('aria-label')`)) === 'Pinned (0)' })())
  await click('[data-testid=chat-expand]'); await b.sleep(200)
  ok('Expand widens the drawer to about 720px', await q(`Math.round(document.querySelector('[data-testid=chat-drawer]').getBoundingClientRect().width) >= 700`))
  await key('Escape', 'Escape', 27); await b.sleep(250)
  await q(`document.querySelector('[data-block=exec] [data-testid=sentence-btn]').click(); true`); await b.sleep(500)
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

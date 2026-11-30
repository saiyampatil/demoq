// Storyboard export, tested on the PRINTED PDF. The page is opened as a researcher would, Chrome prints it to PDF (print media, the
// page's own @page), and every check reads that PDF's text with pdftotext: never the DOM. What the PDF should say is worked out from the
// seed and from the app's own Theme videos / Showreel screens, not from the storyboard's code.
//   npx vite --port 5199 --strictPort &   then   node tests/storyboard-pdf.mjs     (needs pdftotext and pdfinfo from poppler)
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch } from './cdp.mjs'

const b = await launch()
const scratch = mkdtempSync(join(tmpdir(), 'sb-pdf-'))
const failures = []
const checks = []
const ok = (label, cond, detail) => {
  checks.push(label)
  if (!cond) failures.push(detail !== undefined ? `${label} (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : label)
}
const q = (s) => JSON.stringify(s)
const norm = (s) => s.normalize('NFKC').replace(/\s+/g, ' ').trim()
const ICE = 'ice-cream-flavours'
const PET = 'pet-food-churn'
const EXCLUDED_ICE = ['P-4121', 'P-4122']
const BANNED = /\b(felt|emotion score|high emotion|micro-?expression|uncertain|fits)\b/i

// ── the page, the PDF, and the seed ─────────────────────────────────────────
const MOD = `window.__mod = (path) => import(performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes(path + '.ts')).pop() ?? path + '.ts')`
const PRE = (study) => `${MOD};
  const cb=await window.__mod('/src/state/codebook'); const sh=await window.__mod('/src/mock/showreel'); const sa=await window.__mod('/src/mock/studyAnalysis'); const sg=await window.__mod('/src/state/signals')
  const CBKEY=Object.keys(localStorage).find(k=>/codebook/.test(k)); const doc=JSON.parse(localStorage.getItem(CBKEY))[${q(study)}]
  const pids=doc.builtOn.map(i=>i.replace(/-\\d+$/,'')); const basis={sessions:new Set(doc.builtOn),participants:new Set(pids)}
  const showDoc=JSON.parse(localStorage.getItem('pulseai-qual:showreel')||'{}')[${q(study)}]||{themes:{},leftOut:[]}
  const mmss=(s)=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
  const cfg=sa.segmentsOf(${q(study)}); const seg=(p)=>{const k=sa.segmentOf(p); const i=cfg.first.key===k?cfg.first:cfg.second; return i.one.charAt(0).toUpperCase()+i.one.slice(1)}`
const run = (study, body) => b.evaluate(`(async()=>{${PRE(study)}; ${body}})()`)
const click = async (sel) => { const done = await b.poll(`(()=>{const e=document.querySelector(${q(sel)});if(!e||e.disabled)return false;e.click();return true})()`); if (!done) throw new Error(`nothing to click for ${sel}`); await b.sleep(250) }
const count = (sel) => b.evaluate(`document.querySelectorAll(${q(sel)}).length`)

const pdfOf = async (name) => {
  const r = await b.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true }, 60000)
  const file = join(scratch, `${name}.pdf`)
  writeFileSync(file, Buffer.from(r.result.data, 'base64'))
  const raw = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8', maxBuffer: 1 << 26 })
  const pages = raw.split('\f').filter((_, i, a) => i < a.length - 1 || a[i].trim()).map(norm)
  const info = execFileSync('pdfinfo', [file], { encoding: 'utf8' })
  return { pages, all: pages.join(' '), size: info.match(/Page size:\s+(.*)/)?.[1], pageCount: Number(info.match(/Pages:\s+(\d+)/)?.[1]) }
}

/** The Theme videos screen, as the researcher sees it: every theme in the rail with its n of N and the clips of the video that shows. */
const appThemes = async (study) => {
  const rows = await b.evaluate(`[...document.querySelectorAll('[data-testid=theme-row]')].map(r=>({id:r.dataset.theme,name:r.querySelector('span')?.innerText.trim()}))`)
  const out = []
  for (let i = 0; i < rows.length; i++) {
    await b.evaluate(`document.querySelectorAll('[data-testid=theme-row]')[${i}].click(); true`); await b.sleep(450)
    const m = (await b.evaluate(`document.querySelector('[data-testid=theme-count]')?.innerText`))?.match(/(\d+) of (\d+) people/)
    const clips = await b.evaluate(`[...document.querySelectorAll('[data-testid=clip-row]')].map(r=>r.dataset.clip)`)
    const dflt = await run(study, `return showDoc.themes[${q(rows[i].id)}]?.defaultId ?? null`)
    out.push({ ...rows[i], n: m ? Number(m[1]) : null, of: m ? Number(m[2]) : null, clips, hasDefault: !!dflt, index: i })
  }
  return out
}
const clipInfo = (study, themeId, ids) => run(study, `const theme=doc.themes.find(t=>t.id===${q(themeId)}); const all=sh.clipsOfTheme(doc,theme,basis)
  return ${q(ids)}.map((id,i)=>{const c=all.find(x=>x.id===id); return c?{n:i+1,label:c.code,quote:c.quote,pid:c.participantId,segment:seg(c.participantId),at:mmss(c.start),len:c.end-c.start}:null})`)
const insightOf = (study, themeId) => run(study, `const s=sg.themeSignals(doc,basis).find(x=>x.id===${q(themeId)}); return {status:s?.decision.status??null,text:doc.insights?.[${q(themeId)}]?.text??null}`)
const seedFacts = (study) => run(study, `const m=${study === ICE ? "await import('/src/mock/iceCream.ts')" : "await import('/src/mock/petFood.ts')"}; const rcd=${study === ICE ? 'm.ICE_RECORD' : 'm.PET_RECORD'}
  return {name:rcd.name,client:rcd.client,accepted:pids,acceptedCodes:doc.codes.filter(c=>c.status==='Accepted').map(c=>c.name),seedQuotes:doc.codes.flatMap(c=>c.excerpts.map(e=>cb.excerpt(typeof e==='string'?e:e.id).text))}`)

const today = new Date()
const isoLocal = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
const longDate = today.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const lengthText = (s) => `${Math.floor(s / 60)} min ${s % 60} s`

/** The checks for one printed theme page, against what the app and the seed say. */
async function checkThemePage(tag, text, study, facts, T, pageNo, pageTotal) {
  const info = await clipInfo(study, T.id, T.clips)
  const ins = await insightOf(study, T.id)
  ok(`${tag}: ${T.name}: the app's clip list is the default video's clips, all found in the seed`, info.length > 0 && info.every(Boolean), info)
  if (!info.every(Boolean)) return
  ok(`${tag}: ${T.name}: the theme title is on the page`, text.includes(norm(T.name)), text.slice(0, 120))
  const secs = info.reduce((n, c) => n + c.len, 0)
  const meta = `${facts.name} · ${facts.client} · ${T.n} of ${T.of} people · ${plural(T.clips.length, 'clip')} · ${lengthText(secs)}`
  ok(`${tag}: ${T.name}: "n of N people" and the clip count match the Theme videos screen, with the length summed from the clips`, text.includes(norm(meta)), { want: meta, got: text.slice(0, 260) })
  ok(`${tag}: ${T.name}: the header has the PulseAI Qual · Storyboard label and the Theme video pill`, /pulseai qual · storyboard/i.test(text) && text.includes('Theme video'))
  for (const c of info) {
    const card = norm(`${c.n} ${c.label} “${c.quote}” ${c.pid} · ${c.segment} · ${c.at} · ${c.len} s`)
    ok(`${tag}: ${T.name}: card ${c.n} has the number, code name, exact quote, person, segment, time and length, in that order`, text.includes(card), { want: card })
  }
  // Every label printed is an accepted code, and every quote is a seed quote (read back out of the page, not taken from the expected list).
  const quotes = [...text.matchAll(/“([^”]+)”/g)].map((m) => m[1])
  ok(`${tag}: ${T.name}: every quote on the page is a seed quote, word for word`, quotes.length === info.length && quotes.every((x) => facts.seedQuotes.map(norm).includes(norm(x))), quotes.filter((x) => !facts.seedQuotes.map(norm).includes(norm(x))))
  const labels = []
  for (const c of info) {
    const at = text.indexOf(norm(`“${c.quote}”`))
    const before = text.slice(0, at)
    const badge = before.lastIndexOf(` ${c.n} `)
    labels.push(badge >= 0 ? before.slice(badge + String(c.n).length + 2).trim() : '')
  }
  ok(`${tag}: ${T.name}: every label printed is an accepted code`, labels.length === info.length && labels.every((l) => facts.acceptedCodes.map(norm).includes(norm(l))), labels)
  const band = ins.status === 'Accepted' || ins.status === 'Edited'
  const hasTag = text.includes('AI-generated')
  const keyBand = text.includes('Shaded sentence = AI summary')
  ok(`${tag}: ${T.name}: the band (AI-generated tag and sentence) is printed only when the insight is Accepted (it is "${ins.status}")`, band ? hasTag && text.includes(norm(ins.text)) : !hasTag, { status: ins.status })
  if (band) ok(`${tag}: ${T.name}: the band's text is the accepted insight word for word`, text.includes(norm(ins.text)), ins.text)
  ok(`${tag}: ${T.name}: the footer key says "Shaded sentence = AI summary" only when the page has a band`, keyBand === band, { band, keyBand })
  ok(`${tag}: ${T.name}: the key line and footer note are there, with "Page ${pageNo} of ${pageTotal}"`, text.includes('Title = approved theme · Bold line = accepted code · Italic = exact respondent words') && text.includes('Labels are the researcher’s accepted codes. Quotes are exact words from the interviews.') && text.includes(`Page ${pageNo} of ${pageTotal}`))
  return { band, info }
}

/** Whole-file checks: not blank, A4 landscape, no percent sign, no banned word, nobody who was not accepted. */
function checkFile(tag, pdf, facts, study) {
  ok(`${tag}: every page has text (none is blank)`, pdf.pages.length > 0 && pdf.pages.every((p) => p.length > 60), pdf.pages.map((p) => p.length))
  ok(`${tag}: the pages are A4 landscape`, /841\.\d+ x 594\.\d+/.test(pdf.size ?? ''), pdf.size)
  ok(`${tag}: no percent sign and no "percent"`, !/%|percent/i.test(pdf.all))
  const hit = pdf.all.match(BANNED)
  ok(`${tag}: none of the banned words (felt, emotion score, high emotion, micro-expression, uncertain, fits)`, !hit, hit?.[0])
  const people = [...new Set(pdf.all.match(/P-\d{4}/g) ?? [])]
  ok(`${tag}: every person on the pages is from an accepted session`, people.length > 0 && people.every((p) => facts.accepted.includes(p)), people.filter((p) => !facts.accepted.includes(p)))
  if (study === ICE) ok(`${tag}: neither excluded person (${EXCLUDED_ICE.join(', ')}) is in the file`, EXCLUDED_ICE.every((p) => !pdf.all.includes(p)))
}

const openVideos = async (study, tab = '', fixture = true) => {
  const qs = [tab && `tab=${tab}`, fixture && study === ICE && 'fixture=a2-accepted'].filter(Boolean).join('&')
  await b.goto(`/researcher/studies/${study}/analysis/report/videos${qs ? `?${qs}` : ''}`); await b.waitFor('Theme videos'); await b.sleep(1200)
}
const openStoryboard = async (key) => {
  await click('[data-testid=export-button]'); await click(`[data-testid=${key}]`)
  await b.poll(`!!document.querySelector('[data-testid=storyboard-preview]')`, 5000); await b.sleep(1700)
}
const closeStoryboard = async () => { await click('[data-testid=sb-close]'); await b.sleep(250) }

try {
  await b.goto('/researcher'); await b.evaluate('localStorage.clear(); sessionStorage.clear(); true')

  // ═══ Ice Cream: one theme ═══
  await openVideos(ICE)
  const ice = await seedFacts(ICE)
  ok('Ice Cream: the excluded people are not among the accepted ones the codebook was built on', EXCLUDED_ICE.every((p) => !ice.accepted.includes(p)) && ice.accepted.length === 20, ice.accepted.length)
  const rail = await appThemes(ICE)
  const withDefault = rail.filter((t) => t.hasDefault && t.clips.length >= 4)
  ok('Ice Cream: the Theme videos screen has themes with a default video (so there is something to export)', withDefault.length >= 1, rail.map((t) => [t.name, t.hasDefault, t.clips.length]))
  const T1 = withDefault[0]
  await b.evaluate(`document.querySelectorAll('[data-testid=theme-row]')[${T1.index}].click(); true`); await b.sleep(500)
  await b.evaluate(`window.__prints=0; window.print=()=>{window.__prints++}; true`)
  await openStoryboard('export-storyboard')
  await click('[data-testid=sb-download]')
  ok('Download PDF asks the browser to print, once', (await b.evaluate('window.__prints')) === 1)
  ok('the preview title is the file name Chrome will suggest: study - storyboard - theme - date', (await b.evaluate('document.title')) === `${ice.name} - storyboard - ${T1.name} - ${isoLocal}`, await b.evaluate('document.title'))
  const one = await pdfOf('ice-one')
  checkFile('Ice theme export', one, ice, ICE)
  ok('Ice theme export: exactly one page (one theme, no cover, no closing note)', one.pageCount === 1 && one.pages.length === 1, one.pageCount)
  await checkThemePage('Ice theme export', one.pages[0], ICE, ice, T1, 1, 1)
  await closeStoryboard()

  // ═══ Ice Cream: the full study, from the Showreel tab ═══
  await openVideos(ICE, 'showreel')
  const reel = await b.evaluate(`[...document.querySelectorAll('[data-testid=storyboard-theme]')].map(t=>({id:t.dataset.theme,clips:[...t.querySelectorAll('[data-testid=storyboard-clip]')].map(c=>c.dataset.clip)}))`)
  const leftOut = await run(ICE, 'return showDoc.leftOut')
  // The Theme videos rail again, for each theme's n of N (the Showreel tab does not show them).
  await openVideos(ICE)
  const rail2 = await appThemes(ICE)
  const printed = reel.map((r) => ({ ...rail2.find((t) => t.id === r.id), clips: r.clips }))
  const notPrinted = rail2.filter((t) => !reel.some((r) => r.id === t.id) && !leftOut.includes(t.id))
  ok('Ice Cream: the Showreel tab lists themes with a default video, and some themes have none (both cases are tested below)', printed.length >= 2 && notPrinted.length >= 1, { printed: printed.map((t) => t.name), notPrinted: notPrinted.map((t) => t.name) })
  await openVideos(ICE, 'showreel')
  await openStoryboard('export-reel-storyboard')
  const full = await pdfOf('ice-full')
  checkFile('Ice full study', full, ice, ICE)
  const wantPages = 1 + printed.length + (notPrinted.length ? 1 : 0)
  ok(`Ice full study: ${wantPages} pages = a cover, one for each of the ${printed.length} themes with a default video, and a closing note because ${notPrinted.length} have none`, full.pageCount === wantPages && full.pages.length === wantPages, { got: full.pageCount, want: wantPages })
  const cover = full.pages[0] ?? ''
  ok('Ice full study: the cover has the study, the client, the date and the list of themes in order', cover.includes(norm(ice.name)) && cover.includes(norm(ice.client)) && cover.includes(longDate) && printed.every((t, i) => cover.includes(norm(`${i + 1} ${t.name}`))), cover.slice(0, 200))
  ok('Ice full study: the cover says "Page 1 of N"', cover.includes(`Page 1 of ${wantPages}`))
  let pageNo = 1
  let bandless = 0
  for (const T of printed) {
    pageNo++
    const r = await checkThemePage('Ice full study', full.pages[pageNo - 1] ?? '', ICE, ice, T, pageNo, wantPages)
    if (r && !r.band) bandless++
  }
  ok('Ice full study: at least one theme has no accepted summary and prints without a band, and at least one prints with one (both are covered)', bandless >= 1 && bandless < printed.length, { bandless, printed: printed.length })
  const notes = full.pages[wantPages - 1] ?? ''
  ok('Ice full study: the closing note names every theme with no default video as "Not printed: no default video version"', notPrinted.every((t) => notes.includes(norm(`${t.name} · Not printed: no default video version`))), notes)
  ok('Ice full study: the closing note names no theme that was printed', printed.every((t) => !notes.includes(norm(`${t.name} · Not printed`))))
  ok('Ice full study: themes with no default video have no page of their own', notPrinted.every((t) => full.pages.every((p) => !p.startsWith(norm(`PULSEAI QUAL · STORYBOARD ${t.name} ${ice.name}`)))))
  await closeStoryboard()

  // ═══ Out of date: an input changes, the band goes, the note says why ═══
  await openVideos(ICE, 'showreel')
  const snapshot = await b.evaluate(`(()=>{const k=Object.keys(localStorage).find(k=>/codebook/.test(k)); return [k, localStorage.getItem(k)]})()`)
  let candidate
  for (const T of printed) {
    const ins = await insightOf(ICE, T.id)
    const nCodes = await run(ICE, `const t=doc.themes.find(x=>x.id===${q(T.id)}); return cb.themeCodes(doc,t).length`)
    if ((ins.status === 'Accepted' || ins.status === 'Edited') && nCodes >= 2) { candidate = { T, text: ins.text }; break }
  }
  ok('Out of date: there is a printed theme with an Accepted insight and two or more codes to change', !!candidate, printed.map((t) => t.name))
  if (candidate) {
    const { T } = candidate
    // The input: one of the theme's codes is taken out of it. The insight was decided on the old set of codes, so it is now Out of date.
    await run(ICE, `const t=doc.themes.find(x=>x.id===${q(T.id)}); const code=cb.themeCodes(doc,t).at(-1); cb.updateCodebook(${q(ICE)}, d=>cb.moveCode(d, code.id, null, {by:'test'})); return code.name`)
    await b.sleep(600)
    const after = await insightOf(ICE, T.id)
    ok('Out of date: after the change the theme\'s insight reads Out of date (the state was created)', after.status === 'Out of date', after)
    await openStoryboard('export-reel-storyboard')
    const stale = await pdfOf('ice-stale')
    const idx = printed.findIndex((t) => t.id === T.id)
    const page = stale.pages[1 + idx] ?? ''
    ok('Out of date: that theme is still printed, with its title', page.includes(norm(T.name)))
    ok('Out of date: it prints without the band: no AI-generated tag, no "Shaded sentence" in its key, and the old insight text is not on the page', !page.includes('AI-generated') && !page.includes('Shaded sentence = AI summary') && !page.includes(norm(candidate.text)))
    const lastPage = stale.pages.at(-1) ?? ''
    ok('Out of date: the closing note lists it as "Summary not shown: out of date"', lastPage.includes(norm(`${T.name} · Summary not shown: out of date`)), lastPage)
    ok('Out of date: the page count is the cover, the themes and the closing note', stale.pageCount === wantPages, { got: stale.pageCount, want: wantPages })
    ok('Out of date: the other printed themes are untouched: their pages read exactly as before the change', printed.every((t, i) => i === idx || (stale.pages[1 + i] ?? '') === (full.pages[1 + i] ?? '')), printed.map((t, i) => [t.name, (stale.pages[1 + i] ?? '') === (full.pages[1 + i] ?? '')]))
    await closeStoryboard()
    // Restore the input, and check the band comes back.
    await b.evaluate(`localStorage.setItem(${q(snapshot[0])}, ${q(snapshot[1])}); true`)
    await openVideos(ICE, 'showreel')
    await openStoryboard('export-reel-storyboard')
    const restored = await pdfOf('ice-restored')
    ok('Out of date: with the input put back, the band and its text return, and the note goes if nothing else needs one', (restored.pages[1 + idx] ?? '').includes(norm(candidate.text)) && !restored.all.includes('Summary not shown: out of date'))
    await closeStoryboard()
  }

  // ═══ Pet Food: one theme ═══
  await b.goto('/researcher'); await b.evaluate('localStorage.clear(); sessionStorage.clear(); true')
  await openVideos(PET)
  const pet = await seedFacts(PET)
  const petRail = await appThemes(PET)
  const P1 = petRail.find((t) => t.hasDefault && t.clips.length >= 4)
  ok('Pet Food: a theme with a default video exists', !!P1, petRail.map((t) => [t.name, t.hasDefault, t.clips.length]))
  if (P1) {
    await b.evaluate(`document.querySelectorAll('[data-testid=theme-row]')[${P1.index}].click(); true`); await b.sleep(500)
    await openStoryboard('export-storyboard')
    const petPdf = await pdfOf('pet-one')
    checkFile('Pet theme export', petPdf, pet, PET)
    ok('Pet theme export: exactly one page', petPdf.pageCount === 1 && petPdf.pages.length === 1, petPdf.pageCount)
    await checkThemePage('Pet theme export', petPdf.pages[0] ?? '', PET, pet, P1, 1, 1)
    ok('Pet theme export: segment labels come from the study (Cat owner, Dog owner), not raw IDs', /(Cat owner|Dog owner)/.test(petPdf.all))
    await closeStoryboard()
  }

  // ═══ Print isolation: the moderator brief still prints its own text ═══
  await b.goto('/moderator/sessions/P-9101-1/brief'); await b.waitFor('Session brief'); await b.sleep(600)
  const briefBefore = await pdfOf('brief-before')
  ok('Moderator brief (before any storyboard): prints its text', briefBefore.pages.length >= 1 && briefBefore.all.includes('Session brief') && briefBefore.all.length > 200, briefBefore.all.slice(0, 80))
  await openVideos(ICE)
  await b.evaluate(`document.querySelectorAll('[data-testid=theme-row]')[${T1.index}].click(); true`); await b.sleep(400)
  await openStoryboard('export-storyboard')
  await closeStoryboard()
  ok('with the storyboard closed the page is back to normal: no storyboard class left on the page', !(await b.evaluate(`document.body.classList.contains('sb-open')`)) && (await count('.sb-root')) === 0)
  // Go to the brief without reloading, so anything the storyboard left behind would still be there.
  await b.evaluate(`history.pushState({}, '', '/moderator/sessions/P-9101-1/brief'); dispatchEvent(new PopStateEvent('popstate')); true`)
  await b.waitFor('Session brief'); await b.sleep(600)
  const briefAfter = await pdfOf('brief-after')
  ok('Moderator brief (after opening and closing a storyboard, no reload): still prints its text, not blank', briefAfter.all.includes('Session brief') && briefAfter.pages.every((p) => p.length > 60) && briefAfter.pages.length === briefBefore.pages.length, { before: briefBefore.pages.length, after: briefAfter.pages.length })
  ok('Moderator brief: the storyboard changes nothing about what it prints (same pages and same text before and after)', briefAfter.pages.length === briefBefore.pages.length && briefAfter.all === briefBefore.all, { before: briefBefore.pages.length, after: briefAfter.pages.length })
  ok('Moderator brief: the printed brief has no storyboard text in it', !/PulseAI Qual · Storyboard|Storyboard/i.test(briefAfter.all))
} catch (e) {
  failures.push(`stopped: ${e.message}`)
}

rmSync(scratch, { recursive: true, force: true })
b.close()
console.log(`${checks.length} checks, ${failures.length} failed`)
if (failures.length) {
  console.log('STORYBOARD PDF FAILED:')
  for (const f of failures) console.log(' - ' + f.slice(0, 600))
  process.exit(1)
}
console.log('STORYBOARD PDF OK')
process.exit(0)

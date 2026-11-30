// The PowerPoint as a plan: each slide and what is on it, worked out from the export model alone (state/reportExport.ts). Pure: no pptxgenjs, no DOM.
// The writer (export/deck.ts) draws a plan; tests read the plan and the file. A slide exists only if its block was approved and published. Slides carry
// the full approved sentences (a guide question keeps all of its sentences); the speaker notes carry them again with every source. Quotes are chosen one
// to a guide question (its first), because the memo already prints two and a slide holds three.
import { mmss } from '@/state/reportExportFormat'
import type { ExBlock, ExportModel, ExQuestion, ExSentence } from '@/state/reportExport'
import type { Run } from './memoPlan'

export const DECK_LIMITS = {
  /** Executive summary: words and sentences on one slide. */
  execWords: 110,
  /** No slide may hold more than this, however the sentences fall. */
  execWordsMax: 140,
  execSentences: 6,
  /** Findings: guide questions on one slide, and the words one column holds when there are 3, 2 or 1 of them. */
  findingsColumns: 3,
  columnWords: { 3: 115, 2: 170, 1: 260 } as Record<number, number>,
  quotesPerSlide: 3,
  bulletsPerSlide: 5,
  sourceRowsPerSlide: 11,
}

export type SlideKind = 'title' | 'who' | 'exec' | 'concepts' | 'findings' | 'themes' | 'quotes' | 'tensions' | 'thin' | 'sources'
export type DeckBody =
  | { k: 'title'; subtitle: string; meta: string; basis: string }
  | { k: 'who'; facts: { big: string; label: string }[] }
  | { k: 'text'; paras: Run[][]; bullets: boolean; footnote?: string }
  | { k: 'concepts'; categories: string[]; series: { name: string; values: number[] }[]; table: { head: string[]; rows: string[][] }; faces: Run[][]; sentences: Run[][]; alt: string }
  | { k: 'findings'; columns: { heading: string; strength?: string; bullets: Run[][] }[] }
  | { k: 'themes'; categories: string[]; values: number[]; seriesName: string; sentences: Run[][]; alt: string }
  | { k: 'quotes'; items: { label: string; text: string; source: string }[] }
  | { k: 'sources'; rows: string[][] }
export type DeckSlide = { kind: SlideKind; title: string; body: DeckBody; /** The short source line in the slide's footer. */ sourceLine: string; notes: string }
export type DeckPlan = { slides: DeckSlide[]; footer: string }

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
const r = (text: string, o: Omit<Run, 'text'> = {}): Run => ({ text, ...o })
const wordsOf = (t: string) => t.trim().split(/\s+/).filter(Boolean).length
const runWords = (runs: Run[]) => wordsOf(runs.map((x) => x.text).join(' '))
const sentenceRuns = (s: ExSentence, extra: Run[] = []): Run[] => [...(s.lead ? [r(`${s.lead} — `, { bold: true })] : []), r(s.text), ...extra]
const chunk = <T,>(xs: T[], size: number): T[][] => Array.from({ length: Math.ceil(xs.length / size) }, (_, i) => xs.slice(i * size, (i + 1) * size))
/** Splits a list into the fewest slides of at most `max`, as evenly as it can (7 by 3 is 3, 2, 2, not 3, 3, 1). */
const even = <T,>(xs: T[], max: number): T[][] => {
  const k = Math.ceil(xs.length / max)
  const out: T[][] = []
  let at = 0
  for (let i = 0; i < k; i++) { const size = Math.ceil((xs.length - at) / (k - i)); out.push(xs.slice(at, at + size)); at += size }
  return out
}

/** Words on a slide, for the capacity checks. */
export function slideWords(s: DeckSlide): number {
  const b = s.body
  switch (b.k) {
    case 'text': return b.paras.reduce((n, p) => n + runWords(p), 0)
    case 'concepts': return b.sentences.reduce((n, p) => n + runWords(p), 0) + b.faces.reduce((n, p) => n + runWords(p), 0)
    case 'findings': return b.columns.reduce((n, c) => n + wordsOf(c.heading) + wordsOf(c.strength ?? '') + c.bullets.reduce((m, p) => m + runWords(p), 0), 0)
    case 'themes': return b.sentences.reduce((n, p) => n + runWords(p), 0)
    case 'quotes': return b.items.reduce((n, q) => n + wordsOf(q.text), 0)
    default: return 0
  }
}
const columnWords = (c: { heading: string; strength?: string; bullets: Run[][] }) => wordsOf(c.heading) + wordsOf(c.strength ?? '') + c.bullets.reduce((m, p) => m + runWords(p), 0)

export function planDeck(m: ExportModel): DeckPlan {
  const h = m.header
  const accepted = m.acceptedBy.join(', ')
  const aiLine = `AI-generated, accepted by ${accepted}, version ${m.version}.`
  const refOf = (n: number) => m.refs.find((x) => x.ref === n)!.source
  const srcText = (n: number) => { const s = refOf(n); return `${n}. ${s.label}${s.quotes.length ? `: ${s.quotes.map((q) => `${q.participantId} ${mmss(q.atSec)} (session ${q.sessionId})`).join('; ')}` : ''}` }
  /** The speaker notes: the full sentences, every source of them, and who accepted. */
  const notes = (sents: ExSentence[], extra: string[] = []) => {
    const refs = [...new Set(sents.map((s) => s.ref))]
    return [...sents.map((s) => `${s.lead ? `${s.lead} — ` : ''}${s.text}`), ...extra, ...(refs.length ? ['Sources:', ...refs.map(srcText)] : []), aiLine].join('\n')
  }
  const refsLine = (sents: ExSentence[]) => { const refs = [...new Set(sents.map((s) => s.ref))]; return refs.length ? `Sources: ${refs.join(', ')}` : '' }
  const slides: DeckSlide[] = []
  // A part that runs over several slides says "continued" after the first: "1 of 2" would read as a count of people.
  const paged = (title: string, i: number, _n: number) => (i === 0 ? title : `${title}, continued`)

  // 1. Title
  const excl = h.excluded > 0 ? ` ${plural(h.excluded, 'session')} excluded in Review ${h.excluded === 1 ? 'is' : 'are'} left out.` : ''
  const basis = `Built on ${plural(h.people, 'person').replace('persons', 'people')} (${h.segments.map((g) => `${g.n} ${g.noun}`).join(', ')}).${excl}`
  const meta = `${h.release} · Published v${m.version}, ${longDate(m.publishedAt)}`
  slides.push({ kind: 'title', title: h.studyName, sourceLine: '', body: { k: 'title', subtitle: `Findings · ${h.client}`, meta, basis }, notes: [h.studyName, `Findings · ${h.client}`, meta, basis, aiLine].join('\n') })

  // 2. Who we spoke to: the study's own counts, not AI text.
  const facts = [{ big: String(h.people), label: 'people' }, ...h.segments.map((g) => ({ big: String(g.n), label: g.noun })), ...(h.excluded > 0 ? [{ big: String(h.excluded), label: h.excluded === 1 ? 'excluded session, left out' : 'excluded sessions, left out' }] : []), { big: h.mode === 'ai' ? 'AI-led' : 'Human-led', label: 'interviews' }]
  slides.push({ kind: 'who', title: 'Who we spoke to', sourceLine: 'Source: accepted sessions in Review', body: { k: 'who', facts }, notes: [`${plural(h.people, 'person').replace('persons', 'people')}: ${h.segments.map((g) => `${g.n} ${g.noun}`).join(', ')}.`, ...(h.excluded > 0 ? [`${plural(h.excluded, 'session')} excluded in Review, left out.`] : []), h.mode === 'ai' ? 'AI-led interviews.' : 'Human-led interviews.', aiLine].join('\n') })

  // 3. Executive summary
  if (m.exec) {
    // As few slides as the limits allow, then the sentences shared out evenly by words, so no slide is left with a stub.
    const total = m.exec.sentences.reduce((n, x) => n + wordsOf(x.text), 0)
    const count = Math.max(1, Math.ceil(total / DECK_LIMITS.execWords), Math.ceil(m.exec.sentences.length / DECK_LIMITS.execSentences))
    const pages: ExSentence[][] = []
    let cur: ExSentence[] = []
    let curWords = 0
    for (const s of m.exec.sentences) {
      cur.push(s)
      curWords += wordsOf(s.text)
      if (curWords >= total / count && pages.length < count - 1) { pages.push(cur); cur = []; curWords = 0 }
    }
    if (cur.length) pages.push(cur)
    pages.forEach((ss, i) => {
      // A prose summary runs on as paragraphs, one for each of its parts; otherwise one bullet to a sentence.
      const paras: Run[][] = m.exec!.prose ? [...new Set(ss.map((s) => s.part ?? ''))].map((p) => [r(ss.filter((s) => (s.part ?? '') === p).map((s) => s.text).join(' '))]) : ss.map((s) => sentenceRuns(s))
      slides.push({ kind: 'exec', title: paged('Executive summary', i, pages.length), sourceLine: refsLine(ss), body: { k: 'text', paras, bullets: !m.exec!.prose }, notes: notes(ss) })
    })
  }

  // 4. Concept results
  if (m.concepts) {
    const rows = m.concepts.rows
    const of = (x?: { n: number; of: number }) => (x ? `${x.n} of ${x.of}` : 'Not asked')
    const faces = rows.flatMap((c): Run[][] => { const f = c.faces[0]; return f ? [[r(`${c.name}: `, { bold: true }), r(`${f.cue} · reads as ${f.label} · ${f.confidence} confidence (${f.participantId}, ${mmss(f.atSec)}, session ${f.sessionId})`, { grey: true })]] : [] })
    const sents = m.concepts.sentences
    slides.push({
      kind: 'concepts',
      title: 'Concept results',
      sourceLine: refsLine(sents),
      body: {
        k: 'concepts',
        categories: rows.map((c) => c.name),
        series: [{ name: 'Said first', values: rows.map((c) => c.said?.n ?? 0) }, { name: 'Chose to take home', values: rows.map((c) => c.did?.n ?? 0) }, { name: 'Warmest first reaction, on video', values: rows.map((c) => c.showed.n) }],
        table: { head: ['Concept', 'Said first', 'Chose to take home', 'Warmest first reaction, on video'], rows: rows.map((c) => [c.name, of(c.said), of(c.did), of(c.showed)]) },
        faces,
        sentences: sents.map((s) => sentenceRuns(s)),
        alt: `People, by concept: ${rows.map((c) => `${c.name}, said first ${of(c.said)}, chose to take home ${of(c.did)}, warmest first reaction on video ${of(c.showed)}`).join('; ')}.`,
      },
      notes: notes(sents, [...(m.concepts.footnote ? [m.concepts.footnote] : []), ...faces.map((f) => f.map((x) => x.text).join(''))]),
    })
  }

  // 5. Findings by guide question: up to three columns, each with all of a question's sentences.
  if (m.questions.length) {
    const column = (q: ExQuestion) => ({ heading: `${q.number}. ${q.title}`, strength: q.strength ? `${q.strength.n} of ${q.strength.of} people · ${q.strength.label}${q.strength.notAsked ? ` · ${q.strength.notAsked} not asked` : ''}` : undefined, bullets: q.sentences.map((s) => sentenceRuns(s)) })
    // Even groups of three, then any group whose fullest column is over its capacity is split until it fits.
    let groups = even(m.questions, DECK_LIMITS.findingsColumns)
    for (let again = true; again; ) {
      again = false
      groups = groups.flatMap((g) => {
        const worst = Math.max(...g.map((q) => columnWords(column(q))))
        if (g.length > 1 && worst > DECK_LIMITS.columnWords[g.length]) { again = true; return chunk(g, g.length - 1) }
        return [g]
      })
    }
    groups.forEach((g, i) => {
      const sents = g.flatMap((q) => q.sentences)
      slides.push({
        kind: 'findings',
        title: paged('Findings by guide question', i, groups.length),
        sourceLine: refsLine(sents),
        body: { k: 'findings', columns: g.map(column) },
        notes: notes(sents, g.flatMap((q) => [`Question ${q.number}: ${q.title}`, ...(q.strength ? [`${q.strength.n} of ${q.strength.of} people · ${q.strength.label}`] : []), ...q.quotes.map((x) => `“${x.text}” (${x.participantId} · ${x.segment} · ${mmss(x.atSec)} · session ${x.sessionId})`)])),
      })
    })
  }

  // 6. Themes: people for each theme with an accepted insight, and the insights.
  if (m.sounded) {
    const themes = m.sounded.themes
    slides.push({
      kind: 'themes',
      title: 'How people sounded',
      sourceLine: refsLine(m.sounded.sentences),
      body: { k: 'themes', categories: themes.map((t) => `${t.name} · ${t.n} of ${t.of}`), values: themes.map((t) => t.n), seriesName: 'People who said it', sentences: m.sounded.sentences.map((s) => sentenceRuns(s)), alt: `People, by theme: ${themes.map((t) => `${t.name}, ${t.n} of ${t.of}`).join('; ')}.` },
      notes: notes(m.sounded.sentences, [`Themes, by people: ${themes.map((t) => `${t.name}, ${t.n} of ${t.of}`).join('; ')}.`]),
    })
  }

  // 7. In their words: the first quote of each guide question that has one, three to a slide.
  const quoted = m.questions.flatMap((q) => (q.quotes[0] ? [{ q, quote: q.quotes[0] }] : []))
  if (quoted.length) {
    const pages = even(quoted, DECK_LIMITS.quotesPerSlide)
    pages.forEach((p, i) => {
      slides.push({
        kind: 'quotes',
        title: paged('In their words', i, pages.length),
        sourceLine: 'Quotes are exact words from the interviews.',
        body: { k: 'quotes', items: p.map(({ q, quote }) => ({ label: `Question ${q.number}`, text: quote.text, source: `${quote.participantId} · ${quote.segment} · ${mmss(quote.atSec)} · session ${quote.sessionId}` })) },
        notes: [...p.map(({ q, quote }) => `Question ${q.number}: ${q.title}\n“${quote.text}”\n${quote.participantId} · ${quote.segment} · ${mmss(quote.atSec)} · session ${quote.sessionId}`), aiLine].join('\n'),
      })
    })
  }

  // 8 and 9. Tensions, where the evidence is thin.
  const textSlides = (kind: 'tensions' | 'thin', title: string, b: ExBlock | undefined) => {
    if (!b) return
    const pages = chunk(b.sentences, DECK_LIMITS.bulletsPerSlide)
    pages.forEach((ss, i) => {
      const directional = kind === 'tensions' && ss.some((s) => s.directional)
      slides.push({
        kind,
        title: paged(title, i, pages.length),
        sourceLine: refsLine(ss),
        body: { k: 'text', paras: ss.map((s) => sentenceRuns(s, s.directional ? [r(' Directional', { small: true, grey: true })] : [])), bullets: true, ...(directional ? { footnote: 'Directional: a group under 10 people.' } : {}) },
        notes: notes(ss, directional ? ['Directional: a group under 10 people.'] : []),
      })
    })
  }
  textSlides('tensions', 'Tensions', m.tensions)
  textSlides('thin', 'Where the evidence is thin', m.thin)

  // 10. Sources: every source once, with its session IDs and times.
  const srcPages = chunk(m.refs, DECK_LIMITS.sourceRowsPerSlide)
  srcPages.forEach((p, i) => {
    slides.push({
      kind: 'sources',
      title: paged('Sources', i, srcPages.length),
      sourceLine: 'Sources are numbered in reading order.',
      body: { k: 'sources', rows: p.map((x) => [String(x.ref), x.source.label, x.source.quotes.map((q) => `${q.sessionId} · ${mmss(q.atSec)}`).join('; ') || '—']) },
      notes: [...p.map((x) => srcText(x.ref)), aiLine].join('\n'),
    })
  })

  return { slides, footer: `${h.client} · ${h.release} · Published v${m.version} · AI-generated, accepted by ${accepted}` }
}

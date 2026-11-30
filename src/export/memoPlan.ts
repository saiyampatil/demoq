// The Memo as a plan: the document's parts in order, worked out from the export model alone (state/reportExport.ts). Pure: no docx, no DOM. The
// writer (export/memo.ts) turns a plan into a Word file; tests read the plan and the file. The length is a hard budget on the words a reader reads:
// when the plan is over it, the second quote of a question goes first (last question first), and if that is not enough no memo is made.
import type { PubConcept } from '@/state/report'
import { mmss } from '@/state/reportExportFormat'
import type { ExBlock, ExportModel, ExQuestion, ExSentence } from '@/state/reportExport'

/** About three pages on A4 at 10 pt. What counts: the title block, headings, sentences, quote words, the concept table and the face lines. Small print does not: quote attributions, the quiet source lines, the Sources table, footnotes, header and footer. */
export const MEMO_WORD_BUDGET = 1350
export const MAX_QUOTES_PER_QUESTION = 2

export type Run = { text: string; bold?: boolean; italic?: boolean; grey?: boolean; small?: boolean; foot?: number }
export type MemoItem =
  | { t: 'title'; text: string }
  | { t: 'line'; runs: Run[] }
  | { t: 'h1'; runs: Run[] }
  | { t: 'h2'; runs: Run[] }
  | { t: 'para'; runs: Run[] }
  | { t: 'bullet'; runs: Run[] }
  | { t: 'quote'; text: string }
  | { t: 'quoteSource'; text: string }
  /** The one quiet line under a block: the numbers of its sources. Not counted. */
  | { t: 'sourceLine'; text: string }
  | { t: 'table'; head: string[]; rows: string[][]; counted: boolean; widths: number[] }
  | { t: 'chart'; categories: string[]; series: { name: string; values: number[] }[]; alt: string }

export type MemoPlan = {
  items: MemoItem[]
  footnotes: { id: number; text: string }[]
  /** The words counted against the budget. */
  words: number
  budget: number
  /** How many quotes each question prints, by question ID. */
  quotes: Record<string, number>
}
export type MemoResult = { ok: true; plan: MemoPlan } | { ok: false; reason: string }

export const FOOT_METHOD = 'Counts are people, written n of N. “Most” means more than half.'
export const FOOT_DIRECTIONAL = 'Directional: a group under 10 people.'
export const TOO_LONG = `This memo would run past three pages. Leave out a block or shorten a sentence, then publish again.`

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
const r = (text: string, o: Omit<Run, 'text'> = {}): Run => ({ text, ...o })
const runWords = (runs: Run[]) => runs.map((x) => x.text).join(' ').trim().split(/\s+/).filter(Boolean).length
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length

/** Words a reader reads in one item. */
export function itemWords(i: MemoItem): number {
  switch (i.t) {
    case 'title': return words(i.text)
    case 'quote': return words(i.text)
    case 'quoteSource': case 'sourceLine': case 'chart': return 0
    case 'table': return i.counted ? [i.head, ...i.rows].flat().reduce((n, c) => n + words(c), 0) : 0
    default: return runWords(i.runs)
  }
}

const faceLine = (c: PubConcept) => {
  const f = c.faces[0]
  return f ? [r(`${c.name}: `, { bold: true }), r(`${f.cue} · reads as ${f.label} · ${f.confidence} confidence (${f.participantId}, ${mmss(f.atSec)}, session ${f.sessionId})`, { grey: true })] : undefined
}

/** The plan with a given number of quotes for each question. */
function build(m: ExportModel, quotes: Record<string, number>): MemoPlan {
  const items: MemoItem[] = []
  const footnotes: MemoPlan['footnotes'] = []
  const foot = (text: string) => { footnotes.push({ id: footnotes.length + 1, text }); return footnotes.length }
  const sourceLine = (b: ExBlock) => items.push({ t: 'sourceLine', text: `Sources: ${b.refs.join(', ')}` })
  const sentence = (s: ExSentence, extra: Run[] = []): Run[] => [...(s.lead ? [r(`${s.lead} — `, { bold: true })] : []), r(s.text), ...extra]

  const h = m.header
  items.push({ t: 'title', text: h.studyName })
  items.push({ t: 'line', runs: [r(`Findings memo · ${h.client} · ${h.release} · Published v${m.version}, ${longDate(m.publishedAt)}`, { grey: true })] })
  const excl = h.excluded > 0 ? ` ${plural(h.excluded, 'session')} excluded in Review ${h.excluded === 1 ? 'is' : 'are'} left out.` : ''
  items.push({ t: 'line', runs: [r(`Built on ${plural(h.people, 'person').replace('persons', 'people')} (${h.segments.map((g) => `${g.n} ${g.noun}`).join(', ')}).${excl}`, { grey: true })] })

  if (m.exec) {
    items.push({ t: 'h1', runs: [r('Executive summary')] })
    if (m.exec.prose) {
      // Paragraphs run in the order the summary's parts first appear.
      const order: string[] = []
      for (const s of m.exec.sentences) if (!order.includes(s.part ?? '')) order.push(s.part ?? '')
      for (const p of order) items.push({ t: 'para', runs: [r(m.exec.sentences.filter((s) => (s.part ?? '') === p).map((s) => s.text).join(' '))] })
    } else for (const s of m.exec.sentences) items.push({ t: 'bullet', runs: sentence(s) })
    sourceLine(m.exec)
  }

  if (m.concepts) {
    items.push({ t: 'h1', runs: [r('Concept results', m.concepts.footnote ? { foot: foot(m.concepts.footnote) } : {})] })
    for (const s of m.concepts.sentences) items.push({ t: 'bullet', runs: sentence(s) })
    const of = (x?: { n: number; of: number }) => (x ? `${x.n} of ${x.of}` : 'Not asked')
    if (m.concepts.rows.length) {
      items.push({ t: 'table', head: ['Concept', 'Said first', 'Chose to take home', 'Warmest first reaction, on video'], rows: m.concepts.rows.map((c) => [c.name, of(c.said), of(c.did), of(c.showed)]), counted: true, widths: [30, 20, 25, 25] })
      items.push({ t: 'chart', categories: m.concepts.rows.map((c) => c.name), series: [{ name: 'Said first', values: m.concepts.rows.map((c) => c.said?.n ?? 0) }, { name: 'Chose to take home', values: m.concepts.rows.map((c) => c.did?.n ?? 0) }], alt: `People who said each concept first and who chose it to take home: ${m.concepts.rows.map((c) => `${c.name}, ${of(c.said)} and ${of(c.did)}`).join('; ')}.` })
      for (const c of m.concepts.rows) { const l = faceLine(c); if (l) items.push({ t: 'para', runs: l }) }
    }
    sourceLine(m.concepts)
  }

  if (m.questions.length) {
    items.push({ t: 'h1', runs: [r('Findings by guide question', { foot: foot(FOOT_METHOD) })] })
    for (const q of m.questions) {
      items.push({ t: 'h2', runs: [r(`${q.number}. ${q.title}`)] })
      if (q.strength) items.push({ t: 'line', runs: [r(`${q.strength.n} of ${q.strength.of} people · ${q.strength.label}${q.strength.notAsked ? ` · ${q.strength.notAsked} not asked` : ''}`, { bold: true, grey: true })] })
      for (const s of q.sentences) items.push({ t: 'bullet', runs: sentence(s) })
      for (const x of q.quotes.slice(0, quotes[q.id] ?? 0)) {
        items.push({ t: 'quote', text: x.text })
        items.push({ t: 'quoteSource', text: `${x.participantId} · ${x.segment} · ${mmss(x.atSec)} · session ${x.sessionId}` })
      }
      sourceLine(q)
    }
  }

  if (m.sounded) {
    items.push({ t: 'h1', runs: [r('How people sounded')] })
    for (const s of m.sounded.sentences) items.push({ t: 'bullet', runs: sentence(s) })
    sourceLine(m.sounded)
  }
  if (m.tensions) {
    items.push({ t: 'h1', runs: [r('Tensions')] })
    // The first Directional tag carries the footnote; a footnote is referenced once.
    let noted = false
    for (const s of m.tensions.sentences) {
      const tag = s.directional ? [r(' Directional', { small: true, grey: true, ...(noted ? {} : { foot: foot(FOOT_DIRECTIONAL) }) })] : []
      if (s.directional) noted = true
      items.push({ t: 'bullet', runs: sentence(s, tag) })
    }
    sourceLine(m.tensions)
  }
  if (m.thin) {
    items.push({ t: 'h1', runs: [r('Where the evidence is thin')] })
    for (const s of m.thin.sentences) items.push({ t: 'bullet', runs: sentence(s) })
    sourceLine(m.thin)
  }

  items.push({ t: 'h1', runs: [r('Sources')] })
  items.push({ t: 'table', head: ['No.', 'Source', 'Session and time'], rows: m.refs.map((x) => [String(x.ref), x.source.label, x.source.quotes.map((q) => `${q.sessionId} · ${mmss(q.atSec)}`).join('; ') || '—']), counted: false, widths: [8, 32, 60] })

  return { items, footnotes, words: items.reduce((n, i) => n + itemWords(i), 0), budget: MEMO_WORD_BUDGET, quotes }
}

/** The memo for a model, inside the budget, or the reason there is none. */
export function planMemo(m: ExportModel, budget = MEMO_WORD_BUDGET): MemoResult {
  if (!m.blockIds.length) return { ok: false, reason: 'Nothing is approved in the published version.' }
  const quotes: Record<string, number> = Object.fromEntries(m.questions.map((q: ExQuestion) => [q.id, Math.min(MAX_QUOTES_PER_QUESTION, q.quotes.length)]))
  let plan = build(m, quotes)
  // Over the budget: the second quote of a question goes, from the last question back, until it fits. Nothing else is ever cut.
  for (const q of [...m.questions].reverse()) {
    if (plan.words <= budget) break
    if (quotes[q.id] > 1) { quotes[q.id] = 1; plan = build(m, quotes) }
  }
  if (plan.words > budget) return { ok: false, reason: TOO_LONG }
  return { ok: true, plan: { ...plan, budget } }
}

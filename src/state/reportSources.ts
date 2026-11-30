// Where a sentence of the report comes from, as data. The Sources drawer (apps/researcher/analysis/a3/SourcesDrawer.tsx) shows the same thing as
// React; this is the pure version, so a file can print it. tests/export-sources.mjs holds the two together: for every sentence, the quotes here
// are the quotes the drawer shows, in the same order.
import { segmentName } from '@/mock/studyAnalysis'
import { liveExcerpts, type Basis, type CodebookDoc } from './codebook'
import { conceptRows } from './concepts'
import type { PubQuote, PubSource } from './report'
import { isPrintable } from './reportExportRules'
import type { Line } from './reportLines'
import { tensionsOf, themeSignals } from './signals'

/** The drawer lists at most this many quotes for a sentence. */
export const SOURCE_QUOTES = 3

export const SOURCE_LABEL = {
  brief: 'Approved brief',
  setup: 'Study set-up',
  theme: 'Theme insight',
  concept: 'Concept line',
  tension: 'Tension',
  question: 'Accepted codes',
  firmness: 'How firm each finding is',
  mine: 'Written by the Researcher',
} as const

/** The quotes a file may print: a respondent's words are never edited, so one that would break a word rule is left out. */
export const printable = (qs: PubQuote[]) => qs.filter((q) => isPrintable(q.text))

export const quoteOf = (q: { text: string; participantId: string; sessionId: string; atSec: number }): PubQuote => ({ text: q.text, participantId: q.participantId, segment: segmentName(q.participantId), sessionId: q.sessionId, atSec: q.atSec })

/** The quotes and the label behind one sentence. A sentence with no quotes (the brief, the set-up, the Researcher's own words) keeps its label. */
export function sourcesOf(line: Pick<Line, 'source'>, ctx: { doc: CodebookDoc; basis: Basis }): PubSource {
  const s = line.source
  const label = SOURCE_LABEL[s.type]
  const { doc, basis } = ctx
  return { label, quotes: printable(quotesBehind(s, doc, basis)) }
}

/** The quotes the Sources drawer lists for a source: up to three, in its order, before any are left out for a word rule. */
export function quotesBehind(s: Line['source'], doc: CodebookDoc, basis: Basis): PubQuote[] {
  if (s.type === 'theme') {
    const t = themeSignals(doc, basis).find((x) => x.id === s.id)
    const reads = (t?.reads ?? []).filter((r) => r.fit)
    return reads.slice(0, SOURCE_QUOTES).flatMap((r) => (r.point?.excerpt?.text ? [quoteOf({ text: r.point.excerpt.text, participantId: r.participantId, sessionId: r.point.sessionId ?? '', atSec: r.point.atSec ?? 0 })] : []))
  }
  if (s.type === 'concept') {
    const rows = conceptRows(doc, basis)
    const def = rows?.defs.find((d) => d.id === s.id)
    const code = def ? doc.codes.find((x) => x.id === def.codeId) : undefined
    return (code ? liveExcerpts(code, basis) : []).slice(0, SOURCE_QUOTES).map(quoteOf)
  }
  if (s.type === 'tension') {
    const t = tensionsOf(doc, basis).find((x) => x.id === s.id)
    return (t?.clips ?? []).filter((x) => x.quote).slice(0, SOURCE_QUOTES).map((x) => quoteOf({ text: x.quote!, participantId: x.participantId, sessionId: x.sessionId, atSec: x.atSec }))
  }
  if (s.type === 'question') {
    const codes = doc.codes.filter((x) => (s.codeIds ?? []).includes(x.id))
    return codes.flatMap((code) => liveExcerpts(code, basis)).slice(0, SOURCE_QUOTES).map(quoteOf)
  }
  return []
}

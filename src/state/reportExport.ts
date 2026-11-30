// The export model: what the Memo, the PowerPoint and any later PDF are written from. It is built from ONE thing, a published version of the
// report (state/report.ts PublishedVersion, schema 6), so nothing here can come from the live report, an Out of date block, a Left out block,
// unaccepted AI text or an excluded session: none of them are in a published version. Pure: no React, no DOM, no storage.
// The Researcher's implications and block notes are never read. The validator at the bottom is the one gate every file passes.
import type { PubConcept, PubFacts, PubQuote, PubSource, PubTheme, PublishedBlock, PublishedVersion, ReportDoc } from './report'
import { BANNED, BANNED_WORDS, mostProblem, PERCENT, RAW_FIT_KEYS } from './reportExportRules'
import { mmss } from './reportExportFormat'

export type ExSentence = {
  id: string
  text: string
  /** A quiet lead-in: the theme name, the tension type. Not part of the sentence. */
  lead?: string
  /** The executive summary's part, for paragraph grouping. */
  part?: string
  /** A group under 10 people, as A2 says. */
  directional?: boolean
  /** The source number, for the sources table and for checks. A file prints the block's `refs` once, never this on every sentence. */
  ref: number
}
/** What a block says and where from. `refs` are the block's distinct source numbers, in order: the one quiet source line under the block. */
export type ExBlock = { sentences: ExSentence[]; refs: number[] }
export type ExQuestion = ExBlock & { id: string; number: number; title: string; kicker?: string; strength?: PublishedBlock['strength']; flag?: string; quotes: PubQuote[] }
export type ExRef = { ref: number; source: PubSource }
export type ExportModel = {
  version: number
  publishedAt: string
  publishedBy: string
  /** Who approved the blocks, in the order they first appear. */
  acceptedBy: string[]
  header: PubFacts
  exec?: ExBlock & { prose: boolean; draft: 'ai' | 'mine' }
  concepts?: ExBlock & { rows: PubConcept[]; footnote?: string }
  questions: ExQuestion[]
  sounded?: ExBlock & { themes: PubTheme[] }
  tensions?: ExBlock
  thin?: ExBlock
  /** Every source, listed once, numbered in reading order. */
  refs: ExRef[]
  /** The IDs of the blocks the version holds, in order. */
  blockIds: string[]
}

const key = (s: PubSource) => `${s.label}|${s.quotes.map((q) => `${q.sessionId}@${q.atSec}`).join(',')}`

/** The model for a published version. */
export function buildExportModel(v: PublishedVersion): ExportModel {
  if (!v.facts) throw new Error('This published version has no export data. Publish again.')
  const refs: ExRef[] = []
  const refOf = new Map<string, number>()
  const sentences = (b: PublishedBlock): ExSentence[] =>
    b.lines.map((l) => {
      const source = b.sources[l.id] ?? { label: '', quotes: [] }
      const k = key(source)
      if (!refOf.has(k)) {
        refs.push({ ref: refs.length + 1, source })
        refOf.set(k, refs.length)
      }
      return { id: l.id, text: l.text, ...(l.lead ? { lead: l.lead } : {}), ...(l.part ? { part: l.part } : {}), ...(l.directional ? { directional: true } : {}), ref: refOf.get(k)! }
    })
  const m: ExportModel = {
    version: v.version,
    publishedAt: v.at,
    publishedBy: v.by,
    acceptedBy: [...new Set(v.blocks.flatMap((b) => (b.approvedBy ? [b.approvedBy] : [])))],
    header: v.facts,
    questions: [],
    refs,
    blockIds: v.blocks.map((b) => b.id),
  }
  for (const b of v.blocks) {
    const blk = (): ExBlock => { const ss = sentences(b); return { sentences: ss, refs: [...new Set(ss.map((x) => x.ref))] } }
    if (b.kind === 'exec') m.exec = { ...blk(), prose: !!b.prose, draft: b.draft ?? 'ai' }
    else if (b.kind === 'concepts') m.concepts = { ...blk(), rows: b.concepts ?? [], footnote: b.footnote }
    else if (b.kind === 'question') m.questions.push({ ...blk(), id: b.id.replace(/^q:/, ''), number: b.number ?? m.questions.length + 1, title: b.title, kicker: b.kicker, strength: b.strength, flag: b.flag, quotes: b.quotes ?? [] })
    else if (b.kind === 'sounded') m.sounded = { ...blk(), themes: b.themes ?? [] }
    else if (b.kind === 'tensions') m.tensions = blk()
    else if (b.kind === 'thin') m.thin = blk()
  }
  return m
}

/** Every string a file would print, for the validator and the tests. */
export function exportStrings(m: ExportModel): string[] {
  const out: string[] = [m.header.studyName, m.header.client, m.header.release, ...m.header.segments.map((g) => `${g.n} ${g.noun}`), ...m.acceptedBy]
  const sent = (s: ExSentence[]) => s.flatMap((x) => [x.text, ...(x.lead ? [x.lead] : [])])
  const quote = (q: PubQuote) => [q.text, q.participantId, q.segment, q.sessionId, mmss(q.atSec)]
  if (m.exec) out.push(...sent(m.exec.sentences))
  if (m.concepts) out.push(...sent(m.concepts.sentences), ...(m.concepts.footnote ? [m.concepts.footnote] : []), ...m.concepts.rows.flatMap((r) => [r.name, ...r.faces.flatMap((f) => [f.cue, f.label, f.confidence, f.participantId, f.sessionId])]))
  for (const q of m.questions) out.push(q.title, ...(q.kicker ? [q.kicker] : []), ...(q.flag ? [q.flag] : []), ...(q.strength ? [q.strength.label] : []), ...sent(q.sentences), ...q.quotes.flatMap(quote))
  if (m.sounded) out.push(...sent(m.sounded.sentences), ...m.sounded.themes.map((t) => t.name))
  if (m.tensions) out.push(...sent(m.tensions.sentences))
  if (m.thin) out.push(...sent(m.thin.sentences))
  for (const r of m.refs) out.push(r.source.label, ...r.source.quotes.flatMap(quote))
  return out
}

export { BANNED, RAW_FIT_KEYS }

export function validateExport(m: ExportModel): string[] {
  const problems: string[] = []
  const add = (p: string) => problems.push(p)
  if (!m.blockIds.length) add('Nothing is approved: the version has no blocks')
  if (!m.acceptedBy.length) add('Nobody is recorded as having accepted the blocks')
  const accepted = new Set(m.header.acceptedPeople)
  for (const t of exportStrings(m)) {
    if (PERCENT.test(t)) add(`it has a percentage: “${t.slice(0, 80)}”`)
    BANNED.forEach((b, i) => { if (b.test(t)) add(`it says “${BANNED_WORDS[i]}”, a word we never print: “${t.slice(0, 80)}”`) })
    for (const b of RAW_FIT_KEYS) if (b.test(t)) add(`it has a raw fit key, not its label: “${t.slice(0, 80)}”`)
    if (/\{[^}]*\}|\[\?\]/.test(t)) add(`An unresolved template: “${t.slice(0, 80)}”`)
    for (const id of t.match(/P-\d{4}/g) ?? []) if (!accepted.has(id)) add(`${id} is not in an accepted session`)
  }
  const sentences = [...(m.exec?.sentences ?? []), ...(m.concepts?.sentences ?? []), ...m.questions.flatMap((q) => q.sentences), ...(m.sounded?.sentences ?? []), ...(m.tensions?.sentences ?? []), ...(m.thin?.sentences ?? [])]
  for (const s of sentences) {
    const mp = mostProblem(s.text)
    if (mp) add(`${mp}: “${s.text.slice(0, 80)}”`)
    if (/reads as/i.test(s.text)) add(`A face reading outside Concept results: “${s.text.slice(0, 80)}”`)
    const src = m.refs.find((r) => r.ref === s.ref)?.source
    if (!src?.label) add(`A sentence with no source: “${s.text.slice(0, 80)}”`)
  }
  for (const r of m.refs) for (const q of r.source.quotes) {
    if (!q.text.trim() || q.text !== q.text.trim()) add(`A quote that is empty or padded: “${q.text.slice(0, 40)}”`)
    if (!accepted.has(q.participantId)) add(`${q.participantId} is not in an accepted session`)
    if (!q.sessionId || !(q.atSec >= 0)) add(`A quote with no session ID or time: ${q.participantId}`)
  }
  for (const q of m.questions) for (const x of q.quotes) {
    if (!accepted.has(x.participantId)) add(`${x.participantId} is not in an accepted session`)
    if (!x.sessionId || !(x.atSec >= 0)) add(`A quote with no session ID or time: ${x.participantId}`)
  }
  for (const c of m.concepts?.rows ?? []) for (const f of c.faces) {
    if (!f.cue || !f.label || !['High', 'Medium', 'Low'].includes(f.confidence)) add(`A face reading without its cue, label and confidence: ${f.participantId}`)
    if (!accepted.has(f.participantId)) add(`${f.participantId} is not in an accepted session`)
  }
  return [...new Set(problems)]
}

// ─── gating ─────────────────────────────────────────────────────────────────

export const NOT_PUBLISHED = 'Publish first. Exports use the frozen version.'
export const NOTHING_APPROVED = 'Nothing is approved in the published version.'

/** Whether exports are allowed, and from which version. Only a published version can be exported. */
export function exportGate(d: ReportDoc | undefined, changes: string[] = []): { ok: true; version: PublishedVersion; changed?: string } | { ok: false; reason: string } {
  const v = d?.published.at(-1)
  if (!v) return { ok: false, reason: NOT_PUBLISHED }
  if (!v.blocks.length) return { ok: false, reason: NOTHING_APPROVED }
  return { ok: true, version: v, ...(changes.length ? { changed: `Changes since v${v.version}; the file uses v${v.version}` } : {}) }
}

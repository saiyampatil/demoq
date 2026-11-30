// What a published version keeps beyond the sentences, so a Memo or a PowerPoint can be built from the published version alone (state/reportExport.ts)
// and can never disagree with what was approved. Only Approved blocks are read, and only from accepted sessions. Pure: no React, no storage.
import type { Basis, CodebookDoc } from './codebook'
import { clipsOf, conceptRows } from './concepts'
import type { PubConcept, PubTheme, SnapshotExtras } from './report'
import type { Block } from './reportBlocks'
import type { ReportInputs } from './reportInputs'
import { isPrintable } from './reportExportRules'
import { numbersOf, representativeQuotes } from './reportLogic'
import { quoteOf, sourcesOf } from './reportSources'

/** The words the A2 face chip uses for how sure a reading is (a2/ui.tsx confidenceWord). tests/export-model.mjs checks the two agree. */
export const confidenceWord = (c: number) => (c >= 0.8 ? 'High' : c >= 0.6 ? 'Medium' : 'Low')
/** Faces shown for a concept: the warmest first reactions, as on the concept panel. */
export const FACES_PER_CONCEPT = 3

export function snapshotExtras(a: { doc: CodebookDoc; basis: Basis; inputs: ReportInputs; blocks: Pick<Block, 'id' | 'kind' | 'status' | 'lines' | 'quotes'>[]; study: { name: string; client: string; release: string } }): SnapshotExtras {
  const { doc, basis, inputs, study } = a
  const ctx = { doc, basis }
  const byBlock: SnapshotExtras['byBlock'] = {}
  for (const b of a.blocks) {
    if (b.status !== 'Approved') continue
    const sources = Object.fromEntries(b.lines.map((l) => [l.id, sourcesOf(l, ctx)]))
    const out: SnapshotExtras['byBlock'][string] = { sources }
    if (b.kind === 'question') {
      // The block's own picks, with any that a file may not print replaced by the next best quote of the same codes.
      const codes = doc.codes.filter((c) => c.questionId === b.id.slice(2) && c.status === 'Accepted')
      out.quotes = representativeQuotes(codes, basis, b.quotes?.length ?? 0, (e) => isPrintable(e.text)).map((x) => quoteOf(x.excerpt))
    }
    if (b.kind === 'concepts') {
      const rows = conceptRows(doc, basis)
      const ids = b.lines.flatMap((l) => (l.source.type === 'concept' ? [l.source.id] : []))
      out.concepts = ids.flatMap((id): PubConcept[] => {
        const r = rows?.rows.find((x) => x.key === `concept:${id}`)
        if (!r || !rows) return []
        const faces = clipsOf(rows.input, r.id, FACES_PER_CONCEPT).clips.flatMap((c) => (c.reading.noClear ? [] : [{ participantId: c.participantId, sessionId: c.sessionId, atSec: Math.floor(c.reading.revealAtSec + c.reading.onsetSec), cue: c.reading.cue, label: c.reading.label, confidence: confidenceWord(c.reading.confidence) }]))
        return [{ id: r.id, name: r.name, saw: r.saw, said: r.said, did: r.did, showed: { n: r.showed.n, of: r.showed.of, greyed: r.showed.greyed }, faces }]
      })
    }
    if (b.kind === 'sounded') {
      out.themes = b.lines.flatMap((l): PubTheme[] => {
        if (l.source.type !== 'theme') return []
        const nums = numbersOf(l.source.id, ctx)
        return nums ? [{ id: l.source.id, name: l.source.name, n: nums.n, of: nums.of }] : []
      })
    }
    byBlock[b.id] = out
  }
  return {
    facts: {
      studyName: study.name,
      client: study.client,
      release: study.release,
      people: inputs.people,
      segments: inputs.segments.map((g) => ({ noun: g.noun, n: g.n })),
      excluded: inputs.coverage.excluded,
      mode: inputs.mode,
      acceptedPeople: [...basis.participants].sort(),
    },
    byBlock,
  }
}

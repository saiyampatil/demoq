// What a published version can become, worked out without making a file: the export model, whether it passes the validator, whether the memo fits, and the deck's slides.
// The Exports dialog reads this to enable or disable each row and to say why.
import type { PublishedVersion } from '@/state/report'
import { buildExportModel, validateExport, type ExportModel } from '@/state/reportExport'
import { planDeck, type DeckPlan } from './deckPlan'
import { planMemo, type MemoResult } from './memoPlan'

export type Prepared = { ok: true; model: ExportModel; memo: MemoResult; deck: DeckPlan } | { ok: false; reason: string }

export function prepareExport(v: PublishedVersion): Prepared {
  let model: ExportModel
  try {
    model = buildExportModel(v)
  } catch (e) {
    return { ok: false, reason: (e as Error).message }
  }
  // The validator is the one gate: a version that breaks a rule is refused, with the first problem named.
  const problems = validateExport(model)
  if (problems.length) return { ok: false, reason: `This published version cannot be exported: ${problems[0]}. Publish again to replace it.` }
  return { ok: true, model, memo: planMemo(model), deck: planDeck(model) }
}

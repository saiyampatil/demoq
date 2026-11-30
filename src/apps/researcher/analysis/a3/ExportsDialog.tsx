import { useMemo, useState } from 'react'
import { Button } from '@/components/Button'
import { Modal } from '@/components/Modal'
import { useToast } from '@/components/Toast'
import { prepareExport } from '@/export/prepare'
import { screenById, studyPath } from '@/routes/screens'
import { exportGate } from '@/state/reportExport'
import type { ReportDoc } from '@/state/report'

/** What the files are made from. Nothing here reaches a participant or a client: it saves a file on this computer. */
export const EXPORTS_NOTE = 'Prototype data. Check respondent consent before sending real studies.'
/** A change to the Researcher's implications never reaches a file, so it is not a change to the files. */
const NOT_IN_FILES = 'Your implications have changed'

function Row({ id, title, detail, reason, action }: { id: string; title: string; detail: string; reason?: string; action: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-3" data-testid={`row-${id}`}>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{title}</p>
        <p className="mt-0.5 text-xs text-graphite" data-testid={`detail-${id}`}>{detail}</p>
        {reason && <p className="mt-1 text-xs text-graphite" data-testid={`reason-${id}`}>{reason}</p>}
      </div>
      <div className="shrink-0">{action}</div>
    </li>
  )
}

/** The Exports dialog in the Report footer: every file the report can become, each from the published version, or from its own screen. */
export function ExportsDialog({ open, onClose, studyId, report, changes }: { open: boolean; onClose: () => void; studyId: string; report: ReportDoc | undefined; changes: string[] }) {
  const toast = useToast()
  const [busy, setBusy] = useState<'memo' | 'deck' | null>(null)
  const gate = exportGate(report, changes.filter((c) => c !== NOT_IN_FILES))
  const version = gate.ok ? gate.version : undefined
  // Worked out only while the dialog is open, from the version, not from the live report.
  const prep = useMemo(() => (open && version ? prepareExport(version) : undefined), [open, version])
  const v = gate.ok ? gate.version.version : undefined
  const memoReason = !gate.ok ? gate.reason : prep && !prep.ok ? prep.reason : prep?.ok && !prep.memo.ok ? prep.memo.reason : undefined

  const save = async (what: 'memo' | 'deck') => {
    if (!prep?.ok) return
    setBusy(what)
    try {
      const [bytes, name, type] =
        what === 'memo'
          ? await import('@/export/memo').then(async (x) => [await x.buildMemoDocx(prep.model), x.memoFileName(prep.model), x.DOCX_TYPE] as const)
          : await import('@/export/deck').then(async (x) => [await x.buildDeckPptx(prep.model, prep.deck), x.deckFileName(prep.model), x.PPTX_TYPE] as const)
      const url = URL.createObjectURL(new Blob([bytes], { type }))
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      URL.revokeObjectURL(url)
      toast(what === 'memo' ? 'Memo downloaded' : 'Deck downloaded')
    } catch {
      toast(what === 'memo' ? 'The memo didn’t work. Try again.' : 'The deck didn’t work. Try again.')
    } finally {
      setBusy(null)
    }
  }

  const deckReason = !gate.ok ? gate.reason : prep && !prep.ok ? prep.reason : undefined
  const from = v ? `From published v${v}` : 'From the published version'
  return (
    <Modal open={open} onClose={onClose} title="Exports" description="Files made from the published version of the report: the same words the client sees." footer={<Button onClick={onClose} data-testid="exports-close">Close</Button>} size="lg">
      <div data-testid="exports-dialog">
        {gate.ok && gate.changed && <p className="rounded-sm border border-pending-line bg-pending-bg px-3 py-2 text-sm text-pending-fg" data-testid="exports-changed">{gate.changed}</p>}
        <ul className="flex flex-col divide-y divide-mist">
          <Row
            id="memo"
            title="Memo (.docx)"
            detail={`${from} · findings memo, about 3 pages`}
            reason={memoReason}
            action={<Button size="sm" variant="primary" disabled={!!memoReason} loading={busy === 'memo'} onClick={() => save('memo')} data-testid="export-memo">Download</Button>}
          />
          <Row
            id="pptx"
            title="PowerPoint (.pptx)"
            detail={prep?.ok ? `${from} · ${prep.deck.slides.length} slides` : from}
            reason={deckReason}
            action={<Button size="sm" variant="primary" disabled={!!deckReason} loading={busy === 'deck'} onClick={() => save('deck')} data-testid="export-pptx">Download</Button>}
          />
          <Row id="excel" title="Excel codebook (.xlsx)" detail="The live codebook, not tied to a published version" action={<Button size="sm" to={studyPath(studyId, screenById.A1)} data-testid="export-excel-link">Open codebook</Button>} />
          <Row id="video" title="Storyboard and Showreel" detail="Default video versions, not tied to a published version" action={<Button size="sm" to={studyPath(studyId, screenById.A3V)} data-testid="export-video-link">Open Theme videos</Button>} />
        </ul>
        <p className="mt-3 text-xs text-graphite" data-testid="exports-note">{EXPORTS_NOTE}</p>
      </div>
    </Modal>
  )
}


// A2, Concepts tab, below the concept table: a stimulus shown on its own, such as the tub design photo (an image). It is read by the concepts' rule (the
// first five seconds after it is shown, before the person speaks, video only, "reads as") but never ranked against the concepts: no choice, so no Did.
// Said is people who said something positive about it; Showed is the warm first reactions. Every figure is "n of N people" with its own base.

import { AIGeneratedTag } from '@/components/AIGenerated'
import { Button } from '@/components/Button'
import { cn } from '@/components/cn'
import { CONCEPTS } from '@/config/concepts'
import type { StimulusRow } from '@/state/concepts'
import { segmentLabelOf } from '@/state/signals'
import { mmss } from '../../review/reviewUi'
import { FaceChip } from '../a2/ui'
import { playHref } from '../SignalBits'
import { InsightStatusChip } from '../themes/Bits'
import { Link } from 'react-router'
import { MatchChip, MeasureCell } from './Bits'

const GRID = 'grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_5.5rem_6.5rem_8.25rem] items-start gap-x-3'
const KIND = { image: 'Image' } as const

const detail = (r: StimulusRow) => `Said ${r.said ? `${r.said.n} of ${r.said.of}` : '–'} · Showed ${r.showed.n} of ${r.showed.of}`

export function StimulusTable({ rows, selected, onSelect, onAccept }: { rows: StimulusRow[]; selected?: string; onSelect: (id: string) => void; onAccept: (r: StimulusRow) => void }) {
  if (!rows.length) return null
  return (
    <section aria-label="Other stimuli" data-testid="stimuli-table" className="mt-5 min-w-0 overflow-x-clip rounded-md border border-mist bg-surface">
      <div className="min-w-[40rem]">
        <div className={cn(GRID, 'border-b border-mist bg-haze py-2 pr-3 pl-3 text-xs font-medium text-graphite')}>
          <span>Other stimuli</span>
          <span className="text-right">Said</span>
          <span className="text-right">Did</span>
          <span className="text-right text-face-fg">Showed (face)</span>
          <span>Match</span>
          <span>Status</span>
        </div>
        {rows.map((r) => {
          const status = r.decision.status
          const on = selected === r.id
          const canAccept = !!r.line && (status === 'Suggested' || status === 'Out of date' || status === 'Left out')
          const line = (status === 'Accepted' || status === 'Edited') ? r.line : r.line
          return (
            <div key={r.id} data-testid="stimulus-row" data-stimulus={r.id} data-selected={on ? 'true' : undefined} className={cn(GRID, 'group relative min-h-[4.5rem] border-b border-mist py-3 pr-3 pl-3 last:border-b-0', on && 'bg-iris-50')}>
              <div className="min-w-0">
                <h3 className="text-[15px] leading-5 font-semibold">
                  <button type="button" onClick={() => onSelect(r.id)} aria-current={on ? 'true' : undefined} data-testid="stimulus-name" className="cursor-pointer rounded-xs text-left underline-offset-2 hover:underline">{r.name}</button>
                  <span className="ml-2 rounded-xs border border-mist-strong px-1.5 py-0.5 align-middle text-[11px] font-normal text-graphite" data-testid="stimulus-kind">{KIND[r.kind]}</span>
                </h3>
                <p className="mt-0.5 text-xs leading-4 text-graphite" data-testid="stimulus-line">{line ?? 'Accept “Likes the tub design” in the codebook to read what people said.'}</p>
              </div>
              <MeasureCell kind="said" m={r.said} lead={false} />
              <span className="text-right text-xs text-muted" data-testid="cell-did" title="A single stimulus has no choice task, so there is no Did.">—</span>
              <MeasureCell kind="showed" m={r.showed} lead={false} grey={r.showed.greyed} />
              <span className="relative z-10 -my-3 flex min-h-11 items-center"><MatchChip match={r.match} detail={detail(r)} /></span>
              <span className="relative z-10 -my-3 flex min-h-11 items-center"><InsightStatusChip status={status} /></span>
              {canAccept && (
                <Button size="sm" variant="secondary" className="absolute right-3 bottom-2.5 z-10 w-[8.25rem] opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100" onClick={() => onAccept(r)} data-testid="stimulus-accept">Accept</Button>
              )}
            </div>
          )
        })}
        <p className="border-t border-mist px-3 py-2 text-xs text-graphite" data-testid="stimuli-note">
          A stimulus shown on its own is not compared with the concepts: no Did and no rank. Said: said something positive about it. Showed: warmest first reaction, people on video. Each is “n of N people” for the people who saw it.
        </p>
      </div>
    </section>
  )
}

export function StimulusPanel({ row, studyId, onAccept }: { row: StimulusRow; studyId: string; onAccept: () => void }) {
  const status = row.decision.status
  const accepted = status === 'Accepted' || status === 'Edited'
  const notRead = row.saw - row.showed.of
  return (
    <aside data-testid="stimulus-panel" className="flex flex-col gap-4 rounded-md border border-mist bg-surface p-4">
      <header className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">{row.name}</h2>
          <span className="rounded-xs border border-mist-strong px-1.5 py-0.5 text-xs text-graphite">{KIND[row.kind]}</span>
          <MatchChip match={row.match} detail={detail(row)} />
          <InsightStatusChip status={status} />
        </div>
        <p className="text-xs text-graphite tabular-nums" data-testid="stimulus-saw">Seen by {row.saw} of {row.saw} people</p>
      </header>
      {row.line && (
        <p className="flex flex-wrap items-center gap-2 text-sm" data-testid="stimulus-panel-line">
          <AIGeneratedTag />
          {row.line}
        </p>
      )}
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <div className="rounded-sm bg-haze px-3 py-2"><dt className="text-xs text-graphite">Said</dt><dd className="font-medium tabular-nums" data-testid="stimulus-said">{row.said ? `${row.said.n} of ${row.said.of} people` : '—'}</dd></div>
        <div className="rounded-sm bg-haze px-3 py-2"><dt className="text-xs text-graphite">Did</dt><dd className="font-medium">—</dd></div>
        <div className="rounded-sm bg-haze px-3 py-2"><dt className="text-xs text-graphite">Showed</dt><dd className="font-medium tabular-nums" data-testid="stimulus-showed">{row.showed.n} of {row.showed.of} people on video</dd></div>
      </dl>
      <p className="text-xs text-graphite tabular-nums" data-testid="stimulus-coverage">Faces read at the reveal for {row.showed.of} of {row.saw} people{notRead ? ` · ${notRead} not read (audio-only or no consent)` : ''}. There is no choice task for a single image, so no Did.</p>
      <section aria-label="First reactions">
        <div className="mb-2 flex items-baseline justify-between"><h3 className="text-sm font-semibold">First reactions, warmest first</h3><span className="text-xs text-graphite">First {CONCEPTS.windowSec} seconds after it is shown</span></div>
        <ol className="flex flex-col divide-y divide-mist" data-testid="stimulus-clips">
          {row.readings.slice(0, CONCEPTS.clips).map((r) => (
            <li key={r.participantId} data-testid="stimulus-clip" data-person={r.participantId} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-graphite">
                <span className="font-medium text-ink tabular-nums">{r.participantId}</span>
                <span>{segmentLabelOf(r.participantId)}</span>
                <span className="tabular-nums">{mmss(r.revealAtSec + r.onsetSec)}</span>
                <Link to={playHref(studyId, r.sessionId, r.revealAtSec)} className="ml-auto font-medium text-iris-700 hover:underline">Open the session</Link>
              </div>
              <p className="text-sm" data-testid="stimulus-cue">Seen: {r.cue.charAt(0).toLowerCase() + r.cue.slice(1)}</p>
              <p><FaceChip label={r.label} confidence={r.confidence} /></p>
              <p className="text-xs text-graphite">{r.onsetSec.toFixed(1)} s after it was shown</p>
            </li>
          ))}
        </ol>
        {row.readings.length > CONCEPTS.clips && <p className="mt-2 text-xs text-graphite">Showing the {CONCEPTS.clips} warmest of {row.readings.length} readings.</p>}
      </section>
      {!accepted && row.line && <Button variant="primary" onClick={onAccept} data-testid="stimulus-panel-accept">Accept this line</Button>}
      {accepted && <p className="text-xs text-graphite" data-testid="stimulus-accepted">Accepted. It goes to the report with the concept lines.</p>}
    </aside>
  )
}

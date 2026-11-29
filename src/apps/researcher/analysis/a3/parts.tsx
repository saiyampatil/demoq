import { useState } from 'react'
import { cn } from '@/components/cn'
import { ClipPlayer } from '@/components/ClipPlayer'
import { PlayIcon } from '@/components/icons'
import { hasVideo } from '@/mock/emotion'
import { segmentWord } from '@/mock/studyAnalysis'
import { mmss } from '@/state/reportLogic'
import type { BlockStatus } from '@/state/report'
import type { Line } from '@/state/reportLines'
import { RespondentQuote } from '../a2/ui'

const PILL: Record<BlockStatus, string> = {
  'To review': 'border-pending-line bg-pending-bg text-pending-fg',
  Approved: 'border-positive-line bg-positive-bg text-positive-fg',
  'Out of date': 'border-negative-line bg-negative-bg text-negative-fg',
  'Left out': 'border-neutral-line bg-neutral-bg text-neutral-fg',
}
export function StatusPill({ status, className }: { status: BlockStatus; className?: string }) {
  return (
    <span data-testid="block-status" data-status={status} className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap', PILL[status], className)}>
      {status}
    </span>
  )
}

const DOT: Record<BlockStatus, string> = { 'To review': 'border-pending-fg bg-transparent', Approved: 'border-positive-fg bg-positive-fg', 'Out of date': 'border-negative-fg bg-negative-fg', 'Left out': 'border-graphite bg-graphite/40' }
export function Dot({ status }: { status: BlockStatus }) {
  return <span role="img" aria-label={status} title={status} data-dot={status} className={cn('inline-block size-2.5 shrink-0 rounded-full border-2', DOT[status])} />
}

/** The quiet note that an item rests on a small group. A firmness statement, not a metric. */
export const DirectionalTag = () => <span className="ml-1 rounded-xs border border-mist px-1 text-xs whitespace-nowrap text-graphite" data-testid="directional">Directional</span>

/** A quiet superscript source marker, 12px, with a 36px hit area. Clicking opens the Sources drawer. */
export function Marker({ n, onClick, label }: { n: number; onClick?: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={`Sources for ${label}`} data-testid="marker" className="relative -top-1 mx-0.5 inline align-baseline text-xs font-medium text-iris-700 after:absolute after:-inset-3 after:content-[''] hover:underline focus-visible:rounded-xs">
      {n}
    </button>
  )
}

/** Sentences as one running paragraph. Each sentence opens its sources; the marker after it does too. */
export function Prose({ lines, selectedId, onOpen, paragraphs }: { lines: Line[]; selectedId?: string; onOpen?: (l: Line) => void; paragraphs?: Line[][] }) {
  const groups = paragraphs ?? [lines]
  let n = 0
  return (
    <div className="flex flex-col gap-4" data-testid="prose">
      {groups.map((g, gi) => (
        <p key={gi} className="text-[17px] leading-[1.6] text-ink" data-testid="paragraph">
          {g.map((l) => {
            n += 1
            return (
              <span key={l.id} data-line={l.id} data-testid="sentence" className={cn('rounded-xs', selectedId === l.id && 'bg-iris-50')}>
                <span onClick={() => onOpen?.(l)} className={cn(onOpen && 'cursor-pointer hover:bg-haze')}>{l.text}</span>
                {l.directional && <DirectionalTag />}
                <Marker n={n} onClick={() => onOpen?.(l)} label={l.text.slice(0, 40)} />{' '}
              </span>
            )
          })}
        </p>
      ))}
    </div>
  )
}

const MARK: Record<BlockStatus, { glyph: string; cls: string }> = {
  'To review': { glyph: '●', cls: 'text-pending-fg text-[9px]' },
  Approved: { glyph: '✓', cls: 'text-positive-fg text-xs' },
  'Out of date': { glyph: '▲', cls: 'text-pending-fg text-[10px]' },
  'Left out': { glyph: '●', cls: 'text-graphite/50 text-[9px]' },
}
/** The small mark in the rail: an amber dot, a quiet check, an amber triangle, a grey dot. */
export function RailMark({ status }: { status: BlockStatus }) {
  return <span role="img" aria-label={status} title={status} data-dot={status} className={cn('inline-flex w-3 shrink-0 justify-center leading-none', MARK[status].cls)}>{MARK[status].glyph}</span>
}

/** One shared bullet list for every block that lists findings. A bullet opens its sources. */
export function Bullets({ lines, selectedId, onOpen, quiet }: { lines: Line[]; selectedId?: string; onOpen?: (l: Line) => void; quiet?: boolean }) {
  return (
    <ul className="flex flex-col" data-testid="bullets">
      {lines.map((l, i) => (
        <li key={l.id} data-testid="bullet" data-line={l.id} className="flex gap-2">
          <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-graphite/60" />
          <button
            type="button"
            onClick={() => onOpen?.(l)}
            disabled={!onOpen}
            className={cn('min-h-9 flex-1 rounded-xs border-l-2 px-2 py-1.5 text-left text-base leading-[1.6]', selectedId === l.id ? 'border-iris-600 bg-iris-50' : 'border-transparent hover:bg-haze', !onOpen && 'cursor-default hover:bg-transparent')}
          >
            {l.lead && <span className="mr-1.5 text-xs font-medium text-graphite">{l.lead}</span>}
            <span className="text-ink">{l.text}</span>
            {l.directional && <DirectionalTag />}
            {!quiet && <sup className="ml-0.5 text-xs text-iris-700" aria-hidden>{i + 1}</sup>}
          </button>
        </li>
      ))}
    </ul>
  )
}

/** A respondent's words with who, which group and when, and Play in the existing player. Respondent words only look like this. */
export function QuoteRow({ participantId, text, atSec, sessionId }: { participantId: string; text?: string; atSec: number; sessionId?: string }) {
  const [play, setPlay] = useState(false)
  if (!text) return null
  return (
    <li className="flex flex-col gap-0.5 border-l-2 border-mist py-1 pl-3" data-testid="quote-row" data-session={sessionId}>
      <RespondentQuote className="text-[15px] leading-snug">{text}</RespondentQuote>
      <div className="flex items-center gap-2 text-xs text-graphite">
        <span className="tabular-nums" data-testid="quote-meta">{participantId} · {segmentWord(participantId)} · {mmss(atSec)}</span>
        <button type="button" onClick={() => setPlay((p) => !p)} aria-expanded={play} className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-xs px-2 font-medium text-iris-700 hover:bg-haze">
          <PlayIcon size={11} /> {play ? 'Close' : 'Play'}
        </button>
      </div>
      {play && <ClipPlayer label={`${participantId} · ${mmss(atSec)}`} startSec={atSec} audioOnly={!hasVideo(participantId)} />}
    </li>
  )
}

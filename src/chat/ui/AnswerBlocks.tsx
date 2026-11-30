// How each kind of answer block looks. Presentation only: every block arrives with its numbers and words already computed by the engine.
// Small components with props, so a redesign can replace them without touching the engine.
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { cn } from '@/components/cn'
import { ClipPlayer } from '@/components/ClipPlayer'
import { PlayIcon } from '@/components/icons'
import { Tooltip } from '@/components/Tooltip'
import { useToast } from '@/components/Toast'
import { hasVideo } from '@/mock/emotion'
import { screenById, studyPath } from '@/routes/screens'
import { RespondentQuote } from '@/apps/researcher/analysis/a2/ui'
import { mmss } from '../engine/text'
import type { Block, CountRow, QuoteItem, ThemeBubble } from '../engine/types'
import { BarChart, ConceptRows } from './charts'
import { ThemeMapCard } from './ThemeMapCard'

export const citation = (q: QuoteItem) => `“${q.text}” (${q.participantId}, ${q.segmentOne}, ${mmss(q.atSec)})`
const link = 'inline-flex min-h-9 items-center rounded-xs px-1 text-sm font-medium text-iris-700 hover:underline focus-visible:outline-2 focus-visible:outline-iris-600'

export function IconButton({ label, onClick, children, testid, show = true }: { label: string; onClick: () => void; children: ReactNode; testid?: string; show?: boolean }) {
  return (
    <Tooltip content={label} align="right">
      <button type="button" onClick={onClick} aria-label={label} data-testid={testid} className={cn('inline-flex size-9 items-center justify-center rounded-xs text-graphite hover:bg-haze hover:text-ink focus-visible:outline-2 focus-visible:outline-iris-600', !show && 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100')}>{children}</button>
    </Tooltip>
  )
}
export const CopyGlyph = () => <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><rect x="5" y="5" width="8" height="8" rx="1.5" /><path d="M3 10.5V4a1 1 0 0 1 1-1h6.5" /></svg>
export const PinGlyph = () => <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true"><path d="M9.5 2.5l4 4-2 .5-2.5 2.5.3 3-1 1-2-2-3 3M6.5 5.5l-2 .5-1 1 6 6" /></svg>

/** One quote, inline: a left rule, the respondent's words in italics, then who, which group and when, with Play, Copy and Pin as icons. */
export function QuoteLine({ q, onPin }: { q: QuoteItem; onPin?: (q: QuoteItem) => void }) {
  const [play, setPlay] = useState(false)
  const toast = useToast()
  return (
    <div className="group flex flex-col gap-0.5 border-l-2 border-mist py-0.5 pl-3" data-testid="chat-quote" data-id={q.id}>
      <RespondentQuote className="text-[15px] leading-snug">{q.text}</RespondentQuote>
      <div className="flex items-center gap-1 text-xs text-graphite">
        <IconButton label={play ? 'Close player' : 'Play'} onClick={() => setPlay((p) => !p)} testid="chat-play" show><PlayIcon size={12} /></IconButton>
        <span className="min-w-0 flex-1" data-testid="chat-quote-meta">{q.participantId} · {q.segmentOne} · {mmss(q.atSec)}{q.uncoded ? ' · not coded yet' : ''}</span>
        <IconButton label="Copy with citation" onClick={() => { void navigator.clipboard?.writeText(citation(q)); toast('Copied with its citation') }} testid="chat-copy" show={false}><CopyGlyph /></IconButton>
        {onPin && <IconButton label="Pin" onClick={() => onPin(q)} testid="chat-pin" show={false}><PinGlyph /></IconButton>}
      </div>
      {q.note && <p className="pl-1 text-xs text-graphite" data-testid="chat-quote-note">{q.note}</p>}
      {play && <ClipPlayer label={`${q.participantId} · ${mmss(q.atSec)}`} startSec={q.atSec} audioOnly={!hasVideo(q.participantId)} />}
    </div>
  )
}

function Quotes({ b, onPin }: { b: Extract<Block, { type: 'quotes' }>; onPin: (title: string, block: Block) => void }) {
  const [all, setAll] = useState(false)
  const items = all ? b.all : b.items
  return (
    <div className="flex flex-col gap-3" data-testid="chat-quotes">
      {items.map((q) => <QuoteLine key={q.id} q={q} onPin={(x) => onPin(citation(x), { type: 'quotes', items: [x], more: 0, all: [x], codes: [] })} />)}
      {b.more > 0 && <button type="button" className={cn(link, 'self-start')} onClick={() => setAll((a) => !a)} data-testid="more-quotes">{all ? 'Fewer quotes' : `More quotes (${b.more})`}</button>}
    </div>
  )
}

function WhoList({ row, onBack }: { row: CountRow & { quotes?: QuoteItem[] }; onBack: () => void }) {
  return (
    <div className="flex flex-col gap-2" data-testid="chat-who">
      <button type="button" className={cn(link, 'self-start')} onClick={onBack}>‹ Back to the answer</button>
      <p className="text-sm font-medium text-ink">{row.label} · {row.n} of {row.of} people</p>
      <ul className="flex flex-col">{row.who.map((w) => <li key={w.id} className="flex gap-2 py-1 text-sm"><span className="font-medium">{w.id}</span><span className="text-graphite">{w.segment}</span></li>)}</ul>
      {(row.quotes?.length ?? 0) > 0 && <div className="flex flex-col gap-3">{row.quotes!.map((q) => <QuoteLine key={q.id} q={q} />)}</div>}
    </div>
  )
}

function Counts({ rows }: { rows: CountRow[] }) {
  const [who, setWho] = useState<CountRow | null>(null)
  if (who) return <WhoList row={who} onBack={() => setWho(null)} />
  return (
    <ul className="flex flex-col" data-testid="chat-counts">
      {rows.map((r) => (
        <li key={r.label} className="flex flex-wrap items-baseline gap-x-2 py-1 text-sm text-ink">
          <span>{r.label} ·</span><strong className="font-semibold" data-testid="chat-count">{r.n} of {r.of} people</strong>
          {r.who.length > 0 && <button type="button" className={cn(link, 'min-h-9')} onClick={() => setWho(r)} data-testid="show-who">Show who</button>}
        </li>
      ))}
    </ul>
  )
}

/** One quiet line: "Show who: Parents · Adults without children". Each group opens its list. */
function WhoLine({ rows }: { rows: CountRow[] }) {
  const [who, setWho] = useState<CountRow | null>(null)
  if (who) return <WhoList row={who} onBack={() => setWho(null)} />
  return (
    <p className="flex flex-wrap items-center gap-x-1 text-sm text-graphite" data-testid="chat-wholine">
      <span>Show who:</span>
      {rows.map((r, i) => <span key={r.label} className="inline-flex items-center gap-1">{i > 0 && <span aria-hidden>·</span>}<button type="button" className={cn(link, 'min-h-9')} onClick={() => setWho(r)} data-testid="show-who">{r.label}</button></span>)}
    </p>
  )
}

export function AnswerBlock({ b, studyId, expanded, onSend, onPin }: { b: Block; studyId: string; expanded: boolean; onSend: (q: string) => void; onPin: (title: string, block: Block) => void }) {
  const [group, setGroup] = useState<(CountRow & { quotes?: QuoteItem[] }) | null>(null)
  switch (b.type) {
    case 'lead': return <p className="text-[15px] leading-relaxed text-ink" data-testid="chat-lead">{b.text}</p>
    case 'refusal': return <p className="text-[15px] leading-relaxed text-ink" data-testid="chat-refusal">{b.text}</p>
    case 'quotes': return <Quotes b={b} onPin={onPin} />
    case 'counts': return <Counts rows={b.rows} />
    case 'who': return <div className="flex flex-col gap-2" data-testid="chat-who-all">{b.rows.map((r) => <WhoList key={r.label} row={r} onBack={() => undefined} />)}</div>
    case 'whoLine': return <WhoLine rows={b.rows} />
    case 'test': return (
      <p className="flex items-center gap-2 text-xs text-graphite" data-testid="chat-test">
        <Tooltip content={b.line} align="left"><button type="button" aria-label={b.line} data-testid="chat-test-info" className="inline-flex size-9 items-center justify-center rounded-full hover:bg-haze focus-visible:outline-2 focus-visible:outline-iris-600">ⓘ</button></Tooltip>
        {b.directional && <span className="rounded-xs border border-mist px-1" data-testid="chat-directional">Directional</span>}
      </p>
    )
    case 'reasonTag': return <p className="flex flex-wrap items-center gap-x-2 text-xs text-graphite" data-testid="chat-reasontag">Grouped by me from the quotes · not in your codebook yet<Link to={studyPath(studyId, screenById.A1)} className="inline-flex min-h-9 items-center font-medium text-iris-700 hover:underline" data-testid="add-as-codes">Add as codes</Link></p>
    case 'chart': return group ? <WhoList row={group} onBack={() => setGroup(null)} /> : <BarChart title={b.title} bars={b.bars} onOpen={setGroup} />
    case 'concepts': return <ConceptRows rows={b.rows} />
    case 'themeMap': return <ThemeMapCard map={b.map} studyId={studyId} expanded={expanded} onPin={(t: ThemeBubble) => onPin(t.name, { type: 'lead', text: `${t.name}: ${t.sentence}` })} />
    case 'clarify': return <div className="flex flex-col gap-2" data-testid="chat-clarify"><p className="text-[15px] text-ink">{b.text}</p><div className="flex flex-wrap gap-1.5">{b.chips.map((c) => <button key={c} type="button" onClick={() => onSend(c)} className="min-h-9 rounded-full border border-mist px-3 text-sm text-ink hover:bg-haze">{c}</button>)}</div></div>
    case 'notCodedYet': return <p className="text-xs text-graphite" data-testid="chat-uncoded">{b.text}</p>
    case 'noResult':
      return (
        <div className="flex flex-col gap-2" data-testid="chat-noresult">
          <p className="text-[15px] text-ink">{b.text}</p>
          {b.nearby.length > 0 && <div className="flex flex-wrap items-center gap-1.5"><span className="text-xs text-graphite">Nearby topics:</span>{b.nearby.map((n) => <button key={n} type="button" onClick={() => onSend(`What did people say about ${n.charAt(0).toLowerCase()}${n.slice(1)}?`)} className="min-h-9 rounded-full border border-mist px-3 text-xs text-ink hover:bg-haze">{n}</button>)}</div>}
        </div>
      )
    default: return null
  }
}

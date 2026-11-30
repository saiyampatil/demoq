// How each kind of answer block looks. Presentation only: every block arrives with its numbers and words already computed by the engine.
// Small components with props, so a redesign can replace them without touching the engine.
import { useState } from 'react'
import { cn } from '@/components/cn'
import { ClipPlayer } from '@/components/ClipPlayer'
import { PlayIcon } from '@/components/icons'
import { useToast } from '@/components/Toast'
import { hasVideo } from '@/mock/emotion'
import { RespondentQuote } from '@/apps/researcher/analysis/a2/ui'
import { mmss } from '../engine/text'
import type { Block, CountRow, QuoteItem } from '../engine/types'

const btn = 'inline-flex min-h-9 items-center gap-1 rounded-xs px-2 text-sm font-medium text-iris-700 hover:bg-haze focus-visible:outline-2 focus-visible:outline-iris-600'

export const citation = (q: QuoteItem) => `“${q.text}” (${q.participantId}, ${q.segmentLabel}, ${mmss(q.atSec)})`

function QuoteCard({ q, onPin }: { q: QuoteItem; onPin?: (q: QuoteItem) => void }) {
  const [play, setPlay] = useState(false)
  const toast = useToast()
  return (
    <li className="flex flex-col gap-1 rounded-sm border border-mist bg-surface p-3" data-testid="chat-quote" data-id={q.id}>
      <RespondentQuote className="text-[15px] leading-snug">{q.text}</RespondentQuote>
      <p className="text-xs text-graphite tabular-nums" data-testid="chat-quote-meta">{q.participantId} · {q.segmentLabel} · {mmss(q.atSec)}{q.uncoded ? ' · not coded yet' : ''}{q.note ? ` · ${q.note}` : ''}</p>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" className={btn} onClick={() => setPlay((p) => !p)} aria-expanded={play}><PlayIcon size={11} /> {play ? 'Close' : 'Play'}</button>
        <button type="button" className={btn} onClick={() => { void navigator.clipboard?.writeText(citation(q)); toast('Copied with its citation') }}>Copy with citation</button>
        {onPin && <button type="button" className={btn} onClick={() => onPin(q)} data-testid="chat-pin">Pin</button>}
      </div>
      {play && <ClipPlayer label={`${q.participantId} · ${mmss(q.atSec)}`} startSec={q.atSec} audioOnly={!hasVideo(q.participantId)} />}
    </li>
  )
}

function Quotes({ b, onPin }: { b: Extract<Block, { type: 'quotes' }>; onPin: (title: string, block: Block) => void }) {
  const [all, setAll] = useState(false)
  const items = all ? b.all : b.items
  return (
    <div className="flex flex-col gap-2" data-testid="chat-quotes">
      <ul className="flex flex-col gap-2">{items.map((q) => <QuoteCard key={q.id} q={q} onPin={(x) => onPin(citation(x), { type: 'quotes', items: [x], total: 1, all: [x], codes: [] })} />)}</ul>
      {b.total > b.items.length && <button type="button" className={cn(btn, 'self-start')} onClick={() => setAll((a) => !a)} data-testid="show-all">{all ? 'Show fewer' : `Show all ${b.total}`}</button>}
      {b.codes.length > 0 && <p className="text-xs text-graphite">Matched codes: {b.codes.map((c) => c.name).join(', ')}</p>}
    </div>
  )
}

function WhoList({ row, onBack }: { row: CountRow; onBack: () => void }) {
  return (
    <div className="flex flex-col gap-1" data-testid="chat-who">
      <button type="button" className={cn(btn, 'self-start')} onClick={onBack}>‹ Back to the answer</button>
      <p className="text-sm font-medium text-ink">{row.label}: {row.n} of {row.of} people</p>
      <ul className="divide-y divide-mist rounded-sm border border-mist">{row.who.map((w) => <li key={w.id} className="flex gap-2 px-3 py-2 text-sm"><span className="font-medium tabular-nums">{w.id}</span><span className="text-graphite">{w.segment}</span></li>)}</ul>
    </div>
  )
}

function Counts({ b, onPin }: { b: Extract<Block, { type: 'counts' }>; onPin: (title: string, block: Block) => void }) {
  const [who, setWho] = useState<CountRow | null>(null)
  if (who) return <WhoList row={who} onBack={() => setWho(null)} />
  return (
    <div className="flex flex-col gap-1" data-testid="chat-counts">
      <ul className="divide-y divide-mist rounded-sm border border-mist">
        {b.rows.map((r) => (
          <li key={r.label} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
            <span className="min-w-0 flex-1 text-ink">{r.label}</span>
            <span className="font-medium tabular-nums text-ink" data-testid="chat-count">{r.n} of {r.of} people</span>
            {r.who.length > 0 && <button type="button" className={btn} onClick={() => setWho(r)} data-testid="show-who">Show who</button>}
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2">
        {b.directional && <span className="rounded-xs border border-mist px-1 text-xs text-graphite" data-testid="chat-directional">Directional</span>}
        <button type="button" className={btn} onClick={() => onPin(b.title ?? 'Counts', b)}>Pin</button>
      </div>
    </div>
  )
}

function Chart({ b, onPin }: { b: Extract<Block, { type: 'chart' }>; onPin: (title: string, block: Block) => void }) {
  const [who, setWho] = useState<CountRow | null>(null)
  if (who) return <WhoList row={who} onBack={() => setWho(null)} />
  return (
    <div className="flex flex-col gap-2 rounded-sm border border-mist p-3" data-testid="chat-chart">
      <p className="text-sm font-medium text-ink">{b.title}</p>
      {b.bars.map((r) => (
        <button key={r.label} type="button" onClick={() => setWho(r)} className="flex flex-col gap-1 rounded-xs text-left hover:bg-haze focus-visible:outline-2 focus-visible:outline-iris-600" aria-label={`${r.label}: ${r.n} of ${r.of} people. Show who.`}>
          <span className="flex justify-between text-sm"><span className="text-ink">{r.label}</span><span className="tabular-nums text-graphite" data-testid="chart-label">{r.n} of {r.of} people</span></span>
          <span className="block h-3 rounded-xs bg-haze"><span className="block h-3 rounded-xs bg-iris-600" style={{ width: `${r.of ? (r.n / r.of) * 100 : 0}%` }} data-testid="chart-bar" /></span>
        </button>
      ))}
      <button type="button" className={cn(btn, 'self-start')} onClick={() => onPin(b.title, b)}>Pin</button>
    </div>
  )
}

export function AnswerBlock({ b, onSend, onPin }: { b: Block; onSend: (q: string) => void; onPin: (title: string, block: Block) => void }) {
  switch (b.type) {
    case 'text': return <p className="text-[15px] leading-relaxed text-ink">{b.text}</p>
    case 'quotes': return <Quotes b={b} onPin={onPin} />
    case 'counts': return <Counts b={b} onPin={onPin} />
    case 'test': return <div className="rounded-sm bg-haze px-3 py-2 text-sm text-ink" data-testid="chat-test">{b.lines.map((l, i) => <p key={l} className={i === 0 ? 'font-medium' : 'text-graphite'}>{l}</p>)}</div>
    case 'chart': return <Chart b={b} onPin={onPin} />
    case 'scope': return <p className="text-xs text-graphite" data-testid="chat-scope">{b.text}</p>
    case 'howAnswered': return <details className="text-xs text-graphite"><summary className="min-h-9 cursor-pointer py-2">How I answered</summary><ul className="list-disc pl-4">{b.lines.map((l) => <li key={l}>{l}</li>)}</ul></details>
    case 'notCodedYet': return <p className="rounded-sm border border-dashed border-mist-strong px-3 py-2 text-sm text-graphite" data-testid="chat-uncoded">{b.text}</p>
    case 'refusal': return <p className="rounded-sm border border-pending-line bg-pending-bg px-3 py-2 text-sm text-pending-fg" data-testid="chat-refusal">{b.text}</p>
    case 'noResult':
      return (
        <div className="flex flex-col gap-2" data-testid="chat-noresult">
          <p className="rounded-sm border border-dashed border-mist-strong px-3 py-2 text-sm text-graphite">{b.text}</p>
          {b.nearby.length > 0 && <div className="flex flex-wrap items-center gap-1.5"><span className="text-xs text-graphite">Nearby topics:</span>{b.nearby.map((n) => <button key={n} type="button" onClick={() => onSend(`Why do people say ${n.charAt(0).toLowerCase()}${n.slice(1)}?`)} className="min-h-9 rounded-full border border-mist px-3 text-xs text-ink hover:bg-haze">{n}</button>)}</div>}
        </div>
      )
    case 'followUps': return <div className="flex flex-wrap gap-1.5" data-testid="chat-followups">{b.items.map((i) => <button key={i} type="button" onClick={() => onSend(i)} className="min-h-9 rounded-full border border-mist px-3 text-sm text-ink hover:bg-haze focus-visible:outline-2 focus-visible:outline-iris-600">{i}</button>)}</div>
  }
}

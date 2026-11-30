// The bar chart and the Said, did and showed rows. Bars are scaled to each group's own base and labelled "n of N people", never a percentage.
import { useEffect, useState } from 'react'
import { cn } from '@/components/cn'
import { ConceptLetter } from '@/apps/researcher/analysis/a2/ui'
import type { ConceptVis, CountRow, QuoteItem } from '../engine/types'

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** True a moment after mount, so a bar can grow into place. Immediately true under reduced motion. */
function useGrown() {
  const [on, setOn] = useState(reducedMotion())
  useEffect(() => { if (!on) { const t = setTimeout(() => setOn(true), 30); return () => clearTimeout(t) } }, [on])
  return on
}

export function Bar({ n, of, index = 0, tone = 'bg-iris-300' }: { n: number; of: number; index?: number; tone?: string }) {
  const grown = useGrown()
  return (
    <span className="block h-2 rounded-full bg-haze" aria-hidden="true">
      <span data-testid="chart-bar" className={cn('block h-2 rounded-full motion-safe:transition-[width] motion-safe:duration-300', tone)} style={{ width: grown && of ? `${(n / of) * 100}%` : '0%', transitionDelay: `${index * 30}ms` }} />
    </span>
  )
}

export function BarChart({ title, bars, onOpen }: { title: string; bars: (CountRow & { quotes?: QuoteItem[] })[]; onOpen: (row: CountRow & { quotes?: QuoteItem[] }) => void }) {
  return (
    <div className="flex flex-col gap-3" data-testid="chat-chart">
      <p className="text-sm font-medium text-ink">{title}</p>
      {bars.map((r, i) => (
        <button key={r.label} type="button" onClick={() => onOpen(r)} className="group flex flex-col gap-1.5 rounded-xs py-1 text-left focus-visible:outline-2 focus-visible:outline-iris-600" aria-label={`${r.label}: ${r.n} of ${r.of} people. View ${r.quotes?.length ?? 0} quotes.`}>
          <span className="flex items-baseline justify-between gap-2 text-sm"><span className="text-ink">{r.label}</span><span className="tabular-nums text-ink" data-testid="chart-label">{r.n} of {r.of} people</span></span>
          <Bar n={r.n} of={r.of} index={i} />
          {(r.quotes?.length ?? 0) > 0 && <span className="text-[13px] text-iris-700 underline opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" data-testid="view-quotes">View {r.quotes!.length} quotes</span>}
        </button>
      ))}
    </div>
  )
}

export function ConceptRows({ rows }: { rows: ConceptVis[] }) {
  return (
    <div className="flex flex-col gap-4" data-testid="chat-concepts">
      {rows.map((c) => (
        <div key={c.id} className="flex flex-col gap-1.5">
          <p className="flex items-center gap-2 text-sm font-medium text-ink"><ConceptLetter letter={c.letter} />{c.name}<span className="ml-1 text-xs font-normal text-graphite" data-testid="concept-match">{c.match}</span></p>
          {c.measures.map((m, i) => (
            <div key={m.key} className="grid grid-cols-[56px_1fr] items-center gap-x-2 gap-y-0.5 pl-8">
              <span className="text-xs text-graphite">{m.label}</span>
              <span className="flex flex-col gap-1"><Bar n={m.n} of={m.of} index={i} tone={m.key === 'showed' ? 'bg-face-accent' : 'bg-iris-300'} /></span>
              <span />
              <span className="text-xs tabular-nums text-graphite" data-testid="concept-count">{m.n} of {m.of} people{m.basis ? ` ${m.basis.replace(/^of \d+ /, '')}` : ''}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

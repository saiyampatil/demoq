// The theme map as an answer: bubbles sized by people, coloured by A2's verdict with an icon so colour is never the only signal.
import { useState } from 'react'
import { Link } from 'react-router'
import { cn } from '@/components/cn'
import { VERDICT_COLOUR, VERDICT_LABEL, type VerdictKey } from '@/config/delivery'
import { screenById, studyPath } from '@/routes/screens'
import type { ThemeBubble, ThemeMapData } from '../engine/types'
import { QuoteLine } from './AnswerBlocks'

const keyOf = (label: string): VerdictKey => ((Object.keys(VERDICT_LABEL) as VerdictKey[]).find((k) => VERDICT_LABEL[k] === label) ?? 'No claim')
const ICON: Partial<Record<VerdictKey, string>> = { Consistent: '✓', Mixed: '≈', Conflicting: '✕' }

export function ThemeMapCard({ map, studyId, expanded, onPin }: { map: ThemeMapData; studyId: string; expanded: boolean; onPin: (b: ThemeBubble) => void }) {
  const [seg, setSeg] = useState<string>('all')
  const [view, setView] = useState<'map' | 'list'>('map')
  const [hl, setHl] = useState<VerdictKey | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const bubbles = map.bubbles.map((b) => ({ ...b, k: b.people[seg] ?? b.people.all })).sort((a, b) => b.k.n - a.k.n || a.id.localeCompare(b.id))
  const max = Math.max(1, ...bubbles.map((b) => b.k.n))
  const size = (n: number) => Math.max(20, Math.round((expanded ? 150 : 104) * Math.sqrt(n / max)))
  const verdicts = [...new Set(map.bubbles.map((b) => keyOf(b.verdict)))]
  const base = seg === 'all' ? map.bubbles[0]?.people.all.of : map.segments.find((g) => g.key === seg)?.n
  const detail = bubbles.find((b) => b.id === open)
  const pill = (active: boolean) => cn('min-h-9 rounded-full border px-3 text-sm', active ? 'border-ink bg-ink text-white' : 'border-mist text-ink hover:bg-haze')
  return (
    <div className="flex flex-col gap-3" data-testid="chat-thememap">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Group">
        {[{ key: 'all', label: 'Everyone' }, ...map.segments].map((g) => <button key={g.key} type="button" aria-pressed={seg === g.key} onClick={() => setSeg(g.key)} className={pill(seg === g.key)} data-testid={`seg-${g.key}`}>{g.label}</button>)}
        {(base ?? 99) < 10 && <span className="rounded-xs border border-mist px-1 text-xs text-graphite" data-testid="map-directional">Directional</span>}
        <span className="ml-auto inline-flex rounded-full border border-mist p-0.5" role="group" aria-label="View">
          {(['map', 'list'] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn('min-h-8 rounded-full px-3 text-sm', view === v ? 'bg-ink text-white' : 'text-graphite')}>{v === 'map' ? 'Map' : 'List'}</button>)}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Legend">
        {verdicts.map((k) => <button key={k} type="button" aria-pressed={hl === k} onClick={() => setHl(hl === k ? null : k)} className="inline-flex min-h-9 items-center gap-1 rounded-full border px-2.5 text-xs" style={{ background: VERDICT_COLOUR[k].bg, color: VERDICT_COLOUR[k].fg, borderColor: VERDICT_COLOUR[k].line, outline: hl === k ? `2px solid ${VERDICT_COLOUR[k].accent}` : undefined }}>{ICON[k] ?? ''} {VERDICT_LABEL[k]}</button>)}
      </div>
      <div className={cn('flex gap-4', expanded ? 'flex-row items-start' : 'flex-col')}>
        {view === 'map' ? (
          <div className="flex flex-wrap items-end gap-x-4 gap-y-3" data-testid="map-bubbles">
            {bubbles.map((b) => { const k = keyOf(b.verdict); const dim = hl && hl !== k; return (
              <button key={b.id} type="button" onClick={() => setOpen(open === b.id ? null : b.id)} aria-pressed={open === b.id} title={b.name} data-testid="map-bubble" data-theme={b.id} data-n={b.k.n} className={cn('flex w-28 flex-col items-center gap-1 rounded-sm p-1 text-center focus-visible:outline-2 focus-visible:outline-iris-600', dim && 'opacity-35')}>
                <span className="flex items-center justify-center rounded-full border text-lg font-semibold" style={{ width: size(b.k.n), height: size(b.k.n), background: VERDICT_COLOUR[k].fill, color: VERDICT_COLOUR[k].fg, borderColor: VERDICT_COLOUR[k].accent }} aria-hidden="true">{size(b.k.n) >= 36 ? ICON[k] : ''}</span>
                <span className="line-clamp-2 text-xs leading-snug text-ink">{b.name}</span>
                <span className="text-xs tabular-nums text-graphite">{b.k.n} of {b.k.of} people</span>
                <span className="sr-only">{VERDICT_LABEL[k]}</span>
              </button>
            ) })}
          </div>
        ) : (
          <ul className="divide-y divide-mist rounded-sm border border-mist" data-testid="map-list">
            {bubbles.map((b) => <li key={b.id}><button type="button" onClick={() => setOpen(open === b.id ? null : b.id)} className="flex min-h-9 w-full items-center gap-2 px-3 py-2 text-left text-sm"><span aria-hidden>{ICON[keyOf(b.verdict)]}</span><span className="flex-1 text-ink">{b.name}</span><span className="tabular-nums text-graphite">{b.k.n} of {b.k.of} people</span></button></li>)}
          </ul>
        )}
        {detail && (
          <div className={cn('flex flex-col gap-2 rounded-sm border-l-2 border-mist pl-3', expanded && 'min-w-0 flex-1')} data-testid="map-detail">
            <p className="text-sm font-medium text-ink">{detail.name}</p>
            <p className="text-[15px] leading-relaxed text-ink" data-testid="map-sentence">{detail.sentence}</p>
            {detail.quotes.map((q) => <QuoteLine key={q.id} q={q} />)}
            <button type="button" onClick={() => onPin(detail)} className="min-h-9 self-start rounded-xs px-1 text-sm font-medium text-iris-700 hover:underline">Pin</button>
          </div>
        )}
      </div>
      <p className="text-xs text-graphite" data-testid="map-foot">Not in a theme · {map.unthemedCodes} {map.unthemedCodes === 1 ? 'code' : 'codes'}{map.leftOff ? ` · ${map.leftOff} ${map.leftOff === 1 ? 'theme' : 'themes'} with fewer than 3 people left off` : ''}</p>
      <Link to={studyPath(studyId, screenById.A3M)} className="min-h-9 self-start text-sm font-medium text-iris-700 hover:underline" data-testid="open-theme-map">Open full theme map</Link>
    </div>
  )
}

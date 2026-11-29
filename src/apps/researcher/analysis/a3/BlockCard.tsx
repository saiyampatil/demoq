import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/Button'
import { cn } from '@/components/cn'
import { Modal } from '@/components/Modal'
import { Tooltip } from '@/components/Tooltip'
import { screenById, studyPath } from '@/routes/screens'
import { changedLines, checkEdit, type Block } from '@/state/reportBlocks'
import type { Line, PartKey } from '@/state/reportLines'
import { checkLine, PART_LABEL } from '@/state/reportSummary'
import { usePopover } from '../themes/Bits'
import { Bullets, Prose, QuoteRow, StatusPill } from './parts'
import { excerpt } from '@/state/codebook'

export type BlockActs = {
  approve: (b: Block) => void
  leaveOut: (b: Block, reason?: string) => void
  reopen: (b: Block) => void
  regenerate: (b: Block) => void
  edit: (blockId: string, lineId: string, text: string | undefined) => void
  draft: (a: 'ai' | 'mine') => void
  mine: (p: PartKey, t: string) => void
  implications: (t: string) => void
  note: (blockId: string, t: string) => void
}

/** Open and close without a jump: the row height animates, and not at all under reduced motion. */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className="grid transition-[grid-template-rows] duration-[180ms] ease-out motion-reduce:transition-none" style={{ gridTemplateRows: open ? '1fr' : '0fr' }} aria-hidden={!open}>
      <div className="min-h-0 overflow-hidden" {...(!open ? { inert: true } : {})}>{children}</div>
    </div>
  )
}

const A2_TAB: Record<string, string> = { concepts: 'concepts', sounded: 'themes', tensions: 'tensions' }

/** Inline editing of one generated sentence: the words change, the numbers are locked chips. */
function LineEditor({ b, l, onSave, onCancel, onReset }: { b: Block; l: Line; onSave: (t: string) => void; onCancel: () => void; onReset: () => void }) {
  const [text, setText] = useState(l.text)
  const problems = checkEdit(l, text)
  return (
    <div className="flex flex-col gap-2 rounded-sm border border-mist-strong bg-paper p-3" data-testid="line-editor" data-line={l.id}>
      <label className="sr-only" htmlFor={`ed-${l.id}`}>Wording</label>
      <textarea id={`ed-${l.id}`} value={text} onChange={(e) => setText(e.target.value)} rows={2} className="rounded-sm border border-mist-strong bg-surface p-2 text-sm" data-testid="edit-text" />
      <p className="flex flex-wrap items-center gap-1.5 text-xs text-graphite">
        Locked numbers:
        {l.parts.filter((p) => p.t === 'fig').map((p, i) => (
          <span key={i} className="rounded-xs border border-mist bg-surface px-1.5 tabular-nums text-ink" data-testid="locked-chip">{p.v}</span>
        ))}
      </p>
      {problems.length > 0 && <ul className="text-xs text-negative-fg" role="alert" data-testid="edit-problems">{problems.map((x) => <li key={x}>{x}</li>)}</ul>}
      <div className="flex flex-wrap justify-end gap-2">
        {l.edited && <Button size="sm" variant="ghost" onClick={onReset}>Back to generated</Button>}
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button size="sm" variant="primary" disabled={problems.length > 0} onClick={() => onSave(text.trim())} data-testid="edit-save">Save wording</Button>
      </div>
      <span className="sr-only">{b.title}</span>
    </div>
  )
}

function EditableLines({ b, selectedLine, onOpenLine, acts, editing, cite }: { b: Block; selectedLine?: string; onOpenLine?: (l: Line) => void; acts: BlockActs; editing: boolean; cite?: Cite }) {
  const [editId, setEditId] = useState<string | null>(null)
  if (!editing) return <Bullets lines={b.lines} selectedId={selectedLine} onOpen={onOpenLine} showNumbers={cite?.showNumbers} onSources={cite?.onSources} />
  return (
    <ul className="flex flex-col gap-2">
      {b.lines.map((l) => (
        <li key={l.id}>
          {editId === l.id ? (
            <LineEditor b={b} l={l} onCancel={() => setEditId(null)} onSave={(t) => { acts.edit(b.id, l.id, t === l.text ? undefined : t); setEditId(null) }} onReset={() => { acts.edit(b.id, l.id, undefined); setEditId(null) }} />
          ) : (
            <button type="button" onClick={() => setEditId(l.id)} className="min-h-9 w-full rounded-xs border border-dashed border-mist-strong px-3 py-2 text-left text-sm hover:bg-haze" data-testid="edit-line">
              {l.text}
              {l.edited && <span className="ml-2 text-xs text-graphite">(your wording)</span>}
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

type Cite = { showNumbers?: boolean; onSources?: (l: Line) => void }

function ExecBody({ b, selectedLine, onOpenLine, acts, editing, preview, implications, studyId, cite }: { b: Block; selectedLine?: string; onOpenLine?: (l: Line) => void; acts: BlockActs; editing: boolean; preview?: boolean; implications: string; studyId: string; cite: Cite }) {
  const mine = b.draft === 'mine'
  const parts: PartKey[] = ['study', 'who', 'found', 'firm']
  return (
    <div className="flex flex-col gap-4" data-testid="exec-body">
      {b.missing && b.missing.some((m) => m !== 'decision') && !preview && (
        <p className="rounded-sm border border-pending-line bg-pending-bg px-3 py-2 text-sm text-pending-fg" data-testid="exec-missing">
          Add this in the brief: {b.missing.filter((m) => m !== 'decision').map((m) => (m === 'client' ? 'the client' : 'the research objective')).join(' and ')}.{' '}
          <Link className="font-medium underline" to={studyPath(studyId, screenById.R4)}>Open brief</Link>
        </p>
      )}
      {b.empty && !preview && <p className="rounded-sm border border-dashed border-mist-strong px-3 py-2 text-sm text-graphite" data-testid="exec-empty">Nothing is approved in Emotion & behaviour yet. Approve insights there to fill this report.</p>}
      {!mine && b.prose && !editing ? (
        <div className="flex flex-col gap-4" data-testid="exec-sections">
          {([['headline', null], ['study', 'The study'], ['found', 'What we found'], ['firm', 'How firm this is']] as [PartKey, string | null][]).map(([k, label]) => {
            const ls = b.lines.filter((l) => l.part === k || (k === 'study' && l.part === 'who'))
            if (!ls.length) return null
            return (
              <section key={k} className="flex flex-col gap-1" data-part={k}>
                {label && <h3 className="text-[13px] font-medium text-graphite">{label}</h3>}
                <Prose lines={ls} selectedId={selectedLine} onOpen={onOpenLine} showNumbers={cite.showNumbers} onSources={preview ? undefined : cite.onSources} className={k === 'headline' ? 'text-[20px] leading-snug font-semibold' : undefined} />
              </section>
            )
          })}
        </div>
      ) : mine ? (
        <div className="flex flex-col gap-1">
          {(() => {
            const text = b.lines.map((l) => l.text).join(' ')
            // The Researcher's own summary is one piece of writing. Each sentence is checked on its own against the same rules.
            const problems = text.split(/(?<=[.!?])\s+/).filter(Boolean).flatMap((t) => checkLine({ text: t, tag: 'Analysis', source: { type: 'mine' } }, { maxWords: 40 }).slice(0, 1))
            return (
              <>
                <label htmlFor="mine-summary" className="text-[13px] font-medium text-graphite">Executive summary</label>
                {preview ? <p className="text-[17px] leading-[1.6] text-ink">{text}</p> : <MineField id="mine-summary" value={text} onSave={(t) => acts.mine('study', t)} />}
                {problems.length > 0 && !preview && <p className="text-xs text-negative-fg" role="alert">{problems[0]}</p>}
              </>
            )
          })()}
        </div>
      ) : (
        parts.map((k) => {
          const ls = b.lines.filter((l) => l.part === k)
          if (!ls.length) return null
          return (
            <div key={k} className="flex flex-col gap-1" data-part={k}>
              <p className="text-xs font-medium text-graphite">{PART_LABEL[k]}</p>
              <EditableLines b={{ ...b, lines: ls }} selectedLine={selectedLine} onOpenLine={onOpenLine} acts={acts} editing={editing} cite={cite} />
            </div>
          )
        })
      )}
      {!mine && (!preview || implications.trim()) && (
        <div className="rounded-sm border border-pending-line bg-pending-bg p-3" data-testid="implications">
          <label htmlFor="impl" className="text-xs font-semibold tracking-wide text-pending-fg uppercase">Researcher’s implications · written by you, not AI</label>
          {preview ? <p className="mt-1 text-sm text-ink">{implications}</p> : <ImplField value={implications} onSave={acts.implications} />}
        </div>
      )}
    </div>
  )
}

function MineField({ id, value, onSave }: { id: string; value: string; onSave: (t: string) => void }) {
  const [v, setV] = useState(value)
  return <textarea id={id} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} rows={12} placeholder="Write your executive summary here." className="rounded-sm border border-mist-strong bg-surface p-2 text-sm" />
}
function ImplField({ value, onSave }: { value: string; onSave: (t: string) => void }) {
  const [v, setV] = useState(value)
  return <textarea id="impl" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} rows={2} placeholder="Add your implications. Written by you, not AI." className="mt-1 w-full rounded-sm border border-pending-line bg-surface p-2 text-sm" data-testid="implications-field" />
}

function Note({ b, acts }: { b: Block; acts: BlockActs }) {
  const [open, setOpen] = useState(!!b.note)
  const [v, setV] = useState(b.note ?? '')
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="min-h-9 self-start rounded-xs text-xs text-graphite hover:underline" data-testid="add-note">Add a note</button>
  return (
    <div className="flex flex-col gap-1 rounded-sm border border-dashed border-mist-strong bg-paper p-2">
      <label htmlFor={`note-${b.id}`} className="text-xs font-medium text-graphite">Your note (never goes to the client)</label>
      <textarea id={`note-${b.id}`} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== (b.note ?? '') && acts.note(b.id, v)} rows={2} className="rounded-sm border border-mist bg-surface p-2 text-sm" data-testid="note-field" />
    </div>
  )
}

/** A slim amber bar under the header: how many sentences changed since approval, with only those sentences on request. Red is for errors only. */
function OutOfDate({ b }: { b: Block }) {
  const [open, setOpen] = useState(false)
  const changes = changedLines(b.was ?? [], b.lines)
  const k = changes.length
  return (
    <div className="border-y border-pending-line bg-pending-bg px-4 py-2 text-sm text-pending-fg" data-testid="out-of-date">
      <p className="flex flex-wrap items-center gap-x-2">
        <span data-testid="ood-summary">Out of date · {k} {k === 1 ? 'sentence' : 'sentences'} changed since you approved this.</span>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="ood-toggle" className="min-h-9 rounded-xs font-medium underline-offset-2 hover:underline">See changes {open ? '▴' : '▾'}</button>
      </p>
      {open && (
        <ul className="mt-1 flex max-h-[240px] flex-col gap-2 overflow-y-auto pr-1" data-testid="ood-list">
          {changes.map((c) => (
            <li key={c.id} className="rounded-sm bg-surface/70 p-2 text-ink" data-testid="ood-change">
              {c.was && <p><span className="mr-1.5 text-xs font-semibold text-pending-fg uppercase">Was</span>{c.was}</p>}
              {c.now && <p><span className="mr-1.5 text-xs font-semibold text-pending-fg uppercase">Now</span>{c.now}</p>}
              {!c.was && <p className="text-xs text-graphite">New since you approved it</p>}
              {!c.now && <p className="text-xs text-graphite">No longer in this block</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function MoreMenu({ items }: { items: { label: string; onClick?: () => void; to?: string; testid: string }[] }) {
  const p = usePopover()
  if (!items.length) return null
  return (
    <span ref={p.ref} className="relative">
      <button type="button" onClick={() => p.setOpen(!p.open)} aria-haspopup="menu" aria-expanded={p.open} aria-label="More actions" data-testid="more" className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-sm text-lg leading-none text-graphite hover:bg-haze">⋯</button>
      {p.open && (
        <div role="menu" className="absolute right-0 z-20 mt-1 flex w-56 flex-col rounded-md border border-mist bg-surface py-1 shadow-lg">
          {items.map((it) =>
            it.to ? (
              <Link key={it.testid} role="menuitem" to={it.to} data-testid={it.testid} onClick={() => p.setOpen(false)} className="min-h-9 px-3 py-2 text-sm text-ink hover:bg-haze">{it.label}</Link>
            ) : (
              <button key={it.testid} type="button" role="menuitem" data-testid={it.testid} onClick={() => { p.setOpen(false); it.onClick?.() }} className="min-h-9 px-3 py-2 text-left text-sm text-ink hover:bg-haze">{it.label}</button>
            ),
          )}
        </div>
      )}
    </span>
  )
}

export function BlockCard({ b, open, onToggle, preview, studyId, acts, selectedLine, onOpenLine, implications, regenerating, reviewing, showNumbers, onToggleNumbers, onSources, hint, onDismissHint }: {
  b: Block; open: boolean; onToggle: () => void; preview?: boolean; studyId: string; acts: BlockActs; selectedLine?: string; onOpenLine?: (l: Line) => void; implications: string; regenerating?: boolean; reviewing?: boolean; showNumbers?: boolean; onToggleNumbers?: () => void; onSources?: (l: Line) => void; hint?: boolean; onDismissHint?: () => void
}) {
  const cite: Cite = { showNumbers: showNumbers && !preview, onSources: preview ? undefined : onSources }
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [reason, setReason] = useState('')
  const editable = b.kind === 'exec' || b.kind === 'question'
  const toA2 = `${studyPath(studyId, screenById.A2)}?tab=${A2_TAB[b.kind] ?? 'themes'}`
  const cannotApprove = b.kind === 'exec' && b.lines.length === 0
  const canEdit = editable && b.status !== 'Left out' && b.draft !== 'mine' && b.lines.length > 0
  const menu = [
    ...(canEdit ? [{ label: editing ? 'Done editing' : 'Edit', onClick: () => setEditing((e) => !e), testid: 'edit' }] : []),
    ...(!editable && b.kind !== 'thin' && b.status !== 'Left out' ? [{ label: 'Edit in Emotion & behaviour', to: toA2, testid: 'edit-in-a2' }] : []),
    ...(editable && b.status !== 'Left out' ? [{ label: 'Regenerate', onClick: () => setConfirm(true), testid: 'regenerate' }] : []),
    ...(b.newerDraft ? [{ label: 'A newer draft is available · Regenerate', onClick: () => setConfirm(true), testid: 'newer-draft' }] : []),
    ...(onToggleNumbers && b.kind !== 'thin' ? [{ label: showNumbers ? 'Hide source numbers' : 'Show source numbers', onClick: onToggleNumbers, testid: 'toggle-numbers' }] : []),
    ...(b.status === 'Approved' ? [{ label: 'Put back to review', onClick: () => acts.reopen(b), testid: 'put-back' }] : []),
    ...(b.status !== 'Left out' ? [{ label: 'Leave out', onClick: () => setLeaving(true), testid: 'leave-out' }] : []),
  ]
  return (
    <section id={`blk-${b.id}`} data-testid="block" data-block={b.id} data-status={b.status} data-fingerprint={b.fingerprint} aria-label={b.title} className={cn('scroll-mt-4 rounded-md border bg-surface', reviewing ? 'border-iris-600 ring-2 ring-iris-100' : 'border-mist')}>
      <header className="flex items-start gap-2 px-3 py-3 sm:px-4" data-testid="block-header">
        <button type="button" onClick={onToggle} aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} ${b.title}`} data-testid="block-toggle" className="min-h-9 min-w-9 rounded-xs text-graphite hover:bg-haze">
          <span aria-hidden className={cn('inline-block transition-transform duration-[180ms] motion-reduce:transition-none', open && 'rotate-90')}>›</span>
        </button>
        <div className="min-w-0 flex-1 pt-0.5">
          {b.kicker && <p className="text-xs text-graphite">{b.kicker}</p>}
          <h2 className="text-base leading-snug font-semibold text-ink">{b.number ? <span className="mr-1.5 text-graphite tabular-nums">{b.number}.</span> : null}{b.title}</h2>
          {hint && b.kind === 'exec' && !preview && <p className="mt-1 flex items-center gap-1 text-[13px] text-graphite" data-testid="hint">Click any sentence to see where it comes from.<button type="button" onClick={onDismissHint} aria-label="Dismiss hint" className="min-h-9 min-w-9 rounded-xs text-graphite hover:bg-haze">×</button></p>}
          {b.strength && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-graphite">
              <span className={cn('rounded-full border px-2 py-0.5 font-semibold', b.strength.label === 'Strong' ? 'border-positive-line bg-positive-bg text-positive-fg' : 'border-pending-line bg-pending-bg text-pending-fg')} data-testid="strength">{b.strength.label}</span>
              <span className="tabular-nums">{b.strength.n} of {b.strength.of} people</span>
            </p>
          )}
        </div>
        {!preview && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2" data-testid="block-actions">
            {b.kind === 'exec' && (
              <div className="inline-flex rounded-sm border border-mist p-0.5" role="group" aria-label="Draft">
                {(['ai', 'mine'] as const).map((d) => (
                  <button key={d} type="button" aria-pressed={b.draft === d} onClick={() => acts.draft(d)} data-testid={`draft-${d}`} className={cn('min-h-8 rounded-xs px-2.5 text-sm font-medium', b.draft === d ? 'bg-ink text-white' : 'text-graphite hover:bg-haze')}>{d === 'ai' ? 'AI draft' : 'Mine'}</button>
                ))}
              </div>
            )}
            {b.status === 'Approved' ? <span className="text-sm font-medium text-positive-fg" data-testid="block-status" data-status="Approved">✓ Approved</span> : <StatusPill status={b.status} />}
            {(b.status === 'To review' || b.status === 'Out of date') && (
              <Tooltip content={cannotApprove ? 'Write at least one part first.' : 'Approves this block, its wording and its numbers, for the report. Nothing is published.'} focusable align="right">
                <Button size="sm" variant="primary" disabled={cannotApprove} onClick={() => acts.approve(b)} data-testid="approve">{b.status === 'Out of date' ? 'Re-approve' : 'Approve'}</Button>
              </Tooltip>
            )}
            {b.status === 'Left out' && <Button size="sm" onClick={() => acts.reopen(b)} data-testid="restore">Restore</Button>}
            <MoreMenu items={menu} />
          </div>
        )}
      </header>
      {b.status === 'Out of date' && b.was && !preview && <OutOfDate b={b} />}
      <Collapse open={open}>
        <div className="flex flex-col gap-3 border-t border-mist px-4 py-4 sm:px-5">
          {b.kind === 'exec' ? (
            <ExecBody b={b} selectedLine={selectedLine} onOpenLine={onOpenLine} acts={acts} editing={editing} preview={preview} implications={implications} studyId={studyId} cite={cite} />
          ) : b.kind === 'question' ? (
            <>
              {b.lines.length > 0 ? (b.prose && !(editing && !preview) ? <Prose lines={b.lines} selectedId={selectedLine} onOpen={onOpenLine} showNumbers={cite.showNumbers} onSources={cite.onSources} /> : <EditableLines b={b} selectedLine={selectedLine} onOpenLine={onOpenLine} acts={acts} editing={editing && !preview} cite={cite} />) : <p className="text-sm text-graphite">No finding sentence yet for this question.</p>}
              {b.flag && <p className="flex items-start gap-1.5 rounded-sm border border-pending-line bg-pending-bg px-3 py-2 text-sm text-pending-fg" data-testid="flag"><span aria-hidden>⚑</span>{b.flag}</p>}
              {!!b.quotes?.length && (
                <ul className="flex flex-col gap-1" data-testid="quotes">
                  {b.quotes.map((id) => { const e = excerpt(id); return <QuoteRow key={id} participantId={e.participantId} text={e.text} atSec={e.atSec} sessionId={e.sessionId} /> })}
                </ul>
              )}
            </>
          ) : (
            <>
              <Bullets lines={b.lines} selectedId={selectedLine} onOpen={onOpenLine} showNumbers={cite.showNumbers} onSources={cite.onSources} />
              {b.footnote && <p className="text-xs text-graphite tabular-nums" data-testid="footnote">{b.footnote}</p>}
            </>
          )}
          {!preview && <Note b={b} acts={acts} />}
        </div>
      </Collapse>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Regenerate this block?" description="It is written again from what you accepted. Wording you edited and approvals you made are kept." footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="primary" onClick={() => { setConfirm(false); acts.regenerate(b) }} data-testid="regenerate-confirm">{regenerating ? 'Regenerating…' : 'Regenerate'}</Button></>} />
      <Modal open={leaving} onClose={() => setLeaving(false)} title="Leave this block out?" description="It stays in your workspace and does not reach the client." footer={<><Button variant="ghost" onClick={() => setLeaving(false)}>Cancel</Button><Button variant="primary" onClick={() => { setLeaving(false); acts.leaveOut(b, reason); setReason('') }} data-testid="leave-out-confirm">Leave out</Button></>}>
        <label htmlFor={`lo-${b.id}`} className="text-xs text-graphite">Reason (optional)</label>
        <textarea id={`lo-${b.id}`} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="mt-1 w-full rounded-sm border border-mist-strong p-2 text-sm" data-testid="leave-out-reason" />
      </Modal>
    </section>
  )
}

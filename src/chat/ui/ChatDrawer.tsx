import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/Button'
import { cn } from '@/components/cn'
import { ArrowUpIcon, SparkIcon } from '@/components/icons'
import { Tooltip } from '@/components/Tooltip'
import { useToast } from '@/components/Toast'
import { usePopover } from '@/apps/researcher/analysis/themes/Bits'
import { suggestionsFor } from '../engine/answer'
import { chatDataFor } from '../engine/data'
import type { Block, SourceLink } from '../engine/types'
import { AnswerBlock, CopyGlyph, IconButton, PinGlyph, citation } from './AnswerBlocks'
import { followSource, pickTarget } from './sourceNav'
import { addPin, captionPin, logFeedback, newChat, removePin, send, setUi, useChat, useChatUi, type Msg } from './store'

const present = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('present') === '1'
const TEXTISH = new Set(['lead', 'refusal', 'noResult', 'clarify'])

function Dots() { return <span className="inline-flex items-center gap-1 py-2" aria-label="Typing" data-testid="chat-typing">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-pulse rounded-full bg-graphite" style={{ animationDelay: `${i * 150}ms` }} />)}</span> }
const Avatar = () => <span aria-hidden data-testid="chat-avatar" className="mt-0.5 ml-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-iris-100 text-iris-700"><SparkIcon size={14} /></span>

function SourceLinks({ links, studyId, onFollow }: { links: SourceLink[]; studyId: string; onFollow: (l: SourceLink) => void }) {
  const p = usePopover()
  const { pathname } = useLocation()
  const live = links.map((l) => ({ l, t: pickTarget(l) })).filter((x) => x.t)
  void studyId; void pathname
  if (!live.length) return null
  if (live.length === 1) return <button type="button" onClick={() => onFollow(live[0].l)} data-testid="source-link" className="min-h-9 rounded-xs text-[13px] font-medium text-iris-700 hover:underline focus-visible:outline-2 focus-visible:outline-iris-600">Source ›</button>
  return (
    <span ref={p.ref} className="relative">
      <button type="button" onClick={() => p.setOpen(!p.open)} aria-expanded={p.open} data-testid="source-link" className="min-h-9 rounded-xs text-[13px] font-medium text-iris-700 hover:underline focus-visible:outline-2 focus-visible:outline-iris-600">Sources {live.length} ›</button>
      {p.open && <div role="menu" className="absolute bottom-full left-0 z-20 mb-1 flex w-64 flex-col rounded-md border border-mist bg-surface py-1 shadow-lg">{live.map(({ l }) => <button key={l.label} type="button" role="menuitem" onClick={() => { p.setOpen(false); onFollow(l) }} data-testid="source-item" className="min-h-9 px-3 py-2 text-left text-sm text-ink hover:bg-haze">{l.label}</button>)}</div>}
    </span>
  )
}

function WrongOrMissing({ studyId, question }: { studyId: string; question: string }) {
  const p = usePopover()
  const toast = useToast()
  const [kind, setKind] = useState('')
  const [note, setNote] = useState('')
  return (
    <span ref={p.ref} className="relative">
      <button type="button" onClick={() => p.setOpen(!p.open)} aria-expanded={p.open} data-testid="wrong-missing" className="min-h-9 rounded-xs px-1 text-[13px] text-graphite hover:text-ink hover:underline">Wrong or missing?</button>
      {p.open && (
        <div role="dialog" aria-label="Wrong or missing" className="absolute bottom-full left-0 z-20 mb-1 flex w-64 flex-col gap-2 rounded-md border border-mist bg-surface p-3 shadow-lg">
          {['Wrong quote', 'Wrong number', 'Missed something', 'Other'].map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={cn('min-h-9 rounded-sm border px-3 text-left text-sm', kind === k ? 'border-ink bg-haze' : 'border-mist')}>{k}</button>)}
          <label htmlFor="fb-note" className="sr-only">Note</label>
          <textarea id="fb-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Add a note (optional)" className="rounded-sm border border-mist-strong p-2 text-sm" />
          <Button size="sm" variant="primary" disabled={!kind} onClick={() => { logFeedback(studyId, { kind, note, question }); p.setOpen(false); setKind(''); setNote(''); toast('Thanks, sent to the team') }} data-testid="fb-send">Send</Button>
        </div>
      )}
    </span>
  )
}

function Reply({ m, studyId, expanded, latest, onFollow }: { m: Msg; studyId: string; expanded: boolean; latest: boolean; onFollow: (l: SourceLink) => void }) {
  const ui = useChatUi()
  const toast = useToast()
  const blocks = m.blocks ?? []
  const animating = ui.animating === m.id
  const first = blocks.find((b) => TEXTISH.has(b.type))
  const text = first && 'text' in first ? first.text : ''
  const allWords = text.split(' ')
  const [shown, setShown] = useState(animating ? 0 : allWords.length)
  useEffect(() => {
    if (!animating) return
    const t = setInterval(() => setShown((n) => { if (n + 1 >= allWords.length) { clearInterval(t); setTimeout(() => setUi({ animating: undefined }), 60); return allWords.length } return n + 1 }), 25)
    return () => clearInterval(t)
  }, [animating, allWords.length])
  const done = !animating || shown >= allWords.length
  const links = blocks.flatMap((b) => (b.type === 'sources' ? b.links : []))
  const scopeText = blocks.find((b) => b.type === 'scope')
  const main = blocks.find((b) => ['quotes', 'chart', 'counts', 'themeMap', 'concepts'].includes(b.type)) ?? first
  const visible = blocks.filter((b) => !['sources', 'scope', 'followUps'].includes(b.type))
  const copyAll = () => { void navigator.clipboard?.writeText([text, ...blocks.flatMap((b) => (b.type === 'quotes' ? b.items.map(citation) : []))].join('\n')); toast('Copied') }
  return (
    <div className="flex gap-2" data-testid="chat-answer" data-id={m.id}>
      <Avatar />
      <div className="group flex min-w-0 flex-1 flex-col gap-3">
        {visible.map((b, i) => {
          const isFirst = b === first
          if (isFirst && !done) return <p key={i} className="text-[15px] leading-relaxed text-ink" data-testid="chat-lead">{allWords.slice(0, shown).join(' ')}</p>
          if (!done && !isFirst) return null
          return <div key={i} className={cn(animating && !isFirst && 'motion-safe:animate-[fade-in_300ms_ease-out]')}><AnswerBlock b={b} studyId={studyId} expanded={expanded} onSend={(q) => send(studyId, q)} onPin={(t, blk) => addPin(studyId, blk.type === 'quotes' ? 'quote' : blk.type === 'chart' ? 'chart' : 'counts', t, blk)} /></div>
        })}
        {done && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0" data-testid="chat-reply-foot">
            <SourceLinks links={links} studyId={studyId} onFollow={onFollow} />
            {scopeText && scopeText.type === 'scope' && (
              <Tooltip content={scopeText.text} align="left"><button type="button" aria-label={scopeText.text} data-testid="chat-scope" className="inline-flex size-9 items-center justify-center rounded-full text-xs text-graphite hover:bg-haze focus-visible:outline-2 focus-visible:outline-iris-600">ⓘ</button></Tooltip>
            )}
            <span className="ml-auto flex items-center opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100" data-testid="reply-actions">
              <IconButton label="Copy" onClick={copyAll} testid="reply-copy"><CopyGlyph /></IconButton>
              {main && <IconButton label="Pin" onClick={() => addPin(studyId, main.type === 'quotes' ? 'quote' : main.type === 'chart' ? 'chart' : 'counts', 'Pinned answer', main as Block)} testid="reply-pin"><PinGlyph /></IconButton>}
              <WrongOrMissing studyId={studyId} question={m.question ?? ''} />
            </span>
          </div>
        )}
        {latest && !done && <span className="sr-only" aria-live="polite">Typing</span>}
      </div>
    </div>
  )
}

/** The right-hand drawer. An overlay: the page behind it does not move. */
export function ChatDrawer({ studyId, onClose }: { studyId: string; onClose: () => void }) {
  const chat = useChat(studyId)
  const ui = useChatUi()
  const navigate = useNavigate()
  const data = chatDataFor(studyId)
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const groups = suggestionsFor(studyId)
  const lastAnswer = [...chat.messages].reverse().find((m) => m.role === 'assistant')
  const chips = lastAnswer?.blocks?.find((b) => b.type === 'followUps')
  const idle = !ui.typing && !ui.animating && !ui.draft.trim()
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'end' }) }, [chat.messages.length, ui.typing, ui.animating])
  useEffect(() => { input.current?.focus() }, [])
  useEffect(() => { const e = input.current; if (!e) return; e.style.height = 'auto'; e.style.height = `${Math.min(e.scrollHeight, 96)}px` }, [ui.draft])
  const follow = async (l: SourceLink) => { const t = pickTarget(l); if (t?.kind === 'report') { setUi({ collapsed: true, open: false }); await followSource(l, studyId, navigate) } else { setUi({ collapsed: true, open: false }); await followSource(l, studyId, navigate) } }

  return (
    <aside role="complementary" aria-label="Ask your study" data-testid="chat-drawer" className={cn('fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-mist bg-surface shadow-xl', ui.expanded ? 'max-w-[720px]' : 'max-w-[440px]')}>
      <header className="flex flex-col gap-1 border-b border-mist px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold whitespace-nowrap text-ink">Ask your study</h2>
          {!present() && <span className="rounded-full border border-mist px-2 py-0.5 text-xs whitespace-nowrap text-graphite" data-testid="chat-proto">Prototype · scripted from study data</span>}
          <span className="flex-1" />
          <button type="button" onClick={onClose} aria-label="Close chat" data-testid="chat-close" className="min-h-9 min-w-9 rounded-xs text-lg text-graphite hover:bg-haze">×</button>
        </div>
        <div className="-ml-2 flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => newChat(studyId)} data-testid="chat-new">New chat</Button>
          <Button size="sm" variant="ghost" onClick={() => setUi({ pinsOpen: !ui.pinsOpen })} aria-pressed={ui.pinsOpen} data-testid="chat-pinned">Pinned ({chat.pins.length})</Button>
          <Button size="sm" variant="ghost" onClick={() => setUi({ expanded: !ui.expanded })} aria-pressed={ui.expanded} data-testid="chat-expand">{ui.expanded ? 'Narrow' : 'Expand'}</Button>
        </div>
        <p className="text-xs text-graphite" data-testid="chat-header-scope">{data?.people.length ?? 0} accepted sessions · accepted codes only</p>
      </header>

      {ui.pinsOpen ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3" data-testid="chat-pins">
          {chat.pins.length === 0 && <p className="text-sm text-graphite">Nothing pinned yet. Pin a quote, a count or a chart from an answer.</p>}
          <ul className="flex flex-col gap-4">
            {chat.pins.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 border-b border-mist pb-3">
                <AnswerBlock b={p.payload} studyId={studyId} expanded={ui.expanded} onSend={() => undefined} onPin={() => undefined} />
                <label className="text-xs text-graphite" htmlFor={`cap-${p.id}`}>Your caption (written by you)</label>
                <input id={`cap-${p.id}`} defaultValue={p.caption} onBlur={(e) => captionPin(studyId, p.id, e.target.value)} className="min-h-9 rounded-sm border border-dashed border-mist-strong bg-paper px-2 text-sm text-ink" placeholder="Add a caption" />
                <Button size="sm" variant="ghost" onClick={() => removePin(studyId, p.id)} className="self-start">Remove</Button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-graphite">Pinning to the report is not built yet.</p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" data-testid="chat-thread">
          {chat.messages.length === 0 && (
            <div className="flex flex-col gap-4" data-testid="chat-empty">
              <p className="text-[15px] text-ink">Ask about the people in this study. I answer only from accepted sessions, with their quotes and counts.</p>
              {groups.map((g) => (
                <div key={g.group} className="flex flex-col gap-1.5">
                  <p className="text-xs font-semibold tracking-wide text-graphite uppercase">{g.group}</p>
                  <div className="flex flex-wrap gap-1.5">{g.items.map((q) => <button key={q} type="button" onClick={() => send(studyId, q)} data-testid="chat-chip" className="min-h-9 rounded-full border border-mist px-3 text-left text-sm text-ink hover:bg-haze focus-visible:outline-2 focus-visible:outline-iris-600">{q}</button>)}</div>
                </div>
              ))}
            </div>
          )}
          <ol className="flex flex-col gap-4">
            {chat.messages.map((m, i) => (
              <li key={m.id} data-testid={m.role === 'user' ? 'chat-user' : 'chat-reply'} className={cn(m.role === 'user' && 'flex justify-end')}>
                {m.role === 'user' ? <p className="max-w-[80%] rounded-md bg-iris-50 px-3 py-2 text-[15px] text-ink">{m.text}</p> : <Reply m={m} studyId={studyId} expanded={ui.expanded} latest={i === chat.messages.length - 1} onFollow={follow} />}
              </li>
            ))}
            {ui.typing && <li className="flex gap-2"><Avatar /><Dots /></li>}
          </ol>
          <div ref={end} />
        </div>
      )}

      <footer className="flex flex-col gap-2 border-t border-mist px-4 py-3">
        {ui.context && <p className="flex items-center gap-1 rounded-sm bg-haze px-2 py-1 text-xs text-graphite" data-testid="chat-context">About: {ui.context.slice(0, 90)}<button type="button" aria-label="Remove context" onClick={() => setUi({ context: undefined })} className="ml-auto min-h-9 min-w-9">×</button></p>}
        {idle && chips?.type === 'followUps' && !ui.pinsOpen && <div className="flex gap-1.5 overflow-x-auto whitespace-nowrap pb-1" data-testid="chat-followchips">{chips.items.map((q) => <button key={q} type="button" onClick={() => send(studyId, q)} data-testid="chat-followchip" className="min-h-9 shrink-0 rounded-full border border-mist px-3 text-sm text-ink hover:bg-haze focus-visible:outline-2 focus-visible:outline-iris-600">{q}</button>)}</div>}
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(studyId, ui.draft) }}>
          <label htmlFor="chat-input" className="sr-only">Your question</label>
          <textarea id="chat-input" ref={input} value={ui.draft} rows={1} placeholder="Ask about this study" onChange={(e) => setUi({ draft: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(studyId, ui.draft) } }} className="min-h-11 flex-1 resize-none rounded-sm border border-mist-strong bg-surface px-3 py-2.5 text-[15px] text-ink focus-visible:outline-2 focus-visible:outline-iris-600" data-testid="chat-input" />
          <button type="submit" aria-label="Send" disabled={!ui.draft.trim() || ui.typing || !!ui.animating} data-testid="chat-send" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-iris-600 text-white hover:bg-iris-700 disabled:bg-iris-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-iris-600"><ArrowUpIcon size={18} /></button>
        </form>
        <p className="text-xs text-graphite">Answers use only your accepted study data.</p>
      </footer>
    </aside>
  )
}

import { useEffect, useRef } from 'react'
import { Button } from '@/components/Button'
import { cn } from '@/components/cn'
import { suggestionsFor } from '../engine/answer'
import { chatDataFor } from '../engine/data'
import type { Block } from '../engine/types'
import { AnswerBlock } from './AnswerBlocks'
import { addPin, captionPin, newChat, removePin, send, setUi, useChat, useChatUi } from './store'

const present = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('present') === '1'

/** The right-hand drawer. An overlay: the page behind it does not move. */
export function ChatDrawer({ studyId, onClose }: { studyId: string; onClose: () => void }) {
  const chat = useChat(studyId)
  const ui = useChatUi()
  const data = chatDataFor(studyId)
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const groups = suggestionsFor(studyId)
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'end' }) }, [chat.messages.length, ui.thinking?.shown])
  useEffect(() => { input.current?.focus() }, [])
  const pin = (title: string, b: Block) => addPin(studyId, b.type === 'quotes' ? 'quote' : b.type === 'chart' ? 'chart' : 'counts', title, b)

  return (
    <aside role="complementary" aria-label="Ask your study" data-testid="chat-drawer" className={cn('fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-mist bg-surface shadow-xl', ui.expanded ? 'max-w-[720px]' : 'max-w-[440px]')}>
      <header className="flex flex-col gap-1 border-b border-mist px-4 py-3">
        <div className="flex items-center gap-1">
          <h2 className="min-w-0 flex-1 text-base font-semibold text-ink">Ask your study</h2>
          <Button size="sm" variant="ghost" onClick={() => newChat(studyId)} data-testid="chat-new">New chat</Button>
          <Button size="sm" variant="ghost" onClick={() => setUi({ pinsOpen: !ui.pinsOpen })} aria-pressed={ui.pinsOpen} data-testid="chat-pinned">Pinned ({chat.pins.length})</Button>
          <Button size="sm" variant="ghost" onClick={() => setUi({ expanded: !ui.expanded })} aria-pressed={ui.expanded} data-testid="chat-expand">{ui.expanded ? 'Narrow' : 'Expand'}</Button>
          <button type="button" onClick={onClose} aria-label="Close chat" data-testid="chat-close" className="min-h-9 min-w-9 rounded-xs text-lg text-graphite hover:bg-haze">×</button>
        </div>
        <p className="text-xs text-graphite" data-testid="chat-header-scope">{data?.people.length ?? 0} accepted sessions · accepted codes only</p>
      </header>

      {ui.pinsOpen ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3" data-testid="chat-pins">
          {chat.pins.length === 0 && <p className="text-sm text-graphite">Nothing pinned yet. Pin a quote, a count or a chart from an answer.</p>}
          <ul className="flex flex-col gap-3">
            {chat.pins.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 rounded-sm border border-mist p-3">
                <AnswerBlock b={p.payload} onSend={() => undefined} onPin={() => undefined} />
                <label className="text-xs text-graphite" htmlFor={`cap-${p.id}`}>Your caption (written by you)</label>
                <input id={`cap-${p.id}`} defaultValue={p.caption} onBlur={(e) => captionPin(studyId, p.id, e.target.value)} className="min-h-9 rounded-sm border border-dashed border-mist-strong bg-paper px-2 text-sm text-ink" placeholder="Add a caption" />
                <Button size="sm" variant="ghost" onClick={() => removePin(studyId, p.id)} className="self-start">Remove</Button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-graphite">Pinning to the report is not built yet.</p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3" data-testid="chat-thread">
          {chat.messages.length === 0 && (
            <div className="flex flex-col gap-3" data-testid="chat-empty">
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
            {chat.messages.map((m) => (
              <li key={m.id} data-testid={m.role === 'user' ? 'chat-user' : 'chat-answer'} className={cn('flex flex-col gap-2', m.role === 'user' && 'items-end')}>
                {m.role === 'user' ? <p className="max-w-[85%] rounded-md bg-ink px-3 py-2 text-sm text-white">{m.text}</p> : m.blocks?.map((b, i) => <AnswerBlock key={i} b={b} onSend={(q) => send(studyId, q)} onPin={pin} />)}
              </li>
            ))}
          </ol>
          {ui.thinking && <ul className="mt-3 flex flex-col gap-0.5 text-sm text-graphite" aria-live="polite" data-testid="chat-thinking">{ui.thinking.steps.slice(0, ui.thinking.shown).map((s) => <li key={s}>{s}</li>)}</ul>}
          <div ref={end} />
        </div>
      )}

      <footer className="flex flex-col gap-2 border-t border-mist px-4 py-3">
        {ui.context && <p className="flex items-center gap-1 rounded-sm bg-haze px-2 py-1 text-xs text-graphite" data-testid="chat-context">About: {ui.context.slice(0, 90)}<button type="button" aria-label="Remove context" onClick={() => setUi({ context: undefined })} className="ml-auto min-h-9 min-w-9">×</button></p>}
        {chat.messages.length > 0 && groups[0] && !ui.pinsOpen && <div className="flex flex-wrap gap-1.5">{groups[0].items.slice(0, 2).map((q) => <button key={q} type="button" onClick={() => send(studyId, q)} className="min-h-9 rounded-full border border-mist px-3 text-xs text-graphite hover:bg-haze">{q}</button>)}</div>}
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(studyId, ui.draft) }}>
          <label htmlFor="chat-input" className="sr-only">Your question</label>
          <textarea
            id="chat-input"
            ref={input}
            value={ui.draft}
            rows={2}
            placeholder="Ask about this study"
            onChange={(e) => setUi({ draft: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(studyId, ui.draft) } }}
            className="min-h-11 flex-1 resize-none rounded-sm border border-mist-strong bg-surface p-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-iris-600"
            data-testid="chat-input"
          />
          <Button type="submit" variant="primary" disabled={!ui.draft.trim() || !!ui.thinking} data-testid="chat-send">Send</Button>
        </form>
        <p className="text-xs text-graphite">Answers use only your accepted study data.{!present() && <span className="ml-2 rounded-xs border border-mist px-1" data-testid="chat-proto">Prototype · scripted from study data</span>}</p>
      </footer>
    </aside>
  )
}

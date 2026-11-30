import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { hasAnalysis } from '@/mock/studyAnalysis'
import { ChatDrawer } from './ChatDrawer'
import { closeSourcesDrawer, watchSourcesDrawer } from './overlay'
import { useChat, useChatUi, setUi } from './store'

/** How much of the viewport the page's sticky footer covers, so the launcher always sits above it. */
function useFooterClearance(deps: unknown) {
  const [px, setPx] = useState(0)
  useEffect(() => {
    let raf = 0
    const measure = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const f = document.querySelector<HTMLElement>('.sticky.bottom-0')
        setPx(f ? Math.max(0, Math.round(window.innerHeight - f.getBoundingClientRect().top)) : 0)
      })
    }
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, { passive: true })
    const mo = new MutationObserver(measure)
    mo.observe(document.body, { childList: true, subtree: true })
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure); mo.disconnect() }
  }, [deps])
  return px
}

/** The floating "Ask your study" launcher and its drawer, for Analysis pages of a study. Mounted once, at the study layout. */
export function ChatMount({ studyId }: { studyId: string }) {
  const { pathname } = useLocation()
  const ui = useChatUi()
  const chat = useChat(studyId)
  const on = pathname.includes('/analysis') && hasAnalysis(studyId)
  const clearance = useFooterClearance(pathname)

  useEffect(() => {
    if (!on) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === 'Escape' && ui.open) return setUi({ open: false })
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !/input|textarea|select/i.test(t.tagName) && !t.isContentEditable) { e.preventDefault(); closeSourcesDrawer(); setUi({ open: true, collapsed: false }) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [on, ui.open])
  // A Sources drawer opening closes the chat: one right overlay at a time.
  useEffect(() => (on ? watchSourcesDrawer(() => setUi({ open: false })) : undefined), [on])
  if (!on) return null

  const open = () => { closeSourcesDrawer(); setUi({ open: true, collapsed: false }) }
  return (
    <>
      {ui.collapsed && !ui.open && (
        <button type="button" onClick={() => setUi({ collapsed: false, open: true })} data-testid="chat-back" style={{ bottom: clearance + 24 }} className="fixed right-6 z-30 min-h-11 rounded-full bg-ink px-4 text-sm font-medium text-white shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-iris-600">Back to answer</button>
      )}
      {!ui.open && !ui.collapsed && (
        <button
          type="button"
          onClick={open}
          aria-label="Ask your study (press /)"
          title="Ask your study (/)"
          data-testid="chat-launcher"
          style={{ bottom: clearance + 24 }}
          className="fixed right-6 z-30 flex size-14 items-center justify-center rounded-full bg-iris-600 text-white shadow-lg hover:bg-iris-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-iris-600"
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12Z" /></svg>
          {chat.pins.length > 0 && <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-xs font-semibold" data-testid="chat-badge">{chat.pins.length}</span>}
        </button>
      )}
      {ui.open && <ChatDrawer studyId={studyId} onClose={() => setUi({ open: false })} />}
    </>
  )
}

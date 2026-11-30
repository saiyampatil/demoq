// One right-hand overlay at a time. The Sources drawer belongs to the report page, which this module may not edit, so the two are kept apart
// without touching it: opening the chat sends the same Escape the Sources drawer already closes on, and the chat closes itself when a Sources
// drawer appears. (OPEN_QUESTIONS: a shared "rightOverlay" state, so this needs no Escape.)
export const SOURCES_SELECTOR = '[data-testid=sources-drawer]'

export function closeSourcesDrawer() {
  if (typeof document === 'undefined' || !document.querySelector(SOURCES_SELECTOR)) return
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
}

/** Calls `onOpen` when a Sources drawer appears. Returns a stop function. */
export function watchSourcesDrawer(onOpen: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => undefined
  let had = !!document.querySelector(SOURCES_SELECTOR)
  const mo = new MutationObserver(() => {
    const has = !!document.querySelector(SOURCES_SELECTOR)
    if (has && !had) onOpen()
    had = has
  })
  mo.observe(document.body, { childList: true, subtree: true })
  return () => mo.disconnect()
}

// Following a source link from an answer. The report page is not edited: its blocks are found by the ids and test ids it already has, a
// collapsed block is opened by pressing its own toggle, and the target is scrolled into view and outlined for two seconds.
import { playHref } from '@/apps/researcher/analysis/SignalBits'
import { screenById, studyPath } from '@/routes/screens'
import type { SourceLink, Target } from '../engine/types'

export const reportBlockExists = (blockId: string) => typeof document !== 'undefined' && !!document.getElementById(`blk-${blockId}`)
export const resolves = (t: Target) => (t.kind === 'report' ? reportBlockExists(t.blockId) : true)
/** The first target of a link that exists on screen. A link with none is never shown. */
export const pickTarget = (l: SourceLink): Target | undefined => l.targets.find(resolves)

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

async function revealReportTarget(t: Extract<Target, { kind: 'report' }>) {
  const block = () => document.querySelector<HTMLElement>(`[data-block="${CSS.escape(t.blockId)}"]`)
  // Questions sit in a collapsed group; a block may be collapsed too.
  if (t.blockId.startsWith('q:')) { const g = document.querySelector<HTMLElement>('[data-testid=findings-toggle]'); if (g?.getAttribute('aria-expanded') === 'false') { g.click(); await sleep(260) } }
  const toggle = block()?.querySelector<HTMLElement>('[data-testid=block-toggle]')
  if (toggle?.getAttribute('aria-expanded') === 'false') { toggle.click(); await sleep(260) }
  const el = (t.lineId ? block()?.querySelector<HTMLElement>(`[data-line="${CSS.escape(t.lineId)}"]`) : null) ?? block()
  if (!el) return
  el.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' })
  const keep = { outline: el.style.outline, offset: el.style.outlineOffset, transition: el.style.transition }
  el.style.outline = '2px solid var(--color-iris-600)'
  el.style.outlineOffset = '3px'
  if (!reduced()) el.style.transition = 'outline-color 400ms'
  setTimeout(() => { el.style.outline = keep.outline; el.style.outlineOffset = keep.offset; el.style.transition = keep.transition }, 2000)
}

/** Opens the source. Returns true when the page itself is the target (the chat folds into a pill); false when it navigated away. */
export async function followSource(l: SourceLink, studyId: string, navigate: (to: string) => void) {
  const t = pickTarget(l)
  if (!t) return
  if (t.kind === 'report') return revealReportTarget(t)
  if (t.kind === 'a2') return navigate(`${studyPath(studyId, screenById.A2)}?tab=${t.tab}`)
  if (t.kind === 'codebook') return navigate(studyPath(studyId, screenById.A1))
  return navigate(playHref(studyId, t.sessionId, t.atSec))
}

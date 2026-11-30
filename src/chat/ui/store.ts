// The chat's own store. Threads and pins are saved per study under a versioned key; what is open on screen is not saved.
import { useSyncExternalStore } from 'react'
import { answer } from '../engine/answer'
import type { AnswerResult, Block, ThreadState } from '../engine/types'

export const CHAT_KEY = 'pulseai-qual:chat:v2'
export const FEEDBACK_KEY = 'pulseai-qual:chat:feedback:v1'
export type Msg = { id: string; role: 'user' | 'assistant'; text?: string; blocks?: Block[]; /** The question this reply answers. */ question?: string }
export type Pin = { id: string; kind: 'quote' | 'counts' | 'chart'; title: string; payload: Block; caption: string }
export type StudyChat = { messages: Msg[]; thread: ThreadState; pins: Pin[] }
type Persisted = Record<string, StudyChat>

let saved: Persisted = (() => { try { return JSON.parse(localStorage.getItem(CHAT_KEY) ?? '{}') as Persisted } catch { return {} } })()
const blank = (): StudyChat => ({ messages: [], thread: {}, pins: [] })
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const persist = () => { try { localStorage.setItem(CHAT_KEY, JSON.stringify(saved)) } catch { /* not saved */ } }
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l) }
let uid = 0
const nid = () => `m${Date.now().toString(36)}${(uid++).toString(36)}`

export const chatOf = (studyId: string): StudyChat => saved[studyId] ?? blank()
export const useChat = (studyId: string): StudyChat => useSyncExternalStore(subscribe, () => saved[studyId] ?? EMPTY, () => EMPTY)
const EMPTY = blank()
const update = (studyId: string, fn: (c: StudyChat) => StudyChat) => { saved = { ...saved, [studyId]: fn(chatOf(studyId)) }; persist(); emit() }

/** A new chat starts empty: no messages, no thread and no pins. */
export const newChat = (studyId: string) => update(studyId, () => blank())
export function logFeedback(studyId: string, entry: { kind: string; note: string; question: string }) {
  try { const all = JSON.parse(localStorage.getItem(FEEDBACK_KEY) ?? '[]') as unknown[]; localStorage.setItem(FEEDBACK_KEY, JSON.stringify([...all, { ...entry, studyId, at: new Date().toISOString() }])) } catch { /* not saved */ }
}
export const addPin = (studyId: string, kind: Pin['kind'], title: string, payload: Block) => update(studyId, (c) => ({ ...c, pins: [...c.pins, { id: nid(), kind, title, payload, caption: '' }] }))
export const removePin = (studyId: string, id: string) => update(studyId, (c) => ({ ...c, pins: c.pins.filter((p) => p.id !== id) }))
export const captionPin = (studyId: string, id: string, caption: string) => update(studyId, (c) => ({ ...c, pins: c.pins.map((p) => (p.id === id ? { ...p, caption } : p)) }))

// ─── what is on screen (not saved) ──────────────────────────────────────────
type Ui = { open: boolean; expanded: boolean; pinsOpen: boolean; /** Collapsed to a "Back to answer" pill while a source is on screen. */ collapsed: boolean; context?: string; draft: string; typing: boolean; /** The reply being typed out word by word. */ animating?: string }
let ui: Ui = { open: false, expanded: false, pinsOpen: false, collapsed: false, draft: '', typing: false }
const uiListeners = new Set<() => void>()
export const useChatUi = (): Ui => useSyncExternalStore((l) => { uiListeners.add(l); return () => uiListeners.delete(l) }, () => ui, () => ui)
export const setUi = (p: Partial<Ui>) => { ui = { ...ui, ...p }; uiListeners.forEach((l) => l()) }

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Send a question: three dots, then the reply streams in. Under reduced motion the reply appears at once. */
export function send(studyId: string, text: string) {
  const q = text.trim()
  if (!q || ui.typing || ui.animating) return
  const c = chatOf(studyId)
  update(studyId, (x) => ({ ...x, messages: [...x.messages, { id: nid(), role: 'user', text: q }] }))
  setUi({ draft: '' })
  const res: AnswerResult = answer(q, c.thread, studyId)
  const id = nid()
  const finish = () => { update(studyId, (x) => ({ ...x, thread: res.thread, messages: [...x.messages, { id, role: 'assistant', blocks: res.blocks, question: q }] })); setUi({ typing: false, animating: reduced() ? undefined : id }) }
  if (reduced()) return finish()
  setUi({ typing: true })
  setTimeout(finish, 450)
}

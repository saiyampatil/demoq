// The chat's own store. Threads and pins are saved per study under a versioned key; what is open on screen is not saved.
import { useSyncExternalStore } from 'react'
import { answer } from '../engine/answer'
import type { AnswerResult, Block, ThreadState } from '../engine/types'

export const CHAT_KEY = 'pulseai-qual:chat:v1'
export type Msg = { id: string; role: 'user' | 'assistant'; text?: string; blocks?: Block[] }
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

export const newChat = (studyId: string) => update(studyId, (c) => ({ ...c, messages: [], thread: {} }))
export const addPin = (studyId: string, kind: Pin['kind'], title: string, payload: Block) => update(studyId, (c) => ({ ...c, pins: [...c.pins, { id: nid(), kind, title, payload, caption: '' }] }))
export const removePin = (studyId: string, id: string) => update(studyId, (c) => ({ ...c, pins: c.pins.filter((p) => p.id !== id) }))
export const captionPin = (studyId: string, id: string, caption: string) => update(studyId, (c) => ({ ...c, pins: c.pins.map((p) => (p.id === id ? { ...p, caption } : p)) }))

// ─── what is on screen (not saved) ──────────────────────────────────────────
type Ui = { open: boolean; expanded: boolean; pinsOpen: boolean; context?: string; draft: string; thinking?: { steps: string[]; shown: number } }
let ui: Ui = { open: false, expanded: false, pinsOpen: false, draft: '' }
const uiListeners = new Set<() => void>()
export const useChatUi = (): Ui => useSyncExternalStore((l) => { uiListeners.add(l); return () => uiListeners.delete(l) }, () => ui, () => ui)
export const setUi = (p: Partial<Ui>) => { ui = { ...ui, ...p }; uiListeners.forEach((l) => l()) }

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Send a question: the answer is computed at once, and shown after a few "thinking" steps (instantly under reduced motion). */
export function send(studyId: string, text: string) {
  const q = text.trim()
  if (!q || ui.thinking) return
  const c = chatOf(studyId)
  update(studyId, (x) => ({ ...x, messages: [...x.messages, { id: nid(), role: 'user', text: q }] }))
  setUi({ draft: '' })
  const res: AnswerResult = answer(q, c.thread, studyId)
  const steps = [`Searching ${res.steps.sessions} accepted sessions…`, `Found ${res.steps.found} ${res.steps.found === 1 ? 'moment' : 'moments'}`, 'Checking each quote against the transcript']
  const finish = () => { update(studyId, (x) => ({ ...x, thread: res.thread, messages: [...x.messages, { id: nid(), role: 'assistant', blocks: res.blocks }] })); setUi({ thinking: undefined }) }
  if (reduced()) return finish()
  setUi({ thinking: { steps, shown: 1 } })
  steps.slice(1).forEach((_, i) => setTimeout(() => setUi({ thinking: { steps, shown: i + 2 } }), 400 * (i + 1)))
  setTimeout(finish, 400 * steps.length)
}

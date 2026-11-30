// The chat engine's vocabulary. Pure data: nothing here knows about React, the network or a model.

/** A delivery result as A2 words it: the labels come from the shared map (config/delivery), plus "Split across codes". */
export type Fit = string

/** One quote, copied from the quote index. Its ID, group and time come from the same record as its words. */
export type QuoteItem = {
  id: string
  participantId: string
  segment: string
  segmentLabel: string
  atSec: number
  sessionId: string
  text: string
  codeIds: string[]
  /** The moment is not coded under any accepted code, so it counts toward nothing. */
  uncoded?: boolean
  /** Invented for the prototype (src/chat/engine/chatPack.ts). Never from the study. */
  mock?: boolean
  /** A line of context from the analysis (the measured reason behind a delivery result). */
  note?: string
}

export type Who = { id: string; segment: string }
export type CountRow = { label: string; n: number; of: number; who: Who[] }

export type Block =
  | { type: 'text'; text: string }
  | { type: 'quotes'; items: QuoteItem[]; total: number; all: QuoteItem[]; codes: { id: string; name: string }[] }
  | { type: 'counts'; title?: string; rows: CountRow[]; directional?: boolean; note?: string }
  | { type: 'test'; lines: string[]; p: number; directional: boolean }
  | { type: 'chart'; title: string; bars: CountRow[] }
  | { type: 'scope'; sessions: number; codes: number; text: string }
  | { type: 'howAnswered'; lines: string[] }
  | { type: 'notCodedYet'; text: string }
  | { type: 'refusal'; text: string }
  | { type: 'noResult'; text: string; nearby: string[] }
  | { type: 'followUps'; items: string[] }

export type Intent = 'quotes' | 'count' | 'compare' | 'concepts' | 'delivery' | 'chart' | 'refusal' | 'none'

export type Filters = { segment?: string; video?: boolean }
export type Entities = { concept?: string; segment?: string; codes: string[]; theme?: string; predicate?: 'said' | 'did' | 'warmest' | 'code' }

/** What a follow-up needs from the turn before it. */
export type ThreadState = {
  last?: { intent: Intent; question: string; entities: Entities; filters: Filters; counts?: CountRow[]; countsTitle?: string }
}

export type AnswerResult = { blocks: Block[]; thread: ThreadState; /** Numbers for the "thinking" steps in the UI. */ steps: { sessions: number; found: number } }

export type Person = {
  id: string
  segment: string
  segmentLabel: string
  video: boolean
  codes: string[]
  said?: string
  did?: string
  warmest?: string
  locked: { survey: string; question: string; answer: string }[]
  delivery: Record<string, { fit: Fit; reason?: string; quoteId?: string }>
}

export type ChatData = {
  studyId: string
  people: Person[]
  /** Sessions Review excluded. They are never searched, counted or quoted. */
  excluded: string[]
  segments: { key: string; label: string; noun: string; n: number }[]
  codes: { id: string; name: string; definition: string; questionId: string; themeIds: string[]; people: number }[]
  themes: { id: string; name: string; codeIds: string[] }[]
  concepts: { id: string; name: string; said?: { n: number; of: number }; did?: { n: number; of: number }; showed: { n: number; of: number }; match: string }[]
  quotes: QuoteItem[]
}

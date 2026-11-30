// The chat engine's vocabulary. Pure data: nothing here knows about React, the network or a model.

/** A delivery result as A2 words it: the labels come from the shared map (config/delivery), plus "Split across codes". */
export type Fit = string

/** One quote, copied from the quote index. Its ID, group and time come from the same record as its words. */
export type QuoteItem = {
  id: string
  participantId: string
  segment: string
  /** Plural, capitalised: "Parents". */
  segmentLabel: string
  /** Singular, capitalised: "Parent". */
  segmentOne: string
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

/** Where a fact can be seen. The first target that exists on screen is the one a link goes to. */
export type Target =
  | { kind: 'report'; blockId: string; lineId?: string }
  | { kind: 'a2'; tab: 'themes' | 'concepts' | 'tensions' }
  | { kind: 'codebook' }
  | { kind: 'moment'; participantId: string; sessionId: string; atSec: number }
export type SourceLink = { label: string; targets: Target[] }

export type ConceptVis = { id: string; letter: string; name: string; match: string; measures: { key: 'said' | 'did' | 'showed'; label: string; n: number; of: number; basis?: string; who: Who[] }[] }
export type ThemeBubble = { id: string; name: string; verdict: string; sentence: string; people: Record<string, { n: number; of: number }>; quotes: QuoteItem[] }
export type ThemeMapData = { bubbles: ThemeBubble[]; segments: { key: string; label: string; n: number }[]; leftOff: number; unthemedCodes: number }

export type Block =
  /** The reasoned lead of an answer: 2 to 4 sentences built from facts. */
  | { type: 'lead'; text: string }
  | { type: 'quotes'; items: QuoteItem[]; /** More PEOPLE with a quote, never a raw quote count. */ more: number; all: QuoteItem[]; codes: { id: string; name: string }[] }
  | { type: 'counts'; rows: CountRow[] }
  /** "Show who: Parents · Adults without children", each opening its list. */
  | { type: 'whoLine'; rows: CountRow[] }
  /** Reason groups were made by the assistant from the quotes and are not in the codebook. */
  | { type: 'reasonTag' }
  | { type: 'who'; rows: CountRow[] }
  | { type: 'test'; line: string; p: number; directional: boolean }
  | { type: 'chart'; title: string; bars: (CountRow & { quotes?: QuoteItem[] })[] }
  | { type: 'concepts'; rows: ConceptVis[] }
  | { type: 'themeMap'; map: ThemeMapData }
  | { type: 'clarify'; text: string; chips: string[] }
  | { type: 'scope'; sessions: number; codes: number; text: string }
  | { type: 'sources'; links: SourceLink[] }
  | { type: 'notCodedYet'; text: string }
  | { type: 'refusal'; text: string }
  | { type: 'noResult'; text: string; nearby: string[] }
  | { type: 'followUps'; items: string[] }

export type Intent = 'reason' | 'quotes' | 'count' | 'compare' | 'concepts' | 'delivery' | 'chart' | 'themeMap' | 'refusal' | 'none'

export type Filters = { segment?: string; video?: boolean }
export type Entities = { concept?: string; segment?: string; codes: string[]; theme?: string; predicate?: 'said' | 'did' | 'warmest' | 'code' }

/** What a follow-up needs from the turn before it. */
export type ReasonState = { codeId: string; behaviour: string; n: number; groups: { label: string; ids: string[] }[] }
export type TestState = { p: number; a: string; b: string; ns: [number, number, number, number]; measure: string }
export type ThreadState = {
  last?: { intent: Intent; question: string; entities: Entities; filters: Filters; counts?: CountRow[]; countsTitle?: string; reason?: ReasonState; test?: TestState }
}

export type AnswerResult = { blocks: Block[]; thread: ThreadState; /** Numbers for the "thinking" steps in the UI. */ steps: { sessions: number; found: number } }

export type Person = {
  id: string
  segment: string
  segmentLabel: string
  segmentOne: string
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
  segments: { key: string; label: string; noun: string; one: string; n: number }[]
  codes: { id: string; name: string; definition: string; questionId: string; themeIds: string[]; people: number; /** People who were asked the question behind it. */ asked: string[] }[]
  themes: { id: string; name: string; codeIds: string[]; verdict: string; sentence: string; side: 'for' | 'against'; n: number; of: number }[]
  /** Accepted codes under no theme. */
  unthemedCodes: number
  concepts: { id: string; letter: string; name: string; said?: { n: number; of: number }; did?: { n: number; of: number }; showed: { n: number; of: number }; match: string }[]
  quotes: QuoteItem[]
}

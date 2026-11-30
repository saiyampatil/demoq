// The Storyboard export: one page per theme, built from what is already accepted. Nothing is stored and nothing is written here by hand:
// every label is an accepted code, every quote is a seed quote, every number is counted. The summary band is the theme's ACCEPTED insight
// sentence (state/codebook doc.insights), never the auto line (mock/showreel summaryOf). A theme whose insight is missing, left out or
// Out of date prints without the band; an Out of date one is named on the closing note.
import { clipLength, type Clip } from '@/mock/showreel'
import { segmentName } from '@/mock/studyAnalysis'
import type { Basis, CodebookDoc } from '@/state/codebook'
import { clipsOfVersion, defaultOf, reelSections, totalSeconds, type ShowreelDoc } from '@/state/showreel'
import { themeSignals } from '@/state/signals'

export type SbClip = {
  id: string
  /** 1-based position in the theme's video. */
  n: number
  /** The accepted code the clip supports. */
  label: string
  /** The respondent's exact words. */
  quote: string
  participantId: string
  sessionId: string
  /** "Parent", "Adult without children": from the study's own segment definitions. */
  segment: string
  /** Seconds into the interview. */
  at: number
  /** Clip length in seconds. */
  seconds: number
}
export type SbTheme = {
  id: string
  name: string
  n: number
  of: number
  clips: SbClip[]
  seconds: number
  /** The accepted insight sentence, verbatim. Absent when there is no Accepted (or Edited) insight now. */
  summary?: string
  /** Set when the summary is left off because the insight is Out of date. */
  summaryNote?: 'out of date'
}
export type SbThemeInput = { id: string; name: string; n: number; of: number; byId: Map<string, Clip> }

export type SbPlan = {
  mode: 'theme' | 'study'
  studyName: string
  client: string
  /** ISO date the file is made. */
  date: string
  themes: SbTheme[]
  /** Lines for the closing note. Empty: no closing page. */
  notes: string[]
  /** Cover page (full study only). */
  cover: boolean
  /** Printed pages in all: cover, one per theme, closing note. */
  pages: number
}

export const SUMMARY_NOTE = 'Summary not shown: out of date'
export const NO_DEFAULT_NOTE = 'Not printed: no default video version'

/** The day the file is made, in the researcher's own time zone: 2026-11-30. */
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Columns for a theme's cards: 3 for up to 6 clips, 4 for 7 or 8. */
export const columnsFor = (clips: number) => (clips <= 6 ? 3 : 4)

const toClip = (c: Clip, i: number): SbClip => ({
  id: c.id,
  n: i + 1,
  label: c.code,
  quote: c.quote,
  participantId: c.participantId,
  sessionId: c.sessionId,
  segment: segmentName(c.participantId),
  at: c.start,
  seconds: clipLength(c),
})

export function storyboardPlan(input: { mode: 'theme' | 'study'; themeId?: string; doc: CodebookDoc; basis: Basis; show: ShowreelDoc; themes: SbThemeInput[]; studyName: string; client: string; date?: Date }): SbPlan {
  const { mode, doc, basis, show, themes } = input
  const byId = new Map(themes.map((t) => [t.id, t]))
  const signals = new Map(themeSignals(doc, basis).map((s) => [s.id, s]))
  // Only the default version, only accepted sessions (a clip from an excluded session is dropped even if it were stored).
  const picked: { theme: SbThemeInput; clips: Clip[] }[] =
    mode === 'theme'
      ? themes.filter((t) => t.id === input.themeId).map((t) => ({ theme: t, clips: clipsOfVersion(defaultOf(show, t.id), t.byId) }))
      : reelSections(show, themes, (id) => byId.get(id)!.byId).map((s) => ({ theme: s.theme, clips: s.clips }))
  const out: SbTheme[] = picked.map(({ theme, clips }) => {
    const kept = clips.filter((c) => basis.sessions.has(c.sessionId))
    const sig = signals.get(theme.id)
    const d = doc.insights?.[theme.id]
    const accepted = !!d && (sig?.decision.status === 'Accepted' || sig?.decision.status === 'Edited')
    return {
      id: theme.id,
      name: theme.name,
      n: theme.n,
      of: theme.of,
      clips: kept.map(toClip),
      seconds: totalSeconds(kept),
      ...(accepted ? { summary: d!.text } : {}),
      ...(sig?.decision.status === 'Out of date' ? { summaryNote: 'out of date' as const } : {}),
    }
  })
  const notes = [
    ...out.filter((t) => t.summaryNote).map((t) => `${t.name} · ${SUMMARY_NOTE}`),
    ...(mode === 'study' ? themes.filter((t) => !show.leftOut.includes(t.id) && !out.some((o) => o.id === t.id)).map((t) => `${t.name} · ${NO_DEFAULT_NOTE}`) : []),
  ]
  const cover = mode === 'study'
  return { mode, studyName: input.studyName, client: input.client, date: localDay(input.date ?? new Date()), themes: out, notes, cover, pages: (cover ? 1 : 0) + out.length + (notes.length ? 1 : 0) }
}

/** "1 min 12 s". Always minutes and seconds. */
export const lengthText = (seconds: number) => `${Math.floor(seconds / 60)} min ${seconds % 60} s`

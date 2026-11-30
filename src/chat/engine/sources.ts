// Where each fact in an answer can be seen. An answer carries candidate targets in order of preference; the screen picks the first one that
// exists there (a report block or sentence, then an A2 item, then the quote's moment), so a link that cannot resolve is never shown.
import { questionsOfStudy } from '@/state/codebook'
import { mmss } from './text'
import type { ChatData, QuoteItem, SourceLink } from './types'

export function codeLinks(d: ChatData, codeIds: string[]): SourceLink[] {
  const qs = questionsOfStudy(d.studyId)
  const ids = [...new Set(codeIds.map((id) => d.codes.find((c) => c.id === id)?.questionId).filter((x): x is string => !!x))]
  return ids.map((qid) => ({ label: `Guide question: ${qs.find((q) => q.id === qid)?.label ?? qid}`, targets: [{ kind: 'report', blockId: `q:${qid}` }, { kind: 'codebook' }] }))
}
export const themeLink = (d: ChatData, id: string): SourceLink[] => { const t = d.themes.find((x) => x.id === id); return t ? [{ label: `Theme: ${t.name}`, targets: [{ kind: 'report', blockId: 'sounded', lineId: `theme:${t.id}` }, { kind: 'a2', tab: 'themes' }] }] : [] }
export const conceptLink = (d: ChatData, id: string): SourceLink[] => { const c = d.concepts.find((x) => x.id === id); return c ? [{ label: `Concept: ${c.name}`, targets: [{ kind: 'report', blockId: 'concepts', lineId: `concept:${c.id}` }, { kind: 'a2', tab: 'concepts' }] }] : [] }
export const momentLinks = (qs: QuoteItem[], max = 2): SourceLink[] => qs.filter((q) => !q.mock).slice(0, max).map((q) => ({ label: `${q.participantId} at ${mmss(q.atSec)}`, targets: [{ kind: 'moment', participantId: q.participantId, sessionId: q.sessionId, atSec: q.atSec }] }))
export const sourcesBlock = (links: SourceLink[]) => ({ type: 'sources' as const, links })

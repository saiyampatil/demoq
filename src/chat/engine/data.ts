// The ONE person-level table, built from the seed and the codebook. Everything the engine says is computed from it. Sessions Review excluded
// are left out here, so nothing downstream can search, count or quote them.
import { findReviewRecord } from '@/mock/review'
import { hasVideo } from '@/mock/emotion'
import { STUDY_SEEDS, sessionIdOf } from '@/mock/sessions'
import { segmentOf, segmentsOf } from '@/mock/studyAnalysis'
import { FIT_LABEL } from '@/config/delivery'
import { askedOf, basisOf, codeThemes, ensureCodebook, getCodebook, liveExcerpts, peopleOf, themeCodes } from '@/state/codebook'
import { conceptInputOf, conceptRows, warmest } from '@/state/concepts'
import { themeSignals } from '@/state/signals'
import { measuredReason } from '@/state/speech'
import { conceptStudyOf } from '@/mock/concepts'
import { CHAT_PACK } from './chatPack'
import type { ChatData, Fit, Person, QuoteItem } from './types'

const cache = new Map<string, { key: string; data: ChatData }>()

export function chatDataFor(studyId: string): ChatData | undefined {
  const seeds = STUDY_SEEDS[studyId]
  if (!seeds) return undefined
  const done = seeds.filter((s) => s.variant === 'done')
  const accepted = done.filter((s) => s.review?.status === 'Accepted').map((s) => ({ id: sessionIdOf(s), participantId: s.participant }))
  const excluded = done.filter((s) => s.review?.status === 'Excluded').map((s) => s.participant)
  if (!accepted.length) return undefined
  ensureCodebook(studyId, accepted.map((a) => a.id))
  const doc = getCodebook(studyId)
  if (!doc) return undefined
  // Rebuilt only when the codebook has changed.
  const key = `${doc.codes.map((c) => c.id + c.status).join()}|${accepted.length}|${Object.keys(doc.insights ?? {}).length}`
  const hit = cache.get(studyId)
  if (hit?.key === key) return hit.data
  const basis = basisOf(accepted)
  const seg = segmentsOf(studyId)
  const labelOf = (key: string) => (seg.first.key === key ? seg.first.label : seg.second.label)
  const oneOf = (key: string) => { const x = seg.first.key === key ? seg.first.one : seg.second.one; return x.charAt(0).toUpperCase() + x.slice(1) }
  const sessionOf = new Map(accepted.map((a) => [a.participantId, a.id]))
  const acceptedCodes = doc.codes.filter((c) => c.status === 'Accepted')
  const themes = codeThemes(doc)
  const input = conceptInputOf(doc, basis)
  const byConcept = new Map((input?.people ?? []).map((p) => [p.participantId, p]))
  const sig = themeSignals(doc, basis)
  const quotes: QuoteItem[] = []
  const seen = new Set<string>()
  for (const c of acceptedCodes) {
    for (const e of liveExcerpts(c, basis)) {
      const q = quotes.find((x) => x.id === e.id)
      if (q) { q.codeIds.push(c.id); continue }
      if (seen.has(e.id)) continue
      seen.add(e.id)
      quotes.push({ id: e.id, participantId: e.participantId, segment: segmentOf(e.participantId), segmentLabel: labelOf(segmentOf(e.participantId)), segmentOne: oneOf(segmentOf(e.participantId)), atSec: e.atSec, sessionId: e.sessionId, text: e.text, codeIds: [c.id] })
    }
  }
  // Moments no accepted code covers (mock, flagged). Only for people in accepted sessions.
  for (const m of CHAT_PACK[studyId] ?? []) {
    if (!sessionOf.has(m.participantId)) continue
    quotes.push({ ...m, sessionId: sessionOf.get(m.participantId)!, segment: segmentOf(m.participantId), segmentLabel: labelOf(segmentOf(m.participantId)), segmentOne: oneOf(segmentOf(m.participantId)), codeIds: [], uncoded: true, mock: true })
  }
  const people: Person[] = [...basis.participants].sort().map((id) => {
    const pc = byConcept.get(id)
    const delivery: Person['delivery'] = {}
    for (const t of sig) {
      const r = t.reads.find((x) => x.participantId === id)
      if (!r?.fit || !themes.some((th) => th.id === t.id)) continue
      const fit: Fit = r.fit === 'Split' ? 'Split across codes' : FIT_LABEL[r.fit as keyof typeof FIT_LABEL]
      // The measured reason is A2's own: only the measures that fired. For a result that is not Matched the position that did not match is used.
      const off = r.positions.find((x) => (r.fit === 'Split' ? x.fit !== 'Matches' : x.fit === r.fit)) ?? r.positions[0]
      const point = off?.point ?? r.point
      delivery[t.id] = { fit, reason: fit === FIT_LABEL.Matches ? undefined : measuredReason(point) || undefined, quoteId: point?.excerpt?.id }
    }
    return {
      id,
      segment: segmentOf(id),
      segmentLabel: labelOf(segmentOf(id)),
      segmentOne: oneOf(segmentOf(id)),
      video: hasVideo(id),
      codes: acceptedCodes.filter((c) => peopleOf(c, basis).has(id)).map((c) => c.id),
      said: pc?.said,
      did: pc?.did,
      warmest: pc ? warmest(pc) ?? undefined : undefined,
      locked: findReviewRecord(sessionOf.get(id)!)?.survey.map((s) => ({ survey: s.survey, question: s.question, answer: s.answer })) ?? [],
      delivery,
    }
  })
  const cr = conceptRows(doc, basis)
  const data: ChatData = {
    studyId,
    people,
    excluded,
    segments: [seg.first, seg.second].map((g) => ({ key: g.key, label: g.label, noun: g.noun, one: g.one, n: people.filter((p) => p.segment === g.key).length })),
    codes: acceptedCodes.map((c) => ({ id: c.id, name: c.name, definition: c.definition, questionId: c.questionId, themeIds: themes.filter((t) => themeCodes(doc, t).some((x) => x.id === c.id)).map((t) => t.id), people: peopleOf(c, basis).size, asked: [...askedOf(c, basis)].sort() })),
    themes: themes.map((t) => { const ts = sig.find((x) => x.id === t.id); return { id: t.id, name: t.name, codeIds: themeCodes(doc, t).map((c) => c.id), verdict: ts?.now?.snap.verdict ?? '', sentence: doc.insights?.[t.id]?.text ?? ts?.now?.text ?? '', side: /negative/.test(ts?.now?.snap.text ?? '') ? ('against' as const) : ('for' as const), n: ts?.now?.snap.n ?? 0, of: ts?.now?.snap.of ?? 0 } }),
    unthemedCodes: acceptedCodes.filter((c) => !themes.some((t) => themeCodes(doc, t).some((x) => x.id === c.id))).length,
    concepts: (cr?.rows ?? []).map((r) => ({ id: r.id, letter: conceptStudyOf(studyId)?.concepts.find((c) => c.id === r.id)?.letter ?? '', name: r.name, said: r.said, did: r.did, showed: { n: r.showed.n, of: r.showed.of }, match: r.match })),
    quotes,
  }
  cache.set(studyId, { key, data })
  return data
}

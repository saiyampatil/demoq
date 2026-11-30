// The theme map as data: accepted themes only, sized by people, with each theme's A2 verdict and insight sentence. Counts come from the person
// table, so they equal A2's "Said by".
import type { ChatData, QuoteItem, ThemeMapData } from './types'

export const MIN_THEME_PEOPLE = 3

export function themeMap(d: ChatData): ThemeMapData {
  const seg = d.segments.map((g) => ({ key: g.key, label: g.label, n: g.n }))
  const all = d.themes.map((t) => {
    const ppl = d.people.filter((p) => p.codes.some((c) => t.codeIds.includes(c)))
    const people: Record<string, { n: number; of: number }> = { all: { n: ppl.length, of: d.people.length } }
    for (const g of d.segments) people[g.key] = { n: ppl.filter((p) => p.segment === g.key).length, of: g.n }
    // Two supporting quotes, one per person, in a fixed order.
    const seen = new Set<string>()
    const quotes: QuoteItem[] = d.quotes.filter((q) => q.codeIds.some((c) => t.codeIds.includes(c))).sort((a, b) => a.id.localeCompare(b.id)).filter((q) => (seen.has(q.participantId) ? false : (seen.add(q.participantId), true))).slice(0, 2)
    return { id: t.id, name: t.name, verdict: t.verdict, sentence: t.sentence, people, quotes }
  })
  const bubbles = all.filter((b) => b.people.all.n >= MIN_THEME_PEOPLE).sort((a, b) => b.people.all.n - a.people.all.n || a.id.localeCompare(b.id))
  return { bubbles, segments: seg, leftOff: all.length - bubbles.length, unthemedCodes: d.unthemedCodes }
}

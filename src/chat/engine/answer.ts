// The mock answer engine: deterministic, pure, no network, no model. It stands in for real retrieval, so everything it says is built from the
// person table (data.ts) and the quote index, and every number is computed there. A question that finds no evidence gets an honest
// "nothing found", never an answer from general knowledge.
import { FIT_LABEL } from '@/config/delivery'
import { fisherExact } from './fisher'
import { chatDataFor } from './data'
import { lowerFirst, raw, tokens } from './text'
import type { AnswerResult, Block, ChatData, CountRow, Entities, Filters, Intent, Person, QuoteItem, ThreadState } from './types'

const SPLIT = 'Split across codes'
const FIT_ORDER = [FIT_LABEL.Matches, FIT_LABEL['Pulls against'], FIT_LABEL.Uncertain, SPLIT]

type Index = { idf: (t: string) => number; codeTokens: Map<string, Set<string>>; themeTokens: Map<string, Set<string>> }
const indexOf = (d: ChatData): Index => {
  const codeTokens = new Map(d.codes.map((c) => [c.id, new Set([...tokens(c.name), ...tokens(c.definition)])]))
  const themeTokens = new Map(d.themes.map((t) => [t.id, new Set(tokens(t.name))]))
  const nameTokens = d.codes.map((c) => new Set(tokens(c.name)))
  const M = Math.max(1, nameTokens.length)
  return { codeTokens, themeTokens, idf: (t) => Math.log(1 + M / (1 + nameTokens.filter((s) => s.has(t)).length)) }
}

// ─── reading the question ───────────────────────────────────────────────────

function segmentOfQuestion(d: ChatData, q: string): string[] {
  const out: string[] = []
  const r = raw(q)
  for (const g of d.segments) {
    const words = tokens(`${g.label} ${g.noun}`).filter((w) => !['without', 'kid', 'owner'].includes(w))
    const nonParent = /\bnon ?parents?\b/.test(r) && g.key !== 'Parent'
    const t = new Set(tokens(q))
    if (nonParent || (words.some((w) => t.has(w)) && !(/\bnon ?parents?\b/.test(r) && g.key === 'Parent'))) out.push(g.key)
  }
  return out
}

function entitiesOf(d: ChatData, ix: Index, q: string): { e: Entities; segments: string[]; video?: boolean; topCodeScore: number } {
  const qt = tokens(q)
  const segWords = new Set(d.segments.flatMap((g) => tokens(`${g.label} ${g.noun}`)))
  const content = qt.filter((t) => !segWords.has(t))
  const concept = d.concepts.find((c) => tokens(c.name).some((t) => content.includes(t)))?.id
  const scored = d.codes.map((c) => ({ id: c.id, score: [...ix.codeTokens.get(c.id)!].reduce((n, t) => n + (content.includes(t) ? ix.idf(t) : 0), 0) + (tokens(c.name).filter((t) => content.includes(t)).length ? 1 : 0) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
  const top = scored[0]?.score ?? 0
  const codes = scored.filter((x) => x.score >= Math.max(1.5, top * 0.6)).slice(0, 3).map((x) => x.id)
  const themeScored = d.themes.map((t) => ({ id: t.id, score: [...ix.themeTokens.get(t.id)!].reduce((n, w) => n + (content.includes(w) ? ix.idf(w) + 1 : 0), 0) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score)
  const r = raw(q)
  const video = /\bon video\b|\bonly video\b|\bwith video\b/.test(r) ? true : /\baudio only\b/.test(r) ? false : undefined
  const predicate = concept ? (/\b(chose|choose|choice|take home|took|pick(ed)? .* (in|from) the (choice|task)|did)\b/.test(r) ? 'did' : /\b(warm|reaction|react|showed|face)\b/.test(r) ? 'warmest' : 'said') : undefined
  return { e: { concept, segment: undefined, codes, theme: themeScored[0] && themeScored[0].score >= 1.5 ? themeScored[0].id : undefined, predicate }, segments: segmentOfQuestion(d, q), video, topCodeScore: top }
}

// ─── helpers over the person table ──────────────────────────────────────────

const who = (ps: Person[]) => ps.map((p) => ({ id: p.id, segment: p.segmentLabel }))
const noun = (d: ChatData, key: string) => d.segments.find((g) => g.key === key)?.noun ?? key
const conceptName = (d: ChatData, id?: string) => d.concepts.find((c) => c.id === id)?.name ?? ''
const codeName = (d: ChatData, id: string) => d.codes.find((c) => c.id === id)?.name ?? id
const scope = (d: ChatData, k: number): Block => ({ type: 'scope', sessions: d.people.length, codes: k, text: `Searched ${d.people.length} accepted sessions · matched ${k} accepted codes` })
const pct = (p: number) => (p < 0.005 ? 'p < 0.01' : `p = ${p.toFixed(2)}`)

/** The people a predicate is about, and who it is counted against. */
function predicateOf(d: ChatData, e: Entities): { test: (p: Person) => boolean; base: (p: Person) => boolean; phrase: string; codes: string[] } | undefined {
  if (e.concept) {
    const c = conceptName(d, e.concept)
    if (e.predicate === 'did') return { test: (p) => p.did === e.concept, base: (p) => p.did !== undefined || true, phrase: `chose ${c} to take home`, codes: [] }
    if (e.predicate === 'warmest') return { test: (p) => p.warmest === e.concept, base: (p) => p.video, phrase: `had their warmest first reaction at ${c}`, codes: [] }
    return { test: (p) => p.said === e.concept, base: () => true, phrase: `picked ${c} first`, codes: [] }
  }
  if (e.codes.length) {
    const id = e.codes[0]
    return { test: (p) => p.codes.includes(id), base: () => true, phrase: `are coded as “${codeName(d, id)}”`, codes: [id] }
  }
  if (e.theme) {
    const t = d.themes.find((x) => x.id === e.theme)!
    return { test: (p) => p.codes.some((c) => t.codeIds.includes(c)), base: () => true, phrase: `spoke to the theme “${t.name}”`, codes: t.codeIds }
  }
  return undefined
}

// ─── the answers ────────────────────────────────────────────────────────────

/** The accepted codes that stand behind a concept's picks: those whose name speaks of it. */
const conceptCodes = (d: ChatData, id?: string) => (id ? d.codes.filter((c) => tokens(c.name).some((t) => tokens(conceptName(d, id)).includes(t))).map((c) => c.id) : [])

function counter(d: ChatData, e: Entities, f: Filters, asked: string[], compare: boolean): { blocks: Block[]; rows?: CountRow[]; title?: string; codes: string[] } {
  const pr = predicateOf(d, e)
  const pool = d.people.filter((p) => (f.video === undefined ? true : p.video === f.video))
  if (!pr) {
    const row: CountRow = { label: f.video === true ? 'on video' : f.video === false ? 'audio-only' : 'in the accepted sessions', n: pool.length, of: d.people.length, who: who(pool) }
    return { blocks: [{ type: 'text', text: `${row.n} of ${row.of} people are ${row.label}.` }, { type: 'counts', title: 'People', rows: [row] }], rows: [row], title: 'people', codes: [] }
  }
  const base = pool.filter(pr.base)
  const groups = f.segment ? [f.segment] : asked.length || compare ? [...new Set([...asked, ...d.segments.map((g) => g.key)])].slice(0, 2) : []
  const rows: CountRow[] = groups.length
    ? groups.map((g) => { const b = base.filter((p) => p.segment === g); const hit = b.filter(pr.test); return { label: noun(d, g), n: hit.length, of: b.length, who: who(hit) } })
    : [(() => { const hit = base.filter(pr.test); return { label: 'people', n: hit.length, of: base.length, who: who(hit) } })()]
  const sentence = rows.length === 2
    ? `${rows[0].n} of ${rows[0].of} ${rows[0].label} ${pr.phrase}, against ${rows[1].n} of ${rows[1].of} ${rows[1].label}.`
    : rows[0].label === 'people' ? `${rows[0].n} of ${rows[0].of} people ${pr.phrase}.` : `${rows[0].n} of ${rows[0].of} ${rows[0].label} ${pr.phrase}.`
  const blocks: Block[] = [{ type: 'text', text: sentence }, { type: 'counts', title: pr.phrase, rows, directional: rows.some((r) => r.of < 10) }]
  if (rows.length === 2) {
    const p = fisherExact(rows[0].n, rows[0].of - rows[0].n, rows[1].n, rows[1].of - rows[1].n)
    const small = rows.some((r) => r.of < 10)
    blocks.push({ type: 'test', p, directional: small, lines: [p >= 0.05 ? 'This gap could be chance at this size.' : 'This gap is unlikely to be chance.', `Fisher's exact test, ${pct(p)}`, ...(small ? ['Directional: a group is under 10 people.'] : [])] })
  }
  return { blocks, rows, title: pr.phrase, codes: e.concept ? conceptCodes(d, e.concept) : pr.codes }
}

const sortQuotes = (a: { q: QuoteItem; s: number }, b: { q: QuoteItem; s: number }) => b.s - a.s || a.q.id.localeCompare(b.q.id)

function quoteFinder(d: ChatData, ix: Index, q: string, e: Entities, f: Filters): { blocks: Block[]; found: number; codes: string[] } {
  const qt = tokens(q).filter((t) => !d.segments.some((g) => tokens(`${g.label} ${g.noun}`).includes(t)))
  const people = new Map(d.people.map((p) => [p.id, p]))
  const scored = d.quotes
    .filter((x) => people.has(x.participantId) && (f.segment ? x.segment === f.segment : true) && (f.video === undefined ? true : people.get(x.participantId)!.video === f.video))
    .map((x) => {
      const own = new Set(tokens(x.text))
      const topics = new Set(x.codeIds.flatMap((c) => [...(ix.codeTokens.get(c) ?? [])]))
      const s = qt.reduce((n, t) => n + (own.has(t) ? ix.idf(t) : 0) + (topics.has(t) ? ix.idf(t) * 0.7 : 0), 0) + (x.codeIds.some((c) => e.codes.includes(c)) ? 3 : 0) + (e.concept && tokens(x.text).some((t) => tokens(conceptName(d, e.concept)).includes(t)) ? 1.5 : 0)
      return { q: x, s }
    })
    .sort(sortQuotes)
    .filter((x, _i, all) => x.s >= 1.5 && x.s >= all[0].s * 0.45)
  if (!scored.length) return { blocks: [], found: 0, codes: [] }
  const all = scored.map((x) => x.q)
  const codes = [...new Set(all.slice(0, 3).flatMap((x) => x.codeIds))].map((id) => ({ id, name: codeName(d, id) }))
  const blocks: Block[] = [{ type: 'text', text: all.length > 3 ? 'These three moments match your question best. The rest are under “Show all”.' : all.length === 1 ? 'One moment matches your question.' : 'These moments match your question.' }, { type: 'quotes', items: all.slice(0, 3), total: all.length, all, codes }]
  if (all.slice(0, 3).some((x) => x.uncoded)) blocks.push({ type: 'notCodedYet', text: 'A moment marked “not coded yet” is not under any accepted code, so it does not count toward any theme or number. It is invented mock data for this prototype.' })
  return { blocks, found: all.length, codes: codes.map((c) => c.id) }
}

function conceptCompare(d: ChatData, only?: string): { blocks: Block[]; rows: CountRow[]; codes: string[] } {
  const list = d.concepts.filter((c) => !only || c.id === only)
  const rows: CountRow[] = list.flatMap((c) => {
    const said = d.people.filter((p) => p.said === c.id)
    const did = d.people.filter((p) => p.did === c.id)
    const sh = d.people.filter((p) => p.warmest === c.id)
    return [
      { label: `${c.name}: said they would pick it first`, n: said.length, of: c.said?.of ?? d.people.length, who: who(said) },
      { label: `${c.name}: chose it to take home`, n: did.length, of: c.did?.of ?? d.people.length, who: who(did) },
      { label: `${c.name}: warmest first reaction, on video`, n: sh.length, of: c.showed.of, who: who(sh) },
    ]
  })
  return { blocks: [{ type: 'text', text: only ? `Said, did and showed for ${list[0].name}.` : 'Said, did and showed for each flavour. Showed counts people on video only.' }, { type: 'counts', title: 'Said, did and showed', rows }, { type: 'text', text: list.map((c) => `${c.name}: ${c.match === 'Agrees' ? 'the three measures agree' : 'the three measures differ'}.`).join(' ') }], rows, codes: [...new Set(list.flatMap((c) => conceptCodes(d, c.id)))] }
}

function delivery(d: ChatData, e: Entities): { blocks: Block[]; found: number; codes: string[] } | undefined {
  const t = d.themes.find((x) => x.id === e.theme)
  if (!t) return undefined
  const read = d.people.filter((p) => p.delivery[t.id])
  if (!read.length) return undefined
  const rows: CountRow[] = FIT_ORDER.map((fit) => { const ps = read.filter((p) => p.delivery[t.id].fit === fit); return { label: fit, n: ps.length, of: read.length, who: who(ps) } }).filter((r) => r.n > 0)
  const index = new Map(d.quotes.map((q) => [q.id, q]))
  const moments: QuoteItem[] = read.filter((p) => [FIT_LABEL['Pulls against'], FIT_LABEL.Uncertain].includes(p.delivery[t.id].fit)).flatMap((p) => { const x = index.get(p.delivery[t.id].quoteId ?? ''); return x ? [{ ...x, note: `${p.delivery[t.id].fit}${p.delivery[t.id].reason ? `: ${p.delivery[t.id].reason}` : ''}` }] : [] })
  const blocks: Block[] = [{ type: 'text', text: `${rows.map((r, i) => (i === 0 ? `${r.n} of ${read.length} people read on “${t.name}” ${r.label}` : `${r.n} ${r.label}`)).join(', ').replace(/, ([^,]*)$/, ' and $1')}.` }, { type: 'counts', title: `Delivery on “${t.name}”`, rows }]
  if (moments.length) blocks.push({ type: 'quotes', items: moments.slice(0, 3), total: moments.length, all: moments, codes: [] })
  return { blocks, found: moments.length, codes: t.codeIds }
}

function nearby(d: ChatData, ix: Index, q: string): string[] {
  const qt = new Set(tokens(q))
  const s = d.codes.map((c) => ({ c, n: [...ix.codeTokens.get(c.id)!].filter((t) => qt.has(t)).length })).sort((a, b) => b.n - a.n || b.c.people - a.c.people || a.c.id.localeCompare(b.c.id))
  return s.slice(0, 3).map((x) => x.c.name)
}

const noResult = (d: ChatData, ix: Index, q: string): Block => ({ type: 'noResult', text: 'I found nothing in the accepted sessions about that.', nearby: nearby(d, ix, q) })

// ─── routing ────────────────────────────────────────────────────────────────

const REFUSE_ADVICE = /\b(should|recommend|launch|best|predict|will it sell|worth)\b/
const REFUSE_OUTSIDE = /\b(other stud(y|ies)|industry|market share|competitor|in general|typical(ly)?|nationwide|nielsen|forecast)\b/
const ASK_CHART = /\b(chart|graph|plot|bars?)\b/
const ASK_COUNT = /\b(how many|count|number of)\b/
const ASK_COMPARE = /\b(compare|versus|vs|differ(ent|ence)?|by segment|between)\b/
const ASK_CONCEPTS = /\b(said,? did|said did and showed|for each flavou?rs?|each flavou?rs?)\b|\bsaid\b.*\bdid\b.*\bshowed\b/
const ASK_DELIVERY = /\b(sound(ed)?|tone|deliver(y|ed)|hesitat\w*|voice)\b/
const FOLLOW_FILTER = /^(and )?(only|just|now)\b|^only\b/

export function answer(question: string, thread: ThreadState, studyId: string): AnswerResult {
  const d = chatDataFor(studyId)
  const empty: AnswerResult = { blocks: [{ type: 'noResult', text: 'There are no accepted sessions to search for this study yet.', nearby: [] }], thread, steps: { sessions: 0, found: 0 } }
  if (!d) return empty
  const ix = indexOf(d)
  const r = raw(question)
  const ent = entitiesOf(d, ix, question)
  const done = (blocks: Block[], intent: Intent, found: number, codes: string[], extra: Partial<NonNullable<ThreadState['last']>> = {}, follow: string[] = []): AnswerResult => {
    const k = codes.length
    const out: Block[] = [...(blocks.some((b) => b.type === 'refusal' || b.type === 'noResult') && !blocks.some((b) => b.type === 'quotes' || b.type === 'counts') ? [] : [scope(d, k)]), ...blocks]
    if (k > 0 || found > 0) out.push({ type: 'howAnswered', lines: [`Searched ${d.people.length} accepted sessions.`, `Codes used: ${codes.map((c) => codeName(d, c)).join(', ') || 'none'}.`, 'Excluded sessions are never searched, counted or quoted.'] })
    const f = follow.filter(Boolean)
    if (f.length) out.push({ type: 'followUps', items: f })
    return { blocks: out, thread: { last: { intent, question, entities: ent.e, filters: extra.filters ?? {}, ...extra } }, steps: { sessions: d.people.length, found } }
  }

  // Follow-ups reuse the turn before.
  const last = thread.last
  if (last && FOLLOW_FILTER.test(r)) {
    const filters: Filters = { ...last.filters, ...(ent.segments[0] ? { segment: ent.segments[0] } : {}), ...(ent.video !== undefined ? { video: ent.video } : {}) }
    if (ent.segments[0] || ent.video !== undefined) return runIntent(d, ix, last.intent, last.question, last.entities, filters, ent.segments, done)
  }
  if (ASK_CHART.test(r)) {
    if (last?.counts) return done([{ type: 'text', text: 'Bars show n of N people.' }, { type: 'chart', title: last.countsTitle ?? 'Counts', bars: last.counts }], 'chart', last.counts.length, (last.entities.concept ? conceptCodes(d, last.entities.concept) : last.entities.codes), { counts: last.counts, countsTitle: last.countsTitle, filters: last.filters, entities: last.entities } as never, ['Only parents', 'Show the quotes behind this'])
    const c = predicateOf(d, ent.e) ? counter(d, ent.e, {}, ent.segments, true) : undefined
    if (c?.rows) return done([...c.blocks, { type: 'chart', title: c.title ?? 'Counts', bars: c.rows }], 'chart', c.rows.length, c.codes, { counts: c.rows, countsTitle: c.title })
    return done([{ type: 'noResult', text: 'There is nothing to chart yet. Ask a counting question first, then ask for a chart.', nearby: [] }], 'none', 0, [])
  }
  if (REFUSE_OUTSIDE.test(r)) return done([{ type: 'refusal', text: 'I only answer from this study’s accepted sessions. I can’t compare with other studies, the industry or general knowledge.' }], 'refusal', 0, [])
  if (REFUSE_ADVICE.test(r)) {
    const only = ent.e.concept
    const ev = conceptCompare(d, only)
    const qf = only ? quoteFinder(d, ix, `${conceptName(d, only)} pick`, { ...ent.e, codes: d.codes.filter((c) => c.id.includes('pick') && tokens(c.name).some((t) => tokens(conceptName(d, only)).includes(t))).map((c) => c.id) }, {}) : { blocks: [], found: 0, codes: [] as string[] }
    return done([{ type: 'refusal', text: 'I can’t tell you what to launch, pick or expect. I report what people said and did. Here is the evidence that bears on it.' }, ...ev.blocks, ...qf.blocks.filter((b) => b.type === 'quotes')], 'refusal', qf.found, ev.codes, { counts: ev.rows, countsTitle: 'Said, did and showed' }, ['As a chart', 'Only parents'])
  }
  return runIntent(d, ix, pickIntent(r, ent), question, ent.e, { ...(ent.segments.length === 1 && !ASK_COMPARE.test(r) && !ASK_COUNT.test(r) ? { segment: ent.segments[0] } : {}), ...(ent.video !== undefined ? { video: ent.video } : {}) }, ent.segments, done)
}

function pickIntent(r: string, ent: ReturnType<typeof entitiesOf>): Intent {
  if (ASK_CONCEPTS.test(r)) return 'concepts'
  if (ASK_DELIVERY.test(r) && ent.e.theme) return 'delivery'
  if (ASK_COUNT.test(r)) return 'count'
  if (ASK_COMPARE.test(r) || ent.segments.length === 2) return 'compare'
  return 'quotes'
}

type Done = (blocks: Block[], intent: Intent, found: number, codes: string[], extra?: Partial<NonNullable<ThreadState['last']>>, follow?: string[]) => AnswerResult

function runIntent(d: ChatData, ix: Index, intent: Intent, question: string, e: Entities, f: Filters, asked: string[], done: Done): AnswerResult {
  const q = question
  if (intent === 'concepts') { const c = conceptCompare(d, e.concept && !/each/.test(raw(q)) ? e.concept : undefined); return done(c.blocks, 'concepts', c.rows.length, c.codes, { counts: c.rows, countsTitle: 'Said, did and showed', filters: f }, ['As a chart', 'Only on video']) }
  if (intent === 'delivery') { const x = delivery(d, e); if (x) return done(x.blocks, 'delivery', x.found, x.codes, { filters: f }, ['Only on video', 'Why do people say this?']) }
  if (intent === 'count' || intent === 'compare') {
    const c = counter(d, e, f, asked, intent === 'compare')
    return done(c.blocks, intent, c.rows?.length ?? 0, c.codes, { counts: c.rows, countsTitle: c.title, filters: f }, c.rows ? ['As a chart', f.segment ? 'Compare parents and adults without children' : 'Only parents'] : [])
  }
  const x = quoteFinder(d, ix, q, e, f)
  if (!x.blocks.length) return done([noResult(d, ix, q)], 'none', 0, [], { filters: f })
  return done(x.blocks, 'quotes', x.found, x.codes, { filters: f }, ['Only parents', 'Only on video', 'How many people said this?'])
}

/** Suggested questions drawn from the study's real items. */
export function suggestionsFor(studyId: string): { group: string; items: string[] }[] {
  const d = chatDataFor(studyId)
  if (!d) return []
  if (studyId === 'ice-cream-flavours')
    return [
      { group: 'Find quotes', items: ['Why do people go back to their usual flavour?', 'Should we launch Mango Lassi?'] },
      { group: 'Count and compare', items: ['How many parents picked Cookie Dough Crunch first?', 'Said, did and showed for each flavour', 'How did people sound on the safe choice?'] },
      { group: 'Show a chart', items: ['Chart how many parents and adults picked Cookie Dough Crunch first'] },
    ]
  const top = [...d.codes].sort((a, b) => b.people - a.people || a.id.localeCompare(b.id))
  const th = d.themes[0]
  return [
    { group: 'Find quotes', items: top.slice(0, 2).map((c) => `Why do people say ${lowerFirst(c.name)}?`) },
    { group: 'Count and compare', items: [top[0] ? `How many people said ${lowerFirst(top[0].name)}?` : '', th ? `How did people sound on ${lowerFirst(th.name)}?` : ''].filter(Boolean) },
  ].map((g) => ({ ...g, items: g.items.slice(0, 3) }))
}

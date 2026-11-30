// The mock answer engine: deterministic, pure, no network, no model. It stands in for real retrieval, so everything it says is built from the
// person table (data.ts) and the quote index, and every number is computed there. Each answer opens with a short reasoned lead whose
// numbers are fact slots. A question that finds no evidence gets an honest "nothing found", never an answer from general knowledge.
import { FIT_LABEL } from '@/config/delivery'
import { numberWords } from '@/state/narration'
import { PLAIN, REASONS } from './chatPack'
import { chatDataFor } from './data'
import { fisherExact } from './fisher'
import { codeLinks, conceptLink, momentLinks, sourcesBlock, themeLink } from './sources'
import { lowerFirst, raw, tokens } from './text'
import { themeMap } from './themeMap'
import type { AnswerResult, Block, ChatData, ConceptVis, CountRow, Entities, Filters, Intent, Person, QuoteItem, ReasonState, SourceLink, TestState, ThreadState } from './types'

const SPLIT = 'Split across codes'
const FIT_ORDER = [FIT_LABEL.Matches, FIT_LABEL['Pulls against'], FIT_LABEL.Uncertain, SPLIT]
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const listOf = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many)
const words = (n: number) => (n <= 20 ? numberWords(n) : String(n))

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
  const t = new Set(tokens(q))
  for (const g of d.segments) {
    const ws = tokens(`${g.label} ${g.noun}`).filter((w) => !['without', 'kid', 'owner'].includes(w))
    const nonParent = /\bnon ?parents?\b/.test(r) && g.key !== 'Parent'
    if (nonParent || (ws.some((w) => t.has(w)) && !(/\bnon ?parents?\b/.test(r) && g.key === 'Parent'))) out.push(g.key)
  }
  return out
}

function entitiesOf(d: ChatData, ix: Index, q: string): { e: Entities; segments: string[]; video?: boolean } {
  const qt = tokens(q)
  const segWords = new Set(d.segments.flatMap((g) => tokens(`${g.label} ${g.noun}`)).filter((w) => !['without', 'kid', 'owner'].includes(w)))
  const content = qt.filter((t) => !segWords.has(t))
  const concept = d.concepts.find((c) => tokens(c.name).some((t) => content.includes(t)))?.id
  const scored = d.codes.map((c) => ({ id: c.id, score: [...ix.codeTokens.get(c.id)!].reduce((n, t) => n + (content.includes(t) ? ix.idf(t) : 0), 0) + (tokens(c.name).filter((t) => content.includes(t)).length ? 1 : 0) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
  const top = scored[0]?.score ?? 0
  const codes = scored.filter((x) => x.score >= Math.max(1.5, top * 0.6)).slice(0, 3).map((x) => x.id)
  const themeScored = d.themes.map((t) => ({ id: t.id, score: [...ix.themeTokens.get(t.id)!].reduce((n, w) => n + (content.includes(w) ? ix.idf(w) + 1 : 0), 0) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score)
  const r = raw(q)
  const video = /\bon video\b|\bonly video\b|\bwith video\b/.test(r) ? true : /\baudio only\b/.test(r) ? false : undefined
  const predicate = concept ? (/\b(chose|choose|choice|take home|took|did)\b/.test(r) ? 'did' : /\b(warm|reaction|react|showed|face)\b/.test(r) ? 'warmest' : 'said') : undefined
  return { e: { concept, codes, theme: themeScored[0] && themeScored[0].score >= 1.5 ? themeScored[0].id : undefined, predicate }, segments: segmentOfQuestion(d, q), video }
}

// ─── helpers over the person table ──────────────────────────────────────────

const who = (ps: Person[]) => ps.map((p) => ({ id: p.id, segment: p.segmentLabel }))
const segLabel = (d: ChatData, key: string) => d.segments.find((g) => g.key === key)?.label ?? key
const segNoun = (d: ChatData, key: string) => d.segments.find((g) => g.key === key)?.noun ?? key
const conceptName = (d: ChatData, id?: string) => d.concepts.find((c) => c.id === id)?.name ?? ''
const codeName = (d: ChatData, id: string) => d.codes.find((c) => c.id === id)?.name ?? id
const conceptCodes = (d: ChatData, id?: string) => (id ? d.codes.filter((c) => tokens(c.name).some((t) => tokens(conceptName(d, id)).includes(t))).map((c) => c.id) : [])
const scope = (d: ChatData, k: number): Block => ({ type: 'scope', sessions: d.people.length, codes: k, text: `Searched ${d.people.length} accepted ${plural(d.people.length, 'session')} · matched ${k} accepted ${plural(k, 'code')}` })
const isPlain = (d: ChatData) => !!PLAIN[d.studyId]
const plainOf = (d: ChatData, codeId: string) => PLAIN[d.studyId]?.[codeId]
/** A proportion in words, by rule: all, most (more than half), half (exactly half), fewer than half, none. */
export const prop = (n: number, of: number) => (n === of ? 'All' : n === 0 ? 'None' : n * 2 > of ? 'Most' : n * 2 === of ? 'Half' : 'Fewer than half')
const pValue = (p: number) => (p < 0.005 ? 'p < 0.01' : `p = ${p.toFixed(2)}`)

type Pred = { test: (p: Person) => boolean; base: (p: Person) => boolean; phrase: string; /** What they did, in words, and how it was measured. */ x: string; measure: string; codes: string[]; baseNote?: string }
function predicateOf(d: ChatData, e: Entities): Pred | undefined {
  const N = d.people.length
  if (e.concept) {
    const c = conceptName(d, e.concept)
    if (e.predicate === 'did') return { test: (p) => p.did === e.concept, base: () => true, phrase: `chose ${c} to take home`, x: `chose ${c}`, measure: ' to take home', codes: [] }
    if (e.predicate === 'warmest') { const v = d.people.filter((p) => p.video).length; return { test: (p) => p.warmest === e.concept, base: (p) => p.video, phrase: `had their warmest first reaction at ${c}`, x: `had their warmest first reaction at ${c}`, measure: ', among people on video', codes: [], baseNote: v < N ? `Showed counts the ${v} of ${N} people who were on video.` : undefined } }
    return { test: (p) => p.said === e.concept, base: () => true, phrase: `picked ${c} first`, x: `picked ${c}`, measure: ' as their first pick', codes: [] }
  }
  if (e.codes.length) {
    const id = e.codes[0]; const code = d.codes.find((c) => c.id === id)
    const asked = new Set(code?.asked ?? d.people.map((p) => p.id))
    const plain = plainOf(d, id)
    return { test: (p) => p.codes.includes(id), base: (p) => asked.has(p.id), phrase: plain ?? `said something coded as “${codeName(d, id)}”`, x: plain ?? `said something coded as “${codeName(d, id)}”`, measure: '', codes: [id], baseNote: asked.size < N ? `This question was asked of ${asked.size} of the ${N} people; ${N - asked.size} ${N - asked.size === 1 ? 'wasn’t' : 'weren’t'} asked.` : undefined }
  }
  if (e.theme) { const t = d.themes.find((x) => x.id === e.theme)!; return { test: (p) => p.codes.some((c) => t.codeIds.includes(c)), base: () => true, phrase: `spoke to the theme “${t.name}”`, x: `spoke to the theme “${t.name}”`, measure: '', codes: t.codeIds } }
  return undefined
}

// ─── quotes: one per person, the best first ─────────────────────────────────

function personQuotes(d: ChatData, ix: Index, qt: string[], e: Entities, f: Filters, force?: string[]): QuoteItem[] {
  const people = new Map(d.people.map((p) => [p.id, p]))
  const segWords = new Set(d.segments.flatMap((g) => tokens(`${g.label} ${g.noun}`)).filter((w) => !['without', 'kid', 'owner'].includes(w)))
  const t = qt.filter((x) => !segWords.has(x))
  const want = force ?? e.codes
  const scored = d.quotes
    .filter((x) => people.has(x.participantId) && (f.segment ? x.segment === f.segment : true) && (f.video === undefined ? true : people.get(x.participantId)!.video === f.video))
    .map((x) => {
      const own = new Set(tokens(x.text))
      const topics = new Set(x.codeIds.flatMap((c) => [...(ix.codeTokens.get(c) ?? [])]))
      const s = t.reduce((n, w) => n + (own.has(w) ? ix.idf(w) : 0) + (topics.has(w) ? ix.idf(w) * 0.7 : 0), 0) + (x.codeIds.some((c) => want.includes(c)) ? 3 : 0) + (force ? 1 : 0)
      return { q: x, s }
    })
    .filter((x) => x.s >= 1.5)
    .sort((a, b) => b.s - a.s || a.q.id.localeCompare(b.q.id))
  if (!scored.length) return []
  const floor = scored[0].s * 0.45
  const seen = new Set<string>()
  return scored.filter((x) => x.s >= floor).filter((x) => (seen.has(x.q.participantId) ? false : (seen.add(x.q.participantId), true))).map((x) => x.q)
}

const INLINE = 2

function quoteBlocks(d: ChatData, all: QuoteItem[], limit = INLINE): Block[] {
  if (!all.length) return []
  const codes = [...new Set(all.slice(0, limit).flatMap((x) => x.codeIds))].map((id) => ({ id, name: codeName(d, id) }))
  const out: Block[] = [{ type: 'quotes', items: all.slice(0, limit), more: Math.max(0, all.length - limit), all, codes }]
  if (all.slice(0, limit).some((x) => x.uncoded)) out.push({ type: 'notCodedYet', text: 'A moment marked “not coded yet” is not under any accepted code, so it counts toward no theme and no number. It is invented mock data for this prototype.' })
  return out
}

// ─── the answers ────────────────────────────────────────────────────────────

type Done = (blocks: Block[], intent: Intent, found: number, codes: string[], extra?: Partial<NonNullable<ThreadState['last']>>, follow?: string[], links?: SourceLink[]) => AnswerResult

function counter(d: ChatData, e: Entities, f: Filters, asked: string[], compare: boolean) {
  const pr = predicateOf(d, e)
  const pool = d.people.filter((p) => (f.video === undefined ? true : p.video === f.video))
  if (!pr) {
    const label = f.video === true ? 'on video' : f.video === false ? 'audio-only' : 'in the accepted sessions'
    const row: CountRow = { label: cap(label), n: pool.length, of: d.people.length, who: who(pool) }
    return { lead: `${row.n} of ${row.of} people are ${label}.`, rows: [row], title: 'People', phrase: label, codes: [] as string[], test: undefined as Block | undefined, state: undefined as TestState | undefined, pred: undefined as Pred | undefined }
  }
  const base = pool.filter(pr.base)
  const groups = f.segment ? [f.segment] : asked.length || compare ? [...new Set([...asked, ...d.segments.map((g) => g.key)])].slice(0, 2) : []
  const rows: CountRow[] = groups.length
    ? groups.map((g) => { const b = base.filter((p) => p.segment === g); const hit = b.filter(pr.test); return { label: segLabel(d, g), n: hit.length, of: b.length, who: who(hit) } })
    : [(() => { const hit = base.filter(pr.test); return { label: 'People', n: hit.length, of: base.length, who: who(hit) } })()]
  const plain = isPlain(d)
  const one = (r: CountRow) => (r.label === 'People' ? 'people' : r.label.toLowerCase())
  let lead = ''
  let test: Block | undefined
  let state: TestState | undefined
  if (rows.length === 2) {
    const p = fisherExact(rows[0].n, rows[0].of - rows[0].n, rows[1].n, rows[1].of - rows[1].n)
    const small = rows.some((r) => r.of < 10)
    const sa = rows[0].of ? rows[0].n / rows[0].of : 0, sb = rows[1].of ? rows[1].n / rows[1].of : 0
    if (plain) {
      lead = `${prop(rows[0].n, rows[0].of)} of the ${rows[0].of} ${one(rows[0])} ${pr.x}${pr.measure}. Among ${one(rows[1])} it was ${rows[1].n} of ${rows[1].of}, ${sb < sa ? 'a smaller share' : sb > sa ? 'a larger share' : 'the same share'}.`
      lead += p >= 0.05 ? (small ? ' With groups this small, the gap could be chance. This is directional.' : ' At this size, the gap could be chance.') : ' The gap is unlikely to be chance.'
    } else {
      lead = `${rows[0].n} of ${rows[0].of} ${one(rows[0])} ${pr.phrase}, against ${rows[1].n} of ${rows[1].of} ${one(rows[1])}. ${p >= 0.05 ? 'The gap could be chance at this size.' : 'The gap is unlikely to be chance.'}`
    }
    const detail = `Fisher's exact test comparing ${rows[0].label} and ${rows[1].label} on who ${pr.x}${pr.measure}: ${pValue(p)}`
    test = { type: 'test', line: plain ? detail : `Fisher's exact test, ${pValue(p)}`, p, directional: small }
    state = { p, a: rows[0].label, b: rows[1].label, ns: [rows[0].n, rows[0].of - rows[0].n, rows[1].n, rows[1].of - rows[1].n], measure: `${pr.x}${pr.measure}` }
  } else lead = plain ? `${rows[0].n} of ${rows[0].of} ${one(rows[0])} ${pr.x}${pr.measure}.` : `${rows[0].n} of ${rows[0].of} ${one(rows[0])} ${pr.phrase}.`
  if (plain && pr.baseNote) lead += ` ${pr.baseNote}`
  return { lead, rows, title: cap(pr.phrase), phrase: pr.phrase, codes: e.concept ? conceptCodes(d, e.concept) : pr.codes, test, state, pred: pr }
}

function quoteAnswer(d: ChatData, ix: Index, q: string, e: Entities, f: Filters, force?: string[]) {
  let all = personQuotes(d, ix, tokens(q), e, f, force)
  if (!all.length) return undefined
  const topId = force?.length ? force.map((id) => ({ id, n: all.filter((x) => x.codeIds.includes(id)).length })).sort((a, b) => b.n - a.n)[0]?.id : all[0].codeIds.find((c) => (force ?? e.codes).includes(c)) ?? all[0].codeIds[0]
  const top = d.codes.find((c) => c.id === topId)
  const plain = isPlain(d)
  // In plain voice the answer is about the people in the code, so a quote from someone outside it is not counted.
  if (plain && top) all = all.filter((x) => x.codeIds.includes(top.id))
  const pool = d.people.filter((p) => (f.segment ? p.segment === f.segment : true) && (f.video === undefined ? true : p.video === f.video))
  const parts: string[] = []
  const who2 = f.segment ? segNoun(d, f.segment) : 'people'
  if (top) {
    const hit = pool.filter((p) => p.codes.includes(top.id))
    const phrase = plain ? plainOf(d, top.id) : undefined
    parts.push(plain && phrase ? `${hit.length} of the ${pool.length} ${who2} ${phrase}.` : `${hit.length} of ${pool.length} ${who2} said something coded as “${top.name}”.`)
    if (!f.segment) { const bits = d.segments.map((g) => ({ g, k: hit.filter((p) => p.segment === g.key).length })); const who1 = (b: (typeof bits)[number]) => `${b.k} ${b.k === 1 ? `was ${/^[aeiou]/i.test(b.g.one) ? 'an' : 'a'} ${b.g.one}` : `were ${b.g.noun}`}`; parts.push(`${who1(bits[0])} and ${who1(bits[1])}.`) }
  } else parts.push(`${all.length} of ${pool.length} ${who2} said something about this in a moment that no accepted code covers yet.`)
  const shown = Math.min(INLINE, all.length)
  parts.push(`Here ${shown === 1 ? 'is' : 'are'} ${words(shown)} of them.`)
  const codes = top ? [top.id] : []
  const hitBy = (g: string) => d.people.filter((p) => p.segment === g)
  const counts = top ? { rows: d.segments.map((g) => { const b = hitBy(g.key); const hit = b.filter((p) => p.codes.includes(top.id)); return { label: g.label, n: hit.length, of: b.length, who: who(hit) } }), title: plain && plainOf(d, top.id) ? cap(`${plainOf(d, top.id)}`) : `Said “${top.name}”` } : undefined
  return { lead: parts.join(' '), all, codes, counts, top }
}

function conceptAnswer(d: ChatData, only?: string): { blocks: Block[]; rows: ConceptVis[]; counts: CountRow[]; codes: string[] } {
  const list = d.concepts.filter((c) => !only || c.id === only)
  const rows: ConceptVis[] = list.map((c) => {
    const said = d.people.filter((p) => p.said === c.id), did = d.people.filter((p) => p.did === c.id), sh = d.people.filter((p) => p.warmest === c.id)
    return { id: c.id, letter: c.letter, name: c.name, match: c.match, measures: [
      { key: 'said', label: 'Said', n: said.length, of: c.said?.of ?? d.people.length, who: who(said) },
      { key: 'did', label: 'Did', n: did.length, of: c.did?.of ?? d.people.length, who: who(did) },
      { key: 'showed', label: 'Showed', n: sh.length, of: c.showed.of, basis: `of ${c.showed.of} on video`, who: who(sh) },
    ] }
  })
  const agree = list.filter((c) => c.match === 'Agrees').map((c) => c.name), differ = list.filter((c) => c.match !== 'Agrees').map((c) => c.name)
  const lead = only ? `For ${list[0].name}, said, did and showed ${agree.length ? 'agree' : 'differ'}.` : [agree.length ? `The three measures agree for ${listOf(agree)}.` : '', differ.length ? `They differ for ${listOf(differ)}.` : ''].filter(Boolean).join(' ')
  const counts: CountRow[] = rows.flatMap((r) => r.measures.map((m) => ({ label: `${r.name}: ${m.label.toLowerCase()}`, n: m.n, of: m.of, who: m.who })))
  return { blocks: [{ type: 'lead', text: lead }, { type: 'concepts', rows }], rows, counts, codes: [...new Set(list.flatMap((c) => conceptCodes(d, c.id)))] }
}

function deliveryAnswer(d: ChatData, e: Entities) {
  const t = d.themes.find((x) => x.id === e.theme)
  if (!t) return undefined
  const read = d.people.filter((p) => p.delivery[t.id])
  if (!read.length) return undefined
  const by = (fit: string) => read.filter((p) => p.delivery[t.id].fit === fit)
  const matched = by(FIT_LABEL.Matches), off = by(FIT_LABEL['Pulls against']), hes = by(FIT_LABEL.Uncertain), split = by(SPLIT)
  const bits = [off.length ? `${off.length} sounded flat or tense` : '', hes.length ? `${hes.length} hesitated` : '', split.length ? `${split.length} ${plural(split.length, 'was', 'were')} split across codes` : ''].filter(Boolean)
  const lead = [`${t.n} of ${t.of} people who raised “${t.name}” spoke ${t.side === 'for' ? 'in favour of' : 'against'} it.`, `For ${matched.length} of the ${read.length}, how they sounded matched what they said.`, bits.length ? `${bits.join(' and ')}.` : ''].filter(Boolean).join(' ')
  const index = new Map(d.quotes.map((q) => [q.id, q]))
  const moments: QuoteItem[] = [...off, ...hes].flatMap((p) => { const x = index.get(p.delivery[t.id].quoteId ?? ''); return x ? [{ ...x, note: `${p.delivery[t.id].fit}${p.delivery[t.id].reason ? `. ${p.delivery[t.id].reason}` : ''}` }] : [] })
  const rows: CountRow[] = FIT_ORDER.map((fit) => { const ps = by(fit); return { label: fit, n: ps.length, of: read.length, who: who(ps) } }).filter((r) => r.n > 0)
  return { lead, moments, rows, codes: t.codeIds, theme: t }
}

/** Why-answers: the reason groups for one accepted code (hand-labelled mock, see chatPack.ts), with exact counts that sum to the people in the code. */
function reasonAnswer(d: ChatData, ix: Index, question: string, e: Entities, f: Filters) {
  const codeId = e.codes[0]
  const behaviour = codeId ? plainOf(d, codeId) : undefined
  if (!codeId || !behaviour) return undefined
  const defs = REASONS[d.studyId]?.[codeId]
  const pool = d.people.filter((p) => (f.segment ? p.segment === f.segment : true) && (f.video === undefined ? true : p.video === f.video))
  const mine = new Set(pool.filter((p) => p.codes.includes(codeId)).map((p) => p.id))
  const byId = new Map(d.quotes.map((q) => [q.id, q]))
  const groups = (defs ?? []).map((g) => ({ label: g.label, quotes: g.quoteIds.map((id) => byId.get(id)).filter((q): q is QuoteItem => !!q && mine.has(q.participantId)).sort((a, b) => a.id.localeCompare(b.id)) })).filter((g) => g.quotes.length).sort((a, b) => b.quotes.length - a.quotes.length || a.label.localeCompare(b.label))
  const who2 = f.segment ? segNoun(d, f.segment) : 'people'
  if (!groups.length) {
    const x = quoteAnswer(d, ix, question, e, f)
    return { blocks: [{ type: 'lead' as const, text: 'People didn’t give a reason I can point to. Here is what they said about it.' }, ...(x ? quoteBlocks(d, x.all) : [])], codes: [codeId], state: undefined, counts: undefined, title: '', follow: ['Show as a chart'].concat(f.segment ? [] : [`Only ${d.segments[0].noun}`]), all: x?.all ?? [] }
  }
  const n = mine.size
  const note = (g: (typeof groups)[number]) => { const segs = new Set(g.quotes.map((q) => q.segment)); return g.quotes.length >= 2 && segs.size === 1 && !f.segment ? `, all of them ${segNoun(d, g.quotes[0].segment)},` : '' }
  const sentences = groups.map((g) => (g.quotes.length === n ? `${n === 2 ? 'Both' : `All ${n}`} said ${g.label}.` : `${g.quotes.length} of the ${n}${note(g)} said ${g.label}.`))
  const lead = `${n} of the ${pool.length} ${who2} ${behaviour}, and they gave ${groups.length === 1 ? 'one reason' : `${words(groups.length)} reasons`}. ${sentences.join(' ')}`
  // One quote per reason group inline (the two biggest groups), then everyone else, one per person.
  const shown = groups.slice(0, INLINE).map((g) => g.quotes[0])
  const rest = groups.flatMap((g) => g.quotes).filter((q) => !shown.includes(q))
  const all = [...shown, ...rest]
  const state: ReasonState = { codeId, behaviour, n, groups: groups.map((g) => ({ label: g.label, ids: g.quotes.map((q) => q.participantId) })) }
  const rows: CountRow[] = groups.map((g) => ({ label: cap(g.label), n: g.quotes.length, of: n, who: who(g.quotes.map((q) => d.people.find((p) => p.id === q.participantId)!)) }))
  const code = d.codes.find((c) => c.id === codeId)!
  const blocks: Block[] = [{ type: 'lead', text: lead }, { type: 'quotes', items: shown, more: all.length - shown.length, all, codes: [{ id: code.id, name: code.name }] }, { type: 'reasonTag' }]
  const other = f.segment ? d.segments.find((g) => g.key !== f.segment) : d.segments[0]
  return { blocks, codes: [codeId], state, counts: rows, title: `Why they ${behaviour}`, follow: [other ? `Only ${other.noun}` : '', `Count the people who said ${groups[0].label}`, 'Show as a chart'].filter(Boolean), all }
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
const ASK_MAP = /\b(theme map|map of (the )?themes|show (me )?(the )?themes|what themes|themes? (map|bubbles?))\b/
const ASK_REASON = /\b(why|reasons?|because|what makes?|how come)\b/
const FUZZY_VERB = /\b(like[ds]?|love[ds]?|hate[ds]?|prefer(red)?|want(ed)?)\b/
const FOLLOW_GAP = /^is that gap real\??$/
const FOLLOW_REASON = /^count the people who said (.+)$/
const FOLLOW_FILTER = /^(and )?(only|just|now)\b|^only\b/
const FOLLOW_WHO = /^show who\b/
const FOLLOW_QUOTES = /^show (me )?(the )?quotes\b/
const FOLLOW_COMPARE = /^compare segments?\b/
const INTENT_WORDS = /\b(how many|count|number|chart|graph|compare|said|did|showed|sound|quote|why|should|recommend|show|only|theme)\b/

export function answer(question: string, thread: ThreadState, studyId: string): AnswerResult {
  const d = chatDataFor(studyId)
  const empty: AnswerResult = { blocks: [{ type: 'noResult', text: 'There are no accepted sessions to search for this study yet.', nearby: [] }], thread, steps: { sessions: 0, found: 0 } }
  if (!d) return empty
  const ix = indexOf(d)
  const r = raw(question)
  const ent = entitiesOf(d, ix, question)
  const done: Done = (blocks, intent, found, codes, extra = {}, follow = [], links = []) => {
    const out: Block[] = [...blocks]
    if (links.length) out.push(sourcesBlock(links))
    if (!blocks.some((b) => b.type === 'noResult' || b.type === 'clarify')) out.push(scope(d, codes.length))
    if (follow.length) out.push({ type: 'followUps', items: follow })
    return { blocks: out, thread: { last: { intent, question, entities: extra.entities ?? ent.e, filters: extra.filters ?? {}, counts: extra.counts, countsTitle: extra.countsTitle, reason: extra.reason, test: extra.test } }, steps: { sessions: d.people.length, found } }
  }
  const last = thread.last

  if (last?.test && FOLLOW_GAP.test(r)) {
    const t = last.test
    const small = t.ns[0] + t.ns[1] < 10 || t.ns[2] + t.ns[3] < 10
    return done([{ type: 'lead', text: `Fisher's exact test asks how often a gap this big would appear by chance if ${t.a} and ${t.b} were really alike. Here p = ${t.p.toFixed(2)}, about ${Math.round(t.p * 100)} times in 100. ${t.p >= 0.05 ? 'That is above the usual 0.05 line, so chance cannot be ruled out.' : 'That is below the usual 0.05 line, so chance is unlikely.'}${small ? ' The groups are small, so read it as directional.' : ''}` }], 'count', 0, [], { counts: last.counts, countsTitle: last.countsTitle, entities: last.entities, filters: last.filters, test: last.test }, ['Show who', 'As a chart'])
  }
  if (last?.reason && FOLLOW_REASON.test(r)) {
    const label = raw(question).replace(/^count the people who said /, '')
    const g = last.reason.groups.find((x) => raw(x.label) === label)
    if (g) {
      const qs = d.quotes.filter((q) => g.ids.includes(q.participantId) && q.codeIds.includes(last.reason!.codeId))
      return done([{ type: 'lead', text: `${g.ids.length} of the ${last.reason.n} people who ${last.reason.behaviour} said ${g.label}.` }, { type: 'whoLine', rows: [{ label: cap(g.label), n: g.ids.length, of: last.reason.n, who: g.ids.map((id) => ({ id, segment: d.people.find((p) => p.id === id)?.segmentLabel ?? '' })) }] }, ...quoteBlocks(d, qs)], 'reason', qs.length, [last.reason.codeId], { reason: last.reason, counts: last.counts, countsTitle: last.countsTitle, entities: last.entities, filters: last.filters }, ['Only parents', 'Show as a chart'], codeLinks(d, [last.reason.codeId]))
    }
  }
  if (last && last.intent !== 'themeMap' && last.intent !== 'none' && FOLLOW_FILTER.test(r)) {
    const filters: Filters = { ...last.filters, ...(ent.segments[0] ? { segment: ent.segments[0] } : {}), ...(ent.video !== undefined ? { video: ent.video } : {}) }
    if (ent.segments[0] || ent.video !== undefined) return run(d, ix, done, last.intent, last.question, last.entities, filters, ent.segments)
  }
  if (last?.counts && FOLLOW_WHO.test(r)) return done([{ type: 'lead', text: 'Here are the people behind each count.' }, { type: 'who', rows: last.counts }], 'count', last.counts.length, [], { counts: last.counts, countsTitle: last.countsTitle, entities: last.entities, filters: last.filters }, ['As a chart', 'Show the quotes'])
  if (last && FOLLOW_QUOTES.test(r)) {
    const codes = last.entities.concept ? conceptCodes(d, last.entities.concept) : last.entities.codes
    const x = quoteAnswer(d, ix, last.question, last.entities, last.filters, codes.length ? codes : undefined)
    if (x) return done([{ type: 'lead', text: x.lead }, ...quoteBlocks(d, x.all)], 'quotes', x.all.length, x.codes, { filters: last.filters, counts: x.counts?.rows, countsTitle: x.counts?.title, entities: last.entities }, ['Only parents', 'Show as a chart'], [...codeLinks(d, x.codes), ...momentLinks(x.all)])
  }
  if (last && FOLLOW_COMPARE.test(r)) return run(d, ix, done, 'compare', last.question, last.entities, last.filters.video === undefined ? {} : { video: last.filters.video }, [])
  if (ASK_CHART.test(r)) {
    const lastQuotes = last?.counts
    if (lastQuotes) { const rows = lastQuotes; return done([{ type: 'lead', text: rows.length > 1 ? 'Here is the chart for each group.' : 'Here is the chart.' }, { type: 'chart', title: last.countsTitle ?? 'Counts', bars: withBarQuotes(d, rows, last.entities) }], 'chart', rows.length, last.entities.concept ? conceptCodes(d, last.entities.concept) : last.entities.codes, { counts: rows, countsTitle: last.countsTitle, entities: last.entities, filters: last.filters }, ['Show the quotes', 'Compare segments'], last.entities.concept ? conceptLink(d, last.entities.concept) : codeLinks(d, last.entities.codes)) }
    const c = predicateOf(d, ent.e) ? counter(d, ent.e, {}, ent.segments, true) : undefined
    if (c && c.pred) return done([{ type: 'lead', text: c.rows.length > 1 ? 'Here is the chart for each group.' : 'Here is the chart.' }, { type: 'chart', title: c.title, bars: withBarQuotes(d, c.rows, ent.e) }], 'chart', c.rows.length, c.codes, { counts: c.rows, countsTitle: c.title }, ['Show the quotes', 'Compare segments'], ent.e.concept ? conceptLink(d, ent.e.concept) : codeLinks(d, c.codes))
    return done([{ type: 'noResult', text: 'There is nothing to chart yet. Ask a counting question first, then ask for a chart.', nearby: [] }], 'none', 0, [])
  }
  if (REFUSE_OUTSIDE.test(r)) return done([{ type: 'refusal', text: 'I only answer from this study’s accepted sessions. I can’t compare with other studies, the industry or general knowledge.' }], 'refusal', 0, [])
  if (REFUSE_ADVICE.test(r)) {
    const only = ent.e.concept
    const list = d.concepts.filter((c) => !only || c.id === only)
    const sentences = list.map((c) => { const said = d.people.filter((p) => p.said === c.id).length, did = d.people.filter((p) => p.did === c.id).length, sh = d.people.filter((p) => p.warmest === c.id).length; return `${sh} of ${c.showed.of} people on video had their warmest first reaction at ${c.name}, ${said} of ${c.said?.of ?? d.people.length} picked it first and ${did} of ${c.did?.of ?? d.people.length} chose it to take home.` })
    const x = only ? quoteAnswer(d, ix, `${conceptName(d, only)} pick`, { ...ent.e, codes: conceptCodes(d, only) }, {}, conceptCodes(d, only)) : undefined
    const quotes = x ? x.all.slice(0, 1) : []
    // With no flavour named, the evidence is the Said, did and showed rows rather than a long paragraph.
    const vis = conceptAnswer(d, only)
    const evidence: Block[] = only ? quoteBlocks(d, x?.all ?? [], 1) : [vis.blocks[1]]
    const another = d.concepts[1] ?? d.concepts[0]
    return done([{ type: 'refusal', text: only ? `I can’t recommend a decision, but here is what the study found. ${sentences.join(' ')}` : 'I can’t recommend a decision, but here is what people said, did and showed for each flavour.' }, ...evidence], 'refusal', quotes.length, only ? conceptCodes(d, only) : [], { entities: { ...ent.e, concept: only }, counts: vis.counts, countsTitle: 'Said, did and showed' }, only ? ['Show the quotes', 'Show as a chart'] : ['Show as a chart', another && d.segments[0] ? `Count the ${d.segments[0].noun} who picked ${another.name} first` : ''].filter(Boolean), only ? conceptLink(d, only) : d.concepts.flatMap((c) => conceptLink(d, c.id)))
  }
  if (FUZZY_VERB.test(r) && !ASK_REASON.test(r) && (ent.e.concept || ent.e.codes.length) && isPlain(d)) {
    const c = ent.e.concept ? conceptName(d, ent.e.concept) : ''
    if (c) return done([{ type: 'clarify', text: 'Do you mean who picked it first, or who chose it to take home?', chips: [`Count the people who picked ${c} first`, `Count the people who chose ${c} to take home`] }], 'none', 0, [])
    const code = d.codes.find((x) => x.id === ent.e.codes[0])!
    return done([{ type: 'clarify', text: 'Do you mean who said it, or why they said it?', chips: [`Count the people who said ${lowerFirst(code.name)}`, `Why do people say ${lowerFirst(code.name)}?`] }], 'none', 0, [])
  }
  // A short, vague topic that sits in two or more guide questions gets one clarifying question.
  const content = tokens(question)
  if (!INTENT_WORDS.test(r) && content.length > 0 && content.length <= 2 && ent.e.codes.length >= 2) {
    const byQ = new Map<string, string>()
    for (const id of ent.e.codes) { const c = d.codes.find((x) => x.id === id); if (c && !byQ.has(c.questionId)) byQ.set(c.questionId, c.name) }
    if (byQ.size >= 2) return done([{ type: 'clarify', text: 'Which of these do you mean?', chips: [...byQ.values()].slice(0, 3).map((n) => `What did people say about ${lowerFirst(n)}?`) }], 'none', 0, [])
  }
  if (ASK_MAP.test(r)) {
    const m = themeMap(d)
    if (!m.bubbles.length) return done([noResult(d, ix, question)], 'none', 0, [])
    const top = m.bubbles[0]
    return done([{ type: 'lead', text: `${m.bubbles.length} accepted ${plural(m.bubbles.length, 'theme')} ${plural(m.bubbles.length, 'has', 'have')} 3 or more people. The largest, “${top.name}”, was raised by ${top.people.all.n} of ${top.people.all.of} people.${m.leftOff ? ` ${m.leftOff} ${plural(m.leftOff, 'theme')} with fewer than 3 people ${plural(m.leftOff, 'is', 'are')} left off.` : ''}` }, { type: 'themeMap', map: m }], 'themeMap', m.bubbles.length, [...new Set(d.themes.flatMap((t) => t.codeIds))], { entities: { codes: d.themes.find((t) => t.id === top.id)!.codeIds, theme: top.id }, counts: d.segments.map((g) => ({ label: g.label, n: top.people[g.key].n, of: top.people[g.key].of, who: who(d.people.filter((p) => p.segment === g.key && p.codes.some((c) => d.themes.find((t) => t.id === top.id)!.codeIds.includes(c)))) })), countsTitle: `Raised “${top.name}”` }, ['Show the quotes', 'Show as a chart'], m.bubbles.flatMap((b) => themeLink(d, b.id)).slice(0, 3))
  }
  const intent = pickIntent(r, ent, isPlain(d))
  const filters: Filters = { ...(ent.segments.length === 1 && !ASK_COMPARE.test(r) && !ASK_COUNT.test(r) ? { segment: ent.segments[0] } : {}), ...(ent.video !== undefined ? { video: ent.video } : {}) }
  return run(d, ix, done, intent, question, ent.e, filters, ent.segments)
}

function withBarQuotes(d: ChatData, rows: CountRow[], e: Entities) {
  const codes = e.concept ? conceptCodes(d, e.concept) : e.codes
  return rows.map((row) => {
    const ids = new Set(row.who.map((w) => w.id))
    const seen = new Set<string>()
    const quotes = d.quotes.filter((q) => ids.has(q.participantId) && (codes.length ? q.codeIds.some((c) => codes.includes(c)) : true)).sort((a, b) => a.id.localeCompare(b.id)).filter((q) => (seen.has(q.participantId) ? false : (seen.add(q.participantId), true)))
    return { ...row, quotes }
  })
}

function pickIntent(r: string, ent: ReturnType<typeof entitiesOf>, plain: boolean): Intent {
  if (ASK_CONCEPTS.test(r)) return 'concepts'
  if (plain && ASK_REASON.test(r) && ent.e.codes.length) return 'reason'
  if (ASK_DELIVERY.test(r) && ent.e.theme) return 'delivery'
  if (ASK_COUNT.test(r)) return 'count'
  if (ASK_COMPARE.test(r) || ent.segments.length === 2) return 'compare'
  return 'quotes'
}

function run(d: ChatData, ix: Index, done: Done, intent: Intent, question: string, e: Entities, f: Filters, asked: string[]): AnswerResult {
  const other = d.segments.find((g) => g.key !== f.segment)
  if (intent === 'concepts') {
    const c = conceptAnswer(d, e.concept && !/each/.test(raw(question)) ? e.concept : undefined)
    return done(c.blocks, 'concepts', c.rows.length, c.codes, { counts: c.counts, countsTitle: 'Said, did and showed', filters: f }, ['Show as a chart', d.segments[0] && d.concepts[1] ? `Count the ${d.segments[0].noun} who picked ${d.concepts[1].name} first` : ''].filter(Boolean), d.concepts.flatMap((x) => conceptLink(d, x.id)))
  }
  if (intent === 'reason') {
    const x = reasonAnswer(d, ix, question, e, f)
    if (x) return done(x.blocks, 'reason', x.all.length, x.codes, { filters: f, counts: x.counts, countsTitle: x.title || undefined, reason: x.state }, x.follow, [...codeLinks(d, x.codes), ...momentLinks(x.all)])
  }
  if (intent === 'delivery') {
    const x = deliveryAnswer(d, e)
    if (x) return done([{ type: 'lead', text: x.lead }, ...quoteBlocks(d, x.moments)], 'delivery', x.moments.length, x.codes, { filters: f, counts: x.rows, countsTitle: `Delivery on ${x.theme.name}` }, ['Only on video', 'Show as a chart'], [...themeLink(d, x.theme.id), ...momentLinks(x.moments)])
  }
  if (intent === 'count' || intent === 'compare') {
    const c = counter(d, e, f, asked, intent === 'compare')
    const plain = isPlain(d)
    const blocks: Block[] = [{ type: 'lead', text: c.lead }, plain ? { type: 'whoLine', rows: c.rows } : { type: 'counts', rows: c.rows }, ...(c.test ? [c.test] : [])]
    const otherMeasure = e.concept && c.pred ? (e.predicate === 'did' ? `Count the ${d.segments[0]?.noun ?? 'people'} who picked ${conceptName(d, e.concept)} first` : e.predicate === 'warmest' ? '' : `Count the ${d.segments[0]?.noun ?? 'people'} who chose ${conceptName(d, e.concept)} to take home`) : ''
    const follow = plain ? ['Show who', 'As a chart', c.test ? 'Is that gap real?' : otherMeasure].filter(Boolean) : ['Show who', 'As a chart']
    return done(blocks, intent, c.rows.length, c.codes, { counts: c.rows, countsTitle: c.title, filters: f, test: c.state }, follow, e.concept ? conceptLink(d, e.concept) : codeLinks(d, c.codes))
  }
  const x = quoteAnswer(d, ix, question, e, f)
  if (!x) return done([noResult(d, ix, question)], 'none', 0, [], { filters: f })
  const follow = [f.segment ? (other ? `Only ${other.noun}` : '') : `Only ${d.segments[0].noun}`, 'Show as a chart', x.top ? `Count the people who said ${lowerFirst(x.top.name)}` : ''].filter(Boolean).slice(0, 3)
  return done([{ type: 'lead', text: x.lead }, ...quoteBlocks(d, x.all)], 'quotes', x.all.length, x.codes, { filters: f, counts: x.counts?.rows, countsTitle: x.counts?.title }, follow, [...codeLinks(d, x.codes), ...momentLinks(x.all)])
}

/** Suggested questions drawn from the study's real items. */
export function suggestionsFor(studyId: string): { group: string; items: string[] }[] {
  const d = chatDataFor(studyId)
  if (!d) return []
  if (studyId === 'ice-cream-flavours')
    return [
      { group: 'Find quotes', items: ['Why do people go back to their usual flavour?'] },
      { group: 'Count and compare', items: ['How many parents picked Cookie Dough Crunch first?', 'Said, did and showed for each flavour', 'How did people sound on the safe choice?'] },
      { group: 'Show a chart', items: ['Chart how many parents and adults picked Cookie Dough Crunch first', 'Show the theme map'] },
      { group: 'Test its limits', items: ['Should we launch Mango Lassi?', 'What did people think of the packaging?'] },
    ]
  const top = [...d.codes].sort((a, b) => b.people - a.people || a.id.localeCompare(b.id))
  const th = d.themes[0]
  return [
    { group: 'Find quotes', items: top.slice(0, 2).map((c) => `Why do people say ${lowerFirst(c.name)}?`) },
    { group: 'Count and compare', items: [top[0] ? `How many people said ${lowerFirst(top[0].name)}?` : '', th ? `How did people sound on ${lowerFirst(th.name)}?` : ''].filter(Boolean) },
    { group: 'Show a chart', items: ['Show the theme map'] },
  ].map((g) => ({ ...g, items: g.items.slice(0, 3) }))
}

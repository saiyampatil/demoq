// Ice Cream's report as short prose. The executive summary is three paragraphs and each guide question is one paragraph. Every sentence is a
// template with fact slots, filled from the seed (counts with their bases, segment splits, accepted codes and themes). Nothing is typed in,
// and a sentence whose fact is missing is left out. Other studies never reach this file: it runs only when the study's report pack asks for it.
import { askedOf, peopleOf, themePeople, type Basis, type CodebookDoc } from './codebook'
import type { ConceptRow } from './concepts'
import { numberWords } from './narration'
import { VERDICT_LABEL } from '@/config/delivery'
import { segmentOf, segmentsOf } from '@/mock/studyAnalysis'
import type { QuestionRow, ReportInputs, Accepted, TensionFacts, ThemeFacts } from './reportInputs'
import { lineOf, partsOf, type Line, type PartKey, type Source } from './reportLines'
import { checkLine, overBudget, selectItems, strengthOf, type Blocked, type SummaryResult } from './reportSummary'
import { thinText } from './reportBlocks'

/** Words in the summary: 200 to 280 is the aim, 300 the hard cap. Fewer accepted items means a shorter summary. The headline is at most 30 words. */
export const PROSE_SUMMARY = { aim: [200, 280], cap: 300, headline: 30, figures: 2 } as const
/** A strong guide question's paragraph: 3 to 5 sentences, 60 to 110 words. */
export const PROSE_QUESTION = { sentences: [3, 5], words: [60, 110] } as const

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)
const flavour = (name: string) => name.match(/^Would buy (.+) first$/)?.[1]
const wordsIn = (t: string) => t.trim().split(/\s+/).length
const listOf = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

type Ctx = { doc: CodebookDoc; basis: Basis; inputs: ReportInputs }

/** One sentence as a Line, kept only if it passes the prose rules. */
function keep(out: Line[], blocked: Blocked[], id: string, text: string, source: Source, facts: string[], extra: { part?: PartKey; lead?: string; directional?: boolean } = {}) {
  const line = { ...lineOf(id, partsOf(text), 'Analysis', source, extra), facts }
  const problems = checkLine(line, { prose: true })
  if (problems.length) blocked.push({ id, text, problems })
  else out.push(line)
}

// ─── one guide question, one paragraph ──────────────────────────────────────

export function questionProse(q: QuestionRow, c: Ctx, blocked: Blocked[] = []): Line[] {
  const { doc, basis } = c
  const codes = doc.codes.filter((x) => x.questionId === q.id && x.status === 'Accepted').map((code) => ({ code, n: peopleOf(code, basis).size, base: askedOf(code, basis).size })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.code.name.localeCompare(b.code.name))
  const source: Source = { type: 'question', id: q.id, codeIds: codes.map((x) => x.code.id) }
  const out: Line[] = []
  const f = (...ids: string[]) => [`question:${q.id}`, ...ids]
  const label = lower(q.label)
  const said = (name: string) => (flavour(name) ? `picked ${flavour(name)} first` : `said “${name}”`)

  // Thin or Unanswered: one or two sentences, no padding.
  if (strengthOf(q) !== 'Strong') {
    keep(out, blocked, `${q.id}-thin`, `On ${label}, ${lower(thinText(q))}`, source, f())
    const top = codes[0]
    if (top) keep(out, blocked, `${q.id}-top`, `${top.n} of ${top.base} people asked said “${top.code.name}”.`, source, f(top.code.id))
    return out
  }

  // 1. The answer in words, then 2. the breakdown over ONE shared base.
  const flavours = codes.filter((x) => flavour(x.code.name))
  const pool = flavours.length >= 2 ? flavours : codes
  const leader = pool[0]
  const tie = pool[1] && pool[1].n === leader?.n
  if (leader && !tie) keep(out, blocked, `${q.id}-1`, flavour(leader.code.name) ? `${flavour(leader.code.name)} was picked first by more people than any other flavour.` : `The largest group on ${label} said “${leader.code.name}”.`, source, f(leader.code.id))
  for (const k of [3, 2, 1]) {
    const top = pool.slice(0, k)
    if (!top.length) break
    const base = top[0].base
    const asFlavours = top.every((x) => flavour(x.code.name))
    const body = asFlavours ? listOf(top.map((x, i) => (i === 0 ? `${x.n} picked ${flavour(x.code.name)} first` : `${x.n} ${flavour(x.code.name)}`))) : listOf(top.map((x) => `${x.n} said “${x.code.name}”`))
    const n0 = out.length
    keep(out, blocked, `${q.id}-2`, `Of the ${base} people, ${body}.`, source, f(...top.map((x) => x.code.id)))
    if (out.length > n0) break
    blocked.pop()
  }

  // 3. The split by group, from the seed's own segments. Each group is its own sentence over its own base.
  const seg = segmentsOf(doc.studyId)
  for (const g of [seg.first, seg.second]) {
    const lead = codes.map((x) => ({ ...x, k: [...peopleOf(x.code, basis)].filter((p) => segmentOf(p) === g.key).length, size: [...askedOf(x.code, basis)].filter((p) => segmentOf(p) === g.key).length })).filter((x) => x.k > 0).sort((a, b) => b.k - a.k || a.code.name.localeCompare(b.code.name))[0]
    if (lead) keep(out, blocked, `${q.id}-seg-${g.key}`, `Among the ${lead.size} ${g.noun}, ${lead.k} ${said(lead.code.name)}.`, source, f(lead.code.id, `segment:${g.key}`))
  }

  // 4. Where a code sits in a theme, with the theme's own count.
  const inTheme = codes.map((x) => ({ x, th: doc.themes.find((th) => !th.tensionId && th.codeIds.includes(x.code.id)) })).find((y) => y.th)
  if (inTheme?.th) {
    const people = themePeople(doc, inTheme.th, basis).size
    keep(out, blocked, `${q.id}-theme`, `“${inTheme.x.code.name}” sits under the theme “${inTheme.th.name}”, which ${people} of ${q.of} people spoke to.`, source, f(inTheme.x.code.id, `theme:${inTheme.th.id}`))
  }

  // 5. Firmness: people who were not asked.
  if (q.notAsked > 0) keep(out, blocked, `${q.id}-asked`, `${q.notAsked} ${q.notAsked === 1 ? 'person was' : 'people were'} not asked this question.`, source, f())
  return out.slice(0, PROSE_QUESTION.sentences[1])
}

// ─── the executive summary, three paragraphs ────────────────────────────────

const MEASURE = { said: 'first picks', did: 'the choice to take home', showed: 'warmest first reactions among people on video' } as const
type Measure = keyof typeof MEASURE
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** A concept's rank on one measure, in words, computed from the numbers (never typed). A tie says tied. */
export function rankOn(rows: ConceptRow[], row: ConceptRow, m: Measure): { word: string; r: number } | undefined {
  const live = rows.filter((x) => x.ranks[m] !== undefined && !(m === 'showed' && x.showed.greyed))
  const r = row.ranks[m]
  if (!r || !live.includes(row)) return undefined
  const max = Math.max(...live.map((x) => x.ranks[m]!))
  const w = r === 1 ? 'first' : r === max ? 'last' : r === 2 ? 'second' : 'third'
  return { word: live.filter((x) => x.ranks[m] === r).length > 1 ? `tied for ${w}` : w, r }
}
const leaderOn = (rows: ConceptRow[], pool: ConceptRow[], m: Measure) => {
  const first = pool.filter((x) => x.ranks[m] === 1 && !(m === 'showed' && x.showed.greyed))
  return first.length === 1 && rows.filter((x) => x.ranks[m] === 1).length === 1 ? first[0] : undefined
}

/** One concept as a sentence of ranks: "Mango Lassi ranked first on X, and last on Y and on Z." */
export function rankSentence(rows: ConceptRow[], row: ConceptRow): { text: string; values: string } | undefined {
  const entries = (['said', 'did', 'showed'] as Measure[]).flatMap((m) => { const k = rankOn(rows, row, m); return k ? [{ m, ...k }] : [] })
  if (entries.length < 2) return undefined
  const groups = [...new Set(entries.map((e) => e.word))].map((w) => ({ w, r: entries.find((e) => e.word === w)!.r, names: entries.filter((e) => e.word === w).map((e) => MEASURE[e.m]) })).sort((a, b) => a.r - b.r)
  const values = entries.map((e) => `${e.m}:${e.word}`).join(',')
  const verb = (w: string) => (w.startsWith('tied') ? 'was' : 'ranked')
  if (groups.length === 1) return { text: `${row.name} ${verb(groups[0].w)} ${groups[0].w} on all ${numberWords(entries.length)} measures.`, values }
  // The verb is said once, and again only where it changes ("ranked first on X, and was tied for last on Y").
  const clauses = groups.map((g, i) => `${i === 0 || verb(g.w) !== verb(groups[i - 1].w) ? `${verb(g.w)} ` : ''}${g.w} on ${listOf(g.names.map((n, k) => (k === 0 ? n : `on ${n}`)))}`)
  return { text: `${row.name} ${groups.length === 2 ? `${clauses[0]}, and ${clauses[1]}` : listOf(clauses)}.`, values }
}

/** Drop findings from the end while the summary is over its hard cap or the paragraph is over its digits budget. Always keeps one. */
export function trimFound(found: Line[], fixedWords: number, cap: number = PROSE_SUMMARY.cap, figures: number = PROSE_SUMMARY.figures): Line[] {
  const words = (ls: Line[]) => ls.reduce((n, l) => n + wordsIn(l.text), 0)
  while (found.length > 1 && (fixedWords + words(found) > cap || overBudget(found, figures))) found.pop()
  return found
}

export function proseSummary(inputs: ReportInputs, a: Accepted, rows: QuestionRow[], extra: { choice: boolean; concepts: ConceptRow[] }): SummaryResult {
  const blocked: Blocked[] = []
  const lines: Line[] = []
  const missing: SummaryResult['missing'] = []
  const empty = a.themes.length + a.concepts.length + a.tensions.length === 0
  const setup = (what: 'stimuli' | 'sessions'): Source => ({ type: 'setup', what })
  const put = (id: string, text: string, source: Source, facts: string[], part: PartKey, into: Line[], tg: Line['tag'] = 'Analysis', values?: string) => {
    const l = { ...lineOf(id, partsOf(text), tg, source, { part }), facts, ...(values ? { values } : {}) }
    const pr = checkLine(l, { prose: true, maxWords: part === 'headline' ? PROSE_SUMMARY.headline : undefined })
    pr.length ? blocked.push({ id, text, problems: pr }) : into.push(l)
  }
  const count = (ls: Line[]) => ls.reduce((n, l) => n + wordsIn(l.text), 0)
  const { chosen } = selectItems(a, inputs, 99)
  const concepts = chosen.filter((c) => c.item.kind === 'concept').map((c) => ({ item: c.item, row: extra.concepts.find((r) => r.key === c.item.id)! })).filter((c) => c.row)

  // Headline: the finding for the primary objective, in words. Left out when the facts cannot support it.
  const head: Line[] = []
  const pool = concepts.map((c) => c.row)
  const lead = (m: Measure) => leaderOn(extra.concepts, pool, m)
  const said = lead('said'), did = lead('did'), showed = lead('showed')
  if (said && did && said === did) put('exec-headline', `${said.name} was picked first and chosen to take home more often than any other flavour${showed ? (showed === said ? ', and also drew the warmest first reactions on video' : `, while ${showed.name} drew the warmest first reactions on video`) : ''}.`, { type: 'concept', id: said.id, name: said.name }, [`concept:${said.id}`, ...(showed ? [`concept:${showed.id}`] : [])], 'headline', head, 'Analysis', `said:${said.id},did:${did.id},showed:${showed?.id ?? '-'}`)
  else if (said && did) put('exec-headline', `${said.name} was picked first more often than any other flavour, while ${did.name} was chosen to take home most often.`.replace('chosen to take home most often', 'chosen to take home more often than any other'), { type: 'concept', id: said.id, name: said.name }, [`concept:${said.id}`, `concept:${did.id}`], 'headline', head, 'Analysis', `said:${said.id},did:${did.id}`)

  // The study: the client and decision, what was tested with whom, what each person did.
  const study: Line[] = []
  if (!inputs.client) missing.push('client')
  if (!inputs.objective) missing.push('objective')
  if (!inputs.decision) missing.push('decision')
  if (inputs.client && inputs.objective && inputs.decision) put('exec-a1', `${inputs.client} is deciding ${inputs.decision}.`, { type: 'brief', section: 'objective' }, ['brief:objective'], 'study', study, 'Brief')
  if (inputs.stimuli.length && inputs.people > 0) {
    const [g1, g2] = inputs.segments
    const split = g1 && g2 && g1.n + g2.n > 0 ? `, ${g1.n} ${g1.noun} and ${g2.n} ${g2.noun}` : ''
    put('exec-a2', `The study tested ${listOf(inputs.stimuli)} with ${inputs.people} people in ${inputs.mode === 'ai' ? 'AI-led' : 'human-led'} interviews${split}.`, setup('stimuli'), ['setup:stimuli', 'setup:sessions'], 'study', study, 'Setup')
    const k = inputs.stimuli.length
    const tail = `${extra.choice ? ', chose one to take home' : ''}${inputs.surveys ? ` and answered ${numberWords(inputs.surveys)} short ${inputs.surveys === 1 ? 'survey' : 'surveys'}` : ''}`
    put('exec-tasks', `Each person gave a first reaction to ${k === 1 ? 'the concept' : `all ${numberWords(k)}`}${tail}.`, setup('stimuli'), ['setup:stimuli', 'setup:tasks'], 'study', study, 'Setup')
  }

  // What we found: concepts by rank, at most one theme, at most one group comparison. The numbers live in the evidence.
  const found: Line[] = []
  for (const c of concepts) {
    const r = rankSentence(extra.concepts, c.row)
    if (r) put(`exec-c-${c.item.id}`, r.text, { type: 'concept', id: c.item.id.replace(/^concept:/, ''), name: c.item.name }, [`concept:${c.item.id}`], 'found', found, 'Analysis', r.values)
  }
  const theme = chosen.find((c) => c.item.kind === 'theme')?.item
  if (theme) {
    const f = theme.facts as ThemeFacts
    const text = f.verdict === VERDICT_LABEL.Consistent || f.flat === undefined || f.positive === undefined ? `On “${theme.name}”, how people sounded backed up what they said.` : `On “${theme.name}”, ${f.flat} of the ${f.positive} people who spoke for it sounded flat or tense.`
    put(`exec-c-${theme.id}`, text, { type: 'theme', id: theme.id, name: theme.name }, [`theme:${theme.id}`], 'found', found, 'Analysis', `${f.verdict}:${f.flat ?? '-'}/${f.positive ?? '-'}`)
  }
  const between = chosen.find((c) => c.item.kind === 'tension' && (c.item.facts as TensionFacts).kind === 'Between segments')?.item
  if (between) {
    const sd = (between.facts as TensionFacts).sides
    const share = (i: number) => (sd[i]?.of ? sd[i].n / sd[i].of : 0)
    const [g1, g2] = inputs.segments
    if (sd.length >= 4 && g1 && g2 && (share(0) >= share(1)) !== (share(2) >= share(3))) {
      put(`exec-c-${between.id}`, `${cap(g1.noun)} and ${g2.noun} ${/^Would buy .+ first$/.test(sd[0].label.replace(/^[^]*? would /i, 'Would ')) || /would buy/i.test(sd[0].label) ? 'picked different flavours first' : 'answered the same question differently'}.`, { type: 'tension', id: between.id, kind: between.name }, [`tension:${between.id}`], 'found', found, 'Analysis', sd.map((x) => `${x.n}/${x.of}`).join(','))
    }
  }
  // The hard cap and the digits budget: findings are dropped from the end first.
  trimFound(found, count(head) + count(study) + 70)

  // How firm this is: thin questions by name, and that group comparisons are directional. No figures.
  const firm: Line[] = []
  if (!empty) {
    const thin = rows.filter((x) => strengthOf(x) !== 'Strong')
    if (thin.length) put('exec-d-thin', `${cap(numberWords(thin.length))} of the ${numberWords(rows.length)} guide questions ${thin.length === 1 ? 'has' : 'have'} too little evidence to report: ${listOf(thin.map((x) => lower(x.label)))}.`, { type: 'firmness', questionIds: thin.map((x) => x.id), objectiveIds: [] }, thin.map((x) => `question:${x.id}`), 'firm', firm, 'Analysis', thin.map((x) => x.id).join(','))
    if (chosen.some((c) => c.item.directional)) put('exec-d-small', 'The comparisons between groups rest on fewer than 10 people each and are directional.', { type: 'firmness', questionIds: [], objectiveIds: [] }, ['tensions:directional'], 'firm', firm, 'Analysis', 'directional')
  }

  lines.push(...(empty ? [] : head), ...study, ...(empty ? [] : found), ...firm)
  return { lines, missing, blocked, empty, chosen, unmet: [], words: count(lines) }
}

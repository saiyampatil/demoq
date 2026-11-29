// Ice Cream's report as short prose. The executive summary is three paragraphs and each guide question is one paragraph. Every sentence is a
// template with fact slots, filled from the seed (counts with their bases, segment splits, accepted codes and themes). Nothing is typed in,
// and a sentence whose fact is missing is left out. Other studies never reach this file: it runs only when the study's report pack asks for it.
import { askedOf, peopleOf, themePeople, type Basis, type CodebookDoc } from './codebook'
import { segmentOf, segmentsOf } from '@/mock/studyAnalysis'
import type { ConceptFacts, Item, QuestionRow, ReportInputs, Accepted, ThemeFacts } from './reportInputs'
import { lineOf, partsOf, txt, type Line, type PartKey, type Source } from './reportLines'
import { checkLine, selectItems, strengthOf, type Blocked, type SummaryResult } from './reportSummary'
import { thinText } from './reportBlocks'

/** Words in the summary: 250 to 350 is the aim, 380 the hard cap. Fewer accepted items means a shorter summary. */
export const PROSE_SUMMARY = { aim: [250, 350], cap: 380 } as const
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

  // 1. The main finding, with its base.
  const allPicked = q.id === c.inputs.pickQuestion && q.n === q.of
  keep(out, blocked, `${q.id}-1`, allPicked ? `All ${q.of} people picked a flavour first.` : `${q.n} of ${q.of} people gave an answer on ${label}.`, source, f(...codes.map((x) => x.code.id)))

  // 2. The breakdown by code, counts over the same base. Three codes if the sentence stays short enough, otherwise two.
  const flavours = codes.filter((x) => flavour(x.code.name))
  const pool = flavours.length >= 2 ? flavours : codes
  for (const k of [3, 2, 1]) {
    const top = pool.slice(0, k)
    if (!top.length) break
    const asFlavours = top.every((x) => flavour(x.code.name))
    const body = asFlavours ? listOf(top.map((x) => `${x.n} picked ${flavour(x.code.name)}`)) : listOf(top.map((x) => `${x.n} of ${x.base} people said “${x.code.name}”`))
    const n0 = out.length
    keep(out, blocked, `${q.id}-2`, `${body.charAt(0).toUpperCase()}${body.slice(1)}.`, source, f(...top.map((x) => x.code.id)))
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

const conceptSentences = (item: Item): { id: string; text: string }[] => {
  const f = item.facts as ConceptFacts
  const out: { id: string; text: string }[] = []
  if (f.said) out.push({ id: 'said', text: `For ${item.name}, ${f.said.n} of ${f.said.of} people said they would pick it first.` })
  if (f.did) out.push({ id: 'did', text: `${f.did.n} of ${f.did.of} people chose ${item.name} to take home.` })
  if (f.showed && !f.showed.greyed) out.push({ id: 'showed', text: `${f.showed.n} of ${f.showed.of} people on video had their warmest first reaction at ${item.name}.` })
  return out
}
const themeSentences = (item: Item): { id: string; text: string }[] => {
  const f = item.facts as ThemeFacts
  const out = [{ id: 'verbal', text: `On “${item.name}”, ${f.n} of ${f.of} people were verbally positive about it${f.flat === undefined ? ', and their delivery backed it up' : ''}.` }]
  if (f.flat !== undefined && f.positive !== undefined) out.push({ id: 'delivery', text: `${f.flat} of those ${f.positive} sounded flat or tense.` })
  return out
}

export function proseSummary(inputs: ReportInputs, a: Accepted, rows: QuestionRow[], extra: { choice: boolean }): SummaryResult {
  const blocked: Blocked[] = []
  const lines: Line[] = []
  const missing: SummaryResult['missing'] = []
  const empty = a.themes.length + a.concepts.length + a.tensions.length === 0
  const setup = (what: 'stimuli' | 'sessions'): Source => ({ type: 'setup', what })

  // 1. The study: the client, the decision, what was tested, who took part and how, what each person did.
  const study: Line[] = []
  if (!inputs.client) missing.push('client')
  if (!inputs.objective) missing.push('objective')
  if (!inputs.decision) missing.push('decision')
  if (inputs.client && inputs.objective && inputs.decision) {
    const l = lineOf('exec-a1', [txt(`${inputs.client} is deciding ${inputs.decision}.`)], 'Brief', { type: 'brief', section: 'objective' }, { part: 'study' })
    const pr = checkLine({ ...l, facts: ['brief:objective'] }, { prose: true })
    pr.length ? blocked.push({ id: l.id, text: l.text, problems: pr }) : study.push({ ...l, facts: ['brief:objective'] })
  }
  const tag = (id: string, text: string, source: Source, facts: string[], part: PartKey, into: Line[], tg: Line['tag'] = 'Setup') => {
    const l = { ...lineOf(id, partsOf(text), tg, source, { part }), facts }
    const pr = checkLine(l, { prose: true })
    pr.length ? blocked.push({ id, text, problems: pr }) : into.push(l)
  }
  if (inputs.stimuli.length) tag('exec-a2', `This study tested ${listOf(inputs.stimuli)}.`, setup('stimuli'), ['setup:stimuli'], 'study', study)
  if (inputs.people > 0) {
    const [g1, g2] = inputs.segments
    const split = g1 && g2 && g1.n + g2.n > 0 ? `, ${g1.n} ${g1.noun} and ${g2.n} ${g2.noun}` : ''
    tag('exec-b', `${inputs.people} people took part in ${inputs.mode === 'ai' ? 'AI-led' : 'human-led'} interviews${split}.`, setup('sessions'), ['setup:sessions'], 'who', study)
  }
  if (inputs.stimuli.length) {
    const tail = `${extra.choice ? ', chose one to take home in a choice task' : ''}${inputs.surveys ? ` and answered ${inputs.surveys} short ${inputs.surveys === 1 ? 'survey' : 'surveys'}` : ''}`
    tag('exec-tasks', `Each person gave a first reaction to ${inputs.stimuli.length} concepts${tail}.`, setup('stimuli'), ['setup:stimuli', 'setup:tasks'], 'who', study)
  }

  // 2. What we found: accepted items in the order of the brief's objectives, as connected sentences. Contrasts are separate sentences.
  const { chosen } = selectItems(a, inputs, 99)
  const groups: Line[][] = chosen.map(({ item }) => {
    const g: Line[] = []
    const src: Source = item.kind === 'theme' ? { type: 'theme', id: item.id, name: item.name } : item.kind === 'concept' ? { type: 'concept', id: item.id.replace(/^concept:/, ''), name: item.name } : { type: 'tension', id: item.id, kind: item.name }
    const sentences = item.kind === 'concept' ? conceptSentences(item) : item.kind === 'theme' ? themeSentences(item) : [{ id: 'line', text: item.text }]
    for (const s of sentences) tag(`exec-c-${item.id}-${s.id}`, s.text, src, [`${item.kind}:${item.id}`], 'found', g, 'Analysis')
    g.forEach((l) => { if (item.directional) l.directional = true })
    return g
  })
  // The hard cap: drop whole items from the end until it fits. A study with few accepted items simply gets a shorter summary.
  const count = (ls: Line[]) => ls.reduce((n, l) => n + wordsIn(l.text), 0)
  while (groups.length && count(study) + count(groups.flat()) + 60 > PROSE_SUMMARY.cap) groups.pop()

  // 3. How firm this is: thin or unanswered questions, and groups under 10.
  const firm: Line[] = []
  if (!empty) {
    for (const q of rows.filter((x) => strengthOf(x) !== 'Strong').slice(0, 3)) tag(`exec-d-${q.id}`, `On ${lower(q.label)}, ${lower(thinText(q))}`, { type: 'firmness', questionIds: [q.id], objectiveIds: [] }, [`question:${q.id}`], 'firm', firm, 'Analysis')
    const dir = chosen.filter((c) => c.item.directional).length
    if (dir) tag('exec-d-small', `${dir} ${dir === 1 ? 'tension rests' : 'tensions rest'} on groups of fewer than 10 people.`, { type: 'firmness', questionIds: [], objectiveIds: [] }, ['tensions:directional'], 'firm', firm, 'Analysis')
  }

  lines.push(...study, ...(empty ? [] : groups.flat()), ...firm)
  return { lines, missing, blocked, empty, chosen, unmet: [], words: count(lines) }
}


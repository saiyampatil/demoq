// The words and rules every export holds, in one place, used by the model's validator and by the quote resolver (state/reportSources.ts).
// A respondent's words are never edited: a quote that would break a rule is left out instead of changed.

/** Words and phrases no file may print. */
export const BANNED = [/\bfelt\b/i, /\bemotion score\b/i, /\bhigh emotion\b/i, /\bmicro-?expressions?\b/i, /\bsignals?\b/i, /\btelemetry\b/i, /\bpulled against\b/i, /\bargued for\b/i, /\bcomplained\b/i, /\buncertain\b/i, /\bfits\b/i]
/** The words above, as they read in a message. In the same order as BANNED. */
export const BANNED_WORDS = ['felt', 'emotion score', 'high emotion', 'micro-expression', 'signals', 'telemetry', 'pulled against', 'argued for', 'complained', 'uncertain', 'fits']
/** Internal fit keys that must go through FIT_LABEL before anything is printed. */
export const RAW_FIT_KEYS = [/\bpulls against\b/i]
export const PERCENT = /%|\bpercent\b/i
/** "most likely" and "the most different" are comparisons, not a count of people. */
const SUPERLATIVE_NEXT = /^(likely|often|important|common|commonly|frequently|recent|recently|different|interesting|popular|useful|closely|clearly)\b/i
const FIGURE = /(\d+) of (?:the |those )?(\d+)/g

/** Anything in the text that breaks a word or number rule. */
export function textProblems(t: string): string[] {
  const out: string[] = []
  if (PERCENT.test(t)) out.push('a percentage')
  for (const b of BANNED) if (b.test(t)) out.push(`the banned word ${b}`)
  for (const b of RAW_FIT_KEYS) if (b.test(t)) out.push('a raw fit key')
  return out
}

/** Whether a respondent's words can be printed as they are. */
export const isPrintable = (text: string) => textProblems(text).length === 0

/** "Most" as a count of people needs more than half in every figure beside it, and a figure. Returns the problem, or nothing. */
export function mostProblem(text: string): string | undefined {
  for (const m of text.matchAll(/\bmost\b/gi)) {
    const after = text.slice(m.index! + 4).trimStart()
    const before = text.slice(0, m.index!).trimEnd()
    if (SUPERLATIVE_NEXT.test(after) || /\bthe$/i.test(before)) continue
    const figs = [...text.matchAll(FIGURE)].map((x) => [Number(x[1]), Number(x[2])])
    if (!figs.length || figs.some(([n, of]) => n * 2 <= of)) return '“most” without more than half'
  }
  return undefined
}

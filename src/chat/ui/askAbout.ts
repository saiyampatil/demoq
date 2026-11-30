// "Ask about this": opens the chat about one report sentence. Not wired into the report page (that page is out of scope here), so it is
// exposed for it to call. The A3 report's sentences carry fact IDs and a source, so what a sentence rests on can be resolved into a question.
import { setUi } from './store'

export type SentenceFacts = { text: string; facts?: string[]; source?: { type: string; id?: string; name?: string; kind?: string } }

/** The question that asks for the evidence behind a sentence. */
export function questionFor(s: SentenceFacts): string {
  const src = s.source
  if (src?.type === 'theme' && src.name) return `How did people sound on ${src.name}?`
  if (src?.type === 'concept' && src.name) return `Said, did and showed for ${src.name}`
  if (src?.type === 'tension') return 'How many parents and adults picked the flavour first?'
  if (src?.type === 'question' || src?.type === 'firmness') return 'What did people say about this?'
  return `What is behind this: ${s.text}`
}

export function askAbout(s: SentenceFacts) {
  setUi({ open: true, context: s.text, draft: questionFor(s) })
}

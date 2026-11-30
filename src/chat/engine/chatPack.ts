// MOCK DATA, INVENTED FOR THE PROTOTYPE. The Ice Cream seed has no transcript text beyond the quotes that support a code, so these two
// excerpts stand in for moments that no accepted code covers. They are flagged `uncoded` and `mock`, they count toward nothing, and the
// chat says so when it shows one. IDs and groups match the people table; the times are plausible, not measured.
import type { QuoteItem } from './types'

export const CHAT_PACK: Record<string, Pick<QuoteItem, 'id' | 'participantId' | 'atSec' | 'text'>[]> = {
  'ice-cream-flavours': [
    { id: 'mock-ic-colour-P-4108', participantId: 'P-4108', atSec: 742, text: 'The colour of the pink one looked like strawberry to me, I wasn’t sure what flavour it was supposed to be.' },
    { id: 'mock-ic-lid-P-4112', participantId: 'P-4112', atSec: 1015, text: 'I’d like the tub to be easier to scoop straight from the freezer, mine always goes rock hard.' },
  ],
}

// ─── plain-language labels and reason groups (HAND-LABELLED MOCK) ───────────
// These stand in for a model: `PLAIN` says in plain words what each accepted code means, and `REASONS` groups the supporting quotes of five
// codes by the reason the person gave. A real system would cluster the quotes with a model. Here a person (quote) is in exactly one group per
// code, groups sum to the code's people, and no group has one person unless it is the only group. A study with no entry here keeps the older
// wording and never gets reason answers.
export type ReasonGroup = { label: string; quoteIds: string[] }
export const PLAIN: Record<string, Record<string, string>> = {
  'ice-cream-flavours': {
    'ic-weekly-tub': 'buy a tub of ice cream every week',
    'ic-kids-decide': 'let the children at home pick the flavour',
    'ic-stick-usual': 'go back to their usual flavour after trying something new',
    'ic-try-new': 'like to try something new',
    'ic-pick-caramel': 'picked Salted Caramel Swirl as the flavour they would buy first',
    'ic-pick-mango': 'picked Mango Lassi as the flavour they would buy first',
    'ic-pick-cookie': 'picked Cookie Dough Crunch as the flavour they would buy first',
    'ic-caramel-safe': 'see Salted Caramel Swirl as the safe choice',
    'ic-mango-different': 'found Mango Lassi different from anything else on the shelf',
    'ic-cookie-family': 'chose Cookie Dough Crunch as the one everyone at home will eat',
    'ic-lassi-unclear': 'were not sure what a lassi is',
    'ic-kids-wont': 'ruled out Mango Lassi, saying the children would refuse it',
    'ic-sweet-worry': 'worried it would be too sweet',
    'ic-pay-five-six': 'expect to pay about five to six dollars for a tub',
    'ic-more-best-part': 'would add more of the best part',
    'ic-explain-lassi': 'would put a line on the tub saying what a lassi is',
    'ic-kid-size': 'would like a smaller, kid-size tub',
  },
}
export const REASONS: Record<string, Record<string, ReasonGroup[]>> = {
  'ice-cream-flavours': {
    'ic-stick-usual': [
      { label: 'a new flavour is just an occasional try and they drift back to the usual', quoteIds: ['ic-stick-usual-P-4114-1', 'ic-stick-usual-P-4116-2', 'ic-stick-usual-P-4117-3', 'ic-stick-usual-P-4120-5'] },
      { label: 'the kids know the usual flavour and notice when it changes', quoteIds: ['ic-stick-usual-P-4113-0', 'ic-stick-usual-P-4119-4'] },
    ],
    'ic-caramel-safe': [
      { label: 'caramel is the safe choice they would never regret', quoteIds: ['ic-caramel-safe-P-4101-0', 'ic-caramel-safe-P-4106-1', 'ic-caramel-safe-P-4113-4'] },
      { label: 'they like the sound of something new but would end up buying caramel', quoteIds: ['ic-caramel-safe-P-4110-2', 'ic-caramel-safe-P-4114-5', 'ic-caramel-safe-P-4118-3'] },
    ],
    'ic-try-new': [
      { label: 'they like looking at the new flavours first', quoteIds: ['ic-try-new-P-4104-0', 'ic-try-new-P-4109-1'] },
      { label: 'something different is what draws them to a new tub', quoteIds: ['ic-try-new-P-4110-2', 'ic-try-new-P-4112-3'] },
    ],
    'ic-sweet-worry': [
      { label: 'they would not finish a bowl of it', quoteIds: ['ic-sweet-worry-P-4101-0', 'ic-sweet-worry-P-4115-2', 'ic-sweet-worry-P-4116-4', 'ic-sweet-worry-P-4118-5'] },
      { label: 'it is too much sugar', quoteIds: ['ic-sweet-worry-P-4103-1', 'ic-sweet-worry-P-4108-3'] },
    ],
    'ic-kids-wont': [{ label: 'their kids would refuse the mango one', quoteIds: ['ic-kids-wont-P-4108-0', 'ic-kids-wont-P-4116-1'] }],
  },
}

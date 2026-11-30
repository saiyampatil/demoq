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

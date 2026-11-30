// What the Memo and the PowerPoint share: the page, the fonts and the colours. One place, so each can change in one line.
// The libraries cannot embed fonts, so files name system fonts: Calibri for text and Georgia italic for a respondent's words
// (the app's own Public Sans and Newsreader are not on most machines). Colours are the app's tokens (styles/tokens.css) as hex.

/** The memo's page, in twentieths of a point. A4 portrait. For US Letter: { width: 12240, height: 15840 }. */
export const PAGE_SIZE = { width: 11906, height: 16838 }
/** Margins, in the same unit: 18 mm. */
export const PAGE_MARGIN = 1020

export const FONT_BODY = 'Calibri'
export const FONT_QUOTE = 'Georgia'

/** Hex without the #, as both libraries take them. */
export const COLOUR = {
  ink: '1E1D2B',
  graphite: '5E5D70',
  mist: 'E3E2EB',
  mistStrong: 'CFCEDB',
  haze: 'F1F1F6',
  iris50: 'F1EEFD',
  iris100: 'E3DDFB',
  iris300: 'A99AF0',
  iris600: '5B45D9',
  iris800: '3A2A8F',
} as const

// The PowerPoint: a 16:9 file written from the export model through its plan (export/deckPlan.ts). Native, editable charts (right-click, Edit Data),
// speaker notes with every source, Calibri text, Georgia italic for a respondent's words, the app's colours as hex. No pictures. pptxgenjs is loaded
// when a deck is made, never with the app.
import type { ExportModel } from '@/state/reportExport'
import { COLOUR, FONT_BODY, FONT_QUOTE } from './constants'
import { planDeck, type DeckPlan, type DeckSlide } from './deckPlan'
import type { Run } from './memoPlan'

/** "{study} - deck - v{n} - {date}.pptx". The date is the day the file is made, in the researcher's own time zone. */
export function deckFileName(m: Pick<ExportModel, 'version' | 'header'>, today = new Date()): string {
  const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  return `${m.header.studyName.replace(/[\\/:*?"<>|]/g, '-')} - deck - v${m.version} - ${day}.pptx`
}
export const PPTX_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation'

// Slide geometry, in inches, for LAYOUT_WIDE (13.33 x 7.5).
const W = 13.333
const MARGIN = 0.6
const CONTENT_W = W - 2 * MARGIN

export async function buildDeckPptx(m: ExportModel, plan: DeckPlan = planDeck(m)): Promise<ArrayBuffer> {
  const { default: PptxGenJS } = await import('pptxgenjs')
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.author = 'PulseAI Qual'
  pptx.company = 'PulseAI Qual'
  pptx.title = `${m.header.studyName} - findings`
  pptx.subject = 'Findings deck'

  const base = (size: number, o: Record<string, unknown> = {}) => ({ fontFace: FONT_BODY, fontSize: size, color: COLOUR.ink, ...o })
  /** Paragraphs made of runs, as pptxgenjs wants them: one object for each run, a break after the last run of a paragraph. */
  const paras = (ps: Run[][], size: number, o: { bullet?: boolean; after?: number } = {}) =>
    ps.flatMap((runs) =>
      runs.map((x, i) => ({
        text: x.text,
        options: base(x.small ? Math.max(10, size - 4) : size, {
          bold: x.bold,
          italic: x.italic,
          color: x.grey ? COLOUR.graphite : COLOUR.ink,
          breakLine: i === runs.length - 1,
          paraSpaceAfter: o.after ?? 8,
          ...(o.bullet && i === 0 ? { bullet: { indent: 16 } } : {}),
        }),
      })),
    )

  const footer = (s: DeckSlide, slide: ReturnType<typeof pptx.addSlide>) => {
    slide.addShape(pptx.ShapeType.rect, { x: MARGIN, y: 6.92, w: CONTENT_W, h: 0.01, fill: { color: COLOUR.mist }, line: { color: COLOUR.mist, width: 0 } })
    if (s.sourceLine) slide.addText(s.sourceLine, { x: MARGIN, y: 6.98, w: 4.6, h: 0.3, ...base(9, { color: COLOUR.graphite }) })
    slide.addText(plan.footer, { x: 5.0, y: 6.98, w: 7.3, h: 0.3, ...base(9, { color: COLOUR.graphite, align: 'right' }) })
    slide.slideNumber = { x: 12.3, y: 6.98, w: 0.45, h: 0.3, fontFace: FONT_BODY, fontSize: 9, color: COLOUR.graphite, align: 'right' }
  }
  const heading = (title: string, slide: ReturnType<typeof pptx.addSlide>) => {
    slide.addText(title, { x: MARGIN, y: 0.4, w: CONTENT_W, h: 0.7, ...base(28, { bold: true }) })
    slide.addShape(pptx.ShapeType.rect, { x: MARGIN, y: 1.12, w: 1.1, h: 0.05, fill: { color: COLOUR.iris600 }, line: { color: COLOUR.iris600, width: 0 } })
  }
  const table = (slide: ReturnType<typeof pptx.addSlide>, head: string[], rows: string[][], o: { x: number; y: number; w: number; colW: number[]; size: number }) =>
    slide.addTable(
      [head.map((t) => ({ text: t, options: { bold: true, fill: { color: COLOUR.haze } } })), ...rows.map((row) => row.map((t) => ({ text: t, options: {} })))],
      { x: o.x, y: o.y, w: o.w, colW: o.colW, fontFace: FONT_BODY, fontSize: o.size, color: COLOUR.ink, border: { type: 'solid', pt: 0.5, color: COLOUR.mist }, valign: 'middle', margin: [0.04, 0.08, 0.04, 0.08] },
    )

  for (const s of plan.slides) {
    const slide = pptx.addSlide()
    slide.background = { color: 'FFFFFF' }
    const b = s.body
    if (b.k === 'title') {
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.3, h: 7.5, fill: { color: COLOUR.iris600 }, line: { color: COLOUR.iris600, width: 0 } })
      slide.addText(s.title, { x: 0.9, y: 2.0, w: 11.5, h: 1.3, ...base(40, { bold: true, valign: 'bottom' }) })
      slide.addText(b.subtitle, { x: 0.9, y: 3.4, w: 11.5, h: 0.5, ...base(20, { color: COLOUR.graphite }) })
      slide.addText(b.meta, { x: 0.9, y: 4.0, w: 11.5, h: 0.4, ...base(14, { color: COLOUR.graphite }) })
      slide.addText(b.basis, { x: 0.9, y: 4.5, w: 11.5, h: 0.7, ...base(14, { color: COLOUR.graphite, valign: 'top' }) })
      slide.addText(plan.footer, { x: 0.9, y: 6.98, w: 11.4, h: 0.3, ...base(9, { color: COLOUR.graphite }) })
    } else {
      heading(s.title, slide)
      if (b.k === 'who') {
        const n = b.facts.length
        const gap = 0.25
        const w = (CONTENT_W - gap * (n - 1)) / n
        b.facts.forEach((f, i) => {
          const x = MARGIN + i * (w + gap)
          slide.addShape(pptx.ShapeType.roundRect, { x, y: 1.9, w, h: 2.4, fill: { color: COLOUR.iris50 }, line: { color: COLOUR.iris100, width: 0.75 }, rectRadius: 0.08 })
          slide.addText(f.big, { x, y: 2.2, w, h: 1.1, ...base(f.big.length > 4 ? 28 : 44, { bold: true, color: COLOUR.iris800, align: 'center', valign: 'middle' }) })
          slide.addText(f.label, { x: x + 0.1, y: 3.35, w: w - 0.2, h: 0.8, ...base(15, { align: 'center', valign: 'top' }) })
        })
      } else if (b.k === 'text') {
        slide.addText(paras(b.paras, 17, { bullet: b.bullets, after: 12 }), { x: MARGIN, y: 1.5, w: CONTENT_W, h: b.footnote ? 4.7 : 5.2, valign: 'top' })
        if (b.footnote) slide.addText(b.footnote, { x: MARGIN, y: 6.3, w: CONTENT_W, h: 0.4, ...base(11, { color: COLOUR.graphite }) })
      } else if (b.k === 'concepts') {
        slide.addChart(pptx.ChartType.bar, b.series.map((x) => ({ name: x.name, labels: b.categories, values: x.values })), {
          x: MARGIN, y: 1.4, w: 6.6, h: 3.7, barDir: 'col', barGrouping: 'clustered', chartColors: [COLOUR.iris300, COLOUR.iris600, COLOUR.graphite],
          showLegend: true, legendPos: 'b', legendFontFace: FONT_BODY, legendFontSize: 10, showValue: true, dataLabelFormatCode: '0', dataLabelFontFace: FONT_BODY, dataLabelFontSize: 10,
          catAxisLabelFontFace: FONT_BODY, catAxisLabelFontSize: 10, valAxisLabelFontFace: FONT_BODY, valAxisLabelFontSize: 10, valAxisTitle: 'People', showValAxisTitle: true, valAxisTitleFontFace: FONT_BODY, valAxisTitleFontSize: 10,
          valAxisMinVal: 0, valAxisMajorUnit: 5, valGridLine: { color: COLOUR.mist, size: 0.5 }, altText: b.alt,
        })
        table(slide, b.table.head, b.table.rows, { x: 7.5, y: 1.5, w: 5.2, colW: [1.7, 1.0, 1.25, 1.25], size: 11 })
        if (b.faces.length) slide.addText(paras(b.faces, 10, { after: 4 }), { x: 7.5, y: 3.5, w: 5.2, h: 1.7, valign: 'top' })
        slide.addText(paras(b.sentences, 12, { bullet: true, after: 4 }), { x: MARGIN, y: 5.25, w: CONTENT_W, h: 1.55, valign: 'top' })
      } else if (b.k === 'findings') {
        const n = b.columns.length
        const gap = 0.3
        const w = (CONTENT_W - gap * (n - 1)) / n
        b.columns.forEach((c, i) => {
          const x = MARGIN + i * (w + gap)
          slide.addShape(pptx.ShapeType.rect, { x, y: 1.5, w: 0.04, h: 5.1, fill: { color: COLOUR.iris300 }, line: { color: COLOUR.iris300, width: 0 } })
          const head = [[{ text: c.heading, options: base(13, { bold: true, breakLine: true, paraSpaceAfter: 4 }) }], ...(c.strength ? [[{ text: c.strength, options: base(11, { bold: true, color: COLOUR.graphite, breakLine: true, paraSpaceAfter: 6 }) }]] : [])].flat()
          slide.addText([...head, ...paras(c.bullets, 11, { bullet: true, after: 4 })], { x: x + 0.15, y: 1.5, w: w - 0.15, h: 5.2, valign: 'top' })
        })
      } else if (b.k === 'themes') {
        // A horizontal bar chart draws its first category at the bottom, so the data goes in reversed to read top to bottom in the plan's order.
        slide.addChart(pptx.ChartType.bar, [{ name: b.seriesName, labels: [...b.categories].reverse(), values: [...b.values].reverse() }], {
          x: MARGIN, y: 1.4, w: 7.0, h: 4.6, barDir: 'bar', barGrouping: 'clustered', chartColors: [COLOUR.iris600], showLegend: false, showValue: true, dataLabelFormatCode: '0', dataLabelFontFace: FONT_BODY, dataLabelFontSize: 11,
          catAxisLabelFontFace: FONT_BODY, catAxisLabelFontSize: 11, valAxisLabelFontFace: FONT_BODY, valAxisLabelFontSize: 10, valAxisTitle: 'People', showValAxisTitle: true, valAxisTitleFontFace: FONT_BODY, valAxisTitleFontSize: 10,
          valAxisMinVal: 0, valGridLine: { color: COLOUR.mist, size: 0.5 }, altText: b.alt,
        })
        slide.addText(paras(b.sentences, 14, { bullet: true, after: 10 }), { x: 7.9, y: 1.5, w: 4.85, h: 5.1, valign: 'top' })
      } else if (b.k === 'quotes') {
        b.items.forEach((qt, i) => {
          const y = 1.5 + i * 1.75
          slide.addShape(pptx.ShapeType.rect, { x: MARGIN, y, w: 0.06, h: 1.55, fill: { color: COLOUR.iris300 }, line: { color: COLOUR.iris300, width: 0 } })
          slide.addText(
            [
              { text: qt.label, options: base(10, { color: COLOUR.graphite, breakLine: true, paraSpaceAfter: 2 }) },
              { text: `“${qt.text}”`, options: { fontFace: FONT_QUOTE, fontSize: 18, italic: true, color: COLOUR.ink, breakLine: true, paraSpaceAfter: 4 } },
              { text: qt.source, options: base(11, { color: COLOUR.graphite }) },
            ],
            { x: MARGIN + 0.25, y, w: CONTENT_W - 0.25, h: 1.55, valign: 'top' },
          )
        })
      } else if (b.k === 'sources') {
        table(slide, ['No.', 'Source', 'Session and time'], b.rows, { x: MARGIN, y: 1.5, w: CONTENT_W, colW: [0.8, 3.0, CONTENT_W - 3.8], size: 11 })
      }
      footer(s, slide)
    }
    slide.addNotes(s.notes)
  }
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
}

// Phase 1 spike: the smallest file of each kind, to see what the libraries can do before the real writers are built. One docx (heading, a respondent's
// quote, a native Word chart, a footnote, a footer with the page number) and one pptx (a native editable chart, a quote, a source line, speaker notes).
// Both libraries are loaded when a file is made, never with the app. Not used by any screen.
import { COLOUR, FONT_BODY, FONT_QUOTE, PAGE_MARGIN, PAGE_SIZE } from './constants'

export type SpikeData = {
  title: string
  subtitle: string
  concepts: { name: string; said: number; did: number }[]
  quote: { text: string; source: string }
  sentence: string
  footnote: string
  footer: string
  notes: string
}

/** A Word file. Returns its bytes. */
export async function buildSpikeDocx(d: SpikeData): Promise<ArrayBuffer> {
  const { Document, Packer, Paragraph, TextRun, Footer, PageNumber, AlignmentType, FootnoteReferenceRun } = await import('docx')
  const { ChartRun } = await import('docx/charts')
  const doc = new Document({
    creator: 'PulseAI Qual',
    title: d.title,
    styles: { default: { document: { run: { font: FONT_BODY, size: 21, color: COLOUR.ink } } } },
    footnotes: { 1: { children: [new Paragraph({ children: [new TextRun({ text: d.footnote, size: 17, color: COLOUR.graphite })] })] } },
    sections: [
      {
        properties: { page: { size: PAGE_SIZE, margin: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN } } },
        footers: {
          default: new Footer({
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `${d.footer} · Page `, size: 16, color: COLOUR.graphite }), new TextRun({ children: [PageNumber.CURRENT], size: 16, color: COLOUR.graphite }), new TextRun({ text: ' of ', size: 16, color: COLOUR.graphite }), new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: COLOUR.graphite })] })],
          }),
        },
        children: [
          new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: d.title, bold: true, size: 40 })] }),
          new Paragraph({ spacing: { after: 240 }, children: [new TextRun({ text: d.subtitle, color: COLOUR.graphite })] }),
          new Paragraph({ spacing: { after: 160 }, children: [new TextRun(d.sentence), new FootnoteReferenceRun(1)] }),
          new Paragraph({ spacing: { after: 40 }, indent: { left: 360 }, border: { left: { style: 'single', size: 12, color: COLOUR.iris300, space: 8 } }, children: [new TextRun({ text: `“${d.quote.text}”`, italics: true, font: FONT_QUOTE, size: 22 })] }),
          new Paragraph({ spacing: { after: 240 }, indent: { left: 360 }, children: [new TextRun({ text: d.quote.source, size: 16, color: COLOUR.graphite })] }),
          new Paragraph({
            children: [
              new ChartRun({
                type: 'column',
                title: 'People, by concept',
                categories: d.concepts.map((c) => c.name),
                series: [
                  { name: 'Said first', values: d.concepts.map((c) => c.said), color: COLOUR.iris300 },
                  { name: 'Chose to take home', values: d.concepts.map((c) => c.did), color: COLOUR.iris600 },
                ],
                dataLabels: { value: true, numberFormat: '0' },
                valueAxis: { title: 'People' },
                transformation: { width: 560, height: 300 },
                altText: { name: 'Chart', description: `People who said each concept first and who chose it to take home: ${d.concepts.map((c) => `${c.name}, ${c.said} and ${c.did}`).join('; ')}.`, title: 'People, by concept' },
              }),
            ],
          }),
        ],
      },
    ],
  })
  return Packer.toArrayBuffer(doc)
}

/** A PowerPoint file. Returns its bytes. */
export async function buildSpikePptx(d: SpikeData): Promise<ArrayBuffer> {
  const { default: PptxGenJS } = await import('pptxgenjs')
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.title = d.title
  pptx.author = 'PulseAI Qual'
  const s = pptx.addSlide()
  s.background = { color: 'FFFFFF' }
  s.addText(d.title, { x: 0.6, y: 0.4, w: 12, h: 0.7, fontFace: FONT_BODY, fontSize: 28, bold: true, color: COLOUR.ink })
  s.addText(d.sentence, { x: 0.6, y: 1.2, w: 12, h: 0.6, fontFace: FONT_BODY, fontSize: 16, color: COLOUR.ink })
  s.addChart(
    pptx.ChartType.bar,
    [
      { name: 'Said first', labels: d.concepts.map((c) => c.name), values: d.concepts.map((c) => c.said) },
      { name: 'Chose to take home', labels: d.concepts.map((c) => c.name), values: d.concepts.map((c) => c.did) },
    ],
    { x: 0.6, y: 2.0, w: 7.2, h: 4.2, barDir: 'col', barGrouping: 'clustered', chartColors: [COLOUR.iris300, COLOUR.iris600], showLegend: true, legendPos: 'b', legendFontFace: FONT_BODY, showValue: true, dataLabelFormatCode: '0', dataLabelFontFace: FONT_BODY, catAxisLabelFontFace: FONT_BODY, valAxisLabelFontFace: FONT_BODY, valAxisTitle: 'People', showValAxisTitle: true, showTitle: true, title: 'People, by concept', titleFontFace: FONT_BODY, titleFontSize: 14 },
  )
  s.addText(`“${d.quote.text}”`, { x: 8.2, y: 2.4, w: 4.5, h: 1.6, fontFace: FONT_QUOTE, italic: true, fontSize: 18, color: COLOUR.ink, valign: 'top' })
  s.addText(d.quote.source, { x: 8.2, y: 4.1, w: 4.5, h: 0.4, fontFace: FONT_BODY, fontSize: 11, color: COLOUR.graphite })
  s.addText(d.footnote, { x: 0.6, y: 6.9, w: 12, h: 0.3, fontFace: FONT_BODY, fontSize: 10, color: COLOUR.graphite })
  s.addNotes(d.notes)
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
}

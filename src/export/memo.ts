// The Memo: a Word file written from the export model through its plan (export/memoPlan.ts). Calibri text, Georgia italic for a respondent's words,
// the app's colours as hex, a native Word chart, real footnotes, a header, and a footer with the page number. A4 by PAGE_SIZE. docx is loaded when a
// memo is made, never with the app.
import type { ExportModel } from '@/state/reportExport'
import { COLOUR, FONT_BODY, FONT_QUOTE, PAGE_MARGIN, PAGE_SIZE } from './constants'
import { planMemo, type MemoItem, type Run } from './memoPlan'

/** "{study} - memo - v{n} - {date}.docx". The date is the day the file is made, in the researcher's own time zone. */
export function memoFileName(m: Pick<ExportModel, 'version' | 'header'>, today = new Date()): string {
  const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  return `${m.header.studyName.replace(/[\\/:*?"<>|]/g, '-')} - memo - v${m.version} - ${day}.docx`
}
export const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

/** The memo's bytes. Throws with the reason if the plan cannot be made (nothing approved, or too long). */
export async function buildMemoDocx(m: ExportModel): Promise<ArrayBuffer> {
  const res = planMemo(m)
  if (!res.ok) throw new Error(res.reason)
  const { plan } = res
  const d = await import('docx')
  const { ChartRun } = await import('docx/charts')
  const { Document, Packer, Paragraph, TextRun, Footer, Header, PageNumber, AlignmentType, FootnoteReferenceRun, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType } = d

  const SZ = { body: 20, small: 16, line: 19, quote: 21, h1: 26, h2: 22, title: 44 }
  const runsOf = (runs: Run[], size = SZ.body) =>
    runs.flatMap((x) => [
      ...(x.text ? [new TextRun({ text: x.text, bold: x.bold, italics: x.italic, color: x.grey ? COLOUR.graphite : undefined, size: x.small ? SZ.small + 2 : size })] : []),
      ...(x.foot ? [new FootnoteReferenceRun(x.foot)] : []),
    ])
  const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: COLOUR.mist }
  const borders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder }
  const table = (i: Extract<MemoItem, { t: 'table' }>, size: number) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [i.head, ...i.rows].map((row, ri) =>
        new TableRow({
          tableHeader: ri === 0,
          cantSplit: true,
          children: row.map((cell, ci) =>
            new TableCell({
              width: { size: i.widths[ci], type: WidthType.PERCENTAGE },
              borders,
              margins: { top: 40, bottom: 40, left: 80, right: 80 },
              shading: ri === 0 ? { type: ShadingType.CLEAR, color: 'auto', fill: COLOUR.haze } : undefined,
              children: [new Paragraph({ children: [new TextRun({ text: cell, bold: ri === 0, size })] })],
            }),
          ),
        }),
      ),
    })

  const children = plan.items.map((i): InstanceType<typeof Paragraph> | InstanceType<typeof Table> => {
    switch (i.t) {
      case 'title': return new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: i.text, bold: true, size: SZ.title })] })
      case 'line': return new Paragraph({ spacing: { after: 40 }, children: runsOf(i.runs, SZ.line) })
      case 'h1': return new Paragraph({ heading: HeadingLevel.HEADING_1, keepNext: true, children: runsOf(i.runs, SZ.h1) })
      case 'h2': return new Paragraph({ heading: HeadingLevel.HEADING_2, keepNext: true, children: runsOf(i.runs, SZ.h2) })
      case 'para': return new Paragraph({ spacing: { after: 80 }, children: runsOf(i.runs) })
      case 'bullet': return new Paragraph({ bullet: { level: 0 }, spacing: { after: 30 }, children: runsOf(i.runs) })
      case 'quote': return new Paragraph({ keepNext: true, keepLines: true, spacing: { before: 60, after: 10 }, indent: { left: 360 }, border: { left: { style: BorderStyle.SINGLE, size: 12, color: COLOUR.iris300, space: 8 } }, children: [new TextRun({ text: `“${i.text}”`, italics: true, font: FONT_QUOTE, size: SZ.quote })] })
      case 'quoteSource': return new Paragraph({ keepLines: true, spacing: { after: 60 }, indent: { left: 360 }, children: [new TextRun({ text: i.text, size: SZ.small, color: COLOUR.graphite })] })
      case 'sourceLine': return new Paragraph({ spacing: { before: 20, after: 100 }, children: [new TextRun({ text: i.text, size: SZ.small - 1, color: COLOUR.graphite })] })
      case 'table': return table(i, i.counted ? 18 : 16)
      case 'chart':
        return new Paragraph({
          spacing: { before: 80, after: 80 },
          children: [
            new ChartRun({
              type: 'column',
              categories: i.categories,
              series: [
                { name: i.series[0].name, values: i.series[0].values, color: COLOUR.iris300 },
                { name: i.series[1].name, values: i.series[1].values, color: COLOUR.iris600 },
              ],
              dataLabels: { value: true, numberFormat: '0' },
              valueAxis: { title: 'People' },
              transformation: { width: 600, height: 190 },
              altText: { name: 'Concept chart', description: i.alt, title: 'People, by concept' },
            }),
          ],
        })
    }
  })

  const accepted = m.acceptedBy.join(', ')
  const grey = (text: string) => new TextRun({ text, size: SZ.small, color: COLOUR.graphite })
  const doc = new Document({
    creator: 'PulseAI Qual',
    lastModifiedBy: 'PulseAI Qual',
    title: `${m.header.studyName} - findings memo`,
    styles: {
      default: { document: { run: { font: FONT_BODY, size: SZ.body, color: COLOUR.ink }, paragraph: { spacing: { line: 252 } } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT_BODY, size: SZ.h1, bold: true, color: COLOUR.iris800 }, paragraph: { spacing: { before: 220, after: 70 } } },
        { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT_BODY, size: SZ.h2, bold: true, color: COLOUR.ink }, paragraph: { spacing: { before: 150, after: 30 } } },
      ],
    },
    footnotes: Object.fromEntries(plan.footnotes.map((f) => [f.id, { children: [new Paragraph({ children: [grey(f.text)] })] }])),
    sections: [
      {
        properties: { page: { size: PAGE_SIZE, margin: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN } } },
        headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [grey(`${m.header.studyName} · Findings memo`)] })] }) },
        footers: {
          default: new Footer({
            children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [grey(`${m.header.client} · ${m.header.release} · Published v${m.version} · AI-generated, accepted by ${accepted} · Page `), new TextRun({ children: [PageNumber.CURRENT], size: SZ.small, color: COLOUR.graphite }), grey(' of '), new TextRun({ children: [PageNumber.TOTAL_PAGES], size: SZ.small, color: COLOUR.graphite })] })],
          }),
        },
        children,
      },
    ],
  })
  return Packer.toArrayBuffer(doc)
}

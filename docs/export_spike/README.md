# Export spike

Two small files, built from the Ice Cream study's published report by `node scripts/export-spike.mjs <folder>` (the same code the Memo and the PowerPoint will use).

**spike.docx** (A4)
- A title, a sentence with a footnote (the source is at the foot of the page), a respondent quote (Georgia italic, in quotation marks, with its source line) and a **native Word chart** (right-click it, Edit Data opens the workbook).
- A footer: client, release, published version, "AI-generated, accepted by …", Page n of N.

**spike.pptx** (16:9)
- One slide with a **native, editable column chart**, a sentence, a quote and its source line, and **speaker notes** with the sources.

Things to check when you open them: does the chart show with both series and the counts as labels; does Edit Data work; is the footnote at the bottom of the page; does the footer show "Page 1 of 1" and not "Page 1 of ?"; do the fonts fall back sensibly (Calibri and Georgia are named; Public Sans and Newsreader are not embedded); open the pptx in PowerPoint, Keynote and Google Slides if you can.

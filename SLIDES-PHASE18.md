# Slides phase 18: formulas and charts

## Formulas in tables
- Start a cell with `=`. Cells are named like a spreadsheet: columns A, B, C, rows 1, 2, 3 (the header is row 1).
- `=B2+B3`, `=SUM(B2:B6)`, `=AVERAGE(B:B)`, `=ROUND(B2/C2*100,1)`, `=IF(D2>=70,"Pass","Try again")`.
  Also MIN, MAX, COUNT, COUNTA, MEDIAN, PRODUCT, ABS, SQRT, AND, OR, NOT, CONCAT, and `&` to join words.
- Spanish names work (SUMA, PROMEDIO, SI, CONTAR, REDONDEAR...), and `;` works between parts.
- A cell shows its answer. Click into it to see and change the formula.
- The toolbar shows the cell's name (B5), a **Sum** button that adds up the numbers above, and **fx** for help.
- Adding or removing a row or column keeps formulas pointing at the same cells. A total under a list
  grows when you add a row at the end of the list.
- Errors show like a spreadsheet: #DIV/0!, #NAME?, #REF!, #CYCLE!, #VALUE!.
- The slide, present mode, pictures, PDF and PowerPoint all show the answers. The deck keeps the formulas.

## Charts
- Nine kinds: Columns, Bars (across), Stacked, Line, Area, Pie, Donut, Scatter, Big number.
- **Make a chart** from a table now makes a chart that follows it: change a number and the chart changes.
  The chart window can stop it following.
- In the chart window: paste cells copied from Excel or Google Sheets, or **Bring in data...** from a
  CSV or Excel file. The file is read on this device; nothing is sent anywhere.
- PowerPoint: Columns, Bars, Stacked, Line, Area, Pie and Donut go out as real, editable charts.
  Scatter goes as a picture. Opening a PowerPoint brings these kinds back in as themselves.

## Files
- New: `src/slides/formulas.js`, `tests/slides-data.spec.js` (6 tests)
- Changed in `src/slides/`: editor.js, blocks.js, blockdata.js, charts.js, insert.js, export.js,
  pptxout.js, pptx.js, es.js, slides.css

## Deploy
```
cd C:\Users\D3E2J\ClassMap-repo
Expand-Archive -Path "$env:USERPROFILE\Downloads\classmap-slides-phase18.zip" -DestinationPath . -Force
.\deploy-slides-phase18.ps1
```
If a test fails that isn't about Slides (site back-to-top, paint, pixel), run `.\deploy-slides-phase18.ps1 -Retry`.

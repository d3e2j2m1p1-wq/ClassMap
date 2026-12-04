# Slides phase 17: Boards

A new kind of deck: a **Board**. One big space (2560 x 1440) for sticky notes, drawing and ideas.

## What's new
- **New deck > Board.** One free slide with a title. The dotted grid shows while editing.
- **Sticky notes.** Six colours. Press **N**, use the Note button, or double-click an empty spot.
  The next note uses the last colour you picked. Notes stay inside the board.
- **Pen (P)** and **Highlighter (H).** Strokes made close together (within 1.5 s) join one drawing,
  so a word or sketch stays one thing in Layers. A highlighter in dark ink turns yellow-gold.
- **Eraser (E).** Tap or drag over a stroke to take it away. Undo brings it back.
- **V or Esc** puts the tools away.
- **Five board templates** (Templates > Boards): Brainstorm, KWL chart, Venn diagram, T-chart,
  Question parking lot. All in Spanish too.
- Notes export to PowerPoint as real text boxes. Board pictures (PNG) come out at the board's own size.

## Privacy
Nothing new leaves the device. Boards save on this device like every other deck.

## Files
- `src/slides/`: model.js, blockdata.js, blocks.js, editor.js, templates.js, export.js,
  motionpanel.js, stylepanel.js, es.js, slides.css
- `tests/slides-board.spec.js` (new, 4 tests); `tests/slides-brand.spec.js` (18 templates now)

## Deploy
```
cd C:\Users\D3E2J\ClassMap-repo
Expand-Archive -Path "$env:USERPROFILE\Downloads\classmap-slides-phase17.zip" -DestinationPath . -Force
.\deploy-slides-phase17.ps1
```
If a test fails that isn't about Slides (site back-to-top, paint, pixel), run `.\deploy-slides-phase17.ps1 -Retry`.

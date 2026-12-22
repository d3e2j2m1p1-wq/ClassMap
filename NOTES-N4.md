# The new Notes, N4: boards

Plan: "ClassMap Notes plan" (Claude Doc), phase N4. Builds on commit a6edad0 (N3). Still at the hidden
address **classmap.dev/new-notes/**.

## Starting a board

- With nothing typed, the bar's button is now **New** and opens a menu: New page, New list,
  New board…. A kind of note turned off in Settings leaves this menu.
- **New board…** offers **Blank board** plus Slides' five board templates: **Brainstorm**, **KWL chart**,
  **Venn diagram**, **T-chart** and **Question parking lot**. They use the same layouts and words as
  Slides (and Slides' Spanish), each with a small picture.
- A board's home card says "Board" and shows the first words on it. Search finds what's written on it.

## On a board

- **One page of 2560 × 1440,** like Slides' boards, scaled to fit the screen. **Zoom** steps through
  100%, 150%, 200% and 300%. With Select, a finger on the empty board scrolls it when you're zoomed in.
- **Tools:** Select, Pen, Highlighter, Eraser, Sticky note (six colours), Text, Shape (box, circle,
  line, arrow), Picture, Undo and Redo.
- **The pen is Slides' pen.** It's smoothed the same way, and pressure from an Apple Pencil makes the
  line thicker. Once a pen has touched the board, fingers don't draw, so a resting palm leaves no marks.
  It has three widths and six colours, and the highlighter uses the pen's colour. The eraser rubs out
  pen and highlighter.
- **Select:**
  - tap something to choose it, drag it to move it, and drag its corner to resize it;
  - tap a chosen note or text again to type in it (Escape or a tap elsewhere finishes);
  - Delete removes it (Undo), the arrow keys nudge it, and Enter types in it.
- **The bar under the tools** changes with what you're doing: colours and widths for the pen, colours
  for a new note, and for a chosen item its colours, text size, Type, Bring to front and Delete.
- **Undo** treats each stroke, move, rub-out or edit as one step.
- **Pictures** are made smaller (at most 1,800 px) and kept with the note, as in pages.
- An empty text box goes away when you finish typing. A board opened and left with no name and
  nothing on it isn't kept.
- The same board open in two tabs stays the same.

## A page flips to a board, and back

- A page's ⋯ has **Flip to a board**, and a board's ⋯ has **Flip to a page**. A page and a board share
  one document, so flipping only changes which side you see. Neither side is ever thrown away.
- The first time a page flips, the empty board is filled from it: the page's name and headings become
  labels, and every paragraph, list item, checklist item and table cell becomes a sticky note, in rows.
  Anything that doesn't fit on the board stays in the page.
- The first time a board flips to an empty page, its words come across top to bottom: text becomes
  headings, and notes become a bulleted list.

## Printing

- ⋯ → Print (or Ctrl+P) prints the whole board on **one landscape sheet**, under its name, with no
  tools. Sticky-note colours print.

## Under the hood

- **A board is `Y.Map('board')`** in the note's Yjs document, one `Y.Map` per item. Two people moving
  two different notes (live boards, N5) never clash; a unit test checks it. The item shapes are listed
  at the top of `src/notes/board.js`.
- **Slides' drawing code:** `strokePath`, `strokeWidth` and the eraser's hit test are copied into
  `src/notes/ink.js`, with the same stroke format. They're copied rather than imported because Slides'
  `blocks.js` brings most of the Slides editor with it, and the check results said Slides stays
  untouched until it retires. The templates' layouts and the sticky-note colours match Slides' too.
- **Settings → Kinds of note** has a Boards switch. The plan's "Boards and live" group (who can edit,
  cursors) arrives with live boards in N5, since it does nothing until then. I said earlier that it would
  come back in N4; that was wrong.
- **The script** grows to 151 KB gzipped. There are no new packages.

## Files

- **New:**
  - `src/notes/boardview.js` (the screen), `board.js` (the model, templates, flipping), `ink.js` (the pen)
  - `tests/notes-n4.spec.js`, `unit/notes/board.test.js`
  - `NOTES-N4.md`, `deploy-notes-n4.ps1`
- **Changed:**
  - `src/notes/`: `views.js` (boards open), `home.js` (the + menu, the template picker), `pageview.js`
    (Flip to a board), `editor.js` (a page can be written without the editor, for flipping back),
    `prefs.js` and `settings.js` (Boards in Kinds of note), `ui.js` (icons), `es.js`, `notes.css`
  - `tests/notes-n1.spec.js`, `notes-n2.spec.js`, `notes-n3.spec.js`: the bar's button says "New"
    when nothing's typed, and boards count as a kind of note.
  - `unit/notes/tidy.test.js`: the same rule about kinds.

## Tests

- `tests/notes-n4.spec.js` (10 tests):
  - templates and the + menu; sticky notes and text (add, type, move, resize, delete, Undo, reload);
  - pen, highlighter, eraser, undo and redo, shapes; pictures;
  - flipping a page to a board and back; printing (one landscape page, checked in the PDF); two tabs;
  - Spanish, and the phone layout (a finger adding a note);
  - **offline**: a board made with no internet is still there after a reload with no internet, on the
    built site.
- `unit/notes/board.test.js` (8): items, moving, merging two devices, the summary, templates on the
  board, flipping both ways, and the pen.
- Run here against Chrome 158, all 50 Notes tests and the 46 Notes unit tests passed, and the board tests
  passed three times in a row. The build passed too. The full run is in the deploy script.

## Hand checks (after the deploy)

1. On a laptop, open classmap.dev/new-notes/, press the **New** button, choose **New board…**, then
   **KWL chart**.
2. Add a sticky note, type in it, drag it, and resize it from the corner.
3. Draw with the pen, then rub it out with the eraser. Try Undo.
4. On an iPad with an Apple Pencil, draw: the line should follow the pressure, and your palm shouldn't
   leave marks.
5. Choose ⋯ → Print and print to PDF. It should be one landscape page.
6. Turn on airplane mode, reload the board, and add a note. Reload again: it should still be there.
   That's N4's "done when": a board saves, prints and reopens offline.
7. On a page with a few lines, choose ⋯ → Flip to a board, then flip back.

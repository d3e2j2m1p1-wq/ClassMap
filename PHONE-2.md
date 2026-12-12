# ClassMap on phones, batch 2: Slides (P3), and Seating's table menus

Builds on everything since 7db9e7d, phone batch 1 included; this zip carries all of it.
The plan: "ClassMap on phones: execution plan" (the doc).

## Slides on a phone (760 px wide or less)

- **Top bar:** back, the deck's name, Undo, ⋯ and Present. Redo is now the first item in ⋯ on
  phones; Share or download was already in ⋯.
- **The slide** sits near the top, as wide as the screen.
- **Four tabs at the bottom:**
  - **Slides:** the slide strip in a sheet, two slides across. Tap one to show it (the sheet steps
    away). Each slide's ⋯ (duplicate, delete…), New slide and press-and-hold to reorder all work.
  - **Add:** New slide, Text, Picture, Camera, and More (the / menu: tables, charts, diagrams,
    classroom slides).
  - **Style:** Layout, Theme, Style, Animate, Layers, Freeform, High contrast, AI helper.
  - **Notes:** the speaker notes for this slide, and Comments.
  Each row presses the toolbar's own button, so everything works as it does on a computer.
- **The toolbar** shows only while something is selected (text, a picture, a table…). It's the
  format bar.
- **Your decks:** New deck first and full width, the other buttons in two columns. Search and sort
  use 16 px text, so Safari no longer zooms in when you tap them.
- **Dialogs** (New deck, Theme…): the buttons stay at the bottom while the rest scrolls.
- **Bug fixed:** in Spanish, "Asistente para empezar" made the deck list wider than the phone. The
  phone zoomed the page out, and the New deck window opened half off the screen.

On a computer nothing changes (a test checks it).

## Seating: the Layout tab's table menus

A table's groups (tap the "4 seats · 2 groups" label) and the Table tool's sizes (▾) now open as a
sheet at the bottom on phones. The Table tool's menu used to be cut off by the toolbar it opens from.
Messages show above the tabs on Roster, Rules and Layout; in Assign, or while any sheet is open,
they show under the top bar.

## The phone kit

- `openSheet` takes `parent` (Slides opens its sheets inside the editor, where its code looks for
  its parts) and `closeLabel` (apps that translate as they write pass their own word for Close).
- A sheet's handle is a drag strip, not a button. ✕ closes it, so a swipe can't close it by mistake.

## Tests

- New `tests/phone-slides.spec.js` (6 tests: Your decks, the editor's bars, Add and Slides, Style
  and Notes, Spanish, and a computer unchanged).
- `tests/slides-board.spec.js`: the load flake from batch 1 came back in a different way (the editor
  put the cursor in a text box just after the test clicked the board). The test now gives the keys
  back to the board before pressing N.
- Full run here: 506 of 507 passed (that board test, then fixed: 12 of 12), plus the speed tests.
- `tests/phone-seating.spec.js`: a test for the table menus; the Spanish test also checks that
  nothing runs off the screen; the tap test waits for the app's tap handling instead of guessing.

## After deploying, on your iPhone

Make a deck in Slides: type a title (the format bar shows), add a slide from Add, switch slides from
Slides, change the theme from Style, type a note in Notes, Present. Then switch to Español and do the
same. In Seating, Layout: tap a table's "seats · groups" label, and the ▾ next to Table.

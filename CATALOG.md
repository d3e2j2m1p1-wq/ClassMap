# The shared catalog: Grab from, Send to Slides, and Recent

Roadmap item 1, ClassMap repo only. Notes joins in its own batch (Notes pages need a readable copy first).

## What's new
- **Grab from, in Slides:** Insert → **From ClassMap…** opens one picker with a tab per app (Seating charts, Slides, Library, Pixel), pictures and a search box.
  - A **seating chart** becomes a picture of the room with the names.
  - A **list** becomes a name picker that follows the list, or the names as a bulleted list.
  - **Pixel art** becomes a crisp picture (a GIF if it moves). **Paint pictures** work too, at full size (very big ones are scaled to 2400 px).
  - A **book** becomes a book slide (title, author, cover, level, pages, year), or just its cover.
  - **Another deck's slides** are copied in after the current slide. The deck you're in isn't offered.
- **Send to Slides** from the other apps:
  - **Seating:** a new button on each chart card (the screen icon).
  - **Library:** "Send to Slides" on a book's page.
  - **Pixel:** "Send to Slides…" in an artwork's ⋯ menu.
  - Slides opens in a new tab and asks where it goes: a **new deck**, or the **end of a deck you have**.
- **Recent** (the clock button in the app bar of every app): the last 12 things you opened (decks, charts, books, Pixel art), newest first, with the app's name. One tap opens it again; anything deleted since is dropped from the list. **Clear the list** at the bottom. On phones it's inside the Apps menu.
- New links (used by Recent): `/app/#chart=ID` opens a chart, `/library/#book=ID` opens a book.
- Everything has Spanish. Lists and people follow the teacher's own words (Make it yours).
- **Privacy page:** a new paragraph, "Moving work between the apps" (effective date Dec 10, 2026).

## How it works
- `src/site/catalog.js` lists each app's work and turns it into a **parcel** (a picture, names, a book or slides). It reads each app's data with that app's own storage code, so every database opens the way its app expects.
- Send to leaves the parcel in this browser (IndexedDB `classmap-handoff`, the same place Notes leaves a page for Slides). Slides picks it up once and deletes it. Nothing goes to a server.
- `src/site/grab.js` + `grab.css` is the picker, built to be reused by the other apps later.
- `src/site/seatingdraw.js` is the seating chart drawing, now shared by Slides' live chart block and the catalog (moved out of `src/slides/classroom.js`, not copied).
- `src/pixel/paint/flat.js` turns a Paint picture into one image with Paint's own renderer. Slides' **Pixel art** picker uses it too, so Paint pictures work there now. Before, they failed.

## Files
- **New:** src/site/catalog.js, src/site/grab.js, src/site/grab.css, src/site/seatingdraw.js, src/slides/parcel.js, src/pixel/paint/flat.js, tests/catalog.spec.js, CATALOG.md, deploy-catalog.ps1
- **Changed:** src/site/appbar.js, src/site/appbar.css, src/slides/editor.js, src/slides/main.js, src/slides/insert.js, src/slides/classroom.js, src/slides/es.js, src/slides/slides.css, src/pixel/gallery.js, src/pixel/main.js, src/library/main.js, src/library/es.js, library/index.html, src/collection/main.tsx, src/collection/pages/class.tsx, src/landing/charts.js, src/landing/chartOpen.js, src/main.js, src/i18n/es.js, src/styles/refresh.css, privacy/index.html
- No new packages.

## Tests
- `tests/catalog.spec.js` (5 tests):
  - Grab from in Slides, all five kinds, with search, keyboard and a reload.
  - The same in Spanish with custom words (Team / Players), and no untranslated words.
  - Send to Slides from Seating, Library and Pixel, into a new deck and into an existing one.
  - Recent across all four apps: order, reopening, deleted items dropping out, the phone menu, and Clear.
  - Paint pictures at full size and scaled down.

## Not in this batch (next)
- Grab from inside Notes, Seating, Library and Pixel, and Send to Notes (needs the Notes fork batch).
- "Keep in sync" for a grabbed chart or Pixel art. A name picker from a list already follows the list.

## Hand checks after deploying
1. In Slides, open a deck → Insert → From ClassMap… → pick a seating chart, then a book.
2. In Seating, on the home page, tap a chart card's screen icon → choose New deck in the Slides tab that opens.
3. Open the clock button in any app's top bar: what you just opened should be listed.

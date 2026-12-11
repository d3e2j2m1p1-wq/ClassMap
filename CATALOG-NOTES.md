# The shared catalog, part 2: Notes joins (ClassMap side)

Goes with classmap-notes-catalog.zip (the Notes fork). **Deploy this one first**, then Notes.
This zip also has everything from part 1 (classmap-catalog.zip), so it works whether or not part 1 is deployed yet.

## What's new
- **Notes pages in From ClassMap…** (Slides → Insert): a new **Notes** tab with each page's first lines.
  - **As slides:** a slide for each heading, the same way pasted text becomes slides.
  - **Its list as names:** a name picker with those names.
- **Send to Notes** makes a new Notes page:
  - **Seating:** the chart card's screen button now asks *Slides or Notes*.
  - **Library:** a book's page has *Send to Notes*.
  - **Pixel:** *Send to Notes…* in the artwork's ⋯ menu.
  - **Slides:** the deck menu has *Send to Notes (as an outline)*.
- **/grab/**: the From ClassMap picker as a page of its own (`src/site/grabpage.js`). Notes shows it in a frame and gets back what was picked as a message. Over Notes it offers what Notes can take: a list as a checklist, a deck as an outline, a book with its cover.
- **Recent** opens Notes pages too (`/notes/workspace/…/…`).
- **Fix: long menus in Slides now fit the screen and scroll.** The deck menu was taller than an 800 px screen, so its last items (Delete deck) were cut off on short laptops.
- Each app now has its own waiting parcel (`parcel:slides`, `parcel:notes`), so Slides never picks up something meant for Notes.
- **Privacy page:** the "Moving work between the apps" paragraph now covers Notes and the plain copy of its pages.

## Files (this part)
- **New:** grab/index.html, src/site/grabpage.js, CATALOG-NOTES.md, deploy-catalog-notes.ps1
- **Changed:** src/site/catalog.js, src/site/grab.js, src/site/grab.css, src/slides/editor.js, src/slides/parcel.js, src/slides/ui.js, src/slides/slides.css, src/slides/es.js, src/landing/charts.js, src/i18n/es.js, src/library/main.js, src/library/es.js, src/pixel/gallery.js, privacy/index.html, vite.config.js, tests/catalog.spec.js
- No new packages.

## Tests
- `tests/catalog.spec.js` now has 9 tests. New ones:
  - Notes pages in Slides, as slides and as names.
  - The /grab/ page in a frame, handing back a checklist, an outline, a book, and nothing when closed.
  - Send to Notes from Seating, Slides and Pixel, including the deck menu fitting the screen.
  - A Notes page in Recent.
- Notes' own test (`classmap/tests/catalog.mjs` in the fork) runs Notes and this site together and passes 28 of 28.

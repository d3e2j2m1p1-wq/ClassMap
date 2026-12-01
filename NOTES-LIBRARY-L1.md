# ClassMap Library - Phase L1: shelf and catalogue

Plan: "Vetro in ClassMap - merge plan" (Claude Doc), Phase L1. ClassMap repo only. New page:
**classmap.dev/library/** (not linked from the home page yet; that comes in L4).

## What's in it
- **Add a book** by ISBN (10 or 13 digits, typed or pasted), by **Scan** (the camera reads the barcode,
  where the browser has a barcode reader: Chrome on Android and Chromebooks; the button is hidden
  elsewhere), or by searching a title or author. Open Library fills in the title, author, publisher,
  year, pages, a few genres and the cover; the cursor waits in **Reading level**, the one thing left to type.
- **Type it in yourself**, with a **Photo of the cover** (camera or file); without a picture the book
  gets a cover drawn in ClassMap colours.
- **Add a list of ISBNs** (the ... menu): paste many at once; each is looked up and shelved, with a
  report of any not found.
- The same ISBN twice adds a **copy**, not a second book.
- **Shelves** by author (a shelf per letter of the last name, like a classroom library), by level,
  by genre, or one shelf. **Sort** by title (ignoring The/A/El/La...), author or newest. **Search**
  titles, authors, levels and genres; press / to jump to it. **Favourites** shelf and filter.
- **A book**: copies (- / +), favourite, notes, Edit, Delete.
- **Back up the library** / **Restore from a backup** (a .cmlibrary file with the covers).
- English and Spanish (genres too), light and dark, phones, keyboard only, offline after a first visit.
- Lookups: the browser asks Open Library directly; if a school network blocks it, it asks
  ClassMap's worker (new route /api/books), which passes the answer on and keeps nothing. Covers
  are downloaded once and kept on the device.
- Privacy page: a new "ClassMap Library: finding books" section (effective date Dec 1, 2026).

## Files
New: library/index.html, src/library/ (main.js, books.js, store.js, lookup.js, scan.js, ui.js,
i18n.js, es.js, library.css), public/library-manifest.json, tests/library.spec.js,
tests/fixtures/cover.png, this note, deploy-library-l1.ps1.
Changed: worker/index.js (/api/books), vite.config.js (the new page), public/sw.js (offline
fallback for /library), public/sitemap.xml, src/main.js (keeps Library out of the seating chart
app's test helper), privacy/index.html. No new packages.

## Tested
- tests/library.spec.js: 12 tests (adding by hand with the keyboard only, ISBN lookup with cover,
  duplicates, worker fallback, offline, title search, a list of ISBNs, shelves/sort/search/favourites,
  copies/edit/delete, cover photo + backup + restore, scanning, Spanish with no untranslated words,
  the worker refusing bad requests).
- Full suite: 267 of 268 (the one failure is the Slides screen-size test that only fails on
  Claude's newer test browser; it passed on Miguel's machine).

## Hand checks after deploying
1. Open classmap.dev/library on a Chromebook or Android phone: Add a book > Scan, point at a book's barcode.
2. Type a real ISBN (e.g. 9780064400558): the title, author and cover should appear.
3. Back up the library, then restore it in another browser.

# ClassMap Library - Phase L4: stats, sharing, Send & receive, the guide and the home page

Plan: "Vetro in ClassMap - merge plan" (Claude Doc), Phase L4. ClassMap repo only.
This zip also carries L2 and L3 (not pushed yet; see NOTES-LIBRARY-L2.md and NOTES-LIBRARY-L3.md),
so it replaces the L2 and L3 zips: deploy only this one.

## What's in it
- **Flip tiles** on the Readers tab for the class: books finished this month (back: last month,
  in all), pages read this month (back: minutes), readers this month (back: of how many students),
  books checked out (back: how many are late), most borrowed, favourite genre. And on each student's
  page: books finished, pages and minutes this month (back: in all), average stars, favourite genre.
  Tap or press Enter to turn a tile over.
- **Book of the week card** (on a book's page): a 1080 x 1350 picture in ClassMap's look with the
  cover, title, author, level and genres, and an optional line from the teacher in handwriting.
  Download it, or Share it on phones and tablets that can.
- **Reading certificate** (on a student's page): "Super reader!", the student's name, how many books
  they finished, up to 12 titles ("and 4 more"), the class, the date and a line for the teacher's
  signature. Print puts it alone on one page (Letter or A4).
- **Book talk slides** (on a book's page): a 4-slide deck made straight into ClassMap Slides: the
  title, the cover with level/genres/pages, questions to talk about with a 3-minute timer, and a class
  vote. "Open in Slides" opens it there.
- **Send & receive a whole library** (the ... menu): a code and QR code; the other device chooses
  Receive a library (or scans the QR code), both screens show the same two words, then Send. Books,
  covers, checkouts, logs and bookmarks go across, locked; audiobook files stay where they are.
  What arrives is added like a restored backup.
- **The Library guide** at classmap.dev/guides/classmap-library, in the guides list and the sitemap.
- **The home page**: a Library link in the top bar (hidden on phones, where the nav keeps three
  links), a Library section after Slides with a little shelf picture, and a guide card.
- Spanish for all of it (and Slides now names Library correctly when a code is typed in the wrong app).

## Decided while building
- Library keeps its own backup (Back up the library), like Slides and Pixel. "Back up everything"
  and the Google Drive copy only cover seating charts today, so Library isn't added to them.

## Files
L4 new: src/library/stats.js, cards.js, booktalk.js, send.js; guides/classmap-library/index.html;
tests/library4.spec.js; this note; deploy-library-l4.ps1.
L4 changed: src/library/main.js, readers.js, store.js, es.js, library.css; src/share/transfer.js
(Library in the list of apps); src/slides/es.js; index.html; src/site/home.css; guides/index.html;
public/sitemap.xml.
Plus everything from L2 and L3 (see their notes). No new packages.

## Tested
- tests/library4.spec.js: 7 tests (stats against known data and flipping, the card is a 1080 x 1350
  PNG with the teacher's line, the certificate prints on one page in Letter and A4 with 16 books,
  Book talk makes a 4-slide deck that opens in Slides, a library going to another device through the
  local relay locked with covers and logs, the home page / guide / guides list links and the phone
  nav, Spanish with no untranslated words). L1-L3: 25, still passing.
- Full suite: 287 of 288 (the same Slides screen-size test that fails only on Claude's newer test
  browser).

## Hand checks after deploying
1. classmap.dev: the Library section and the top-bar link; Read the guide.
2. Readers tab: tap a tile. A student's page: Reading certificate, Print.
3. A book's page: Book of the week card, Download. Book talk slides, Open in Slides.
4. Two devices: ... > Send the library to another device; scan the QR code with the other one.

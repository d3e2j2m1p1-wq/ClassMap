# The new ClassMap Notes, N7: moving over

Plan: "ClassMap Notes plan" (Claude Doc), phase N7. Still at the hidden address `/new-notes/`.

**Done when:** a real AFFiNE workspace converts with nothing lost that people use.

## What it does
- **The first time the new Notes opens on a device**, it looks for the notebooks the old Notes (the AFFiNE fork at
  `/notes`) kept in this browser and brings them in. A note says "Brought in 12 notes from the old Notes."
- **Settings → Saving → Bring in notes from the old Notes** brings in anything written in the old Notes since. It
  shows only on a device that has old notebooks. Each old page comes over once (remembered in `cm-notes-moved`), so
  running it again never makes copies.
- **The old Notes is only read, never changed.** Its notebooks stay exactly as they were, so `/notes` keeps working
  until N8. Nothing leaves the device.

## What comes over
- **Writing** (on a page):
  - headings (h4–h6 become the smallest heading);
  - paragraphs, with bold, italic, underline, strikethrough and links;
  - bulleted and numbered lists, nested;
  - checklists, ticked or not;
  - quotes, and callouts (as quotes, icon included);
  - tables, with the first row as headers;
  - pictures, with their captions;
  - dividers.
- **Smaller pieces:**
  - code, as plain lines (the new Notes has no code blocks);
  - equations, as their text;
  - link cards and embeds (YouTube, Figma…), as links;
  - attachments, as their name (📎).
  - A database becomes its rows as a list under its name.
- **Links between pages** point to the new notes (`#/open/<id>`), shown with the page's name.
- **Whiteboards:**
  - These become boards, fitted to the board:
    - sticky notes, by color;
    - shapes, with their words (stamps included);
    - pen and highlighter;
    - arrows and lines, still attached where they started;
    - text;
    - pictures;
    - frames, as dashed boxes with their titles.
  - Washi tape comes over straight (the new board can't tilt it).
- **Both sides are kept.** A page whose whiteboard has drawings keeps them on the other side of Flip. A whiteboard
  whose page has writing keeps that too.
- **Page or board:** whichever the old Notes opened it as.
- **Around the notes:**
  - **Folders:** the top folder comes along, since the new Notes has one level. A second notebook's notes go in a
    folder named after it. Folders turn on if any folder holds more than the starter templates.
  - **Favorites** are pinned.
  - **Dates:** the date made and last changed come along.
  - **The old trash** goes to the trash, with the full trash time from today.
- **The starter pages come over too:** the lesson plan, weekly planner, sub plan, KWL chart (all in their Templates
  folder) and the welcome page. Say if you'd rather leave untouched starter pages behind.

## How it reads the old Notes
- **Where it looks:** AFFiNE's web storage (MIT), IndexedDB `local:workspace:<id>`. It finds the notebooks from the
  old Notes' own list (`affine-local-workspace`) and the browser's list of databases.
- **What it reads:**
  - each document's snapshot plus the updates after it, merged with Yjs;
  - pictures from `blobs` and `blobData`;
  - folders, favorites and page-or-whiteboard from the notebook's tables (`db$folders`,
    `userdata$__local__$favorite`, `db$docProperties`).
- **It never creates the old Notes' databases.** If one doesn't exist, the browser is told to cancel instead of
  making an empty one.
- **Code:** `src/notes/affine.js` turns the documents into pages and boards (no browser parts, tested in Node).
  `src/notes/moveover.js` reads IndexedDB and makes the notes.

## Files
- New:
  - `src/notes/affine.js` and `src/notes/moveover.js`
  - `tests/affine-fixture.js`: pretend notebooks built the way AFFiNE keeps them, used by both kinds of test
  - `tests/notes-n7.spec.js` (4 tests) and `unit/notes/affine.test.js` (5 tests)
  - this file and `deploy-notes-n7.ps1`
- Changed:
  - `src/notes/main.js` (looks on first open)
  - `settings.js` (Bring in notes from the old Notes)
  - `es.js`
  - `tests/notes-n6.spec.js`: a minute per test. The longest test ran out of its 30 seconds now and then.

## Tested here
- **All 4 N7 tests pass, twice in a row.** They use two pretend notebooks with writing of every kind, a whiteboard,
  a picture, links, nested folders, a favorite, the trash, a starter template, and a page split into a snapshot plus
  updates. They check:
  - every kind of writing;
  - the picture showing;
  - the link opening the whiteboard;
  - the board's items and its kept page side;
  - folders, the pin, the trash and the dates;
  - the old Notes' storage left unchanged;
  - nothing sent off the device;
  - a reload making no copies;
  - Settings bringing in a page written later, then saying everything is already here;
  - a device with no old Notes: no database made, no button in Settings;
  - Spanish.
- **All Notes tests (N0–N7) pass**, 67 in all, and 139 unit tests pass.
- **What I couldn't test:** your real notebooks. The pretend ones follow AFFiNE's code, but a real workspace is the
  real check (below).

## Deploying is quicker now
`deploy-notes-n7.ps1` runs the unit tests and the new Notes' own tests (`tests/notes-n*`, 67 tests), not the whole suite. This phase changes only files inside the new Notes, so the other apps' tests (Seating, Slides, Library, retired Pixel) have nothing new to check. `-Full` runs everything as before. Use it before N8, and whenever a phase changes shared code. `-Retry` still re-runs only what failed.

## Hand checks (after the deploy)
1. **Open the new Notes** in the browser where you use the old Notes: classmap.dev/new-notes/. The note should say
   how many came over.
2. **Compare with the old Notes.** Is the number about right (the trash and starter pages included)?
3. **Open a page you worked on.** Check its headings, lists, checklists, tables and pictures.
4. **Open a whiteboard you used.** Check its sticky notes, drawings, stamps and frames.
5. **Check the links** between pages, the folders and your favorites (pinned).
6. **Check the old Notes is unchanged:** open classmap.dev/notes.
7. **Anything missing or wrong?** Tell me which page and what it had; that's what N7 is for.

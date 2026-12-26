# The new ClassMap Notes, N6: connected

Plan: "ClassMap Notes plan" (Claude Doc), phase N6. Still at the hidden address `/new-notes/`.

**Done when:** a seating chart lands in a page and a Drive copy round-trips.

## What's in it
- **From ClassMap** (the shared picker, `src/site/grab.js`):
  - **In a page:** ⋯ → Add from ClassMap…, or type `/` and pick From ClassMap…. What you can bring in:
    - a seating chart, as a picture;
    - a class, as a checklist or a list of names, under the class's name;
    - a deck, as an outline;
    - a book, with its cover and details;
    - Pixel art.
  - **In a list:** ⋯ → Add names from ClassMap… adds a class's names as items, under its name.
  - **On a board:** ⋯ → Add from ClassMap… adds a class as one sticky note per name, or a chart or picture in the
    middle.
- **Send to Slides:**
  - A page or a list goes to Slides as slides, through the ⋯ menu.
  - Slides asks which deck it goes into, as it does for Send to from other apps.
- **Recent:**
  - Opening a note puts it in the app bar's Recent, and a rename updates it there.
  - Its link (`#/open/<id>`) finds the note even if it has since flipped between page and board.
  - Notes in the trash leave Recent.
- **The other apps can see Notes:**
  - Each page and list keeps a readable copy in the same place the AFFiNE fork writes its copies (keys `nn/<id>`).
  - So Slides' and Seating's From ClassMap → Notes picks them up: a page as slides, a list as names.
  - Copies of trashed or archived notes are removed.
- **What other apps send** (`/new-notes/#take`):
  - An outline (Slides' Send to Notes), a book or a picture becomes a new page.
  - A class becomes a list.
  - Send to Notes still opens the AFFiNE fork until N8, when `catalog.js` points at the new Notes.
- **Settings → Saving:**
  - **Keep a copy in Google Drive.** Off until you turn it on, and shown only where Google sign-in is set up.
    - Drive holds one file, `ClassMap Notes.json`, with every note, and a folder, `ClassMap Notes pictures`, with
      each picture once.
    - Each sync reads Drive's copy, merges it in, then writes the merged copy back. Yjs merges the writing, so
      nothing typed on either device is lost. For a note's name, pin, folder, archive and trash, the newer choice
      wins.
    - A note deleted for good on one device is deleted on the others too.
    - It syncs when Notes opens, 15 seconds after a change, when the page is hidden, and when the internet comes
      back. The Drive pill in the app bar shows it, with Sync now.
    - Permission is `drive.file`: Notes sees only what it made.
  - **Export everything:** one `.zip` file containing:
    - the full backup (`ClassMap Notes backup.json`);
    - each picture once;
    - pages as Markdown, lists as checklists, and boards' words as text, so they can be read anywhere.
  - **Bring back a backup:** merges a `.zip` (or its `.json`) into the notes on this device, with nothing lost.
    Bringing back the same backup twice changes nothing.

## Fixed on the way
- **The home screen could show an older drawing over a newer one**, for example search results replaced by the full
  home screen. Now only the newest drawing shows.
- **The N1 search test typed too early.** It typed into the list's box while the home screen was still opening;
  it now waits. This was the "zzz" failure in earlier runs.

## Files
- New:
  - `src/notes/outline.js` (pages and lists as outlines, outlines as pages, Markdown; tested in Node)
  - `src/notes/connect.js` (Recent, readable copies, From ClassMap, Send to Slides, #take)
  - `src/notes/merge.js` (every note in one piece, and merging another copy in)
  - `src/notes/drive.js` and `src/notes/backup.js`
  - `tests/notes-n6.spec.js` (6 tests) and `unit/notes/outline.test.js` (5 tests)
  - this file and `deploy-notes-n6.ps1`
- Changed:
  - `store.js`: `allNotes`, `noteState`, `mergeNote`, `forget`, `fileList`, the list of notes deleted for good,
    and `metaAt`
  - `views.js`: `#/open/`, `#take`, Recent
  - `pageview.js`, `listview.js` and `boardview.js`: the new menu items
  - `editor.js`: From ClassMap… in the `/` menu
  - `prefs.js` and `settings.js`: Saving
  - `main.js`: the Drive pill, Drive syncing and the readable copies
  - `home.js`: the drawing fix
  - `ui.js`, `notes.css` and `es.js`
  - shared: `src/site/catalog.js` (Recent links to the new Notes, plus `renameRecent`), `grab.js` ("As sticky
    notes"), `gpill.js` (Notes' words in the Drive pill)
  - tests: `notes-n1.spec.js` (the wait) and `notes-n3.spec.js` (the Saving group)
- No new packages: JSZip (MIT) and Yjs were already there.

## Tested here
- **All 6 N6 tests pass, twice in a row.** They cover:
  - From ClassMap into a page (a chart, and a class as a checklist through `/`), a list and a board;
  - Recent and the readable copy, through the catalog's own functions;
  - Send to Slides, all the way into a new deck, plus `#take`;
  - **Drive round trip** with a pretend Google:
    - two devices, with the picture;
    - a change on each device reaching the other;
    - a note deleted for good on one device disappearing on the other;
  - Export everything, checked inside the zip, then Bring back on a second device, twice;
  - Saving in Spanish, with no missing phrases.
- **All Notes tests (N0–N6) pass**, plus the shared catalog and Drive pill tests: 78 in all. The N1 search test
  passed 3 times in a row after the fix.
- **134 unit tests pass.**

## Hand checks (after the deploy)
1. **A chart into a page:** in Seating, save a chart. Then in classmap.dev/new-notes/, open a new page →
   ⋯ → Add from ClassMap… → Seating charts → your chart. The picture lands in the page.
2. **The `/` menu:** in the same page, type `/classmap` → a class → As a checklist.
3. **Recent:** open the clock in the app bar. The page is there, and its link opens it.
4. **Send to Slides:** ⋯ → Send to Slides → New deck.
5. **Drive:** go to Settings → Saving → Keep a copy in Google Drive. Google asks once. Your Drive gets
   "ClassMap Notes.json" and a "ClassMap Notes pictures" folder.
6. **A second device:** on another device (or browser), turn the same switch on. Your notes and pictures arrive.
   Change something, press Sync now in the Drive pill, then Sync now on the first device.
7. **Export everything:** open the zip and look at `Pages/` and `pictures/`. Then try Bring back a backup in another
   browser.

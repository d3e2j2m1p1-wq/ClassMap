# The new Notes, N0: groundwork

Plan: "ClassMap Notes plan" (Claude Doc), phase N0. Builds on commit a8feb80. One repo: the AFFiNE fork
is not touched, and classmap.dev/notes keeps serving it exactly as before.

## Where it lives: /new-notes/, not /notes-new/

The plan said `/notes-new/`. The AFFiNE fork's Cloudflare route is `classmap.dev/notes*`, which also
catches `/notes-new/`, so that address would have shown AFFiNE. ClassMap's service worker also skipped
everything starting with `/notes`. So the new app is built at **classmap.dev/new-notes/**, which needs no
change to the fork. It moves to /notes in N8, when the fork retires.

- Not listed anywhere: not in the apps menu, the home page, the Apps page or the sitemap, and the page
  tells search engines to leave it out (`noindex`).
- No install manifest yet, so nobody installs an app whose address will change.
- The guests' join page (planned at /notes/join, phase N5) has the same problem. Until N8 it goes under
  /new-notes/ too, or the fork's route becomes `notes` + `notes/*`.

## What's in it

- **The empty app:** the shared app bar (Notes is marked, as in the other apps), the wren and "Notes",
  light and dark (the lens), the colour themes from "Make it yours" (ClassMap, Studio, Dusk, Grove: the
  same ones Seating uses), Spanish, and the phone layout (the apps fold into the Apps menu, every button
  44 px).
- **A preview notice** at the top: "This is the new Notes, still being built. Your notes are still in Notes
  as usual", with **Open Notes** (/notes/) and **Add a test note** (only for trying the groundwork; N1
  replaces the home screen).
- **Every note is a Yjs document saved on the device** (IndexedDB `cm-notes`, `src/notes/store.js`). A
  small record per note (kind, name, dates, in the trash or not, pinned) for lists and search, the
  document itself, and the changes made since. Changes are saved a moment after they're made and when the
  page is hidden or closed, then folded into the document now and then (one transaction, so nothing is
  lost if the browser stops halfway). Pages, lists and boards all use this, so live boards (N5) and
  shared lists later need no change of format.
- **Two tabs:** a note open in both stays the same, and a note made in one shows up in the other.
- **The trash:** a deleted note waits 7 days, then it's deleted for good, when Notes opens and every hour
  while it's open. The Trash screen shows "Gone in 3 days", "Gone tomorrow" or "Gone later today", with
  Restore and Delete now, and Empty trash. Deleting for good always asks first, with Cancel as the
  default. Only a note that is in the trash can ever be deleted for good. The number of days (1, 7 or 30)
  is read from `cm-notes-trash-days`, which the settings screen will write in N3.
- **Offline:** the page and its files are kept by ClassMap's service worker. On the very first visit they
  are fetched once more through it, so the app opens with no internet from the second visit on, without
  having to come back online first. An "Offline" sign shows in the header while there's no internet.
- **If the browser blocks storage** (some private windows), the app says so instead of failing quietly.

## Check results (from the plan) used here

- Plain JavaScript, with Spanish through `t()` as in Slides (`src/notes/i18n.js`, `src/notes/es.js`).
- Yjs is already in ClassMap. No new packages.

## Files

- **New:** `new-notes/index.html`, `src/notes/` (`main.js`, `store.js`, `days.js`, `views.js`, `ui.js`,
  `i18n.js`, `es.js`, `offline.js`, `notes.css`), `tests/notes-n0.spec.js`, `unit/notes/days.test.js`,
  `NOTES-N0.md`, `deploy-notes-n0.ps1`.
- **Changed:**
  - `vite.config.js`: the new page.
  - `public/sw.js`: it now skips only `/notes` and `/notes/…` (not `/new-notes/`), and opens
    `/new-notes/` offline.
  - `README.md`: the new address and folder.
  - `src/main.js`: Seating's dev-only `window.__cm` (all of `src/`'s modules, for the tests) leaves out
    `src/notes/`, like the other apps. Without this, Seating didn't start in `npm run dev` or the tests.

## Tests

- `tests/notes-n0.spec.js` (9 tests):
  - the empty app and the app bar, the Yjs saving (reload, folding, two tabs), the trash and its dialogs;
  - the trash emptying itself after 7 days and keeping things with 30 days;
  - Spanish with nothing missing, and the colour themes with light and dark;
  - the phone layout;
  - opening offline on a laptop and on a phone against the built site.
- `unit/notes/days.test.js` (4): the trash clock, counted by the calendar.
- Run here against Chrome 158, the 9 new tests and the 79 unit tests passed. So did 126 others: the app bar,
  Apps page, home, site, boot, phone site, catalog, Seating, Slides on a phone and Library tests.
- One Apps-page phone test (the tile sizes) failed once with two tests running side by side. It passed
  when run again, with and without this zip.
- The rest of the suite wasn't run here. The deploy script runs all of it.

## Hand checks (after the deploy)

1. On a laptop, open **classmap.dev/new-notes/**. You should see the preview notice and the wren, not AFFiNE.
2. Open **classmap.dev/notes/**. The current Notes should open as before.
3. On /new-notes/, Add a test note twice, move one to the trash, open Trash, and Restore it. Then move it
   back to the trash and Delete it now.
4. On a phone, open classmap.dev/new-notes/ and wait 5 seconds. Then turn on airplane mode and reload.
   The app should open with the Offline sign. Add a test note and reload: it should still be there.
5. Switch to Español in the Apps menu, and try a different theme in "Make it yours" on the website. Both
   should carry over.
6. "Done when" for N0: steps 1 and 4 pass on a phone and a laptop.

# Slides retires, step 1 (and quicker deploys)

Slides is no longer part of what ClassMap shows people. It still works for anyone who already has decks,
and it tells them it's leaving, the same way Pixel retired. Builds on commit cb23ba5 (Notes N8).

## Gone from view
- **Home page:**
  - Removed: the Slides panel, its tile under "What is ClassMap", and its footer link.
  - The title is now "ClassMap — Free Seating Charts, Notes and a Classroom Library", and the descriptions
    and opening line say "seating charts, notes and a library". The intro now says "Three free tools", not "Five".
  - Library and Privacy are renumbered 04 and 05.
  - The Notes panel describes the new Notes: pages, quick lists and live whiteboards, with no templates or kanban.
- **Apps page:** the Slides card and its demo are gone. Seating spans the top, with Notes and Library side
  by side below it.
- **The apps menu** in every app. Slides is not listed even inside Slides, the same as Pixel. Decks still
  show as "Slides" in Recent.
- **Guides:**
  - The Slides guide is gone from the guides index.
  - Its page stays for people who still use Slides, in both languages. It has a "Slides is leaving ClassMap"
    notice at the top, and search engines are told to leave it out (noindex).
  - The Library guide's "Book talk slides" line is replaced by "Send to Notes".
- **Search:** the sitemap no longer lists Slides or its guide, and the Slides page tells search engines to
  leave it out (noindex). `tools/es-pages.mjs` has an `UNLISTED` set for guides kept out of the sitemap.

## Nothing sends to Slides any more
- **Notes:** Send to Slides is gone from the page and list ⋯ menus.
- **Library:** a book's page no longer has **Send to Slides** or **Book talk slides**. Send to Notes stays.
- **Seating:** the chart card's button (and the phone's ⋯ row) now reads "Send this chart to Notes". It
  sends straight to Notes, without asking which app.
- **Pixel:** an artwork's menu has Send to Notes only.
- **From ClassMap** (in Notes and Library) shows a Slides tab only on a device that already has decks, so those
  decks can still go into a page. This is the same rule Pixel has (`RETIRED` in `src/site/catalog.js`).

## Still there for people with decks
- **classmap.dev/slides/ works as before.** A notice at the top of Your decks says: "Slides is leaving
  ClassMap. It still works for now, but it won't get updates, and it will be taken down in a few months.
  Download your decks to keep them…" In Spanish: "Diapositivas se va de ClassMap…"
- **Download all my decks** saves every deck as a PowerPoint file (.pptx), all in one zip, made on the
  device. It uses the same export as Share → PowerPoint, and the files open in PowerPoint, Google Slides or
  Keynote. A deck in a folder goes in that folder, and your own templates go in "Templates". Classroom
  blocks come over the way Share → PowerPoint makes them, and videos come over as a picture with a play
  sign.
- Send & receive, Back up everything, and the privacy page still mention Slides, because it still works.
  The privacy page still lists Send to Slides, which is now gone. It's left alone until step 2, so the
  policy's date only changes once.

## Step 2, in a few months
Take Slides out completely (and Pixel, which is due at the same time):
- its page becomes a short "Slides has retired" note;
- its code and tests go;
- the last mentions come out (privacy, From ClassMap, the guide).

## Quicker deploys
- **Pixel's and Slides' own tests are now skipped by default.** That's 253 of the 615 browser tests,
  including the two slow @speed tests. Both apps get no more changes, so those tests have nothing new to check.
  - `playwright.config.js` skips them unless `CM_ALL_TESTS=1`.
  - The deploy scripts' **-Full** sets it, so `-Full` runs everything, as before.
- **Still run every time:**
  - `pixel-sunset` and `slides-sunset`;
  - every test of the other apps that sends to or takes from Pixel or Slides (catalog, Recent, From ClassMap).
- A normal deploy now runs about 360 tests instead of 615, which should take roughly half as long. Use
  `-Full` before step 2, or if a change touches Slides or Pixel code.
- To run everything by hand: `$env:CM_ALL_TESTS=1; npx playwright test` (README).

## Tests
- **`tests/slides-sunset.spec.js`** (new, 4 tests):
  - the notice;
  - the zip: names, folders, templates, real .pptx files with every slide;
  - Spanish, and no decks yet;
  - not listed anywhere (home, Apps, apps menu, guides, sitemap, noindex);
  - no Send to Slides in Notes;
  - From ClassMap offers Slides only where there are decks.
- **Updated for three apps:** `home`, `apps` (its Slides demo test removed), `appbar`, `phone-site`,
  `phone-home`, `seating-refresh`, `pixel-sunset`, `catalog`, `library4`, `notes-n6`, `site-es`. Two Slides
  tests (run with -Full) now expect the unlisting: `slides-launch` (the guide) and `slides` (noindex, sitemap).

Run here:
- the default set (365 tests): all pass. One needed its app count fixed; two Notes tests timed out once while the machine was busy, then passed on their own.
- the Slides and Pixel tests that touch the gallery and menus (`slides`, `phone-slides`, `slides-launch`,
  `pixel`, `pixel2`, `phone-pixel`): all pass after the two updates above.
- unit tests: 139 passed.
- **`catalog`:**
  - The "send to Slides" test now checks that Seating, Library and Pixel offer Notes only.
  - The "send to Notes" test also sends a book from Library.

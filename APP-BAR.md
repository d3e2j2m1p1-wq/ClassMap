# One app bar for every app, and wording for anyone

## The shared app bar
Seating charts, Slides, Library and Pixel now share one bar (`src/site/appbar.js`, `src/site/appbar.css`), in the same place and order in each app:

- **The five apps:** Seating charts, Notes, Slides, Library, Pixel. The app you're in is underlined.
- **The language switch:** "Español" / "English". It changes every app (ClassMap's `cm-lang`). Seating switches on the spot; the others reload. Pixel doesn't have it yet; it comes with Pixel's Spanish (batch D).
- **Your account:** the round button, once you're signed in.

Each app keeps its own name, its own buttons (Seating's Send and settings, Library's Sync) and the light/dark lens after the bar.

**On phones**
- The apps fold into an **Apps** menu, and the language switch moves into that menu.
- Slides and Library show the wren and their own name. The word "ClassMap" is hidden so everything fits.
- These fix the phone overlaps: Slides' light/dark lens no longer covers the language menu.
- Seating's helper bubble now starts above the new-class box and its Add button (until you drag it somewhere else). Pop-up messages sit above it.

## Wording for anyone (done in this batch)
- **Home page:**
  - Title: "…Slides, a Library and Pixel Art".
  - The description and search-engine text say "for anyone", not "for teachers and everyone else".
  - The Notes panel says "Templates for planners, plans and checklists."
  - The footer says "free tools for anyone".
  - Spanish matches.
- **Apps page:** "a library" (was "a class library"), and the same footer.
- **Seating's page description:** "add your names… for classrooms, events, teams or anything with seats". A second, duplicate description that said "helps teachers" was removed.
- **Seating:** "Send to another device or teacher" now says "or person" everywhere, in Spanish too ("o persona").
- **Library's page description:** "Your library and your collection".
- **Notes** (in the Notes zip): "Board tools", "With a group", "people", and the About text and welcome page.

## Still teacher- or class-worded (my recommendation for each)
| Where | Now | Recommendation |
|---|---|---|
| Seating, everywhere | "class", "students", "Add students", "Unplaced students" | Change it, as its own batch: "class" → **"group"**, "students" → **"people"** (Spanish "grupo", "personas"). It touches about 200 strings and many tests, so it shouldn't be squeezed in here. |
| Seating, layout tools | "★ Teacher" desk | Rename it **"★ Front desk"**. |
| Seating | "Import from Google Classroom" | Keep. It's the product's real name, and only teachers will use it. |
| Library | "Class shelf" (the tab and the homepage panel "Run a class library") | Make it **"Shelf"** / "Lend books" in batch C, when Library gets its Spanish. |
| Guides | "for Teachers" in titles, the substitute-teacher guide, "a guide for teachers" | Keep. Guides are written for one use case, and those titles are what people search for. |
| Privacy | "student names", "Teachers can import…" | Keep. A privacy page has to name exactly what it covers. |
| Contact | "Please don't include students' names" | Change it to **"people's names"**. |
| Home hero | the teacher illustration | Keep. She's ClassMap's character; the words now say "anyone". |

## Also in this zip
`tools/checkup.mjs` is the site checkup I've been using. It records load time, KB downloaded, errors, outside requests, overflow on phones, unnamed buttons, English left in Spanish and broken links. Run `node tools/checkup.mjs https://classmap.dev https://classmap.dev` (it needs Chrome; set CHROME to its path if it isn't found).

## Tests
- New: `tests/appbar.spec.js` (10 tests). On a computer and a phone, it checks that every app has the same bar, that the current app is marked, and that nothing in any header overlaps or runs off the screen. It also checks that the language switch carries between apps and that the helper bubble stays clear of Add.
- Updated for the new bar: `account.spec.js`, `seating-refresh.spec.js` and `spanish.spec.js`.

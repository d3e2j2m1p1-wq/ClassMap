# The shared catalog, part 3: From ClassMap in Seating, Library and Pixel

The last part of roadmap item 1. This is the ClassMap repo only; Notes doesn't change.
This zip also has parts 1 and 2 (classmap-catalog.zip, classmap-catalog-notes.zip), so it works whatever is deployed already. If part 2's Notes zip isn't deployed yet, deploy it after this one.

## What's new
- **Seating:** Roster tab → **From ClassMap…** (beside Parse Roster) adds names from another list, or from a list on a Notes page.
  - Names go in the way pasted ones do: no doubles, and the toast says how many were added.
  - Check boxes from Notes don't come along.
  - Only lists and Notes pages are offered, never the list you're filling.
- **Library:** Edit book → **From ClassMap…** (beside Photo of the cover) uses Pixel art or a seating chart as the cover.
  - Small Pixel art is made big with sharp, square pixels (8 × 8 becomes 600 × 600).
  - **Save** waits for the picture to be ready if it's tapped right away.
- **Pixel:** the Reference images menu → **From ClassMap…** opens another artwork, a seating chart or a book cover as an image window. The artwork you're in isn't offered.
- The picker can now be limited to the kinds an app can use (`kinds` in grab.js), and it's marked so Seating's page translation leaves its words alone.

## Files (this part)
- **Changed:** src/site/grab.js, app/index.html, src/landing/roster.js, src/main.js, src/i18n/es.js, src/library/main.js, src/library/es.js, src/pixel/ui/refs.js, tests/catalog.spec.js
- **New:** CATALOG-APPS.md, deploy-catalog-apps.ps1
- No new packages.

## Tests
- `tests/catalog.spec.js` now has 12 tests. New ones:
  - Seating: names from a list and from a Notes page, with doubles skipped.
  - Library: Pixel art as a cover, saved at 600 × 600.
  - Pixel: three reference windows, from art, a chart and a book.

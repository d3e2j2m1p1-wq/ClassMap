# ClassMap Library - My collection, D3: two fixes from the D2 test run

This includes V1-V3, D1 and D2 (not pushed yet). It replaces the D2 zip.

## Fixes
- **The feature card's title is now a link** to the title's page. The D2 test clicked the first
  "SPY x FAMILY" on the page, which on some computers was that (unclickable) title. The tests
  now open titles from the list, and the title works for people too.
- **Pixel's video export no longer makes empty files on a busy computer** (src/pixel/ui/video.js).
  With many things running, the browser's recorder could save nothing from a very short clip.
  Now the recorder hands over its data every 200 ms, the picture is offered to it again every
  100 ms, a clip lasts at least half a second, and if nothing came out it records once more.
- **The manga reader shows the chapter's name at once.** It used to measure every picture first;
  now it measures the first pages to decide pages or strip, and measures the rest only for strips.
  A strip's pictures keep their own shape once loaded.

## Files
- Changed: src/collection/components/collection/ClassMapCards.tsx, src/collection/manga/MangaReader.tsx,
  src/pixel/ui/video.js, tests/collection2.spec.js, tests/collection3.spec.js.

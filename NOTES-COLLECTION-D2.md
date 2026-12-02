# ClassMap Library - My collection, D2: Tapas and webtoon chapters scroll on their own

This includes V1-V3 and D1 (not pushed yet).

## What changed (the manga reader, src/collection/manga/MangaReader.tsx)
- The reader looks at a chapter's pictures and picks how to read it:
  - very tall pictures, or pictures all the same width with different heights (how Tapas and
    Webtoon slice an episode: Tapas pages are 940 px wide with any height) -> one long strip;
  - pictures that are all page-shaped -> pages, as before (tap the sides or use the arrow keys).
- The strip: pictures sit edge to edge with no gaps, centred and up to 940 px wide (Tapas' width),
  full width on phones. Each picture's space is set before it loads, so nothing jumps while
  reading. Pictures load as they come near the screen.
- The bars hide while you scroll down and come back when you scroll up or tap.
- At the bottom of an episode: "Next chapter: Episode 2", or "You're all caught up".
- Your spot is kept to the exact scroll position, and the chapter is marked read at its end.
- The scroll / pages button is still there; switching by hand is remembered for that title.

## Files
- Changed: src/collection/manga/MangaReader.tsx.
- New: tests/collection-strip.spec.js (3 tests: a Tapas-style folder, which chapters are strips,
  and switching by hand).

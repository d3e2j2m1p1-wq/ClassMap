# Library: Books first, the Collection in Spanish, tidy capitals

**Deploy the app bar batch (classmap-app-bar.zip) first.** This batch is built on top of it.

## Books first
- The **Class shelf** is now called **Books** (Spanish "Libros"). It is the first tab, and Library opens on it.
- If you were last in the **Collection**, Library opens there instead. A bare `/library/` follows that rule. `/library/#/` always opens the Collection, and so does the old `/library/collection/` address.
- On the shelf:
  - The heading says "Books".
  - The subtitle says "Every book you lend, on one shelf."
  - Its separate language menu is gone; the app bar's switch does it now.
  - The book card for sharing says "From our library".
  - A backup file is named "Books 2026-12-04.cmlibrary".

## The Collection in Spanish
- The Collection pages came from Vetro and were English-only. Now, in Spanish, they're translated on screen as they appear (`src/collection/translate.js`, with the dictionary in `src/collection/es.js`, about 470 phrases). This covers:
  - every page: Collection, Search, Calendar, Statistics, Settings and the secret vault;
  - the add/edit pop-ups, the video, manga and audiobook players, and the messages.
- The calendar's dates follow the language.
- Titles, notes and anything people type are never translated.
- Any phrase that's still English shows up in `window.__collMissing`. The new test fails if anything is left.

## Tidy capitals
Labels are now in sentence case like the rest of ClassMap, for example:
- "Load 4 Starter Titles" → "Load 4 starter titles"
- "Sort & Filter" → "Sort and filter"
- "Secret Folder" → "Secret folder"
- "Not Started" → "Not started"
- "Export JSON Backup" → "Export a JSON backup"

A few stale lines were fixed along the way:
- "Install My collection" → "Install Library".
- A settings note said cloud data lived in "Supabase". It now says your Google Drive copy is untouched.

## Honest homepage
The Library panel used to say "Run a class library." It now says "Lend books, and keep track of what you watch." Its points are:
- scan an ISBN;
- lend a book in three taps;
- a collection for the anime, movies, series and manga you follow.

Spanish matches. The homepage demo shows Books first.

## Tests
- New: `tests/library-spanish.spec.js`. It checks that Library opens on Books and then where you were, and that the Collection has no English left on any page.
- Updated for the new names and labels: the collection and library tests, `apps.spec.js` and `library4.spec.js`.

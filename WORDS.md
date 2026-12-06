# What do you call them? (lists and people, in every app)

ClassMap no longer has to say "class" and "students". Everyone picks their own words once, and Seating charts, Library and the homepage demo use them.

- **Your lists:** List (the default), Class, Team, Group, or your own word.
- **The people in them:** People (the default), Students, Players, Members, or your own word.
- **Your own word:** type one and more than one ("crew", "crews"). For Spanish, also choose **el** or **la**, so the little words agree ("la clase" becomes "el equipo", "de la clase" becomes "del equipo", "una clase nueva" becomes "un equipo nuevo").
- **Where:** Make it yours on the website, and Seating's ⚙ menu → "🏷 What you call them". It's saved on this device ('cm-terms'), and changing it updates the page at once.
- **Only ClassMap's own wording changes.** Names people typed ("Class 5B", a student called "Classen") never change. "Google Classroom" stays as it is.

## How it works
- `src/site/terms.js` swaps the words in ClassMap's text, in English and Spanish, and fixes the articles and adjectives in Spanish.
- `src/site/termspicker.js` and `src/site/termspicker.css` are the picker: in Make it yours, and as a small window in the apps.
- Seating's translator (`src/i18n/i18n.js`) now runs in English too, but only on ClassMap's own text (the phrases in its dictionary). Library's `t()` uses the words as well.
- **Slides is left out on purpose.** There, "class" usually means a lesson or the audience ("start class", "class code"), not a list, so swapping it would read wrong.
- **Notes** will follow in its own small batch.

## Small wording fixes that came with it
- Spanish: Seating's Roster tab is now **Nombres** (it was "Lista", which would clash with the new default "lista").
- "Add one below." in Spanish now says "Usa el cuadro de abajo.", so it fits any word.
- "The whole class can hear you" (voice level) now says "Everyone can hear you".
- Send says "another device or another person" (it said "teacher").

## Tests
- The tests run with Class and Students (`VITE_TERMS_DEFAULT=class` in `playwright.config.js`), so the hundreds of existing checks still read as written. Visitors get List and People.
- Updated: `spanish.spec.js` (the Roster tab is "Nombres" in Spanish) and `share.spec.js` (the ⚙ menu has one more item).
- New: `tests/terms.spec.js`. It checks:
  - the default words in English and Spanish, with a typed name kept as typed;
  - Team and Players from the ⚙ menu, with Spanish that agrees ("Agregar un equipo");
  - your own word with el or la;
  - Make it yours on the website, with Seating and Library following it.

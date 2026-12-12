# ClassMap on phones, batch 3: Library and Pixel (P5)

Builds on everything since 7db9e7d, phone batches 1 and 2 included; this zip carries all of it.
The plan: "ClassMap on phones: execution plan" (the doc).

## Library on a phone (760 px wide or less)

- **The dock at the bottom** now shows each part's name under its icon: Books, Collection, Search,
  Calendar, Stats, Settings (in Spanish: Libros, Colección, Buscar, Calendario, Cifras, Ajustes).
  It spans the screen, every part is 44 px or more, and the sliding pill and hide-while-scrolling
  stay as they were. Screen readers still hear "Statistics".
- **Windows come up from the bottom:** a book, Check out, Add a book and the rest open as sheets,
  full width, with a handle line on top. Their buttons (✕, − / + copies, the chips) are 44 px.
- **The top** (the wren, apps, dark mode) was already tidy on phones, so it stays as it is.

## Pixel on a phone

- **The editor's top bar:** Back, the name, ⋯ and Export, all 44 px. The name has room again (it
  used to show "Untitle").
- **⋯** opens a sheet with Timeline, Layers, Reference images, Send to another device and Settings.
  Timeline and Layers say "Showing" or "Hidden". Each row presses the real button, so nothing about
  what they do changes. ⋯ is highlighted while the timeline or the layers are showing.
- **A tool's options** (tap the tool again), Symmetry, and the timeline's and layers' options come
  up from the bottom, full width, and scroll if they're long.
- Zoom stays locked to Pixel's own pinch (maximum-scale=1 is unchanged).

On a computer nothing changes in either app (tests check it).

## Tests

- `tests/phone-library.spec.js` (4) and `tests/phone-pixel.spec.js` (5): phone checks, Spanish, and
  the computer view unchanged.
- `tests/pixel6.spec.js`: the phone part opens the timeline from ⋯ now.

## Next

P6, the website on phones: Make it yours as a sheet, the home page as a row of cards to swipe, the
Apps page as a grid, and phone screenshots.

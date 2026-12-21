# The new Notes, N1: home and lists

Plan: "ClassMap Notes plan" (Claude Doc), phase N1. Builds on commit ba7e18b (N0). Still at the hidden
address **classmap.dev/new-notes/**; /notes keeps serving the current Notes.

## Home

- **Pinned**, **Lists in progress** and **Recent**, as cards. A list's card shows "3 left · 12 items"
  and the next three things on it. Recent is everything else, most recently opened first.
- **The bar at the bottom** searches as you type, through names and what's on each list. Enter opens
  the list with that name (any case, any accents), or starts a new one if there isn't one. The button
  says which: **Open** or **New list**.
- Each card's **⋯** has Pin to the top (or Unpin), Rename, and Move to the trash (with Undo).
- The preview notice can be hidden with its ✕. "Add a test note" (N0) is gone.
- Pages and boards (from N0's test notes) show in Recent. Opening one says it comes in a later update.

## A list

- **Adding:** the bar adds an item at the end of the heading tapped last. A heading stays chosen
  until it's tapped again, or the "↳ Costco ✕" above the bar is tapped. Start with `#` (or press the
  heading button) to add a heading. A new heading is chosen straight away, so the items typed next go
  under it.
- **Crossing off:** one tap. The message at the bottom has **Undo**. Tap again to put it back.
- **Checked items** (in the list's ⋯ for now, Settings in N3): **Cross off** (the default), **Cross
  off and sink to the bottom**, or **Vanish** (with "Show 3 checked"). The choice is for every list.
- **Editing:** Edit, or a long press on an item, or a right-click. Rename items and headings, or
  delete them (Undo). Deleting a heading keeps its items. Enter moves to the next one, Escape finishes.
- **Done:** 1.6 seconds after the last item is crossed off, the list goes to the trash. The message
  offers **Undo** (back to the list) and **Start again**. Uncrossing something in that moment keeps the
  list. If you leave the list during that moment, it still goes.
- **Usual items:** when a list is finished, its headings and items are kept as that name's usual
  items. **Start again** makes a new list with them, none crossed off. A new list with the same name
  offers **Add your usual 14 items**. The ⋯ menu also has **Uncheck everything** (with Undo).
- **Suggestions:** every item added is remembered (up to 1,500, with the heading it went under). While
  typing, up to four come back as chips above the bar (three on a phone): starts of names first, then
  starts of words, the most used first. Items already on the list, not crossed off, are left out. A
  tapped suggestion goes under the chosen heading, or else under the heading it had last time, if this
  list has one.
- A list opened and left with no name and nothing on it isn't kept.
- The same list open in two tabs stays the same.

## How it's kept (for N2 onwards)

- A list is one `Y.Array('items')` of `Y.Map`s in the note's Yjs document:
  `{ id, kind: 'item' | 'heading', text, done, doneAt }`. Headings and items share one flat array, so
  two devices editing one list (shared lists, later) merge cleanly. A unit test checks that.
- Each note's record now also keeps `total`, `left`, `preview` and `text` (for the cards and search),
  plus `openedAt` and `pinned`.
- The database is now version 2, with two new parts: `past` (items added before) and `usual` (a
  list's usual items, by name). A tab still running N0 closes its connection when N1 opens.
- Changes are now saved 30 ms after they're made, not 400 ms. In testing, a reload straight after
  adding an item could lose it.
- The choices live in `src/notes/prefs.js`: checked (cross, sink, hide), done (trash, keep, ask),
  usual and suggest. N3's Settings screen will show them all.

## Files

- **New:**
  - `src/notes/home.js`, `listview.js`, `list.js`, `trash.js`, `prefs.js`, `names.js`
  - `tests/notes-n1.spec.js`, `unit/notes/list.test.js`
  - `NOTES-N1.md`, `deploy-notes-n1.ps1`
- **Changed:**
  - `src/notes/views.js`: now picks the screen from the address.
  - `src/notes/main.js`, `store.js`, `ui.js`, `es.js`, `notes.css`
  - `tests/notes-n0.spec.js`: uses the new home screen in place of "Add a test note".

## Tests

- `tests/notes-n1.spec.js` (12 tests):
  - home, search and the card menus;
  - headings and adding, crossing off and Undo, the three checked styles, editing and a long press;
  - done and Start again, usual items, suggestions, empty lists not kept, two tabs;
  - Spanish, and the phone layout.
- `tests/notes-n0.spec.js` (9) still passes with the new home screen.
- `unit/notes/list.test.js` (18): adding under headings, deleting and Undo, sections, done, usual
  items, suggestions, merging two devices, and the choices.
- Run here against Chrome 158, the 21 Notes tests and the unit tests all passed. The full run is in the
  deploy script.

## Hand checks (after the deploy)

1. On a phone, open classmap.dev/new-notes/ and type **Groceries** in the bar, then Enter.
2. Type `# Costco`, a few items, then `# Safeway` and a few more. Tap Costco and add one more: it should
   go under Costco.
3. Cross things off with one tap. Try Undo, and try the three styles in ⋯.
4. Long-press an item to rename it. Delete a heading: its items stay.
5. Cross off the last item. A moment later the list should be in the trash, and the message should
   offer Undo and Start again. Try Start again.
6. Start a new list and type the first letters of something from last time: it should come back as a
   suggestion.
7. Turn on airplane mode and do the same. Everything should still work.
8. "Done when" for N1: two weeks of groceries without going back to Apple Notes.

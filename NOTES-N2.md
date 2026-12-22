# The new Notes, N2: pages

Plan: "ClassMap Notes plan" (Claude Doc), phase N2. Builds on commit ad5770f (N1). Still at the hidden
address **classmap.dev/new-notes/**.

## One change to how the home bar works

From N2, the bar on the home screen starts a **page**, as the plan's settings table says (new notes
start as a page). Start with a dash for a **list**: `- Groceries`. The button shows which it will make:
**New page**, **New list**, or **Open** when a note with that name already exists. Typing `Groceries`
still opens the Groceries list you already have. A Settings choice in N3 can make lists the default.

## Pages

- **The name, then the writing.** Enter in the name goes to the writing.
- **What a page can hold:** three sizes of heading, bold, italic, underline, strike, links, bulleted
  and numbered lists, checklists, quotes, a divider, tables and pictures.
- **Shortcuts while typing:** `# ` `## ` `### ` for headings, `- ` for bullets, `1. ` for numbers,
  `[ ] ` for a checklist.
- **The / menu:** type `/` and then a few letters (`/tab`, `/check`, `/pic`) and press Enter. It finds
  blocks by Spanish words too (`/tabla`, `/tareas`).
- **The toolbar:** heading size, bold, italic, bullets, numbers, checklist, picture, table, undo and
  redo. On a laptop it stays under the header. On a phone it sits at the bottom, above the keyboard.
  Inside a table, a rows-and-columns button adds and deletes rows and columns, turns the header row on
  or off, and deletes the table.
- **Undo** is Yjs's own. It undoes only your own changes, and changes made within half a second undo
  together.
- **Pictures:** add them with the picture button, the / menu, pasting or dropping, up to 10 at a time.
  Each one is made smaller first (at most 1,800 px, WebP) and kept on this device in its own place, with
  the page holding only its id. Pictures are deleted when the page is deleted for good. One removed from
  a page stays until then, so Undo can bring it back.
- **A checklist becomes a list.** Inside a checklist, **Make it a list** makes a list named after the
  heading just above it (or the page's name), with what was ticked already crossed off. The checklist is
  replaced by a link to the new list, and the message offers **Open it**.
- **Links:** a link to another note opens it here. Any other link opens in a new tab.
- **Printing:** ⋯ → Print, or Ctrl+P. Only the name and the writing print, black on white: no
  header, no toolbar, tables with lines and a grey header row, checkboxes as boxes. Headings stay with
  what follows them, and rows and pictures aren't split across pages. Lists print the same way (their ⋯
  has Print too).
- **The home screen:** a page's card shows its first three lines, and search finds what's written in it.
- A page opened and left with no name and nothing in it isn't kept.
- The same page open in two tabs stays the same.

## Under the hood

- **Tiptap 3.35.3**, all MIT and all free extensions: `@tiptap/core`, `pm`, `starter-kit`,
  `extension-collaboration`, `y-tiptap`, `extensions` (placeholder), `extension-list` (checklists),
  `extension-image`, `extension-table` and `suggestion` (the / menu).
  - They add 41 packages, every one MIT or BSD, and no other licence.
  - The new Notes' script grows to 128 KB gzipped.
- **A page is `Y.XmlFragment('page')`** in the note's Yjs document, kept through Tiptap's Collaboration
  extension. `page.js` reads it without the editor, for search and the cards. The unit tests build pages
  with Tiptap's own schema.
- **The database is now version 3**, with a new `files` part for pictures: `{ id, note, blob, type, at }`.
- **Saving changed again.** Each change is now saved straight away, before anything else runs, instead
  of 30 ms later. A ticked checkbox could be lost when the page was reloaded at once.

## Files

- **New:**
  - `src/notes/pageview.js`, `editor.js`, `page.js`
  - `tests/notes-n2.spec.js`, `unit/notes/page.test.js`
  - `NOTES-N2.md`, `deploy-notes-n2.ps1`
- **Changed:**
  - `package.json`, `package-lock.json`: Tiptap.
  - `vite.config.js`: the Tiptap packages are prepared when the dev server starts. On the first deploy
    run, Vite found them partway through and reloaded every open page, which broke two Seating tests and
    one Notes test.
  - `src/notes/`: `views.js` (pages open), `home.js` (the bar starts pages; page cards), `store.js`
    (files; saving), `list.js` (`fill` keeps what's crossed off), `listview.js` (Print), `prefs.js`
    (`newKind`), `ui.js` (icons), `es.js`, `notes.css` (pages, the toolbar, printing).
  - `tests/notes-n0.spec.js`, `tests/notes-n1.spec.js`: lists are started with a dash now.

## Tests

- `tests/notes-n2.spec.js` (8 tests):
  - writing with headings, bold and checklists, kept after a reload, then the home card and search;
  - the / menu, a table with its rows and columns, undo and redo, and the heading menu;
  - pictures: made smaller, kept apart, deleted with the page;
  - a checklist becoming a list, and the link to it;
  - printing, as a real PDF;
  - an empty page not kept, and two tabs;
  - Spanish, and the phone layout.
- `unit/notes/page.test.js` (5): reading a page, its summary, empty or not, and checklist items.
- Run here against Chrome 158, the 29 Notes tests and all 102 unit tests passed, and so did the build.
  The full run is in the deploy script.

## Hand checks (after the deploy)

1. Open classmap.dev/new-notes/ on a laptop and type **Sub plan for Friday**, then Enter.
2. Write a short sub plan:
   - a `## Period 2` heading, a few lines, and a checklist (`[ ] `);
   - a table (`/table`), and a picture (the picture button).
3. ⋯ → Print. Print to PDF and look at it. That's N2's "done when": a sub plan written here prints well.
4. On a phone, open the same page from the home screen. The toolbar should sit above the keyboard.
5. Put the cursor in the checklist and press **Make it a list**. The list should open from the link.
6. On the home screen, type `- Groceries` and check that the button says **Open**. Type a new name with
   a dash and it should say **New list**.

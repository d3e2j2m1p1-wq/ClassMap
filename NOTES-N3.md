# The new Notes, N3: tidy-up and settings

Plan: "ClassMap Notes plan" (Claude Doc), phase N3. Builds on commit 46c1bbb (N2). Still at the hidden
address **classmap.dev/new-notes/**.

## The home screen, kept calm

- **Stacks:** notes of the same kind with the same name (any case, any accents) fold into one card,
  say "Sub plan ×52 · newest yesterday". Tapping it lists them all, newest first, each with its own
  ⋯. Its own ⋯ has Open the newest, Archive all but the newest, and (with folders on) Move all to a
  folder. Search results fold the same way. Settings can turn stacks off.
- **Caps:** Lists in progress shows 8 and Recent shows 12, then a **Show all (36)** button.
- **"Open your Groceries list":** while you type in the bar, up to three notes whose names start with
  what you've typed are offered above it. With a dash, only lists are offered. Archived notes are
  offered too, marked "archived".
- At the bottom: **Archive · Trash · Settings**.

## Archive

- A card's ⋯ has **Archive** (with Undo). Archived notes leave the home screen and lose their pin.
- Search still finds them, marked "Archived". Opening one, from search, its chip or the Archive,
  brings it back.
- The **Archive** screen has Bring back (Undo) and Move to the trash (Undo) for each note.

## Tidy-up

- **Settings → Tidy-up:**
  - "Leave them", "Ask me" (the default) or "Archive them by themselves";
  - after 1, 3 (the default) or 6 months without being opened.
- **Ask me** shows one dashed line on the home screen: "4 notes haven't been opened in 3 months",
  with **Tidy up** and **Not now**.
  - Tidy up lists them, all ticked, with the day each was last opened, and archives the ticked ones.
    The message offers Undo and Open Archive.
  - After either button, the line waits two weeks before it asks again.
- **Automatic** archives them when Notes opens, with a message that offers Undo and Open Archive.
- Pinned notes never move. Neither do archived or trashed ones.

## Folders (off until turned on)

- **Settings → Folders:** turn them on, then make, rename and delete folders there. Deleting a folder
  keeps its notes; they just aren't in a folder anymore. There's one level only, as the plan says.
- With folders on, a row of chips (All, Period 2, …) filters the home screen. A card's ⋯ has
  **Move to a folder**, where you can also make a new folder.
- A note started while a folder is chosen goes into that folder.

## Settings

- Opens from the bottom of the home screen (#/settings). Every change is saved the moment it's made.
- **Groups and defaults, as in the plan's table:**

  | Group | Settings (default) |
  | --- | --- |
  | Home | show Pinned, Lists in progress, Recent (all on) · cards or rows (cards) · stacks (on) |
  | Lists | checked items (cross off) · when a list is done (trash) · usual items (on) · suggestions (on) |
  | Writing | new notes start as (page) · "- " for a list (on) · text size (medium) |
  | Kinds of note | pages, lists (both on; one always stays on) |
  | Tidy-up | off, ask or automatic (ask) · after 1, 3 or 6 months (3) |
  | Trash | 1, 7 or 30 days (7) |
  | Folders | off |

- **Search** finds a setting by its name, its group, its choices or other words for it, in English
  and Spanish. For example, "font" finds Text size and "papelera" finds the trash settings.
- Language, light or dark, and colour themes stay in ClassMap's Make it yours. Settings says so, with a
  button to ClassMap's home page.
- Boards and live (N4, N5) and Saving (N6) join Settings when those parts exist, since they'd do
  nothing yet.
- Turning a kind of note off: if pages are off, new notes start as lists. If lists are off, the dash
  shortcut goes away too. Notes that already exist still open.

## The first-run setup

- On the first open (yours too, once), a short sheet asks the four starred choices:
  - how checked items look;
  - what happens when a list is done;
  - what new notes start as;
  - tidy-up.
- **Done** or **Skip** closes it for good. Choices are saved as they're tapped, and Settings has
  everything after that.

## Also fixed

- **A menu could close the next one.** A ⋯ menu opened and closed again straight away (a quick tap,
  then Escape) left a listener behind. The next menu then closed on the first tap inside it, and its
  choice did nothing. The new folder test caught it about one time in four.
- **"Archive" in Spanish** is now "Archivar" for the action and "Archivo" for the place.

## Files

- **New:**
  - `src/notes/settings.js` (Settings and the setup), `archive.js`, `stack.js`, `tidy.js` (stacks,
    staleness, sections)
  - `tests/notes-n3.spec.js`, `tests/notes-year.js` (a year of fake notes), `unit/notes/tidy.test.js`
  - `NOTES-N3.md`, `deploy-notes-n3.ps1`
- **Changed:**
  - `src/notes/`: `home.js`, `prefs.js` (every choice), `views.js` (the new screens), `main.js`
    (automatic tidy-up, text size, the setup), `ui.js` (the menu fix, icons), `i18n.js`, `es.js`,
    `notes.css`
  - `tests/notes-n0.spec.js`, `notes-n1.spec.js`, `notes-n2.spec.js`: they skip the setup.

## Tests

- `tests/notes-n3.spec.js` (11 tests):
  - the setup, and Settings with search;
  - stacks, the open chips, Archive;
  - tidy-up (ask and automatic), and folders;
  - **a year of fake notes**: 134 notes over 365 days. The home screen shows 2 pins, a few lists, 12
    recent (with Sub plan ×52 as one card) and the tidy-up line, at most 22 cards in all;
  - Spanish, and the phone layout.
- `unit/notes/tidy.test.js` (10): stacks, staleness, sections, caps, and the choices with their rules.
- Run here against Chrome 158, all 40 Notes tests and the Notes unit tests passed, and the build passed.
  The full run is in the deploy script.

## Hand checks (after the deploy)

1. Open classmap.dev/new-notes/. The setup should show once. Pick your four choices.
2. Open Settings from the bottom of the home screen. Search for "trash", then try Rows and Large text.
3. Make two pages with the same name. They should stack into one card.
4. Type the first letters of Groceries in the bar. "Open your Groceries list" should appear above it.
5. Archive a note from its ⋯. It should leave the home screen, and search should still find it.
6. Turn on folders in Settings, make one, and move a note into it.
7. N3's "done when" is covered by the year-of-notes test. You can see it for yourself in the browser
   console on /new-notes/: paste the contents of `tests/notes-year.js`, run `__makeYear()`, and reload.
   **That adds 134 fake notes to your real ones**, so do it in a private window.

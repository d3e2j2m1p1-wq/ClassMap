# The Notes demo, and scrollbars that fit

Builds on commit 644a5ef (Slides retires, step 1).

## The Notes demo (home page and Apps page)
The little Notes on the home and Apps pages showed the old AFFiNE Notes: a sidebar, templates, "Edgeless",
kanban. It now shows ClassMap Notes as it is (`src/site/demos/notes.js`, styles in `demos.css`). It's in
English and Spanish, works in dark mode, and saves and sends nothing.
- **Your notes:** cards for a lesson plan, a field-trip list, a board of volcano ideas and a sub plan.
  Each card has a preview: a page's first lines, a list's items (ticked ones crossed out), a board's sticky colours.
- **The typing bar:** a name makes a page, and "- name" makes a list. The new note opens straight away and
  joins the cards.
- **A page:** tick the checklist. "/" opens the menu (Heading, Checklist, Table, Picture, From ClassMap…), and
  Checklist adds an item.
- **A list:** one tap crosses an item off, and the count shows how many are left. The bar adds an item, and
  "# name" adds a heading.
- **A board:**
  - sticky notes in four colours;
  - a pen in three colours, and Clear;
  - a button that adds a sticky note;
  - **Live**, which shows what a live board looks like (a code and "3 joined"). Nothing connects.

On the home page it's frozen, like the others: it shows the cards and the bar.

## Scrollbars
The system's grey scrollbar with arrows (in Make it yours, and on Windows) didn't match the site.
- **Panels and the little apps** (Make it yours, every demo) now scroll with no bar at all. The wheel, touch,
  keys and dragging still work.
- **The page itself** keeps a slim, rounded bar in the theme's colour (teal, or the chosen theme's), with
  no arrows. That way you can still see where you are on a long page. The guides, privacy and contact pages
  have the same bar.
- This covers the website only. The apps (Seating, Notes, Library) keep their own scrollbars for now.

## Tests
- `apps.spec.js`:
  - the Notes demo test is rewritten for the new demo: cards, page and "/" menu, list with crossing off,
    "# heading" and new items kept in view, board with pen, sticky and Live, and the typing bar making a
    page and a list;
  - the Spanish test checks the Notes demo too.
- `home.spec.js`: a new test checks the slim page bar, and no bar in Make it yours or in the demos. It also
  checks the slim bar on the guides page.

Run here: apps, home, phone-site, site, site-es and slides-sunset all pass (40), plus 139 unit tests.

## Fix 1
The first deploy stopped on one Seating phone test (`phone-home`, ☰ classes panel), which this change doesn't
touch. Seating doesn't load the site's styles. The test reopened the panel right after switching to class 6D.
On a fast computer, 6D finished drawing a moment later and closed the panel again, so the Add button was
hidden. The test now waits for the panel to close, then opens it again if it has to, until the Add button is there.
The app itself is unchanged.


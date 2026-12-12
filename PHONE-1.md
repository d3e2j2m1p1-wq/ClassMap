# ClassMap on phones, batch 1: the phone kit and Seating (P1 + P2)

Builds on everything since 7db9e7d (the catalog parts, Pixel in Spanish, the Spanish pages); this
zip carries all of it, so it works whether or not classmap-es-pages.zip was deployed first.
The plan: "ClassMap on phones: execution plan" (the doc).

## What a teacher sees on a phone (760 px wide or less)

- **A slim top bar in a chart:** Home, the chart's name, Undo, and ⋯. Redo, Print, Present, Send and
  Light / dark are in ⋯. The ⋯ menu now opens above everything (it used to open behind the List bar).
- **The four tabs at the bottom,** with icons and names, and a pill that slides to the tab you tap.
- **Nothing over the room.** The Auto-Assign panel is a sheet folded to one line at the bottom:
  "Every rule kept ✓" (or "1 rule not kept") over "18 of 20 seated", with a button for the list
  and Auto-Assign. Swipe it up for the options, down to fold it.
- **The list (roster and rules)** opens as a tall sheet from the people button on that line.
- **The share suggestion** ("Every rule kept ✓ … Send it") is a red dot on ⋯ and a box at the top of
  the menu, never a card over the room.
- **The helper bubble** stays on the home page; in a chart it's ⋯ → Ask ClassMap.
- **Toasts** in a chart appear under the top bar, where no sheet covers them.
- **A room you can read:** it opens fitted to what's drawn (not the empty page around it), but never
  smaller than 36 px seats; a wider room scrolls sideways. Fit (in − / Fit / +) still shows it all.
- **Seating by tapping:**
  - Tap a seated person → a sheet with their name: tap any seat to move them there, tap someone to
    swap the two, or pick a table with room from the list ("Table 4 · 4 empty"). Unseat and Pin are
    in the sheet (the tiny ✕ and Pin buttons beside the seat are hidden on phones).
  - Tap an empty seat → "Who sits here?": people without a seat first, then everyone else.
  - Dragging works as before.
- **Roster tab** in one column, so names aren't cut off. Layout tools are 44 px tall.
- **Spanish** for every new phrase; lists and people in the teacher's own words.

On a computer nothing changes (a test checks it).

## The phone kit (src/site/phone/) for the next batches

| File | What it gives an app |
| --- | --- |
| `phone.css` | Sizes, the tab bar, sheets, rows, buttons; colours from the app's own theme |
| `core.js` | `isPhone()`, `onPhoneChange()`, `watchKeyboard()` (the tab bar steps aside while typing) |
| `tabbar.js` | `enhanceTabBar(el)` (an app's own tab row becomes the bar on phones), `phoneTabBar()` |
| `sheet.js` | `openSheet({ title, content, modal })`, `swipeSheet(el, { up, down })`, `closeSheets()` |
| `topbar.js` | `phoneTopBar({ back, title, actions, more })` for apps with no header of their own |

## Left for later (noted in the plan)

- The Layout tab's table options still open as the floating panel; they become a sheet with the
  Slides batch, which needs the same piece.
- The sheet has two heights (folded and open) rather than three; open is enough for Auto-Assign.

## Tests

- New `tests/phone-seating.spec.js` (8 tests) and `tests/phone-checks.js` (the shared phone checks:
  sideways scrolling, 44 px targets, 16 px text boxes, nothing covering the work).
- `tests/mobile.spec.js`: three expectations changed on purpose. The room fits what's drawn with
  36 px seats (it was "the last table on screen"), Fit by hand shows the whole room, and the list
  sheet opens from the Auto-Assign line (it had its own bar at the top).

- `tests/slides-board.spec.js`: a load flake fixed (it pressed N before the board listened for keys).
- Full run here: 499 of 500 passed (the one was that board test, now fixed and passing), plus the
  speed tests.

## After deploying, on your iPhone (about 10 minutes)

Open a chart in Safari and from the home-screen icon: the tabs, the Auto-Assign line (tap and
swipe), tapping a person and an empty seat, ⋯ (scroll to its last item), turning the phone, typing
the chart's name (the tabs should step aside), dark mode, Español.

# ClassMap Notes, N9: swipe to delete, and a steady bar above the phone keyboard

Builds on commit f284202 (the seating chart maker page).

## The bar jumping around with the keyboard up (the recording)
On an iPhone with the keyboard up, scrolling a list made the "Add an item" bar (and its "↳ heading" chip)
jump around. It went behind the keyboard, slid out of view, then came back. The Notes header popped in and
out the same way.
- **Why:** with the keyboard up, iOS scrolls the whole page under it and only reports the change late.
  The bar was fixed to the page and moved only when the report came in, so it kept catching up.
- **Now:** while the keyboard is up (`followKeyboard` in `src/notes/ui.js`, `html.nt-kb` in `notes.css`):
  - the page itself stops scrolling;
  - the body is pinned to the part of the screen you can see, and only the notes area scrolls;
  - the bar sits at the bottom of what you can see, right above the keyboard, and the header stays put;
  - if iOS still pans the screen, everything moves together, every frame, so there is nothing to jump;
  - when the keyboard goes down, the page scrolls normally again, at the same place.
  - It applies to the home bar, a list's bar, and a page's tools on a phone. Zooming in with two fingers
    isn't taken as a keyboard.
- **Also fixed:**
  - A new item is scrolled into view above the bar. It used to stop just behind the bar and its chip,
    because it was scrolled to before it was drawn.
  - On a page, the line you're typing stays above the tools when the keyboard comes up, and while you
    type. It used to sit behind them.

## Swipe to delete
- **Swipe an item to the left.** The row slides over a Delete, which turns red once you've gone far enough
  (about a third of the row, or a quick flick). Let go and it's deleted, with Undo in the message.
- **A short swipe springs back.** Up and down still scroll the list, and a tap still crosses an item off.
  Crossed-off items can be swiped away too.
- Long press still edits an item. Edit mode still has the ✕ buttons, for a keyboard or a mouse.

## Also added (found while checking)
- **⋯ → Delete crossed-off items:** after the shop, clear what's crossed off and keep the rest. Headings
  stay, and the message has Undo. (Uncheck everything was the only option before.)

## Checked, and left for later (ideas, not bugs)
- Dragging items to reorder them, or to move one under another heading.
- Swiping a heading: for now, a heading is deleted from Edit.
- Swipe on the home screen cards (to pin or to move to the trash).

## Tests
- **`tests/notes-n9.spec.js`** (new, 4 tests):
  - swiping: delete with Undo, Delete behind the row turning red, dragging back, a short swipe, up and
    down, a tap, a crossed-off item, and saved after a reload;
  - Delete crossed-off items, in Spanish, with Undo;
  - the keyboard on a list: the bar right above it, the page not scrolling, the same items in view, the
    notes area scrolling under a still bar, iOS panning, a new item above the bar, the page back where it
    was when the keyboard goes down, and nothing left pinned after leaving;
  - the keyboard on a page: the caret above the tools while typing, and pinch-zoom not counted as a keyboard.
  - The keyboard is played by a stand-in for `window.visualViewport`, which is how the browser reports how
    much of the screen the keyboard leaves.
- **Three older Notes tests** failed now and then on a busy computer, because they didn't wait for the right
  screen. They wait now:
  - `notes-n2` (a page on a phone): it measures a home card only once the home screen has finished drawing;
  - `notes-n1` (a list on a phone): it waits for the list to open before typing. Typed too soon, the words
    went to the home bar;
  - `notes-n6` (From ClassMap): it goes back to the home screen and waits for it.

Run here: the whole default set, 373 tests (everything but Pixel's and Slides' own). notes-n1 and notes-n6
timed out once on that busy 20-minute run, and pass after the fixes above. The new tests passed 4 times in a
row. Unit tests: 139.

On a real iPhone, open a list with a dozen items, tap the bar and scroll up and down. The bar should stay
right above the keyboard.

## Fix 1
The first deploy stopped on `live-relay.spec.js` "live room for a class… never more". That's a relay test
this phase doesn't touch, and it has been flaky before (N6 fix 1). It waited until 39 guests were still
connected, then at once expected the 40th guest's close to have been recorded. A socket stops counting as
connected a moment before its close event arrives, so on a fast computer that check came too early. The test
now waits for both together: 39 connected and 1 closed. It passed 5 times in a row here.

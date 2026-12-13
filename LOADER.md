# The ClassMap loader

Twin Orbit (from Loading UI, the component you sent) in ClassMap's colours: a **teal** centre dot
with **coral** and **gold** circling it, half a turn apart. Builds on commit 0f88177.

## Where it shows

- **While each app starts** (Seating, Slides, Library, Pixel): a quiet screen with a big loader in the
  middle. It only fades in if starting takes longer than about a third of a second, so a quick start
  never flashes it, and it goes away the moment the app is ready.
- **Waits:** "Getting a code…", "Connecting…" and "Waiting for them to tap Send…" when sending
  (Seating, Pixel, Slides, Library), Google Classroom's "Connecting to Google…" and "Loading your
  classes…", and Slides' sharing, printing and video steps.
- **Library:** all 17 spinning rings (in buttons, Drive downloads, search, the calendar, the manga
  reader) are now the loader, and "Loading audiobook…" and "Loading title…" have it above the words.

## How it behaves

- **Colour themes:** each has its own three (Studio blues and grey, Dusk purples, Grove greens and
  clay). Light and dark both work.
- **Calm motion and reduced motion:** no circling; the two dots sit still on either side and the
  centre gently pulses.
- **Screen readers:** the start-up screen says "Loading" ("Cargando" in Spanish); a wait line
  announces its own words ("Getting a code…").
- Three sizes: 16 px in buttons and lines of text, 20 px beside words, 66 px while an app starts.

## Code

- `src/site/orbit.css`: the loader, in plain CSS, so every app uses the same one.
- `src/site/orbit.js`: `orbit()`, `waitLine()` and `bootDone()`, plus the MIT licence notice
  (Loading UI, github.com/turbostarter/loading-ui). MIT is on the allowed list.
- `src/collection/components/ui/twin-orbit.tsx`: the React version for Library
  (`<TwinOrbit />`, `size="sm"`, `label="…"`), with the same classes.
- Each app's `index.html` has the start-up screen and links the loader's styles in `<head>`, so
  they're there from the first frame.

Notes (the AFFiNE fork) has its own start-up screen and isn't part of this batch.

## Also fixed

- Home page on a phone: tapping the last dot under the app cards now lights that dot (at the end of
  the row the last card couldn't scroll far enough to count as "in view").

## Tests

`tests/orbit.spec.js` (7): the start-up screen is gone once each of the four apps is ready; a slow
start shows the loader in the middle and takes it down; "Getting a code…" has it, and Calm motion
stops the circling; ClassMap's colours and a theme's colours.

Full run here: 537 of 539 passed, plus both speed tests; the 2 (a timing window in the new slow-start
test, and the last dot above) are fixed and passed 3 times over.

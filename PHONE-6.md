# ClassMap on phones, batch 6: menus that fit

From your iPhone screenshot. Builds on batch 5 (commit fc071c5); the zip has only the 5 changed
files plus this note and the deploy script.

- **The apps menu** (the ▦ button, in every app) and **Seating's ⚙ menu** used to drop down from their
  buttons and run off the left and right edges of a phone. On phones (760 px wide or less) they now
  come up from the bottom, full width, and sit above the tab bar. Long menus scroll inside.
- **Only one menu open at a time.** Opening ⚙ closes the apps menu, and the other way round. Before,
  ⚙ kept its tap to itself, so the apps menu never heard it and both stayed open.
- The "send it" card steps aside while either menu is open.
- The "Recent" heading in the apps menu was nearly invisible (white on cream); it's dark now.

On a computer the menus still drop down under their buttons (a test checks it).

## Fixed after the first run (fix1)

- **Seating's "ClassMap didn't start" screen** comes up if Seating hasn't started 6 seconds after the
  page opens. If Seating then started a moment later, the screen stayed up over a working app and
  caught every tap. Now it comes down as soon as Seating starts (`src/main.js`). This could happen on
  a slow phone too; on your PC it happened because many tests run at once. New test:
  `tests/boot.spec.js`.
- **Slides' "play by itself" test** checked every so often for slide 2, which is up for only 1 second,
  and on a fast PC it could miss it. The page now writes down each change and the test checks the order
  and timings afterwards (`tests/slides-live.spec.js`).

Tests: `tests/phone-menus.spec.js` (2). Also run here: the phone tests for every app, and every
Slides and website test (257 in all), all passing.

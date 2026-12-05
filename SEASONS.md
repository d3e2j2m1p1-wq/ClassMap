# Home page seasons

The home page dresses up in October and December, then goes back to normal by itself.

## October
- The teacher in her witch costume, and a pumpkin on the ground beside her.
- Bats fly where the paper planes were (they flap gently). Candy corn for the star, the candy
  bucket for the apple, and a spider web in the top-left corner.
- The wren wears a witch hat (in the header and on the "What is ClassMap" label).

## December
- The teacher in her holiday sweater and Santa hat, with a Christmas tree a little taller than her
  standing behind her. The cards fly in front of it.
- A snowman where the apple was, a present and a candy cane for the plane and the star, and soft
  snow falling over the hero. The wren wears a Santa hat.

## What stays the same
The calendar, seating chart, name cards, sticky note, clock and pencil. Only the star, the apple and
the paper planes are swapped. Further down the page, the floating star and planes swap too.

## How it works
- The season comes from the date on the visitor's own device. Nothing is tracked.
- Seasonal pictures load only in their month, so the rest of the year the page is no slower.
- Calm motion and "reduce motion" stop the snow and the bats' flapping.
- Make it yours has a new switch: **Seasonal looks: On / Off** (kept on this device).
- Preview any month: `classmap.dev/?season=october`, `?season=december`, or `?season=none`.

## Adding a month later
Put its pictures in `public/art/season/`, add pieces with `s-in s-<month>` in index.html, and add
the month to the head script in index.html and to setSeason in src/site/shell.js.

## Files
- `index.html`, `src/site/home.css`, `src/site/home.js`, `src/site/shell.js`, `src/site/strings.js`
- `public/art/season/` (15 pictures), `tests/home.spec.js` (a new seasons test)

## Deploy
```
cd C:\Users\D3E2J\ClassMap-repo
Expand-Archive -Path "$env:USERPROFILE\Downloads\classmap-seasons.zip" -DestinationPath . -Force
.\deploy-seasons.ps1
```
If a test fails that isn't about the home page (paint, pixel, collection), run `.\deploy-seasons.ps1 -Retry`.

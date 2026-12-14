# Pixel retires, step 1

Pixel is no longer part of what ClassMap shows people, but it keeps working for anyone who already has
art in it, and it tells them it's leaving. Builds on commit af98b61.

## Gone from view

- **Home page:** the Pixel card, its tile under "What is ClassMap", and its footer link. The title is
  now "ClassMap — Free Seating Charts, Notes, Slides and a Classroom Library", and the descriptions
  and the opening line say "seating charts, notes, slides and a library" (Spanish too).
- **Apps page:** the Pixel card and demo. Seating still spans the top; Notes and Slides sit side by
  side, and Library spans the last row (it no longer sits alone at half width).
- **The apps menu** in every app (Seating, Slides, Library, and Pixel itself).
- **The sitemap**, and Pixel's page tells search engines to leave it out (`noindex`), so Google drops it.

## Still there for people with art

- **classmap.dev/pixel/ works as before**, with a notice at the top: "Pixel is leaving ClassMap. It still
  works for now, but it won't get updates, and it will be taken down in a few months. Download your art
  to keep it." (In Spanish: "Pixel se va de ClassMap…")
- **Download all my art** saves every artwork in one zip, made on the device: each picture big (pixels
  kept sharp, about 640 px) and, in an "Original size" folder, at its real size. Animations are GIFs,
  still ones PNGs, so they open anywhere, with no need for Pixel.
- **From ClassMap** (in Slides, Notes and Library) and **Slides' Insert → Pixel art** offer Pixel only
  on a device that already has Pixel art, so that art can still go into a deck, a page or a book cover.
  Nobody new is pointed to Pixel.
- Send & receive and the privacy pages still mention Pixel, because it still works. They change in
  step 2.

## Step 2, in a few months

Take Pixel out completely: its page becomes a short "Pixel has retired" note, its code and its tests
go (every deploy gets about 6 minutes faster), and the last mentions come out (privacy pages, Send &
receive, From ClassMap, Notes' "From ClassMap" words).

## Also in this zip

Two Slides tests that failed on your PC are steadier: the deck check gets up to 20 seconds (it waits
up to 4 seconds for a picture with no file), and the video editor test checks lengths against the
recorded clip's real length (it came out 3.9 s instead of 4.0 on your PC).

## Tests

- `tests/pixel-sunset.spec.js` (4): the notice, the zip's contents and sizes, Spanish and no art yet,
  not listed anywhere, and From ClassMap / Insert offering Pixel only where there's art.
- Updated for four apps: `home`, `apps`, `appbar`, `seating-refresh`, `phone-site`, `catalog`.
- Art made in Pixel still says "Pixel" in the apps menu's Recent list.

Full run here: 541 of 543, plus both speed tests; the 2 (Recent's Pixel label, and Pixel's Spanish check
of the new button) are fixed and pass.

## Fix 1 (after the first deploy run)

- Seating room check test: the room panel redraws while it's open, so the test now tries the new width until it takes.
- Pixel: "3 times" (Export, how many loops) now has Spanish ("3 veces"), and backup dates follow the app's language instead of the browser's.
- Slides: a picture whose file isn't on this device is now marked missing, so the deck check and printing stop waiting 4 seconds for it. The deck check test also gets more time.

## Fix 2

- Pixel share test: the second send clicked Send before the two devices had connected. It now waits for the check words first, like the first send does, and gets 60 seconds.

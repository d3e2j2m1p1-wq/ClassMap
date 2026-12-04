# Slides phase 13: any size, Magic Resize, print PDFs

Roadmap push 5 of 13. Rebuilt from scratch (nothing copied from HyCanvas or Doory).

## What's new
- **Any size…** in New deck and Page setup opens the size window:
  - Slides: 16:9, 4:3, 16:10.
  - Print: Letter (and landscape), A4 (and landscape), A5, Half letter, posters 11 × 17 and 18 × 24, Certificate, Postcard, Bookmark, Name tag, Index card, Door sign.
  - Screens and social: Square, Graphic, Story, Video thumbnail, Web banner, Classroom screen.
  - **Your own size**: width × height in inches, cm, mm or pixels, with a swap button. From ½ inch to 5 m, and no more than 5 times as long as it is wide.
- How it works: `deck.format = 'custom'` and `deck.size = { pw, ph, unit, name, w, h }`. You design at a screen size whose shorter side is 900 px, so text, gaps and pictures look normal at any size. The real size (pw × ph) sets the PDF page, the printed page and pixel exports. `fmtOf(deck)` and `physicalPx(deck)` in model.js are the one place every part of Slides gets the size from.
- **Resize…** (deck menu, Magic Resize): pick any size, then:
  - **Make a resized copy** (the default; the copy opens next) or **Resize this deck** (Undo works).
  - Freeform slides either **keep each slide together** (scaled to fit and centred) or **spread things out** to the new edges. Text scales with the blocks. Slides with a layout rearrange themselves.
  - Page setup also moves freeform blocks now when you change the size.
- **PDF at the real size**: a Letter design is an 8.5 × 11 in PDF and a poster is 18 × 24 in. Built-in sizes are unchanged (16:9 is still 13.33 × 7.5 in). Pictures in the PDF are at least 150 dpi of the real size.
- **For a print shop** (new option on the PDF download):
  - 300 dpi, with 1/8 in (3 mm) of bleed made by mirroring the slide's edges, so a slightly-off cut never shows a white line.
  - Crop marks at each corner, and TrimBox and BleedBox set so print software knows where to cut.
  - Words stay searchable.
- **Print** uses the real page size, scaled to fit. **Pictures (PNG)** of a size in pixels come out at exactly those pixels (a 1500 × 500 banner is 1500 × 500).
- PowerPoint keeps using the design size (the same shape; PowerPoint scales it when printing).
- Spanish for every new label.

## Files
- New: `src/slides/sizes.js`, `tests/slides-sizes.spec.js`
- Changed: `src/slides/model.js`, `editor.js`, `design.js`, `gallery.js`, `export.js`, `sharedlg.js`, `render.js`, `present.js`, `webpage.js`, `deckcheck.js`, `motionpanel.js`, `remix.js`, `slides.css`, `es.js`

## Deploy
Unzip over the repo, then run `deploy-slides-phase13.ps1`. No new packages.

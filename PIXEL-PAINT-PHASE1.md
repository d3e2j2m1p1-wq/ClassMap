# ClassMap Pixel · Paint mode — Phase 1

Paintings live next to pixel art in Pixel's gallery. **New artwork → Painting** makes one; it opens in Paint mode. Pixel art is unchanged and never loads Paint's code (Paint is a separate chunk, about 33 KB, fetched the first time a painting opens).

## What's in it

- **Paintings in the gallery**: a "Paint" badge on the card. Rename, duplicate, delete, info and versions, send to another device, back up and restore all work as for pixel art. Export PNG from the card menu works without opening the painting.
- **New painting**: sizes from 16 up to 4096 pixels a side (8192 on computers that report 8 GB of memory or more, and never more than the graphics chip allows). Presets: Screen, Square, A4 page, Photo, Large. Background: white, see-through or any colour.
- **Engine**: each layer is stored as 64 × 64 tiles, only where something has been painted. The tiles are drawn on the graphics chip (WebGL2). The combined picture is kept in one texture, and only the changed part is combined again, so panning, zooming and rotating stay smooth with many layers.
- **Brush and eraser**: a soft round brush with Size (a box for exact numbers plus a slider that gives small sizes more room), Opacity, Hardness and Smoothing. Pen pressure can change size, opacity or both. One stroke never gets darker where it crosses itself. The pen's eraser end erases.
- **Colour**: Pixel's colour picker (shared colour), 20 ClassMap swatches, and a colour-picker tool (I, or hold Alt).
- **Layers**: add, duplicate, delete, clear, rename (double-click), hide, lock, move up and down (into and out of groups), opacity, and all 19 of Pixel's blend modes. Groups have their own opacity and blend mode. Every change can be undone.
- **View**: zoom from 1 % to 3200 % (wheel, Ctrl + wheel, trackpad pinch, two-finger pinch, + and −), pan (Space, H, middle button, two fingers), rotate (4 / 6, Shift + Space drag, two fingers, reset with 5), mirror the view (M; the picture itself is not flipped), Fit (0), 100 % (1), and an overview with the visible area marked.
- **Undo**: by tiles, so a stroke costs only the tiles it touched. A quick two-finger tap also undoes.
- **Memory meter** (Full mode): layers plus undo, against a budget for the device (2 GB on 8 GB machines, otherwise 768 MB). Old undo steps are dropped to stay under it.
- **Saving**: automatic, 1.5 seconds after a change and whenever the tab is hidden. A version snapshot is taken when a painting is opened (at most every 10 minutes) and every 10 minutes while painting; the last 5 are kept.
- **Export**: PNG or JPEG, at 100 %, 50 % or 25 %. "Download the project file" saves a `.cmpixel` file with the layers; Restore in the gallery opens it.
- **Simple mode** (switch in the header, remembered): brush, eraser, picker, hand, big colour swatches, size and opacity, layers with opacity. It hides hardness, smoothing, pressure options, blend modes, groups, rotation, mirroring, the overview and the memory meter, uses bigger buttons, and keeps the size at 200 px or less.
- **Tab** hides the panels.

## Shortcuts

B brush · E eraser · I picker (or hold Alt) · H hand (or hold Space) · Shift + Space drag to rotate · [ and ] size · 4 / 6 rotate · 5 reset rotation · M mirror view · 0 fit · 1 100 % · + / − zoom · Ctrl+Z undo · Ctrl+Shift+Z or Ctrl+Y redo · Ctrl+Shift+N or Insert new layer · Delete clear layer · Ctrl+S save now · Tab hide panels.

## Notes

- Paint mode is marked Beta (in the header and the New artwork dialog) until Phase 7, as the plan says.
- Paint, like the rest of Pixel, is English only for now. The plan asks for Spanish for every word; that needs Spanish for all of Pixel first (Pixel has no language switch yet).
- Paint needs WebGL2 (any recent Chrome, Edge, Firefox or Safari, including iPad). Where it is missing, "Painting" is greyed out in the New artwork dialog.
- Nothing leaves the device. No code or resources from Krita are used; the features follow Krita's manual.
- Fingers paint until a pen is used once; after that, one finger moves the view (the same rule as Pixel).

## Files

- `src/pixel/paint/doc.js` — the painting: layer tree, tiles, saving and loading
- `src/pixel/paint/gl.js` — drawing on the graphics chip
- `src/pixel/paint/camera.js` — zoom, pan, rotation, mirror
- `src/pixel/paint/editor.js`, `paint.css` — Paint mode's screen, input, undo, saving and export
- Changed: `src/pixel/main.js` (opens paintings in Paint mode), `gallery.js` (Painting choice, badge, info, export), `core/format.js`, `ui/export.js`, `storage/db.js` (paintings in saving, thumbnails and the gallery list), `pixel.css`
- Tests: `tests/paint.spec.js` (12 tests)

## Deploy

From `C:\Users\D3E2J\ClassMap-repo`, after unzipping `classmap-paint-phase1.zip` over it:

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy-paint-phase1.ps1
```

## Next: Phase 2 (brushes I: the everyday brush)

Krita-style brush engine (auto and image tips; spacing, scatter, angle, ratio; flow, build-up and wash), sensors with curves (pressure, tilt, rotation, speed and more), the Quick brush, a brush editor and preset library, about 30 starter presets of our own (Simple mode shows 8), and a colour sampler with sample size.

# ClassMap Pixel · Paint mode — Phase 2: brushes

Builds on Phase 1 (`PIXEL-PAINT-PHASE1.md`). If Phase 1 isn't pushed yet, this zip and script include it: deploy once.

## What's in it

- **A brush engine** like Krita's Pixel brush. Each dab has a tip: round, square, or a tip picture. It also has hardness, roundness and angle. Dabs follow each other by **spacing** and **scatter**.
  - **Opacity and flow:** in **Wash** mode a stroke never goes past its opacity, and flow builds up inside it. In **Build-up** mode every dab adds on top of the layer (airbrushes).
- **Sensors with curves on every option.** The options are size, opacity, flow, angle, roundness, scatter and hardness. The sensors are pressure, tilt, tilt direction, pen rotation, speed, distance, fade, time, drawing angle and random.
  - Each sensor has its own curve. You edit the curve by dragging points, or start from Linear, Soft, Firm, Reverse or Steady.
  - Distance, fade and time have a length setting.
- **The Quick brush engine:** round dabs with only size and opacity, nothing else to slow it down.
- **31 brushes of our own:**
  - **Sketch:** Pencil HB, Pencil 4B, Charcoal, Chalk, Sketch pen
  - **Ink:** Ink pen, Fine liner, Brush pen, Marker, Calligraphy
  - **Paint:** Soft round, Hard round, Round paint, Flat brush, Bristle brush, Watercolour wash, Gouache
  - **Airbrush:** Airbrush soft, Airbrush firm
  - **Texture:** Splatter, Sponge, Clouds, Grass, Stars
  - **Effects:** Glow, Shadow, Highlighter
  - **Erasers:** Eraser soft, Eraser hard, Eraser chalk
  - **Quick engine:** Quick round
  - Ten tip pictures are drawn from code, so nothing is downloaded and none comes from Krita.
- **Brush library**, from the brush button in the brush panel:
  - Thumbnails drawn by the real engine, tag filters, search, favourites (★) and Recent.
  - Your recently used brushes also sit as a row under the brush button.
- **Brush editor** ("Edit brush…"):
  - Covers engine, tip (including **tips made from your own pictures**), stroke, painting mode, blending, and pen and dynamics. A live preview shows the result.
  - Changes stick to the brush as you make them. Changed brushes show a dot in the library. **Reset** brings back ClassMap's version, and **Save as a new brush** keeps a copy with your own name and tags.
- **Locked settings:** the padlocks next to Size, Opacity and Flow in the editor. A locked value stays when you switch brushes.
- **Eraser and blend mode per brush:** any brush can erase, or paint in one of the 19 blend modes. Blend modes paint in Wash mode.
  - The Eraser tool (E) and the pen's eraser end use the eraser brush you chose. Erasers are just brushes with "Erase" blending.
- **On the canvas:**
  - **Shift + drag** changes the brush size, as in Krita.
  - **Right-click** opens a pop-up palette with your favourite and recent brushes, recent colours and a size slider.
  - The brush outline shows the tip's roundness and angle, turned with the view.
- **Colour picker options** (I): pick from the whole picture or this layer only, an area of 1, 3, 5, 9 or 15 pixels (averaged), and how much of the new colour to take.
- **Simple mode** shows 8 hand-picked brushes as big buttons (Pencil HB, Ink pen, Marker, Soft round, Round paint, Airbrush soft, Chalk, Eraser soft), with size and opacity. It has no library, editor or pop-up palette.

## Notes

- Your brushes, tips, favourites and locks are kept on this device only (in the browser's storage). Tips made from pictures are limited to 24.
- English only, like the rest of Pixel.

## Files

- New: `src/pixel/paint/brush.js` (presets, sensors, curves, the engine), `tips.js` (tip pictures), `brushui.js` (library, editor, pop-up palette)
- Changed: `src/pixel/paint/gl.js` (tips, angle, roundness, flow, wash and build-up, brush blend modes), `editor.js`, `paint.css`
- Tests: `tests/paint2.spec.js` (10 new); `tests/paint.spec.js` updated for the brush panel

## Deploy

From `C:\Users\D3E2J\ClassMap-repo`, after unzipping `classmap-paint-phase2.zip` over it:

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy-paint-phase2.ps1
```

## Next: Phase 3 (brushes II)

Smudge and colour-smudge, texture (paper grain), the other engines including MyPaint brushes (libmypaint, ISC, compiled to WebAssembly).

# Slides phase 12: layers, groups, rulers, minimap, right-click menu

Roadmap push 4 of 13. Rebuilt from scratch (nothing copied from HyCanvas or Doory).

## What's new
- **Layers** (toolbar, next to Animate). Everything on the slide, front at the top (reading order on layout slides).
  - Pick a row to select the block. Double-click a name or press F2 to rename it. Drag a row, or use Alt + up/down arrows, to change the order.
  - **Hide**: shows faintly while you edit. It's left out of Present, the slide list, PowerPoint, PDF and the web page.
  - **Lock**: the block can't be moved, turned or resized, but its words can still change.
  - Tick two or more to **Group** them; grouped blocks move together and show a dashed box. You can also **Line up** (left, centre, right, top, middle, bottom) and, with three or more, **Spread out** across or down.
  - **Arrange** for the picked block (freeform): X, Y, width, turn; line it (or its group) up on the slide; bring to front or send to back.
- **Right-click menu**:
  - On a block: cut, copy, paste, duplicate, delete (the whole group), bring forward or to the front, send backward or to the back, ungroup, lock, hide, Photo, Alt text, Edit, Style, Animate, Layers.
  - On an empty part of the slide: paste, add text or a picture, Insert, Layout, Freeform, Layers, rulers.
  - Shift + right-click, or right-click on chosen words, still gives the browser's own menu (spelling).
- **Copy and paste blocks**: Ctrl/⌘ + C, X, V and D. This works between slides and decks on this device. A pasted group gets a new group, and a connector comes along when both of the things it joins are copied. Pasting a picture copied from another app adds it to the slide.
- **Zoom** (bottom right): −, +, the percentage (click it to fit), Ctrl/⌘ + wheel, Ctrl/⌘ + = − 0.
- **Rulers** (button by the zoom): along the top and left, in slide pixels, with the picked block marked. They stay on after a reload.
- **Minimap**: when zoomed in, a small slide shows the part you see. Click or drag in it to look around.
- Shortcuts sheet (?): new Arranging section. Layers and the Animate list show a block's name; shapes are named by kind (Circle, Heart, Star…).
- Spanish for every new label.

## Files
- New: `src/slides/arrange.js`, `src/slides/layers.js`, `src/slides/view.js`, `tests/slides-arrange.spec.js`
- Changed: `tests/slides-motion.spec.js` (the star is now called Star), `src/slides/editor.js`, `freeform.js`, `model.js`, `render.js`, `motionpanel.js`, `slides.css`, `es.js`

## Deploy
Unzip over the repo, then run `deploy-slides-phase12.ps1`. No new packages.

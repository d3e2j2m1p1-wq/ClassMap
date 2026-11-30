# ClassMap Slides — Phase 2

Layouts, freeform, themes, the theme builder and Page setup.

## What's new
- **Layout** button: 14 layouts — Text, Title, Section, Two columns, Three columns, Picture and text,
  Text and picture, Gallery, Comparison, Steps, Timeline, Agenda, Quote, Big number.
  The picker suggests layouts that fit the slide. Changing layout never deletes or changes a word.
  Empty parts of a layout show "+ Text / + Picture" buttons. The text box menu has "Move to: …".
- **/ menu** you can type into ("/time" → Timeline). It covers styles, inserts, layouts, theme, page setup and freeform.
- **Freeform** (16:9 and 4:3): drag the Move tab, resize from the sides, rotate with the round handle
  (snaps to 15°; hold Shift for free angles). Guides snap to the slide edges and centre and to other blocks.
  Arrow keys on the Move tab nudge the block (Shift = 10 px). Bring to front and Send to back are in the block menu.
  The handles have 44 px touch targets for fingers and Apple Pencil. **Back to grid** puts every block back in reading order.
- **Theme**: 13 built-in themes, all checked at 4.5:1 contrast. Mood chips. **Make your own** lets you set colours, two fonts
  and a logo, and upload your own font; the font stays on the device. Pale colours are fixed automatically, with a note.
  **Match a picture** takes colours from a photo, on the device.
- **Page setup** (⋯ menu): slide size, margins, header, footer, slide numbers, and whether they show on title slides.
- Text on fixed slides shrinks a little (down to 72%) before it runs off the slide.

## New fonts (all SIL Open Font License, bundled; nothing loads from Google)
Lexend, Atkinson Hyperlegible, Merriweather, Playfair Display, Fredoka, Patrick Hand.

## Tests
- 5 new Playwright tests.
- The / menu test and the Spanish test are updated.
- Full suite: 206 passed.

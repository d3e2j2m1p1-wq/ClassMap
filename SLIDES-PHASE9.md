# ClassMap Slides - Phase 9: animations, transitions, Magic Move and sound

Unzip over the repo (after the Seating refresh), then run `deploy-slides-phase9.ps1`. No new npm packages.

## What's new
**Animate** (toolbar, next to Layout and Theme) opens a panel beside the slide:
- **How this slide comes in:** 16 transitions - Fade, Fade through black, Push, Push up, Cover, Cover up,
  Uncover, Wipe, Wipe down, Split, Circle, Zoom in, Zoom out, Flip, Cube and **Magic Move**. Speed, a
  sound, and "Use this transition on every slide".
- **Magic Move:** duplicate a slide, move or resize things on the copy, and set Magic Move on the copy:
  the shared pieces glide to their new places. (A copy remembers which block it came from.)
- **Next slide:** on a click, or by itself after 3-60 seconds.
- **Music:** a loop while the slide shows, with volume and "Keep playing on the next slides".
- **What moves on this slide:** pick a part of the slide, then + Entrance (16), + Emphasis (12) or + Exit (11).
  Each effect: On click / With the one before / After the one before, speed, a sound, and for text
  "One paragraph at a time" (the title stays; the points come one by one). Reorder, remove, Undo.
  Numbers on the slide show the order while the panel is open; animated slides get a small mark in the strip.
- **Bring everything in one click at a time** sets it all up in one tap. **Preview** plays it in the editor.
- **Buttons can play a sound** (Insert > Button > Goes to: Plays a sound) - handy for review games.

**Presenting:** each click plays the next step; a click while something moves finishes it; Back undoes a
step, then goes to the slide before with all its steps done. The presenter view shows "Animation 2 of 4".
Calm motion (the website's Make it yours) or the device's reduced-motion setting turns movement into
short fades.

**Exports:** the web page plays the animations, transitions, music and sound buttons (the sounds it uses
are built into the file). PowerPoint gets the transitions and "next slide after N seconds" (Flip, Cube and
Magic Move become a fade there); animations stay in ClassMap. PDF and pictures show every slide fully built.

## Sound library
21 music loops and 88 sound effects from Doory's audio library (CC0 1.0, public domain, original works by
the Doory contributors). Turned into MP3 so iPads play them too, in `public/sounds/` (8.7 MB). A sound is
downloaded only when it's played, then kept for offline use. Three "romantic" tracks were left out.

## Files
- New: `src/slides/motion.js`, `src/slides/motionpanel.js`, `src/slides/sounds.js`, `public/sounds/` (109 files),
  `tests/slides-motion.spec.js`
- Changed: `src/slides/model.js`, `src/slides/blocks.js`, `src/slides/blockdata.js`, `src/slides/present.js`,
  `src/slides/presenter.js`, `src/slides/editor.js`, `src/slides/insert.js`, `src/slides/webpage.js`,
  `src/slides/export.js`, `src/slides/pptxout.js`, `src/slides/slides.css`, `src/slides/es.js`, `tests/slides.spec.js`

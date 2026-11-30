# ClassMap Slides — Phase 4: getting content in fast

Unzip over the repo **after Phases 1–3**, then run `deploy-slides-phase4.ps1`.
It installs two new packages, both read in the browser and loaded only when needed:
- `pdfjs-dist` 6.5.438 (Apache-2.0)
- `mammoth` 1.13.0 (BSD-2-Clause)

## What's new
- **Starter wizard**, from Your decks, New deck, or a link. There are 14 kinds of deck:
  - **for class**: new topic, vocabulary, review game, bell ringer, exit ticket, sub plan;
  - **for students**: school project, book report, science fair;
  - **for everyone**: meeting, pitch, event, photo story, talk.
  - You pick the grade, length, text amount, look, language (English or Spanish), pictures (ClassMap pictures, your photos or none) and size, or tap **Decide for me**.
  - You can edit the outline before building. Everything runs on the device; there's no AI.
- **Paste in text**, with **Keep wording** (every word, and each heading starts a slide) or **Short points** (first sentence, filler words removed, at most 5 points per slide).
- **Import a file**:
  - **PowerPoint**: **Keep layout** puts every text box, picture, shape, table and chart where it was, at its size and angle, in the file's own colours and text sizes. **Restyle** pours the same content into ClassMap's layouts and your theme. Tables become tables, charts become ClassMap charts and SmartArt becomes a ClassMap diagram. A report says what came in and what was left out.
  - **PDF**: keep the pages as pictures, or use the text.
  - **Word (.docx)**: headings, lists, tables and pictures.
  - **.txt and .md**, and a ClassMap Notes page (.zip).
- **Notes → Slides**: Notes gets a "Make slides from this page" button (separate Notes zip). It opens `classmap.dev/slides/?from=notes`, which makes one slide per heading. The page stays on the device.
- **Make a copy as…** (⋯ menu): Slides 16:9 or 4:3, Cards, Page, **Handout** (notes and space to write), **Student version** (speaker notes removed, answers hidden), Square or Story for social media.
- **My templates**: "Save as a template" in the ⋯ menu. Templates are listed under Templates in Your decks and in New deck.
- **Ready-made links**:
  - `/slides/?new=exit` opens the wizard on that type;
  - `?new=review&topic=Fractions&build=1` builds the deck straight away;
  - `?new=blank&format=page&title=…` opens a blank deck;
  - `?new=paste` opens Paste in text.
- **Shapes** you can insert yourself (rectangle, rounded, circle, triangle, arrow, star, line), with text inside.

## Done when (tested)
- **5 classroom PowerPoints** (`tests/fixtures`) come in **both ways** with every word, counted from the files themselves, and every picture.
- **A Notes lesson plan** becomes one slide per heading. This is checked with the real Lesson plan template, exported by the new Notes button.
- **The wizard** builds a deck well under 30 seconds after it opens. A test checks all 14 types, and the slides in Spanish.

Full suite: 216 tests, all passing.

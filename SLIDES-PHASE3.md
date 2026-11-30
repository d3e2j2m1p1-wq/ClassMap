# ClassMap Slides — Phase 3: content blocks and media

Unzip over the repo **after Phase 1 and Phase 2**, then run `deploy-slides-phase3.ps1`.
There are no new npm packages. The Tabler icons (MIT) are bundled in `src/slides/icon-data.js`, with their licence at the top of the file.

## What's new (toolbar **Insert**, the **/** menu, and the "More" button in empty layout parts)
- **Table**: type straight into the cells. Tab moves to the next cell, and at the end it adds a row. You can add or remove rows and columns, turn the header row on or off, and **Make a chart** from the table.
- **Chart**: bar, line, pie or big number, built from a small table you can edit, in the theme's colours.
- **Diagrams from text**: flowchart, steps, cycle, org chart, mind map and Venn. You type an indented list. It stays editable: double-tap a diagram, or press Edit, to change the words or the kind.
- **Pictures**:
  - the **ClassMap illustration library**: 20 pieces now, 40 once the new ones are added (see ILLUSTRATION-PROMPTS.md);
  - **Pixel art** from the Pixel gallery on the same device (animations become GIFs, shown crisp);
  - **icons** (2,348 from Tabler);
  - **video** (kept on the device);
  - a **drawing** block for the Apple Pencil, with pressure and palm rejection, that you can open and edit again.
- **Interactive**:
  - **buttons** that open a link or jump to a slide;
  - **links to another slide** (the Link dialog now offers "Or a slide in this deck");
  - **toggles**, **tabs** and **boxes** (nested cards), all of which work in present mode.
- **Embeds**: YouTube (privacy-enhanced player), Vimeo, Loom, Google Drive, Docs and Forms, Canva, Figma, Framer, Miro, Airtable, CodePen, CodeSandbox, StackBlitz, Typeform, HubSpot forms, Calendly and web pages. Each one shows a cover naming the company, and **nothing loads until it's tapped**.
- **Sources** block, plus **⋯ → Make a Sources slide**, which collects every link in the deck onto one slide.
- **Reading-level meter** in the corner of each slide: the Flesch-Kincaid grade for English and the Fernández-Huerta score for Spanish.
- **Graphic** format (Page setup): one 1080 × 1350 card for a poster, a sign or an infographic.
- The privacy page has a new section on Slides embeds.

## Done when (all tested)
- **Every block survives save and reload:** a test reads the saved deck before and after a reload and compares them, for all 13 block types.
- **No requests to other sites before a tap:** a test records every request through reload, Your decks and present mode, and expects none. After the cover is tapped, it checks the privacy-enhanced YouTube player loads.
- **Diagrams stay editable:** a test changes the words, goes through all six kinds and reloads; the text is kept exactly as typed.

The full suite has 211 tests, and all of them pass.

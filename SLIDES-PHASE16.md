# Slides phase 16: templates, brand kits, one slide per row

Roadmap push 8 of 13. Rebuilt from scratch (nothing copied from HyCanvas or Doory). Every template is made in code, in ClassMap's own words and designs.

## What's new
- **Templates** (New deck → Templates). Each one shows a picture of its first slide.
  - Lessons: Lesson, Vocabulary, Science lab.
  - Classroom: Weekly agenda, Class rules poster (Letter).
  - Families: Back-to-school night, Class newsletter (page), Field trip flyer with permission slip (Letter).
  - Celebrations: Certificate (Letter landscape), Name tags (4 × 3 in), Student of the week (square), Reading bookmark (2 × 6 in).
  - Screens and social: Event post (square).
  - Template words come in Spanish for Spanish users, and `{{fields}}` are left for One slide per row. If you have a default brand kit, templates can wear it (a tick box).
- **Brand kits** (deck menu, Brand kits…).
  - A kit has a name, up to 8 colours (the first is the main one), a light or dark background, title and text fonts, and a logo with its place.
  - "Make one from this deck" copies a deck's look; "Start every new deck with this kit" makes it the default.
  - **Use on this deck** builds a theme from the kit. The background is a soft tint of the main colour, every colour is checked to read well, and the kit's colours become the deck's colour choices.
  - The kit's colours also show in the Style panel's colour rows (`deck.brand`). Kits are kept on this device; the logo travels with decks that use it.
- **One slide per row** (deck menu).
  - Put `{{fields}}` in a slide (`{{name}}`, `{{reason}}`…) anywhere: text, shapes, boxes, buttons, alt text, notes.
  - Open a spreadsheet (Excel .xlsx, first sheet, or CSV) or paste rows. Columns are matched to fields by name, or chosen by hand, with a preview.
  - The slides go after the pattern slide or into a new deck, keeping the pattern slide or not. Up to 300 rows.
- Privacy page: a short section on templates, brand kits and spreadsheets (the file is read in the browser and never uploaded).
- Spanish for every new label and every template's words.

## Files
- New: `src/slides/templates.js`, `brandkits.js`, `merge.js`, `tests/slides-brand.spec.js`
- Changed: `src/slides/editor.js`, `gallery.js`, `model.js`, `stylepanel.js`, `slides.css`, `es.js`, `privacy/index.html`; `tests/slides-record.spec.js` (its timer check allows a busy computer to skip a second)

## Deploy
Unzip over the repo, then run `deploy-slides-phase16.ps1`. No new packages (Excel files are read with JSZip, already in use).

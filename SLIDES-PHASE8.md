# ClassMap Slides — Phase 8: polish and launch

## What's in it
- **Deck check** (⋯ → Deck check…): by fixed rules, no AI. Pictures without alt text, slides
  without a title, too much text (over 70 words), text that runs off a slide, empty slides, two
  slides with the same title, links that only say "click here", tables without a header row.
  Each says which slide; **Add alt text**, **Turn on the header row** and **Delete the slide** fix
  in a tap (each its own Undo step).
- **Alt text:** pictures without a description show an **Add alt text** reminder while editing
  (never on the slide, in exports or when presenting). The alt text box has a **Decorative**
  choice. Screen readers hear "Picture (no alt text)".
- **Keyboard and screen readers:** the slide list and the slide area have names; moving between
  slides is announced ("Slide 2 of 3: Evaporation"); **Space** selects a picture or block like
  Enter; **Alt+F10** goes to the toolbar and **Esc** comes back; **?** (or ⋯ → Keyboard shortcuts)
  lists every shortcut. A test checks that every control on every screen has a name.
- **Big decks:** slide-list pictures are kept until a slide changes, and ones far down the list
  are drawn when they scroll into view. With a 100-slide deck at iPad-like speed: opening
  2.1 s → 0.8 s, adding a slide or Undo 1.5 s → 0.3 s.
- **Launch:** the guide at `/guides/classmap-slides/`, a Slides card and section on the homepage
  (and "Slides" in its menu), the guides list, the sitemap. Spanish checked on every newer screen.
- **Fixes:** the Pixel frame-drag test that failed for you now waits for the timeline to settle.
  A Pixel layer drag with a mouse could be lost on a busy computer; fixed in the app.

Not done: the stretch goal (two devices editing one deck live). It's a big piece on its own.

## Files
New: `src/slides/deckcheck.js`, `guides/classmap-slides/index.html`, `tests/slides-launch.spec.js`.
Changed: `src/slides/editor.js`, `ui.js`, `es.js`, `slides.css`, `src/pixel/ui/layers.js`,
`index.html`, `src/site/home.css`, `guides/index.html`, `public/sitemap.xml`,
`tests/slides.spec.js`, `tests/pixel2.spec.js`, `tests/pixel3.spec.js`.
No new packages.

## Hand checks (after the deploy)
1. classmap.dev: the hero shows three cards (Notes, Slides, Seating charts); scroll to the Slides
   section; on your phone the menu fits.
2. classmap.dev/guides/classmap-slides/ reads well.
3. In Slides: ⋯ → Deck check… on a real deck. Press **?** on the slide list.
4. On the iPad: open your biggest deck and scroll the slide list.
5. Optional: Google Search Console → Sitemaps → resubmit `sitemap.xml`.

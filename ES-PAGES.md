# Content pages in Spanish, and steadier tests (batch E)

Builds on everything since 7db9e7d (the catalog parts and Pixel in Spanish); this zip carries all of it.

## What changed

- **Real Spanish pages**, each at its own address: `/es/guias/` (the list and all 10 guides),
  `/es/privacidad/` and `/es/contacto/`. Search engines see them as the Spanish versions of the English
  pages (hreflang), and they're in the sitemap. The English contact page was missing from the sitemap;
  it's in now.
- **Español / English** in each page's menu. It saves the choice for every ClassMap app (`cm-lang`), and
  a page opened in the other language moves to yours before it draws, links and bookmarks included
  (`/privacy/#library` → `/es/privacidad/#library`). On a narrow phone it shows as a small EN / ES chip.
- **The Spanish privacy policy** says that if it differs from the English, the English one governs.
- **Contact form in Spanish**: the email it writes says "De:", "Escuela / puesto:". The subject stays
  English plus "(ES)", e.g. `ClassMap: Feature idea (ES)`, so your inbox sorts both the same way.
- **Guides use the apps' own Spanish names** for buttons and menus (Copia de todo, Imprimir → Para un
  suplente, Revisar la presentación, Prestar, Para leer después…), so they match what a teacher sees.

## How the Spanish pages are made

The English pages stay the source. `tools/es-pages.mjs` makes the Spanish ones from them and
`tools/es-pages.json` (each English paragraph, heading, list item, button, label and description →
its Spanish). Don't edit files under `es/` by hand; they're overwritten.

After changing an English guide, privacy or contact page:

    node tools/es-pages.mjs --missing      # the English texts that have no Spanish yet
    (add them to tools/es-pages.json)
    node tools/es-pages.mjs                # writes the Spanish pages

A test runs `--check` and fails if a Spanish page is behind its English page, so a change can't ship
half-translated. A new guide needs one line in `PAGES` at the top of `tools/es-pages.mjs`.

## Steadier tests

- **Pixel brush library** (`paint2`, "choosing a brush"): this one was a real bug. A brush chosen less
  than a quarter second before reloading or closing the tab came back as the previous one. Paint now
  writes its settings and brush list when the page hides.
- **Words test** (`terms`, "List and People"): the test reloaded while the new list was still being
  written. It now waits for the save, like the other tests do.
- **Pixel copy to the system clipboard** (`pixel2`): waited a fixed 300 ms for the picture; on a busy
  computer that's too short. It now waits until the clipboard holds the image (up to 10 s).
- **Three that ran out of time on an 8-worker run** (grab from in Slides, the manga reader's PDF chapter,
  the Book of the week card): the catalog tests get 90 s instead of 30 s, the other two wait up to
  15-20 s for the slow step.
- The four the handoff lists (slides-motion, pixel-share, the manga reader, Slides data in Spanish), and
  the two above, each passed 4 times in a row here, under load.

## Files

New: `es/` (12 pages), `tools/es-pages.mjs`, `tools/es-pages.json`, `tests/site-es.spec.js`, this file,
`deploy-es-pages.ps1`.
Changed: the 12 English pages (`guides/…`, `privacy/`, `contact/`: language link and hreflang only),
`src/site/sub.js`, `src/site/site.css`, `public/sitemap.xml`, `vite.config.js`,
`src/pixel/paint/editor.js`, `tests/terms.spec.js`, `tests/pixel2.spec.js`, `tests/collection2.spec.js`, `tests/library4.spec.js`, `tests/catalog.spec.js`.

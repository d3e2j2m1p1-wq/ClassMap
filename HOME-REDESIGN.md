# Website redesign, push 1: home page and Apps page

Shipped with `deploy-home-redesign.ps1` (zip `classmap-home-redesign.zip`).

## What changed

**Home page (`/`)**
- Header: the logo, an **Apps** button, Guides and a palette button. No more list of every app.
- Hero: a glass box ("Free tools that stay on your device.") over the teacher. Her papers, planes and
  name cards sit at three depths: far (blurred, slow), middle, and near (in front of the glass).
  They lean toward the mouse and drift apart as you scroll; the glass tilts a little.
- "What's inside": eight panels: what ClassMap is, Seating charts (bigger, "Start here"), Notes,
  Slides, Library, Pixel, Privacy, and "Ready? Pick a tool". Each app panel has three lines,
  **Try it** (to that app on the Apps page), **Open** (the real app) and its guide.
- The pictures in the panels are the Apps page demos, frozen (`inert`), so they follow the theme,
  dark mode and Spanish. On a phone they're shown at desktop size and scaled down like a screenshot.
- Parallax below the hero: each picture drifts about 26 px inside its panel and straightens as it
  reaches the middle of the screen; eight decorations float in the side margins at three depths; a
  paper plane flies down a dotted trail that draws itself. The background blobs fade from one set
  of theme colours to another as you scroll. Nothing pins or holds the scroll.
- Removed: the pinned "room builds itself" section, Try it (paste names), the little tools,
  the sub-day timeline, the guides grid and the closing section. Guides moved to the footer.

**Apps page (`/apps/`, new)**
- One card per app in the app's colour, with a small working copy in a floating window.
  Seating charts takes the whole first row and is always awake.
- The others wake when the mouse rests on them for a quarter of a second, or on a tap, with a
  ripple from where you touched; they sleep again a moment after the mouse leaves. One at a time.
  `apps/#notes` (etc.) opens with that app awake.
- The first time Seating charts is on screen, a ghost cursor drags one name into a seat (once per
  visit, `sessionStorage cm-seat-tutor`).
- Nothing in the demos is saved or sent anywhere.

**Make it yours** (both pages; first visit, then from the palette button)
- Language: English / Español. Uses `cm-lang`, the same setting the apps use.
- Theme: ClassMap, Studio, Dusk, Grove (`cm-site-theme`). **Themes change the website only for
  now**; the card says so. The apps get them in a later push.
- Appearance: Light / Dark / System. Saves `cm-site-look`, and `classmap_theme` (light or dark) so
  the apps follow. "System" passes on what the system shows at that moment.
- Motion: Full / Calm (`cm-motion`). Calm, or the device's reduce-motion setting, stops all of it.
- Shown once (`cm-welcome-seen`). A small script in each page's `<head>` applies the settings
  before the first paint, so there's no flash of the wrong theme.

## Files

| File | What it does |
|---|---|
| `index.html` | The home page |
| `apps/index.html` | The Apps page (new entry in `vite.config.js`) |
| `src/site/shell.js`, `shell.css` | Shared: themes, header, Make it yours, background, footer, fonts |
| `src/site/strings.js` | Spanish for both pages (`data-t`, `data-t-aria`) |
| `src/site/home.js`, `home.css` | Hero, panels, parallax, plane trail |
| `src/site/apps.js`, `apps.css` | Cards, hover / tap to wake, ripple, entrance |
| `src/site/demos/*.js`, `demos.css` | The five small apps, in English and Spanish |
| `public/sitemap.xml`, `public/sw.js` | `/apps/` added; offline fallback for `/apps` |

## Tests
- `tests/home.spec.js` rewritten for the new page (hero drift, panels, parallax, Make it yours,
  Calm, phone). `tests/apps.spec.js` is new (waking, every demo, Spanish, phone).
- `site.spec.js`, `library4.spec.js`, `slides-launch.spec.js`: their home-page checks follow the
  new layout. Tests that open `/` set `cm-welcome-seen` so the card doesn't cover the page.

## Not in this push
- Google sign-in in the header (next: one shared sign-in for every app).
- Themes inside the apps, and the Seating charts refresh.

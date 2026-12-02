# ClassMap Library - My collection, Phase V1: the collection, search and title pages

Plan: "Vetro in ClassMap - merge plan" (Claude Doc), part 2: the rest of Vetro, in ClassMap Library.
ClassMap repo only. New page: classmap.dev/library/collection/ (not in the sitemap; marked noindex).

## What's in it
- **A switch at the top of Library**: Classroom (the class library) | My collection (Vetro). It is on
  both pages, in English and Spanish on the classroom side.
- **My collection is Vetro's own React code** (src/collection, about 15,600 lines), mostly as it was:
  the collection with favourites, filters and sort; Search (anime, movies & series, manga, books);
  each title's page with seasons, episodes, next release and links; the 4 starter titles; light and
  dark; the phone dock. Your collection is kept in this browser (IndexedDB), as in Vetro.
- **No For You page.** "Books" in Vetro's menu goes to ClassMap Library's own shelves.
- **Lookups run on ClassMap's worker** at /api/vetro/search, /api/vetro/title-meta and
  /api/vetro/image-proxy (Vetro's own route code, in worker/vetro). Unknown routes give 404; the image
  proxy only fetches https pictures from Vetro's list of picture sites.
- **Pages still to come are hidden** (calendar, stats, settings, secret folder, sign-in): they arrive
  in V2 and V3. src/collection/features.ts lists what's switched on.
- **How it's wired**: Vite builds it as its own page (library/collection/index.html) with JSX on;
  "@/..." imports point at src/collection; small stand-ins replace Next.js's next/link and
  next/navigation (src/collection/shims, a hash router: #/search, #/title/42). Tailwind is used only
  for this page (postcss.config.cjs; the rest of the site's CSS is unchanged).
- **Privacy page**: a new "ClassMap Library: My collection" section on the lookups and covers.
- The UI is still Vetro's (dark, orange); making it look like ClassMap comes later, as agreed.

## TMDB key (optional)
Movies and series search TMDB when the worker has your TMDB key; without it they come from TVmaze.
Add it once, either way:
- Cloudflare dashboard > Workers & Pages > classmap > Settings > Variables and Secrets > Add >
  Type: Secret, Name: TMDB_API_KEY, Value: your key > Deploy.
- or in PowerShell: npx wrangler secret put TMDB_API_KEY (then paste the key).

## New packages
react, react-dom, dexie, dexie-react-hooks, framer-motion, lucide-react, clsx, tailwind-merge,
@supabase/supabase-js, hls.js (MIT/ISC/Apache); dev: tailwindcss, postcss, autoprefixer (MIT).
The deploy script runs npm install first.

## Files
New: library/collection/index.html, src/collection/ (everything), worker/vetro/ (index.ts,
search.ts, title-meta.ts, image-proxy.ts, next-server.ts), postcss.config.cjs,
tests/collection.spec.js, this note, deploy-collection-v1.ps1.
Changed: package.json, package-lock.json, vite.config.js, worker/index.js, library/index.html,
src/library/main.js, src/library/library.css, src/library/es.js, privacy/index.html.

## Tested
- tests/collection.spec.js: 5 tests (opens inside Library with the switch, only the parts that are
  in, search > add > title page with seasons > collection > reload > a title's address on its own,
  starter titles and filters, the phone dock, the worker refusing unknown routes and picture sites).
- Full suite: 292 of 293 (the same Slides screen-size test that fails only on Claude's newer test
  browser).

## Hand checks after deploying
1. classmap.dev/library: My collection. Search "Frieren", add it, open its page.
2. On a phone: the dock and the switch.

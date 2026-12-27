# ClassMap Notes, N8: the swap

Plan: "ClassMap Notes plan" (Claude Doc), phase N8. This is the swap and the AFFiNE fork's retirement. Retiring
Slides comes later, as its own step.

**Done when:** `/notes` is the new Notes, old addresses and installed copies still land on the right note, and the fork can be switched off.

## What changes
- **`/notes/` is ClassMap Notes.**
  - The page moved from `new-notes/` to `notes/`, and its join page to `notes/join/`.
  - The page is now listed: its noindex is gone, it has a description, and it's in the sitemap.
  - The "preview" banner is gone.
- **`/new-notes/` and `/new-notes/join/` redirect** to `/notes/` and `/notes/join/`, keeping the `#…`, so links,
  bookmarks and QR codes made before N8 still work.
- **Old fork addresses.** The fork put a note's address in the path, for example
  `/notes/workspace/<notebook>/<page>`. Anything under `/notes/…` that isn't a file is sent by `worker/index.js` to
  `/notes/?from=<path>`, and `src/notes/old.js` then opens the right place:
  - an old page opens the note it moved to (moving over first, if it hasn't happened yet on this device);
  - the fork's trash opens Trash;
  - anything else opens the home screen.
- **The fork's offline worker is replaced.**
  - Browsers that had the old Notes keep its worker (`/notes/notes-sw.js`) and check it for updates. The site now
    serves a new `public/notes/notes-sw.js` at that path. When it takes over, it deletes the `classmap-notes-*`
    caches, removes itself, and reloads the page, so the new Notes loads.
  - `old.js` does the same from the page, in case the worker is still around.
  - `public/sw.js` no longer skips `/notes`, so the site's own worker now keeps `/notes/` offline. It skips only
    `notes-sw.js`. The cache keeps its name, so nothing is downloaded twice.
- **Readable copies.** The fork's entries in `classmap-notes-index` are dropped once their page has moved over. This
  stops Grab from ClassMap (in Slides) showing every page twice.
- **Links that point to the old place now point to `/notes/`:**
  - live board links and QR codes (`/notes/join/#CODE`);
  - Send to Notes;
  - Recent;
  - a guest's "keep a copy" link.
  - Old Send to Notes links (`#cm-take`) still work.
- **Guide, privacy and guides index.**
  - The Notes guide is rewritten for the new Notes, and no longer credits AFFiNE.
  - The privacy policy has a new section, "ClassMap Notes: live boards, Google Drive and the old Notes". It is dated
    December 26, 2026.
  - The Spanish pages are regenerated from `tools/es-pages.json`.

## After deploying: switching the fork off (in this order)
1. **First, check N7 on your real notebooks.** Open classmap.dev/new-notes/ in the browser you use the old Notes in,
   and look through what came over. This check matters because, once step 2 is done, the old Notes can no longer be
   opened. Its notebooks stay in the browser, and moving over still reads them, but you can't look at them in the old
   Notes any more.
2. **Deploy N8.**
3. **Straight after, in Cloudflare:** open Workers & Pages → `classmap-notes` → Settings → Domains & Routes, and
   remove the route `classmap.dev/notes*`. Until you do, that route still wins and `/notes` stays the old Notes. You
   can delete the whole `classmap-notes` Worker later, once you're sure.
4. **On GitHub:** in the AFFiNE fork's repo, disable its deploy workflow (Actions → the workflow → ⋯ → Disable
   workflow) so it can't put the route back. Don't delete the repo yet.

## What's still to come
- **Page templates** came over as pages, in a Templates folder. The new Notes has no template feature, apart from the
  board templates.
- **Retiring Slides** is a separate later step, done the way Pixel was retired. At that point Send to Slides and Grab
  from ClassMap will need a new home.

## Hand checks (after step 3)
- Open classmap.dev/notes/: you get ClassMap Notes with your notes, and no preview banner.
- If you had the old Notes installed or open in a tab: it reloads once, then shows the new Notes.
- Open an old note link (for example, one from your browser history with `/notes/workspace/…`): it opens that note.
- Start a live board: the link and QR code say `/notes/join/`, and a phone can join.
- Open classmap.dev/new-notes/: you end up at /notes/.
- Turn on airplane mode and reload /notes/: it still opens.

## Tests
- **`tests/notes-n8.spec.js`** (new), on the built site:
  - old addresses open the right note, or the home screen;
  - the fork's readable copies are dropped;
  - a missing file under `/notes/` still gives 404;
  - the replacement worker removes itself and the old caches;
  - the `/new-notes/` redirects work, and so do old Send to Notes links and Recent.
- **The other `tests/notes-n*` files** now use `/notes/`.
  - n0 checks the page is listed, with no preview and no `new-notes` in the sitemap or the bar.
  - n7's helper moved to `tests/notes-old.js`, so n8 can reuse it.
- **`tests/catalog.spec.js`:** Send to Notes now checks that the new Notes makes the page.

## The deploy script
N8 changes shared code (the site's offline worker, the Worker, the catalog and the site pages), so
`deploy-notes-n8.ps1` runs **every test** by default. `-Quick` runs only the Notes, catalog and site tests, and
`-Retry` runs only the last failures.

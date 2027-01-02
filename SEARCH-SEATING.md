# Showing up on Google for "seating chart maker"

Builds on commit 288d477 (the Notes demo).

## Why ClassMap didn't show up
Google matches a search to a page that's clearly about it. No ClassMap page was:
- the home page's heading is "Free tools that stay on your device", and its title leads with "ClassMap";
- the Seating app at /app/ is the tool itself, with very little text, and its only heading was the hidden
  "ClassMap couldn't start" message;
- the guides are about seating advice (arrangements, separating students), not the tool.
Searches like "seating chart maker", "classroom seating chart maker" or "random seating chart generator"
had no page to land on.

## What changes
- **A new page, `/seating-chart-maker/`** (Spanish: `/es/creador-de-mapas-de-asientos/`, made by
  `tools/es-pages.mjs`). It's built around that search:
  - title "Free Seating Chart Maker for Teachers, No Account Needed" and heading "Free seating chart maker";
  - a picture of the app with a full class seated (`public/art/seating-chart-maker.webp`, from the Apps
    page's Seating demo);
  - how to make a chart in four steps;
  - a random chart or one with rules;
  - what else it does (tags, substitute version, boy-girl, groups, Spanish, offline);
  - privacy, other uses (meetings, weddings), and six questions;
  - two "Make a seating chart" buttons into the app.
  - Structured data marks it as a free web app (`WebApplication`, price 0). There are no fake ratings or reviews.
  - Everything it says was checked against what Seating does.
- **The home page:**
  - the title is now "Free Seating Chart Maker, Notes and a Classroom Library — ClassMap";
  - the Seating panel's link is now "How the seating chart maker works";
  - the footer has "Free seating chart maker" (and the Spanish for all three).
- **Every guide, the privacy page and the contact page** (English and Spanish) have "Seating chart maker"
  in their footer, so the whole site points to the page.
- **The app page (/app/):**
  - it has one real heading, "ClassMap seating chart maker", for search engines and screen readers. It
    can't be seen, because the logo already shows the name.
  - The start-up error message is no longer a heading.
- **Sitemap:** both new pages are added, and the home page's date is updated.

## What only you can do (this is most of it)
1. **Google Search Console** (search.google.com/search-console):
   - add classmap.dev as a *Domain* property and verify it with the TXT record Google gives you, in
     Cloudflare → DNS;
   - under Sitemaps, submit `https://classmap.dev/sitemap.xml`;
   - after this deploy, use URL inspection on `https://classmap.dev/seating-chart-maker/` → Request indexing;
   - check Pages now and then for anything "Discovered – currently not indexed".
2. **Bing Webmaster Tools** (bing.com/webmasters): import from Search Console in one click. This also
   covers DuckDuckGo and Yahoo.
3. **Links from other sites.** This is the biggest factor for a new site. Places that fit:
   - teacher communities (subreddits, Facebook groups), following their rules on self-promotion;
   - listings: AlternativeTo (as an alternative to Seating Plan, Class Charts or Classroomscreen),
     Product Hunt, and a free listing on Teachers Pay Teachers that links back;
   - roundups of "best free seating chart makers": write to the authors;
   - your school or district's resource pages.
4. **Patience.** A new page usually takes weeks to be indexed and months to climb.
   - Aim first for the longer searches: "classroom seating chart maker", "free seating chart maker for
     teachers", "random seating chart generator", "seating chart with rules".
   - Plain "seating chart" mostly brings up stadium and theatre seat maps and wedding planners. Even the
     big classroom tools rarely show up for it.

## Tests
- **`tests/seating-maker.spec.js`** (new, 3 tests):
  - the page: title, one heading, picture, steps, questions, buttons, guide links, structured data;
  - the Spanish page;
  - the links from the home page, the footers and the sitemap;
  - the app page's single heading.
- `pixel-sunset` and `slides-sunset` now expect the new home page title.
- Run here: seating-maker, site, site-es, home, app, the phone tests, seating-refresh, appbar, apps, spanish
  and the sunset tests all pass, plus 139 unit tests.

## Fix 1
The first deploy stopped on one test, `site.spec.js` "back to top", which this change doesn't touch. The
pages scroll smoothly, so the test's jump to the bottom was animated too. On a busy computer (that run took
9 minutes), the page was probably still scrolling down when the footer's "↑ Back to top" was pressed, and it
never got back to the top in time. The test now jumps to the bottom instantly, waits until it's really there,
and then presses the link, allowing up to 8 seconds to get back up. Nothing on the site changes.

# Site fixes

1. **Home page top strip.** The hero now starts under the whole header (90 px), so the cream line above it is gone. `src/site/home.css`
2. **Search icon.** Added `/favicon.ico` (16, 32, 48 px) and 48 and 96 px wren icons, linked on every page. Google wants icons in multiples of 48 px and checks `/favicon.ico`; there wasn't one. After pushing, open Google Search Console → URL Inspection → `https://classmap.dev/` → Request indexing. Google updates the icon when it recrawls (usually days, sometimes a few weeks).
3. **Email.** `MiguelDavila94@gmail.com` → `ClassMapCreate@gmail.com` in `src/site/sub.js` (contact), `privacy/index.html` and `tests/site.spec.js`. No other copies in the repo.
4. **Account picture.** Open the round account button, then tap the picture (it has a pencil): pick one of 6 colours, **Choose a picture…** or **Remove picture**. The picture is cut to a 128 px square and kept in this browser (`cm-account-look`); it's never uploaded, every ClassMap page and app shows it, and signing out removes it. English and Spanish. The privacy page says so. `src/site/account.js`, `tests/account.spec.js`

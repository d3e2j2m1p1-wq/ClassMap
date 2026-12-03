# One Google sign-in for all of ClassMap (push 2)

Run this after push 1 (classmap-home-redesign.zip). It builds on the new header.

## What changed
- **Sign in** button in the header of the home page and the Apps page. It only says who you are:
  your email is kept in this browser (`cm-account`). No token and no picture are stored, nothing is sent to us.
- Once signed in, a round initial shows in the header of the website, Seating, Slides, Library and Pixel.
  Tap it: your account, a short note, and **Sign out on this device** (asks first).
- Saving to your own Google Drive is still turned on in each app. The apps now pass your account to
  Google as a hint, so Google doesn't ask which account to use again. When an app signs in on its own,
  that account shows everywhere.
- Someone already saving to Drive in Seating or Library counts as signed in (nothing to redo).
- **Sign out on this device** forgets the account and turns off Drive saving in the apps on this device.
  Work stays on the device; the copies in Drive stay in Drive.
- Uses the same Google permissions you already have approved (`openid`, `email`). Nothing to change in Google Cloud.
- Privacy page: one new paragraph about the header sign-in.
- Wording: "No account" became "Account optional" / "No account needed".
- Notes (/notes/) lives in its own repo, so it doesn't show the account yet.

## Files
- New: `src/site/account.js`, `tests/account.spec.js`
- Website: `index.html`, `apps/index.html`, `src/site/shell.js`, `src/site/shell.css`, `src/site/strings.js`, `privacy/index.html`
- Seating: `app/index.html`, `src/storage/drive.js`, `src/storage/classroom.js`
- Slides: `slides/index.html`, `src/slides/main.js`, `src/slides/drive.js`
- Library: `src/library/gdrive.js`, `src/collection/components/providers/AuthProvider.tsx`, `src/collection/components/layout/AppShell.tsx`
- Pixel: `pixel/index.html`, `src/pixel/main.js`

## Tests
`tests/account.spec.js`: sign in from the header and see it on every page and app; sign out (with Cancel);
Seating's Drive saving uses the account without asking; an app's earlier Drive sign-in counts; Spanish; phone header fits.

If `tests/share.spec.js` "the theme flips halfway" fails when the PC is busy, it's a timing test:
rerun with `-Retry`.

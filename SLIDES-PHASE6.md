# ClassMap Slides — Phase 6: sharing and export

Unzip over the repo (Phases 1–5 first), then run `deploy-slides-phase6.ps1`.
New packages (the script installs them): `modern-screenshot` (MIT) and `pdf-lib` (MIT; its helpers are MIT, zlib and 0BSD).
Also: `.gitattributes` keeps test files byte-for-byte on Windows, and `vite.config.js` prepares the big libraries when the dev server starts.

## What's new
**Share button** (top right in a deck, and Deck options → Share or download…)
- **Send to another device**: code + QR, two check words, locked end to end. Comments travel with it.
  Receiving a deck you already have: *Replace mine* (yours goes into Version history) or *Keep both*.
  **Your decks → Receive**, or the QR link `classmap.dev/slides/#receive=CODE`.
- **PowerPoint**: real text boxes (fonts, sizes, colours, bullets, links), native tables, native charts with
  their numbers in an embedded workbook (Edit data works), shapes, pictures, speaker notes. Diagrams,
  drawings and classroom blocks go in as pictures with their words as alt text. Passes the OOXML schema check.
- **PDF**: each slide as it looks, with its words invisibly on top (searchable, copyable, re-importable).
  Optional speaker notes under each slide.
- **Pictures (PNG)** at 2×: one slide or all (a .zip; on phones/iPads, the share sheet). Square/story decks
  come out at social sizes.
- **Web page**: one .html file with pictures and fonts inside; contents list, fade-in, Present with
  arrow keys/swipe, working toggles, tabs and tap-to-load embeds. **Copy embed code** for Google Sites.
- **ClassMap Slides file** (.cmslides), optionally **locked with a password** (AES-256-GCM, PBKDF2 600k).
  Restore asks for the password; a wrong one is refused.
- **Print**: one slide per page at the slide's size.
- **Google Drive** (when the client ID is set): Save to Drive (a `ClassMap Slides` folder, updated in
  place), Save as Google Slides, and **Your decks → Google Drive** to open them on another device.

**Comments and reactions** (speech-bubble button under the slide): comments, replies, resolve, 6 reactions.
A name is asked once (kept on the device). Counts show on the slide list. Duplicated slides start clean.

**Version history** (Deck options): a version when a deck is opened and every 10 minutes of editing;
every one from the last day, then one a day for 30 days. Restore (the current one is kept) or Make a copy.

**Brand import**: Theme → *From a PowerPoint or Google Slides* starts the theme builder with that file's
colours and fonts (Google Slides through Drive once the Picker is set up).

**Search engines**: `noindex` removed, social tags and app info added, `/slides/` in the sitemap, no beta label.

## Optional Google setup
`GOOGLE_SETUP.md` step 7: two more build variables (`VITE_GOOGLE_API_KEY`, `VITE_GOOGLE_APP_ID`) turn on
"Open another file from Drive". Everything else works without them.

## Check by hand (the plan's "done when")
Open the files in `classmap-slides-phase6-hand-check.zip` in **PowerPoint** and in **Google Slides** (drag into Drive → Open with
Google Slides): text should be editable, the chart's data editable, notes under each slide.
Fonts: Google Slides has them all; PowerPoint uses a similar font unless Nunito/Lexend etc. are installed.

## Notes
`classmap-notes-knows-slides.zip` (separate) lets Notes name Slides in Send & receive. Its gate passed.

## Tests
14 new Slides tests (234 in the repo, all passing): PowerPoint export and export → import keeping every word
and the notes; every block type; PDF text and notes; PNG sizes; web page offline; locked file; comments;
version history; print; Send & receive both ways on the real relay; Slides ↔ Pixel wrong-app message;
Drive (Google stood in for); brand import; search engines.

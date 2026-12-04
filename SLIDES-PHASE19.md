# Slides phase 19: Edit together

Teachers can work on one deck at the same time, live.

## How it works for teachers
- **Share > Edit together** (or the deck menu). Type your name, then copy the link (or show the QR code).
- The other teacher opens the link, types their name, and the deck opens for them.
- Changes go straight to everyone: words, slides, layouts, themes, pictures, notes and comments.
- Faces at the top show who's here. Tap them for the link, the list of people, and **Stop** (or **Leave**).
- A text box, picture or shape someone is working in gets their colour and name. It's theirs until they leave it.
- Coloured dots on the slide strip show which slide each person is on.
- **Undo** takes back only your own changes, never someone else's.
- Each teacher keeps a copy on their own device when it ends. A link works for 2 hours at most.

## Privacy
- The link ends with a secret key (after the #). Browsers never send that part to any server.
- Every change and every picture is locked with that key before it leaves the device. The relay
  passes along only locked bytes and keeps nothing (the same live rooms as Questions and reactions).
- Name pickers' typed names and the class they use, and seating charts, are never sent. They stay
  on each computer.
- The privacy page has a new "Edit together" line.

## Under the hood
- `src/slides/coedit.js` (new): the deck kept in a Yjs document (MIT licence). Each screen writes only
  what changed on it since it last agreed with the document, so others' work is never undone.
  Big messages go in pieces. Up to 10 people.
- The editor keeps your cursor and place when others' changes arrive, and waits while you drag.
- Package added: `yjs` 13.6.33 (MIT, with `lib0`, MIT). Loaded only when Edit together is used.

## Files
- New: `src/slides/coedit.js`, `tests/slides-together.spec.js` (5 tests, two browsers each)
- Changed: `src/slides/editor.js`, `main.js`, `sharedlg.js`, `es.js`, `slides.css`,
  `privacy/index.html`, `package.json`, `package-lock.json`
- The Worker didn't change.

## Deploy
```
cd C:\Users\D3E2J\ClassMap-repo
Expand-Archive -Path "$env:USERPROFILE\Downloads\classmap-slides-phase19.zip" -DestinationPath . -Force
.\deploy-slides-phase19.ps1
```
If a test fails that isn't about Slides (site back-to-top, paint, pixel), run `.\deploy-slides-phase19.ps1 -Retry`.

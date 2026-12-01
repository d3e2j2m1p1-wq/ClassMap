# ClassMap Library - Phase L3: the audiobook player

Plan: "Vetro in ClassMap - merge plan" (Claude Doc), Phase L3. ClassMap repo only.
This zip also carries all of L2 (checkouts and reading logs; see NOTES-LIBRARY-L2.md), so it
replaces classmap-library-l2.zip: deploy only this one.

## What's in it
- **A book's page has an Audiobook part**: Add audio files (one or many; MP3, M4A/M4B, AAC, OGG,
  Opus, WAV, FLAC, WebM) or **Add a folder** (on Chromebooks and computers; iPads pick files).
  Files go in chapter order by name ("Chapter 2" before "Chapter 10"). It shows chapters, total time
  and size. Files that aren't audio are left out; if the device hasn't room, it says so first.
- **Listen** / **Listen from the start**, with "Resume at Chapter 3, 12:04". Chapter names leave out
  what every file starts with ("The Wild Robot - Chapter 3" shows as "Chapter 3").
- **The player bar** at the bottom on every tab: back 15 s, play/pause, forward 30 s, position,
  speed (.75x to 2x), Read aloud, close. The next chapter plays by itself.
- **Read aloud**: a big view for the projector, with big buttons, previous/next chapter,
  **Stop at the end of this chapter**, **Mark this spot** (bookmarks), and the chapter list.
  Keyboard: Space play/pause, Left back 15 s, Right forward 30 s, Escape to close.
- **Smart rewind** (from Vetro): after a pause of 30 s or more it goes back 5 to 30 s, depending on
  how long the pause was, never past the start of the chapter, and says so.
- **Remembers** each book's chapter, time and speed (also written at once to quick storage, so a
  reload or a closed tab right after pausing still keeps the spot).
- **Lock screen and media keys** work (title, author, cover; play, pause, skip, chapters).
- **Delete the audio** frees its space and keeps the book; deleting a book deletes its audio too.
  A headphones badge marks books with audio on the shelf.
- Backups keep bookmarks and where each book was left, not the audio itself (too big; the backup
  message says so when there's audio).
- Privacy page: a line on audio files (kept on the device, never uploaded, not in backups).
- English and Spanish, light and dark, phones.

## Files
New since L1: src/library/player.js (L3) and classes.js, common.js, loans.js, readers.js,
suggest.js (L2); tests/library2.spec.js, tests/library3.spec.js; NOTES-LIBRARY-L2.md, this note,
deploy-library-l3.ps1.
Changed: src/library/main.js, store.js (database version 3: tracks, audio, listen, marks), ui.js,
es.js, library.css; privacy/index.html. No new packages.

## Tested
- tests/library3.spec.js: 6 tests (chapter order, playing, lock screen, skip and speed, next chapter,
  stop at the end of the chapter, resume after a reload, smart rewind steps and limits, chapter
  names, bookmarks, chapters, the big view with the keyboard, deleting the audio frees it, non-audio
  files left out, Spanish). Library L1 (12) and L2 (7) still pass.
- Full suite: 280 of 281 (the same Slides screen-size test that fails only on Claude's newer test
  browser).

## Hand checks after deploying
1. On a Chromebook or iPad: add a real audiobook (a few hundred MB) to a book, then Listen.
2. Turn the Wi-Fi off and reload: it still plays, and resumes where it was.
3. Read aloud on the projector: tick Stop at the end of this chapter.

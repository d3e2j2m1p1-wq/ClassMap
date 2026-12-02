# ClassMap Library: your own files follow you through Google Drive

## The problem
Sync carried the Library's list of titles and progress but not the files. A manga added on the
PC showed on the phone with nothing to read, and the phone said "No chapters yet".

## What changed
- **The list of files syncs.** Manga chapters, videos, video links and Class shelf audiobook files
  are listed on every synced device (names, sizes, order, and where each one is in Drive). The
  files themselves don't go in the sync file. Video links just work everywhere.
- **A file on another device says so.** "On another device", or "In Google Drive · tap to get it".
  A bar under the list counts them and has **Get it / Get all**.
- **Files picked from Google Drive** are remembered by their Drive id, so another device gets
  them with one tap; no copy is made.
- **Keep in Google Drive** (a switch under a manga's chapters or a title's videos, and a checkbox
  on a Class shelf book's audio). Off by default. When on, the next sync copies that title's files
  from this device into a "ClassMap Library files" folder in your Drive (big files use a resumable
  upload; a folder of pictures goes up as one .cbz). The switch syncs too, so files added on any
  device go up.
- **Deleting** a file deletes it on your other devices too; Library's own copy goes to Drive's
  bin. Files you picked yourself in Drive are left alone. Turning the switch off stops new copies;
  existing copies stay.
- **The reader** gets a Drive chapter by itself when Drive is connected (so "Next chapter" just
  works), and otherwise says where the chapter is.
- Same `drive.file` permission: no new Google setup. Secret-folder titles' files never sync.
- Privacy page and GOOGLE_SETUP.md section 8 updated.

## Try it
1. On the PC: open the manga → under its chapters turn on **Keep in Google Drive**. Wait for
   "Copied 1 file to Google Drive" (or tap the sync button).
2. On the phone: tap the sync button → open the manga → **Get it** → read.

## Tests
New `tests/library-files.spec.js` (two devices sharing a pretend Drive): the chapter list syncs,
"on another device", Keep in Google Drive uploads into the folder, the phone gets and reads it,
deleting trashes the copy and syncs; a Drive-picked video needs no copy, a link plays everywhere,
a Class shelf audiobook kept in Drive plays on the other device. `library3.spec.js`: one wait
made steady.

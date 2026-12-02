# ClassMap Library: one app (Library + My collection merged)

## What changed
- **One app at `/library/`, called Library.** The menu has Collection, Class shelf, Search, Calendar,
  Statistics and Settings. The Class shelf is the old classroom library, now a section inside.
  `/library/collection/` redirects to `/library/`; old `#receive=CODE` links open the Class shelf.
  A bare `/library/` reopens whichever of Collection or Class shelf was used last.
- **Glass look everywhere.** The Class shelf uses My collection's frosted glass style.
- **Light and dark mode.** ClassMap's lens switch is in the header; it is the same `classmap_theme`
  setting as the rest of ClassMap. Default is light. Settings still has System.
- **Google Drive sync replaces email sign-in.** "Sync with Google Drive" keeps one file,
  `ClassMap Library.json`, in the teacher's own Drive (drive.file only). It holds the collection
  and the Class shelf (books, loans, reading logs, listening places, bookmarks). The newest change
  wins per item; deletions sync too. Changes upload 4 seconds after a save; returning to the tab
  pulls. After a reload it shows "Reconnect Google Drive" (one tap; the token is kept in memory only).
  - Not synced: secret-folder titles, and big files (manga chapters, videos, audio, covers over 400 KB).
  - Supabase sign-in and R2 attachments are removed (`pages/login.tsx`, `lib/supabase/*` deleted).
    `@supabase/supabase-js` is still in package.json; it's unused and can be removed later.
- **Files in every add pop-up.** Adding a title (Add, or from Search) has "Your files (optional)":
  This computer, A folder, Google Drive, or A link (video). Manga gets chapters; anime, series and
  movies get videos (episode numbers read from file names) that play from the title's page in
  "Watch from your files". Books go to the Class shelf with their audiobook. The Class shelf's
  "Add a book" form and a book's sheet have the same choices for audio.
- **No links to other sites.** Streaming and store links (MANGA Plus, VIZ, BOOK☆WALKER, the
  "where to watch" list) are gone. AI key links and the Notes/Slides/Seating chart links stay.
- Privacy page, home page, Library guide and GOOGLE_SETUP.md (new section 8) are updated.

## Setup
- Sync needs `VITE_GOOGLE_CLIENT_ID` (already set for Seating charts and Slides).
- The Google Drive file buttons need `VITE_GOOGLE_API_KEY` and `VITE_GOOGLE_APP_ID` (same as
  Slides' "Open from Drive"). Without them the Drive buttons just don't show.

## Try it
1. Open classmap.dev/library/ → **Sync with Google Drive** (top right). Open it on a second device,
   sync there too, and add a title on one: it shows up on the other.
2. **Add** → pick a manga → **This computer** or **Google Drive** → choose chapter files → Add.
3. Menu → **Class shelf** → **Add a book** → **Audiobook (optional)** → pick audio files.
4. Tap the lens in the header to switch light and dark.

## Tests
New: `tests/library-merge.spec.js` (Drive sync up and down with deletions, files in the add pop-up,
Drive files for manga and audiobooks, a class book with audio, no store links). Library and
collection tests now open `/library/#/books` and `/library/`.

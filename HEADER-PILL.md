# One header: the Google Drive pill and a square language button

## What changed
- **One Google button.** Seating, Slides and Library each have one Google Drive pill in the header, in place of the round account picture and the separate G button. (The picture is only on the website now.)
- **The pill shows what's happening:**

  | Pill | Meaning |
  |---|---|
  | **Connect Drive** | not connected; tap to connect |
  | **Connected** (grey dot) | connected, but this app isn't saving to Drive (or, in Slides, has nothing to sync) |
  | **Synced** (green dot) | this app's work is in Drive |
  | **Uploading… ↑** | something is going up right now |
  | **Downloading… ↓** | something is coming down right now |
  | **Checking…** | looking for changes |
  | **Offline** (amber dot) | no internet; changes are safe and sync when you're back |
  | **Try again** (amber dot) | the last sync didn't work |
  | **Check sync** (amber dot) | Seating has a question about something changed on two devices |
  | **Sign in again** (red dot) | the connection ended |

- **The pill's menu** has:
  - the account and "Last synced 2 min ago";
  - **Sync now** (or Sign in again / Try again);
  - for an app that isn't saving yet, **Save Seating charts to Drive** or **Sync Library with Drive** (still your choice per app);
  - **Sign out on this device**, which asks first. It ends the connection, forgets the account and stops Drive saving in every app; work stays on the device.
- **On a phone** the pill is just the G, with its dot or arrow on it.
- **Language:** a square **EN** / **ES** button in Seating, Slides, Library and Pixel. On a phone it's in the Apps menu, as before. Pixel's own tools are still English until the Pixel Spanish batch.
- **Worker:**
  - The client ID and secret are trimmed of spaces, line breaks and quotes before use.
  - `/api/google/status` now also shows the (public) client ID and `looksRight`, so a wrong value is easy to spot.

## Code
- `src/site/drivestatus.js`: the shared state. Each app reports through `setDrive()`. `driveFetch()` marks uploads and downloads.
- `src/site/gpill.js` and `gpill.css`: the pill and its menu, in English and Spanish.
- `src/site/appbar.js`: the square language button, plus `drive: true` to show the pill.
- `src/storage/drive.js` (Seating), `AuthProvider.tsx` + `gdrive.js` (Library) and `src/slides/drive.js` report to the pill. Library's old "Synced" button is gone.

## Tests
- `tests/drive-pill.spec.js` (new):
  - Connect, Synced, Uploading, Downloading, Offline, Try again, the menu, Sign in again;
  - Spanish, and the phone look.
- Updated for the pill: account, appbar, app, sync, spanish, library-merge, library-files, collection-look and google-stay.
- "Connect" buttons in the send tests are matched exactly (the pill's name starts with "Connect").

# Staying connected to Google Drive

**Before:** each app's Google Drive key lived only in the page's memory, for an hour. A refresh, going back or another app meant tapping the Google button again.

**Now:** you sign in once (on Google's own page) and stay connected across refreshes, tabs and apps (Seating charts, Library and Slides), for months, until you sign out.

## How it works
- On that first sign-in, Google gives ClassMap a long-lasting key (a refresh token).
- `worker/google.js` locks it (AES-GCM, with a key made from the client secret) and puts it in a cookie on *your* device.
- The cookie is HttpOnly (pages can't read it), Secure, SameSite=Lax, only sent to `/api/google/`, and lasts 180 days.
- When an app needs Drive, it asks `/api/google/token` (in `src/site/gtoken.js`). The worker gets a one-hour key from Google and hands it back. **Nothing is stored on the server.**
- Only ClassMap's own pages can ask: a custom header is required, and the Origin is checked.
- The way back after sign-in must be a page of classmap.dev.
- **Sign out on this device** (the round account button) deletes the cookie and cancels the key with Google. Turning off Drive saving in Seating only turns it off in Seating.
- **If the worker isn't set up** (on a test or dev server), every app falls back to Google's pop-up, as before. The Classroom import keeps its own pop-up, since it uses different permissions.
- The privacy page explains the cookie.

## Setup (once)
1. **console.cloud.google.com → Google Auth Platform → Clients → ClassMap web:**
   - Under Authorized redirect URIs, add `https://classmap.dev/api/google/callback`.
   - Under Client secrets, use **Add secret** and copy it.
   - Click **Save**. It can take a few minutes to a few hours to apply.
2. **Google Auth Platform → Audience:** set the publishing status to **In production**. While it's *Testing*, Google cancels the long-lasting key after 7 days.
3. In the repo folder, run these. Paste the values when asked; never put them in a file or a chat.
   ```
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   ```
4. **Check:** `https://classmap.dev/api/google/status` should say `{"on":true}`.

Until step 3 is done, the site works exactly as before, with the pop-up.

## Tests
- `tests/google-stay.spec.js` runs on the built site with the worker, where `GOOGLE_OAUTH_FAKE=1` stands in for Google, so nothing leaves the machine. It checks:
  - the locked, unreadable cookie;
  - that only ClassMap's pages can ask;
  - that the way back can only be a page of this site;
  - Seating connecting once, then a refresh with no button;
  - another app getting a key;
  - sign out ending the connection.
- `playwright.config.js` starts that worker with the pretend Google, and with a client ID so the built apps show their Drive buttons.

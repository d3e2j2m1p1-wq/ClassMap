# Setting up Google: "Sign in with Google" (Drive sync) and "Import from Google Classroom"

ClassMap works without this. These steps turn on the optional **Sign in with Google** button,
which keeps a copy of each teacher's classes in their own Google Drive. It's free; there is
no server to run. Takes about 20 minutes.

## 1. Create a Google Cloud project
1. Go to <https://console.cloud.google.com/> and sign in with the Google account that will own ClassMap.
2. Top bar → project picker → **New project** → name it `ClassMap` → **Create**.

## 2. Turn on the Google Drive API (and the Classroom API)
**APIs & Services → Library** → search **Google Drive API** → **Enable**.
For **Import from Google Classroom**, also search **Google Classroom API** → **Enable**.

## 3. Set up the sign-in screen (OAuth consent)
**APIs & Services → OAuth consent screen** (called **Google Auth Platform** in newer consoles):
1. **App name:** ClassMap · **User support email:** your email.
2. **Audience / User type:** **External**.
3. **Contact email:** your email.
4. **Branding:** app logo (`public/icons/icon-512.png`), **home page** = your site's address
   (`https://classmap.dev/`), **privacy policy** = `https://classmap.dev/privacy/`.
5. **Data access / Scopes → Add scopes:** choose
   - `.../auth/drive.file` — *See, edit, create and delete only the specific Google Drive files you use with this app*
   - `openid` and `.../auth/userinfo.email`
   - For Classroom import: `.../auth/classroom.courses.readonly` and `.../auth/classroom.rosters.readonly`
     (read-only: class names and student names; ClassMap never writes to Classroom)
6. While the app is in **Testing**, only the accounts you add under **Test users** can sign in
   (up to 100). Add your own account and a few teacher friends.

## 4. Create the OAuth client ID
**APIs & Services → Credentials → Create credentials → OAuth client ID**
- **Application type:** Web application · **Name:** ClassMap web
- **Authorized JavaScript origins** (no paths, no trailing slash):
  - `http://localhost:5173` (for `npm run dev`)
  - `http://localhost:4173` (for `npm run preview`)
  - `https://classmap.dev` and `https://www.classmap.dev` (the live site)
- No redirect URIs are needed.
- **Create** → copy the **Client ID** (ends in `.apps.googleusercontent.com`).

## 5. Put the client ID in ClassMap
- **On your computer:** copy `.env.example` to `.env` and paste it after `VITE_GOOGLE_CLIENT_ID=`.
  Restart `npm run dev`. The home page now shows **Sign in with Google**.
- **On Cloudflare:** dash.cloudflare.com → **Workers & Pages → classmap → Settings → Build →
  Variables and secrets → Add** — Name: `VITE_GOOGLE_CLIENT_ID` · Value: the client ID (type: text).
  Then push any commit so the site is **built** again (re-deploying an old build won't pick it up).
  **Sign in with Google** appears at the top of the app's home page.
- **Classroom import has its own switch.** Once the Classroom API is enabled and Google has approved
  the Classroom scopes, add a second build variable `VITE_CLASSROOM_IMPORT` = `on` and push again.
  **Import from Google Classroom** then appears under the class list.

The client ID is not a secret (it's visible in every web app that uses Google sign-in);
Google only accepts it from the origins you listed in step 4.

## 6. Going public (verification)
In Testing mode only your test users can sign in. To let any teacher sign in:
1. Fill in the `TODO` contact email in `index.html` and `privacy/index.html`.
2. Verify your domain in Google Search Console (Google asks for this for the home page / privacy links).
   A custom domain is easiest; for `github.io` addresses follow Google's instructions for the property.
3. OAuth consent screen → **Publish app** → submit for verification.
   `drive.file`, `openid` and `email` are **non-sensitive** scopes, so this is the light review
   (brand check), not the full security assessment. It usually takes a few days.
4. **Classroom import adds sensitive scopes** (`classroom.courses.readonly`, `classroom.rosters.readonly`).
   Google's review for those asks for a short screen recording showing how each permission is used
   (open ClassMap → Import from Google Classroom → pick classes → Import) and an explanation that
   names stay in the teacher's browser. Allow one to a few weeks. Until it's approved, only your
   test users can import; Drive sync can be published on its own first if you leave the Classroom
   scopes off the consent screen.
5. Some school districts block apps their admins haven't approved. If a teacher sees "Google didn't
   allow ClassMap to read Classroom", their admin can allow ClassMap in the Google Admin console
   (Security → API controls → App access control).

## 7. ClassMap Slides and Drive
**Nothing more to set up for saving.** With the client ID from step 5, Slides shows **Share → Save to
Google Drive** and **Save as Google Slides**, and **Your decks → Google Drive** opens the decks saved
there. It uses the same `drive.file` permission, so no new scope and no new verification.

**Optional: open any file from Drive** (a PowerPoint, Word, PDF, Google Doc or Google Slides file, and
brand import from Google Slides). This uses Google's own file picker, which needs two more values:
1. **APIs & Services → Library** → search **Google Picker API** → **Enable**.
2. **APIs & Services → Credentials → Create credentials → API key.** Click the new key →
   **Application restrictions: Websites** → add `https://classmap.dev/*` (and
   `http://localhost:5173/*` for testing) → **API restrictions: Restrict key** → tick only
   **Google Picker API** → **Save**.
3. **Project number:** the cog (top right) → **Project settings** → copy **Project number**.
4. Add two Cloudflare build variables, like step 5 (and the same lines in `.env` for testing):
   `VITE_GOOGLE_API_KEY` = the API key · `VITE_GOOGLE_APP_ID` = the project number. Push any commit.

Like the client ID, the API key is not a secret: it only works on your site and only for the Picker.
Without these two, everything else in Slides and Drive still works; the "Open another file from
Drive" button just doesn't appear.

## 8. ClassMap Library and Drive
**Nothing more to set up.** With the client ID from step 5, Library shows **Sync with Google Drive**
(top right, and in Library's Settings). It keeps one file, `ClassMap Library.json`, in the teacher's
own Drive, with the collection and the Class shelf. Same `drive.file` permission, so no new scope.

Your own files follow you too: the list of manga chapters, videos and audiobook files syncs, and
any of them that are in Drive (picked from Drive, or copied there with **Keep in Google Drive**, a
switch under a title's files) can be got on another device with one tap. Copies go in a
`ClassMap Library files` folder.

With the two Picker values from step 7, every "add" pop-up in Library (and a manga's chapters, a
title's videos and a Class shelf book's audiobook) also gets a **Google Drive** button.

## How it behaves
- Signing in uploads the classes on this device. Signing in on a second device merges both.
- Changes upload a few seconds after each save. Other devices pick them up when you return to the
  tab or go back to the home page.
- Google sign-ins last about an hour (there's no ClassMap server to renew them). After that the
  home page shows **Reconnect Google Drive** — one click, no password if you're still signed in to Google.
  Everything keeps saving on the device in the meantime.

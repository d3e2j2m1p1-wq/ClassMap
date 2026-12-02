# ClassMap Library - My collection, Phase V3

This includes V1 and V2 (not pushed yet). With V3, all of Vetro is in, except For You
(your choice) and the online manga reader (left out on copyright grounds).

## New in V3
- **Secret folder** (menu: Secret Vault; on a title's page, the lock button). Hides titles from the
  collection, stats and reminders on this device, behind a PIN (4 to 12 digits) or Face ID /
  Touch ID / Windows Hello. Only a salted PBKDF2 hash of the PIN is kept. It's a lock, not encryption.
- **AI comments with your own key** (Settings > AI Connect). OpenRouter, Gemini, OpenAI or Anthropic.
  Flipping a Statistics tile asks for a two-sentence comment. Only the tile's numbers are sent
  (no titles), through /api/vetro/ai/chat. Default models: openrouter/auto, gemini-3.5-flash-lite,
  gpt-5-mini, claude-haiku-5-5 (the model can be changed in the sheet).
- **Sign-in and sync** (Supabase). Off until you give the build your Supabase project (below).
  Email and password, Google or GitHub. Two-way sync of titles, tags, episode progress and ratings,
  and manga progress, with the same tables as the Vetro Android app. Titles in the secret folder,
  and their progress, are not uploaded.
- **Audiobookshelf** (ClassMap Library > Add a book > Audiobooks from Audiobookshelf). Server address
  + API token, pick books, and they go on the shelf. The audio streams from your server when played;
  nothing is copied. The token stays in the browser (not in books, backups or Send & receive).
  The browser asks the server directly; if the server blocks that (CORS), the book list goes
  through /api/vetro/abs (public https servers only, three read-only pages, nothing kept).
  The server needs an https:// address.
- Privacy page: sign-in, AI comments, secret folder and Audiobookshelf are described, and the
  "no accounts" and "no AI in the cloud" lines now name these optional exceptions.

## Turning on sign-in (optional)
1. Use the Supabase project the Vetro Android app uses (it has the tables: anime, anime_tags,
   episode_progress, episode_ratings, manga_progress, with row level security per user).
2. Supabase dashboard > Authentication > URL Configuration > Redirect URLs: add
   https://classmap.dev/library/collection/
3. For Google/GitHub sign-in, turn those providers on in Supabase (Authentication > Providers).
4. Deploy with the project's URL and anon (public) key:
   .\deploy-collection-v3.ps1 -SupabaseUrl https://YOURPROJECT.supabase.co -SupabaseAnonKey YOUR_ANON_KEY
   This writes .env.production (the anon key is meant to be public; row level security protects
   the data), and the build turns sign-in on. Without the two values, sign-in stays hidden.

## Files
- New: src/collection/manga (V2), src/library/abs.js, worker/vetro/ai-chat.ts, worker/vetro/abs.ts,
  tests/collection3.spec.js (9 tests).
- Removed: src/collection/pages/auth-callback.tsx (sign-in now returns to My collection itself).
- Changed: features.ts (everything on; sign-in only with Supabase), lib/supabase/client.ts (PKCE,
  returns to /library/collection/), AuthProvider, syncEngine (secret titles stay local),
  secretFolderRepository, lib/security/vaultAuth.ts, pages/secret.tsx, login.tsx, settings.tsx,
  main.tsx, AiConnectSheet, lib/ai/aiConnect.ts; Library store.js, player.js, main.js, es.js,
  library.css; worker/vetro/index.ts; privacy/index.html; tests/collection.spec.js and
  collection2.spec.js (menu now has Secret Vault).

## Next
Tweak My collection's look to match ClassMap (it still says VETRO in places).

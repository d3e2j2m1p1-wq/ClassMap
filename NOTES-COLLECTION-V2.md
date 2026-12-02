# ClassMap Library - My collection, Phase V2

This includes V1 (collection, search and title pages), since V1 was not pushed yet.

## New in V2
- **Calendar**: upcoming episodes for what's in your collection, or what's airing (AniList, through /api/vetro/calendar).
- **Statistics**: overview, ratings, formats, activity heatmap, genres. Tiles flip to explain the number. (Their AI comments come with V3.)
- **Settings**: appearance, notifications and quiet reminders, backup export and import, and clearing the collection (it also removes manga files). Sign-in, AI and the secret folder stay hidden until V3.
- **Video player**: on anime, movie and series pages, "Watch". It plays a link you paste (HLS .m3u8 or MP4, for example from your own Jellyfin or Plex) or a video file from your device, with Skip intro and Skip ending from AniSkip and IntroDB (/api/vetro/skip-segments). The link is remembered per title.
- **Search by frame**: Search > By Frame. A screenshot goes to trace.moe (/api/vetro/tracemoe), which finds the anime and episode.
- **Manga from your own files**: on a manga's page, "Read from your files". Add CBZ, ZIP or PDF files (one chapter each) or a folder of pictures (each subfolder is a chapter). They stay in the browser on that device. The reader is full screen: tap the sides or use the arrow keys, right-to-left (manga) or left-to-right, or one long scroll (webtoons). It remembers the page and marks a chapter read at its last page. Links to MANGA Plus, VIZ and BOOK*WALKER are there for reading officially.
- Vetro's online reader (MangaDex/Remanga scans) is not included, as agreed.

## Files
- New: src/collection/manga/files.ts, MangaFilesPanel.tsx, MangaReader.tsx; tests/collection2.spec.js (9 tests).
- Removed: src/collection/components/manga/MangaChapterPanel.tsx (the online reader). The deploy script deletes it if it's in your folder.
- Changed: pages/title-id.tsx, settings.tsx, stats.tsx, components/stats/FlipStatTile.tsx, main.tsx, features.ts; privacy/index.html (calendar, skip times, trace.moe, manga files, backups); tests/collection.spec.js (the menu now has Calendar, Statistics and Settings).

## Next: V3
Secret folder, sign-in and sync (Supabase), AI chat, Audiobookshelf import.

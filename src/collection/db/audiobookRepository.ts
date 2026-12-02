import { db } from "@/db/localDb";
import { compareNaturalAudioOrder } from "@/lib/audio/naturalOrder";
import { generateSampleChapterWav } from "@/lib/audio/sampleAudioGen";
import {
  parseBookNarration,
  type AudiobookBookmark,
  type AudiobookChapter,
  type AudiobookNarrationMeta,
  type AudiobookWorkRecord,
  type SearchResultItem
} from "@/types/media";

const AUDIO_EXTENSIONS = /\.(mp3|m4b|m4a|ogg|oga|opus|wav|flac|aac|webm)$/i;

async function probeAudioDurationMs(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    const done = (ms: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(ms) && ms > 0 ? Math.round(ms) : 0);
    };
    audio.preload = "metadata";
    audio.onloadedmetadata = () => done(audio.duration * 1000);
    audio.onerror = () => done(0);
    audio.src = url;
  });
}

function cleanChapterTitle(fileName: string, idx: number): string {
  const base = fileName.replace(/\.[^/.]+$/, "").replace(/[_]+/g, " ").trim();
  return base || `Chapter ${idx + 1}`;
}

export async function importLocalAudioFiles(params: {
  files: File[];
  title?: string;
  author?: string;
  narrator?: string;
}): Promise<AudiobookWorkRecord> {
  const audioFiles = params.files
    .filter((f) => AUDIO_EXTENSIONS.test(f.name) || f.type.startsWith("audio/"))
    .sort((a, b) => compareNaturalAudioOrder(a.name, b.name));

  if (audioFiles.length === 0) {
    throw new Error("No supported audio files (.mp3, .m4b, .m4a, .ogg, .wav, .flac) found.");
  }

  // Infer folder name if webkitRelativePath is available
  const relPath = (audioFiles[0] as File & { webkitRelativePath?: string }).webkitRelativePath;
  const inferredFolder = relPath ? relPath.split("/")[0] : "";
  const inferredTitle =
    params.title?.trim() ||
    inferredFolder ||
    cleanChapterTitle(audioFiles[0].name, 0);

  const workId = crypto.randomUUID();
  const narrationId = `nar-local-${workId}`;
  const chapters: AudiobookChapter[] = [];
  const fileRecords: Array<{
    id: string;
    workId: string;
    fileName: string;
    mimeType: string;
    blob: Blob;
  }> = [];

  for (let i = 0; i < audioFiles.length; i++) {
    const file = audioFiles[i];
    const localFileId = `${workId}:${i}`;
    const durationMs = await probeAudioDurationMs(file);
    chapters.push({
      index: i,
      title: cleanChapterTitle(file.name, i),
      durationMs,
      localFileId,
      streamUrl: null
    });
    fileRecords.push({
      id: localFileId,
      workId,
      fileName: file.name,
      mimeType: file.type || "audio/mpeg",
      blob: file
    });
  }

  const narration: AudiobookNarrationMeta = {
    narrationId,
    narrators: params.narrator?.trim() ? [params.narrator.trim()] : [],
    sourceKind: "local",
    chapters
  };

  const work: AudiobookWorkRecord = {
    workId,
    clusterFingerprint: inferredTitle.toLowerCase(),
    title: inferredTitle,
    titleOriginal: null,
    authors: params.author?.trim() ? [params.author.trim()] : ["Local Library"],
    seriesTitle: null,
    seriesIndex: null,
    description: `Imported locally (${chapters.length} ${
      chapters.length === 1 ? "chapter" : "chapters"
    }). Stored privately in this browser's IndexedDB.`,
    genres: ["Audiobook"],
    language: "EN",
    year: new Date().getFullYear(),
    isCollection: false,
    coverUrl: null,
    selectedNarrationId: narrationId,
    isFavorite: false,
    inLibrary: true,
    narrationsJson: JSON.stringify(narration),
    updatedAt: Date.now(),
    pendingSync: 0
  };

  await db.transaction("rw", db.audiobooks, db.audiobookFiles, async () => {
    await db.audiobooks.put(work);
    await db.audiobookFiles.bulkPut(fileRecords);
  });

  return work;
}

export async function addBookFromSearch(
  item: SearchResultItem
): Promise<AudiobookWorkRecord> {
  const workId = crypto.randomUUID();
  const narrationId = `nar-cat-${workId}`;
  const narration: AudiobookNarrationMeta = {
    narrationId,
    narrators: [],
    sourceKind: "catalog",
    chapters: []
  };

  const work: AudiobookWorkRecord = {
    workId,
    clusterFingerprint: item.title.toLowerCase(),
    title: item.title,
    titleOriginal: item.titleEn,
    authors: item.authors && item.authors.length > 0 ? item.authors : ["Unknown Author"],
    seriesTitle: null,
    seriesIndex: null,
    description: item.description || null,
    genres: item.genres,
    language: "EN",
    year: item.releaseYear,
    isCollection: false,
    coverUrl: item.posterUrl,
    selectedNarrationId: narrationId,
    isFavorite: false,
    inLibrary: true,
    narrationsJson: JSON.stringify(narration),
    updatedAt: Date.now(),
    pendingSync: 1
  };

  await db.audiobooks.put(work);
  return work;
}

export async function createRemoteAudiobook(params: {
  title: string;
  authors: string[];
  narrators: string[];
  coverUrl: string | null;
  description: string | null;
  year: number | null;
  sourceKind: "audiobookshelf" | "subsonic" | "url";
  chapters: AudiobookChapter[];
}): Promise<AudiobookWorkRecord> {
  const workId = crypto.randomUUID();
  const narrationId = `nar-${params.sourceKind}-${workId}`;
  const narration: AudiobookNarrationMeta = {
    narrationId,
    narrators: params.narrators,
    sourceKind: params.sourceKind,
    chapters: params.chapters
  };

  const work: AudiobookWorkRecord = {
    workId,
    clusterFingerprint: params.title.toLowerCase(),
    title: params.title,
    titleOriginal: null,
    authors: params.authors.length > 0 ? params.authors : ["Unknown Author"],
    seriesTitle: null,
    seriesIndex: null,
    description: params.description,
    genres: ["Audiobook"],
    language: "EN",
    year: params.year,
    isCollection: false,
    coverUrl: params.coverUrl,
    selectedNarrationId: narrationId,
    isFavorite: false,
    inLibrary: true,
    narrationsJson: JSON.stringify(narration),
    updatedAt: Date.now(),
    pendingSync: 0
  };

  await db.audiobooks.put(work);
  return work;
}

export async function updateBookPeople(
  workId: string,
  authors: string[],
  narrators: string[]
): Promise<void> {
  const work = await db.audiobooks.get(workId);
  if (!work) return;
  const narration = parseBookNarration(work);
  const nextNarration: AudiobookNarrationMeta = {
    ...narration,
    narrators: narrators.map((n) => n.trim()).filter(Boolean)
  };
  await db.audiobooks.update(workId, {
    authors: authors.map((a) => a.trim()).filter(Boolean),
    narrationsJson: JSON.stringify(nextNarration),
    updatedAt: Date.now(),
    pendingSync: 1
  });
}

export async function updateBookCover(
  workId: string,
  coverUrl: string | null
): Promise<void> {
  await db.audiobooks.update(workId, {
    coverUrl,
    updatedAt: Date.now(),
    pendingSync: 1
  });
}

export async function toggleBookFavorite(workId: string): Promise<boolean> {
  const work = await db.audiobooks.get(workId);
  if (!work) return false;
  const next = !work.isFavorite;
  await db.audiobooks.update(workId, {
    isFavorite: next,
    updatedAt: Date.now(),
    pendingSync: 1
  });
  return next;
}

export async function markBookFinished(
  workId: string,
  finished: boolean
): Promise<void> {
  const existing = await db.audiobookProgress.get(workId);
  const work = await db.audiobooks.get(workId);
  if (!work) return;
  const narration = parseBookNarration(work);
  const totalMs = narration.chapters.reduce((a, c) => a + c.durationMs, 0);

  await db.audiobookProgress.put({
    workId,
    narrationId: narration.narrationId,
    chapterIdx: existing?.chapterIdx ?? 0,
    chapterOffsetMs: existing?.chapterOffsetMs ?? 0,
    globalMs: finished ? totalMs : existing?.globalMs ?? 0,
    totalMs,
    speed: existing?.speed ?? 1,
    finished,
    lastPausedAtMs: existing?.lastPausedAtMs ?? null,
    updatedAt: Date.now(),
    pendingSync: 1
  });
}

export async function addAudiobookBookmark(
  workId: string,
  bookmark: Omit<AudiobookBookmark, "id" | "createdAt">
): Promise<AudiobookBookmark> {
  const work = await db.audiobooks.get(workId);
  const narrationId = work?.selectedNarrationId || `nar-${workId}`;
  const existing = await db.audiobookBookmarks.get(workId);

  const created: AudiobookBookmark = {
    ...bookmark,
    id: crypto.randomUUID(),
    createdAt: Date.now()
  };

  await db.audiobookBookmarks.put({
    workId,
    narrationId,
    bookmarks: [created, ...(existing?.bookmarks ?? [])],
    updatedAt: Date.now(),
    pendingSync: 1
  });

  return created;
}

export async function removeAudiobookBookmark(
  workId: string,
  bookmarkId: string
): Promise<void> {
  const existing = await db.audiobookBookmarks.get(workId);
  if (!existing) return;
  await db.audiobookBookmarks.put({
    ...existing,
    bookmarks: existing.bookmarks.filter((b) => b.id !== bookmarkId),
    updatedAt: Date.now(),
    pendingSync: 1
  });
}

export async function deleteAudiobook(workId: string): Promise<void> {
  await db.transaction(
    "rw",
    [db.audiobooks, db.audiobookProgress, db.audiobookBookmarks, db.audiobookFiles],
    async () => {
      await db.audiobooks.delete(workId);
      await db.audiobookProgress.delete(workId);
      await db.audiobookBookmarks.delete(workId);
      await db.audiobookFiles.where("workId").equals(workId).delete();
    }
  );
}

/**
 * Seeds a showcase set of shelves (one 2-book tilted shelf + one 5-book spine-out shelf)
 * with real playable synthesized chapters so you can test both shelf modes and the
 * live 7-bar Web Audio waveform immediately on first launch.
 */
export async function seedDemoBookshelves(): Promise<number> {
  const count = await db.audiobooks.count();
  if (count > 0) return 0;

  const demoBooks: Array<{
    title: string;
    author: string;
    narrator: string;
    year: number;
    seriesTitle?: string;
    seriesIndex?: number;
    genres: string[];
    description: string;
    freq: number;
    chapters: string[];
  }> = [
    {
      title: "The Oathstone",
      author: "M. Davila",
      narrator: "Full Cast Edition",
      year: 2026,
      genres: ["Fantasy", "Speculative"],
      description: "Playable demo audiobook with 3 audio chapters to test the 7-bar live waveform, speed ruler, sleep timer, and smart rewind.",
      freq: 220,
      chapters: ["Prologue — The Brass Wren", "Chapter 1 — Ash & Ember", "Chapter 2 — The Gate"]
    },
    {
      title: "Project Hail Mary",
      author: "Andy Weir",
      narrator: "Ray Porter",
      year: 2021,
      genres: ["Sci-Fi", "Thriller"],
      description: "A lone astronaut must save the earth from disaster using ingenuity, physics, and an unexpected friendship.",
      freq: 261.6,
      chapters: ["Chapter 1 — Waking Up", "Chapter 2 — Petrova Line"]
    },
    {
      title: "Dune",
      author: "Frank Herbert",
      narrator: "Scott Brick",
      year: 1965,
      seriesTitle: "Dune Chronicles",
      seriesIndex: 1,
      genres: ["Sci-Fi", "Classic"],
      description: "Set on the desert planet Arrakis, the story of Paul Atreides and the struggle for control of melange.",
      freq: 196,
      chapters: ["Book I — Dune", "Book II — Muad'Dib", "Book III — The Prophet"]
    },
    {
      title: "Dune Messiah",
      author: "Frank Herbert",
      narrator: "Scott Brick",
      year: 1969,
      seriesTitle: "Dune Chronicles",
      seriesIndex: 2,
      genres: ["Sci-Fi"],
      description: "Twelve years after ascending the throne, Emperor Paul Atreides faces political and religious conspiracies.",
      freq: 207,
      chapters: ["Chapter 1 — Arrakeen", "Chapter 2 — The Conspiracy"]
    },
    {
      title: "Children of Dune",
      author: "Frank Herbert",
      narrator: "Simon Vance",
      year: 1976,
      seriesTitle: "Dune Chronicles",
      seriesIndex: 3,
      genres: ["Sci-Fi"],
      description: "The twin heirs of House Atreides confront the ecological transformation of Arrakis.",
      freq: 233,
      chapters: ["Chapter 1 — Jacurutu", "Chapter 2 — The Golden Path"]
    },
    {
      title: "God Emperor of Dune",
      author: "Frank Herbert",
      narrator: "Simon Vance",
      year: 1981,
      seriesTitle: "Dune Chronicles",
      seriesIndex: 4,
      genres: ["Sci-Fi"],
      description: "Millennia into Leto II's reign, humanity approaches the crossroads of the Golden Path.",
      freq: 185,
      chapters: ["Chapter 1 — The Journals", "Chapter 2 — Siona's Test"]
    }
  ];

  const works: AudiobookWorkRecord[] = [];
  const files: Array<{
    id: string;
    workId: string;
    fileName: string;
    mimeType: string;
    blob: Blob;
  }> = [];

  for (const b of demoBooks) {
    const workId = crypto.randomUUID();
    const narrationId = `nar-demo-${workId}`;
    const chapters: AudiobookChapter[] = b.chapters.map((chTitle, idx) => {
      const fid = `${workId}:${idx}`;
      const wav = generateSampleChapterWav(22, b.freq * (1 + idx * 0.06));
      files.push({
        id: fid,
        workId,
        fileName: `${chTitle}.wav`,
        mimeType: "audio/wav",
        blob: wav
      });
      return {
        index: idx,
        title: chTitle,
        durationMs: 22_000,
        localFileId: fid,
        streamUrl: null
      };
    });

    const narration: AudiobookNarrationMeta = {
      narrationId,
      narrators: [b.narrator],
      sourceKind: "local",
      chapters
    };

    works.push({
      workId,
      clusterFingerprint: b.title.toLowerCase(),
      title: b.title,
      titleOriginal: null,
      authors: [b.author],
      seriesTitle: b.seriesTitle ?? null,
      seriesIndex: b.seriesIndex ?? null,
      description: b.description,
      genres: b.genres,
      language: "EN",
      year: b.year,
      isCollection: false,
      coverUrl: null,
      selectedNarrationId: narrationId,
      isFavorite: b.title === "The Oathstone",
      inLibrary: true,
      narrationsJson: JSON.stringify(narration),
      updatedAt: Date.now(),
      pendingSync: 0
    });
  }

  await db.transaction("rw", db.audiobooks, db.audiobookFiles, async () => {
    await db.audiobooks.bulkPut(works);
    await db.audiobookFiles.bulkPut(files);
  });

  return works.length;
}

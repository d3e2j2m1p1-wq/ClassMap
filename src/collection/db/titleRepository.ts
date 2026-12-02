import { db } from "@/db/localDb";
import {
  type MediaType,
  type TitleItem,
  type WatchStatus
} from "@/types/media";

export interface CreateTitleInput {
  title: string;
  mediaType: MediaType;
  episodes?: number;
  rating?: number;
  watchStatus?: WatchStatus | null;
  isFavorite?: boolean;
  tags?: string[];
  comment?: string;
  imagePath?: string | null;
  coverDataUrl?: string | null;
  releaseYear?: number | null;
  anilistId?: number | null;
  malId?: number | null;
  shikimoriId?: number | null;
  tmdbId?: number | null;
  imdbId?: string | null;
}

export type UpdateTitleInput = Partial<CreateTitleInput> & {
  titleEn?: string | null;
  titleRu?: string | null;
  isPrivate?: boolean;
};

export async function createTitle(input: CreateTitleInput): Promise<TitleItem> {
  const now = Date.now();
  const count = await db.titles.count();
  const item: TitleItem = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    titleEn: null,
    titleRu: null,
    episodes: Math.max(0, Math.floor(input.episodes ?? 0)),
    rating: Math.min(10, Math.max(0, Number((input.rating ?? 0).toFixed(1)))),
    imagePath: input.imagePath ?? null,
    coverDataUrl: input.coverDataUrl ?? null,
    orderIndex: count,
    dateAdded: now,
    isFavorite: input.isFavorite ?? false,
    tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean),
    categoryType: input.mediaType,
    comment: input.comment?.trim() ?? "",
    isAiRecommendation: false,
    anilistId: input.anilistId ?? null,
    malId: input.malId ?? null,
    shikimoriId: input.shikimoriId ?? null,
    anilistNotFoundAt: null,
    malNotFoundAt: null,
    shikimoriNotFoundAt: null,
    mediaType: input.mediaType,
    tmdbId: input.tmdbId ?? null,
    kinopoiskId: null,
    tmdbNotFoundAt: null,
    kinopoiskNotFoundAt: null,
    imdbId: input.imdbId ?? null,
    watchStatus: input.watchStatus ?? null,
    releaseYear: input.releaseYear ?? null,
    isPrivate: false,
    encryptionIv: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    pendingSync: 1
  };

  await db.titles.put(item);
  return item;
}

export async function updateTitle(
  id: string,
  patch: UpdateTitleInput
): Promise<TitleItem | null> {
  const existing = await db.titles.get(id);
  if (!existing || existing.deletedAt !== null) return null;

  const updated: TitleItem = {
    ...existing,
    ...patch,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    episodes:
      patch.episodes !== undefined
        ? Math.max(0, Math.floor(patch.episodes))
        : existing.episodes,
    rating:
      patch.rating !== undefined
        ? Math.min(10, Math.max(0, Number(patch.rating.toFixed(1))))
        : existing.rating,
    tags:
      patch.tags !== undefined
        ? patch.tags.map((t) => t.trim()).filter(Boolean)
        : existing.tags,
    updatedAt: Date.now(),
    pendingSync: 1
  };

  await db.titles.put(updated);
  return updated;
}

export async function toggleFavorite(id: string): Promise<boolean> {
  const existing = await db.titles.get(id);
  if (!existing || existing.deletedAt !== null) return false;
  const next = !existing.isFavorite;
  await db.titles.update(id, {
    isFavorite: next,
    updatedAt: Date.now(),
    pendingSync: 1
  });
  return next;
}

/**
 * Tombstone delete so cloud sync propagates deletion to Supabase and other devices
 * never resurrect the title (matches Vetro v3.6.5 privacy & sync guarantee).
 */
export async function softDeleteTitle(id: string): Promise<void> {
  const now = Date.now();
  await db.titles.update(id, {
    deletedAt: now,
    updatedAt: now,
    pendingSync: 1
  });
}

export async function getCardComment(animeId: string): Promise<string> {
  const row = await db.cardComments.get(animeId);
  return row?.text ?? "";
}

export async function setCardComment(animeId: string, text: string): Promise<void> {
  const clean = text.trim().slice(0, 52);
  if (!clean) {
    await db.cardComments.delete(animeId);
  } else {
    await db.cardComments.put({
      animeId,
      text: clean,
      updatedAt: Date.now()
    });
  }
}

export async function seedStarterTitles(): Promise<number> {
  const existing = await db.titles.filter((t) => t.deletedAt === null).count();
  if (existing > 0) return 0;

  const samples: CreateTitleInput[] = [
    {
      title: "Frieren: Beyond Journey's End",
      mediaType: "ANIME",
      episodes: 28,
      rating: 9.4,
      watchStatus: "WATCHING",
      isFavorite: true,
      tags: ["Fantasy", "Adventure", "Drama"],
      comment: "Quiet, reflective fantasy with incredible pacing.",
      releaseYear: 2023,
      anilistId: 154587
    },
    {
      title: "Dune: Part Two",
      mediaType: "MOVIE",
      episodes: 1,
      rating: 9.0,
      watchStatus: "COMPLETED",
      isFavorite: true,
      tags: ["Sci-Fi", "Epic"],
      comment: "Sound design and cinematography on another level.",
      releaseYear: 2024,
      tmdbId: 693134,
      imdbId: "tt15239678"
    },
    {
      title: "SPY x FAMILY",
      mediaType: "MANGA",
      episodes: 96,
      rating: 8.8,
      watchStatus: "WATCHING",
      isFavorite: false,
      tags: ["Comedy", "Slice of Life", "Action"],
      releaseYear: 2019
    },
    {
      title: "Severance",
      mediaType: "SERIES",
      episodes: 19,
      rating: 9.2,
      watchStatus: "PLANNED",
      isFavorite: false,
      tags: ["Sci-Fi", "Thriller", "Mystery"],
      releaseYear: 2022,
      tmdbId: 95396
    }
  ];

  for (const s of samples) {
    await createTitle(s);
  }
  return samples.length;
}

export async function exportLocalBackupJson(): Promise<string> {
  const [titles, episodeProgress, episodeRatings, mangaProgress, cardComments] =
    await Promise.all([
      db.titles.toArray(),
      db.episodeProgress.toArray(),
      db.episodeRatings.toArray(),
      db.mangaProgress.toArray(),
      db.cardComments.toArray()
    ]);

  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      titles,
      episodeProgress,
      episodeRatings,
      mangaProgress,
      cardComments
    },
    null,
    2
  );
}

export async function importLocalBackupJson(rawJson: string): Promise<number> {
  const parsed = JSON.parse(rawJson) as {
    titles?: TitleItem[];
    cardComments?: { animeId: string; text: string; updatedAt: number }[];
  };
  if (!Array.isArray(parsed.titles)) {
    throw new Error("Invalid backup file: missing titles array.");
  }

  const now = Date.now();
  const normalized = parsed.titles.map((t) => ({
    ...t,
    updatedAt: t.updatedAt || now,
    pendingSync: 1 as const
  }));

  await db.transaction("rw", db.titles, db.cardComments, async () => {
    await db.titles.bulkPut(normalized);
    if (Array.isArray(parsed.cardComments) && parsed.cardComments.length > 0) {
      await db.cardComments.bulkPut(parsed.cardComments);
    }
  });

  return normalized.length;
}

export async function clearLocalDatabase(): Promise<void> {
  await db.transaction(
    "rw",
    [
      db.titles,
      db.episodeProgress,
      db.episodeRatings,
      db.mangaProgress,
      db.audiobooks,
      db.audiobookProgress,
      db.audiobookBookmarks,
      db.audiobookFiles,
      db.cardComments,
      db.syncMeta,
      db.titleTracking
    ],
    async () => {
      await Promise.all([
        db.titles.clear(),
        db.episodeProgress.clear(),
        db.episodeRatings.clear(),
        db.mangaProgress.clear(),
        db.audiobooks.clear(),
        db.audiobookProgress.clear(),
        db.audiobookBookmarks.clear(),
        db.audiobookFiles.clear(),
        db.cardComments.clear(),
        db.syncMeta.clear(),
        db.titleTracking.clear()
      ]);
    }
  );
}

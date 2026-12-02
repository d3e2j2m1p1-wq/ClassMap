import Dexie, { type Table } from "dexie";
import type {
  AudiobookBookmarkSetRecord,
  AudiobookLocalFileRecord,
  AudiobookProgressRecord,
  AudiobookWorkRecord,
  CardCommentRecord,
  EpisodeProgressRecord,
  EpisodeRatingRecord,
  MangaProgressRecord,
  RecommendationFeedbackRecord,
  SecretTitleRecord,
  StatsAiCacheRecord,
  SyncMetaRecord,
  TitleItem,
  TitleTrackingRecord
} from "@/types/media";

export class VetroWebDatabase extends Dexie {
  titles!: Table<TitleItem, string>;
  episodeProgress!: Table<EpisodeProgressRecord, string>;
  episodeRatings!: Table<EpisodeRatingRecord, string>;
  mangaProgress!: Table<MangaProgressRecord, string>;
  audiobooks!: Table<AudiobookWorkRecord, string>;
  audiobookProgress!: Table<AudiobookProgressRecord, string>;
  audiobookBookmarks!: Table<AudiobookBookmarkSetRecord, string>;
  audiobookFiles!: Table<AudiobookLocalFileRecord, string>;
  cardComments!: Table<CardCommentRecord, string>;
  syncMeta!: Table<SyncMetaRecord, string>;
  titleTracking!: Table<TitleTrackingRecord, string>;
  recommendationFeedback!: Table<RecommendationFeedbackRecord, string>;
  secretTitles!: Table<SecretTitleRecord, string>;
  statsAiCache!: Table<StatsAiCacheRecord, string>;

  constructor() {
    super("VetroWebDb");
    this.version(1).stores({
      titles: "id, mediaType, isFavorite, dateAdded, updatedAt, pendingSync, deletedAt",
      episodeProgress: "key, animeId, pendingSync, updatedAt",
      episodeRatings: "key, animeId, pendingSync, updatedAt",
      mangaProgress: "key, animeId, pendingSync, updatedAt",
      audiobooks: "workId, inLibrary, isFavorite, pendingSync, updatedAt",
      cardComments: "animeId",
      syncMeta: "key"
    });
    this.version(2).stores({
      titles: "id, mediaType, isFavorite, dateAdded, updatedAt, pendingSync, deletedAt",
      episodeProgress: "key, animeId, pendingSync, updatedAt",
      episodeRatings: "key, animeId, pendingSync, updatedAt",
      mangaProgress: "key, animeId, pendingSync, updatedAt",
      audiobooks: "workId, inLibrary, isFavorite, pendingSync, updatedAt",
      cardComments: "animeId",
      syncMeta: "key",
      titleTracking: "animeId, muted"
    });
    this.version(3).stores({
      titles: "id, mediaType, isFavorite, dateAdded, updatedAt, pendingSync, deletedAt",
      episodeProgress: "key, animeId, pendingSync, updatedAt",
      episodeRatings: "key, animeId, pendingSync, updatedAt",
      mangaProgress: "key, animeId, pendingSync, updatedAt",
      audiobooks: "workId, inLibrary, isFavorite, pendingSync, updatedAt",
      audiobookProgress: "workId, pendingSync, updatedAt",
      audiobookBookmarks: "workId, pendingSync, updatedAt",
      audiobookFiles: "id, workId",
      cardComments: "animeId",
      syncMeta: "key",
      titleTracking: "animeId, muted"
    });
    this.version(4).stores({
      titles: "id, mediaType, isFavorite, dateAdded, updatedAt, pendingSync, deletedAt",
      episodeProgress: "key, animeId, pendingSync, updatedAt",
      episodeRatings: "key, animeId, pendingSync, updatedAt",
      mangaProgress: "key, animeId, pendingSync, updatedAt",
      audiobooks: "workId, inLibrary, isFavorite, pendingSync, updatedAt",
      audiobookProgress: "workId, pendingSync, updatedAt",
      audiobookBookmarks: "workId, pendingSync, updatedAt",
      audiobookFiles: "id, workId",
      cardComments: "animeId",
      syncMeta: "key",
      titleTracking: "animeId, muted",
      recommendationFeedback: "key, verdict, atMillis",
      secretTitles: "animeId, addedAt",
      statsAiCache: "cardId"
    });
  }
}

export const db = new VetroWebDatabase();

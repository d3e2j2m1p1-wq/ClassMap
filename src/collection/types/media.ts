/**
 * Vetro Domain Models — wire-compatible with Android (Anime.kt, WatchStatus.kt, RatingScale.kt)
 * and Supabase migrations (20260625..20261125).
 */

export type MediaType = "ANIME" | "MANGA" | "MOVIE" | "SERIES";

export const MEDIA_TYPES: MediaType[] = ["ANIME", "MANGA", "MOVIE", "SERIES"];

export const MEDIA_TYPE_LABELS: Record<MediaType, string> = {
  ANIME: "Anime",
  MANGA: "Manga",
  MOVIE: "Movie",
  SERIES: "Series"
};

export function mediaTypeFromCategory(raw?: string | null): MediaType | null {
  switch (raw?.trim().toUpperCase()) {
    case "MANGA":
      return "MANGA";
    case "ANIME":
      return "ANIME";
    case "MOVIE":
      return "MOVIE";
    case "SERIES":
    case "TV_SERIES":
    case "TV":
      return "SERIES";
    default:
      return null;
  }
}

/** Handles legacy persisted "TV_SERIES" gracefully (matches MediaType.fromPersistedValue). */
export function mediaTypeFromPersisted(raw?: string | null): MediaType {
  const normalized = raw?.trim().toUpperCase() ?? "";
  if (normalized === "TV_SERIES") return "SERIES";
  if (
    normalized === "ANIME" ||
    normalized === "MANGA" ||
    normalized === "MOVIE" ||
    normalized === "SERIES"
  ) {
    return normalized;
  }
  return "ANIME";
}

export type WatchStatus =
  | "PLANNED"
  | "WATCHING"
  | "COMPLETED"
  | "REWATCHING"
  | "ON_HOLD"
  | "DROPPED"
  | "NOT_STARTED";

export const WATCH_STATUSES: WatchStatus[] = [
  "PLANNED",
  "WATCHING",
  "COMPLETED",
  "REWATCHING",
  "ON_HOLD",
  "DROPPED",
  "NOT_STARTED"
];

export const WATCH_STATUS_META: Record<
  WatchStatus,
  { label: string; hint: string; colorClass: string }
> = {
  PLANNED: {
    label: "Planned",
    hint: "Going to watch",
    colorClass: "bg-sky-500/15 text-sky-400"
  },
  WATCHING: {
    label: "Watching",
    hint: "In progress",
    colorClass: "bg-vetro-orange/15 text-vetro-orange"
  },
  COMPLETED: {
    label: "Completed",
    hint: "Fully finished",
    colorClass: "bg-vetro-green/15 text-vetro-green"
  },
  REWATCHING: {
    label: "Rewatching",
    hint: "Watching again",
    colorClass: "bg-purple-500/15 text-purple-400"
  },
  ON_HOLD: {
    label: "On hold",
    hint: "Temporarily paused",
    colorClass: "bg-amber-500/15 text-amber-400"
  },
  DROPPED: {
    label: "Dropped",
    hint: "Started, chose not to continue",
    colorClass: "bg-vetro-deepRed/15 text-red-400"
  },
  NOT_STARTED: {
    label: "Not started",
    hint: "In the collection, no plans yet",
    colorClass: "bg-neutral-500/15 text-neutral-400"
  }
};

/** Exact epoch cutoff from WatchStatus.kt (v3.4.9, 2026-11-06). */
export const NOT_STARTED_DEFAULT_SINCE_MILLIS = 1_793_973_954_238;

export function watchStatusFromPersisted(raw?: string | null): WatchStatus | null {
  const normalized = raw?.trim().toUpperCase() ?? "";
  return WATCH_STATUSES.includes(normalized as WatchStatus)
    ? (normalized as WatchStatus)
    : null;
}

export function defaultWatchStatusFor(dateAdded: number): WatchStatus {
  return dateAdded >= NOT_STARTED_DEFAULT_SINCE_MILLIS ? "NOT_STARTED" : "COMPLETED";
}

export function effectiveWatchStatus(
  item: Pick<TitleItem, "watchStatus" | "dateAdded">,
  auto?: WatchStatus | null
): WatchStatus {
  return item.watchStatus ?? auto ?? defaultWatchStatusFor(item.dateAdded);
}

/**
 * Vetro 10-point rating scale (RatingScale.kt):
 * Display: 0.0..10.0 (0 = unrated)
 * Storage (Supabase integer column): 0..100 (value * 10)
 */
export const RatingScale = {
  MAX_DISPLAY: 10,

  storedToDisplay(stored: number): number {
    if (!Number.isFinite(stored) || stored <= 0) return 0;
    return Math.min(10, Math.round(stored) / 10);
  },

  fromImportedStored(stored: number): number {
    if (!Number.isFinite(stored) || stored <= 0) return 0;
    if (stored < 10) return Math.min(10, stored * 2);
    return Math.min(10, stored / 10);
  },

  displayToStored(value: number): number {
    if (!Number.isFinite(value) || value <= 0) return 0;
    return Math.round(Math.min(10, Math.max(0, value)) * 10);
  },

  format(value: number): string {
    return value.toFixed(1);
  }
};

/** Primary local entity stored in IndexedDB (`titles` table). */
export interface TitleItem {
  id: string;
  title: string;
  titleEn: string | null;
  titleRu: string | null;
  episodes: number;
  /** 0.0..10.0 display scale (0 = unrated). Converted to 0..100 on Supabase push. */
  rating: number;
  /** Remote URL, R2 attachment id, or null. */
  imagePath: string | null;
  /** Local cached data URL / object fallback for offline cover uploads. */
  coverDataUrl?: string | null;
  orderIndex: number;
  dateAdded: number;
  isFavorite: boolean;
  tags: string[];
  categoryType: string;
  comment: string;
  isAiRecommendation: boolean;
  anilistId: number | null;
  malId: number | null;
  shikimoriId: number | null;
  anilistNotFoundAt: number | null;
  malNotFoundAt: number | null;
  shikimoriNotFoundAt: number | null;
  mediaType: MediaType;
  tmdbId: number | null;
  kinopoiskId: number | null;
  tmdbNotFoundAt: number | null;
  kinopoiskNotFoundAt: number | null;
  imdbId: string | null;
  watchStatus: WatchStatus | null;
  releaseYear: number | null;
  isPrivate: boolean;
  encryptionIv: string | null;
  createdAt: number;
  updatedAt: number;
  /** Non-null epoch ms = tombstone for cloud deletion sync (never resurrected). */
  deletedAt: number | null;
  /** 1 = has local changes waiting to push to Supabase, 0 = clean. */
  pendingSync: 0 | 1;
}

export interface EpisodeProgressRecord {
  key: string; // `${animeId}:${season}:${episode}`
  animeId: string;
  season: number;
  episode: number;
  positionMs: number;
  durationMs: number;
  updatedAt: number;
  pendingSync: 0 | 1;
}

export interface EpisodeRatingRecord {
  key: string; // `${animeId}:${season}:${episode}`
  animeId: string;
  season: number;
  episode: number;
  /** 0..100 stored integer (0 = cleared, kept as tombstone for LWW sync). */
  ratingStored: number;
  updatedAt: number;
  pendingSync: 0 | 1;
}

export interface MangaProgressRecord {
  key: string; // `${animeId}:${chapterKey}`
  animeId: string;
  chapterKey: string;
  pageIndex: number;
  pageCount: number;
  isRead: boolean;
  scrollOffsetFraction: number | null;
  updatedAt: number;
  pendingSync: 0 | 1;
}

export interface AudiobookWorkRecord {
  workId: string;
  clusterFingerprint: string;
  title: string;
  titleOriginal: string | null;
  authors: string[];
  seriesTitle: string | null;
  seriesIndex: number | null;
  description: string | null;
  genres: string[];
  language: string;
  year: number | null;
  isCollection: boolean;
  coverUrl: string | null;
  selectedNarrationId: string | null;
  isFavorite: boolean;
  inLibrary: boolean;
  narrationsJson: string;
  updatedAt: number;
  pendingSync: 0 | 1;
}

export interface CardCommentRecord {
  animeId: string;
  /** Max 52 chars (matches CardCommentStore.kt). Local to device. */
  text: string;
  updatedAt: number;
}

export interface SyncMetaRecord {
  key: string;
  value: string;
}

/** Exact Supabase wire DTOs matching `SyncRepository.kt` & `supabase/migrations/`. */
export interface AnimeRemoteDto {
  id: string;
  user_id: string;
  title: string;
  image_path: string | null;
  episodes: number;
  rating: number;
  status: string;
  is_favorite: boolean;
  order_index: number;
  date_added: number;
  category_type: string;
  comment: string;
  is_ai_recommendation: boolean;
  anilist_id: number | null;
  mal_id: number | null;
  shikimori_id: number | null;
  anilist_not_found_at: number | null;
  mal_not_found_at: number | null;
  shikimori_not_found_at: number | null;
  is_private: boolean;
  encryption_iv: string | null;
  created_at: number;
  updated_at: string;
  deleted_at: number | null;
  media_type: string;
  title_en: string | null;
  title_en_checked_at: number | null;
  title_ru: string | null;
  title_ru_checked_at: number | null;
}

export interface AnimeTagRemoteDto {
  anime_id: string;
  user_id: string;
  tag: string;
  updated_at: string;
}


// ============================================================================
// PHASE 2: SEARCH, TRACE.MOE & LIBRARY FILTER / SORT MODELS
// ============================================================================

export type SearchDirection = "ANIME" | "TV_SERIES" | "MANGA" | "BOOKS";

export interface SearchResultItem {
  /** Stable key across sources for React lists & caching */
  key: string;
  source: string;
  title: string;
  altTitle: string | null;
  titleEn: string | null;
  titleRu: string | null;
  posterUrl: string | null;
  mediaType: MediaType;
  /** Book/Audiobook results carry kind = "BOOK" (saved into audiobooks table in Phase 4 or previewed here) */
  isBook?: boolean;
  authors?: string[];
  episodes: number;
  rating: number;
  releaseYear: number | null;
  genres: string[];
  description: string;
  anilistId: number | null;
  malId: number | null;
  shikimoriId: number | null;
  tmdbId: number | null;
  imdbId: string | null;
}

export interface SearchApiResponse {
  query: string;
  direction: SearchDirection;
  results: SearchResultItem[];
  sourcesQueried: string[];
  sourcesSucceeded: string[];
  sourcesFailed: string[];
  cached: boolean;
  tookMs: number;
}

export interface TraceMoeMatch {
  anilistId: number;
  malId: number | null;
  title: string;
  altTitle: string | null;
  similarity: number;
  episode: string | number | null;
  fromSec: number;
  toSec: number;
  previewImageUrl: string | null;
  previewVideoUrl: string | null;
  posterUrl: string | null;
  episodes: number;
  rating: number;
  releaseYear: number | null;
  genres: string[];
  description: string;
}

export type LibrarySortBy =
  | "DATE_DESC"
  | "DATE_ASC"
  | "RATING_DESC"
  | "TITLE_ASC"
  | "EPISODES_DESC";

export interface LibraryFilterState {
  statuses: WatchStatus[];
  tags: string[];
  minRating: number;
  maxRating: number;
  minYear: number | null;
  maxYear: number | null;
  sortBy: LibrarySortBy;
}

export const DEFAULT_LIBRARY_FILTER: LibraryFilterState = {
  statuses: [],
  tags: [],
  minRating: 0,
  maxRating: 10,
  minYear: null,
  maxYear: null,
  sortBy: "DATE_DESC"
};

export function countActiveFilters(filter: LibraryFilterState): number {
  let count = 0;
  if (filter.statuses.length > 0) count += 1;
  if (filter.tags.length > 0) count += 1;
  if (filter.minRating > 0 || filter.maxRating < 10) count += 1;
  if (filter.minYear !== null || filter.maxYear !== null) count += 1;
  return count;
}

export function matchesLibraryFilter(
  item: TitleItem,
  filter: LibraryFilterState,
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (q) {
    const haystack = [
      item.title,
      item.titleEn,
      item.titleRu,
      item.comment,
      ...item.tags
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (!haystack.includes(q)) return false;
  }

  if (filter.statuses.length > 0) {
    const eff = effectiveWatchStatus(item);
    if (!filter.statuses.includes(eff)) return false;
  }

  if (filter.tags.length > 0) {
    const lowerTags = new Set(item.tags.map((t) => t.toLowerCase()));
    const matchesAll = filter.tags.every((t) => lowerTags.has(t.toLowerCase()));
    if (!matchesAll) return false;
  }

  if (filter.minRating > 0 || filter.maxRating < 10) {
    const tenths = RatingScale.displayToStored(item.rating);
    if (tenths < RatingScale.displayToStored(filter.minRating)) return false;
    if (tenths > RatingScale.displayToStored(filter.maxRating)) return false;
  }

  if (filter.minYear !== null || filter.maxYear !== null) {
    const y = item.releaseYear && item.releaseYear > 0 ? item.releaseYear : null;
    if (!y) return false;
    if (filter.minYear !== null && y < filter.minYear) return false;
    if (filter.maxYear !== null && y > filter.maxYear) return false;
  }

  return true;
}

export function sortTitleItems(
  items: TitleItem[],
  sortBy: LibrarySortBy
): TitleItem[] {
  const copy = [...items];
  copy.sort((a, b) => {
    switch (sortBy) {
      case "DATE_ASC":
        return a.dateAdded - b.dateAdded;
      case "RATING_DESC":
        if (b.rating !== a.rating) return b.rating - a.rating;
        return b.dateAdded - a.dateAdded;
      case "TITLE_ASC":
        return a.title.localeCompare(b.title);
      case "EPISODES_DESC":
        if (b.episodes !== a.episodes) return b.episodes - a.episodes;
        return b.dateAdded - a.dateAdded;
      case "DATE_DESC":
      default:
        return b.dateAdded - a.dateAdded;
    }
  });
  return copy;
}


// ============================================================================
// PHASE 3: TITLE TRACKING, SEASONS/EPISODES, COUNTDOWN & RELEASE CALENDAR
// ============================================================================

export type RatingMode = "AUTO" | "MANUAL";
export type WatchDatesMode = "AUTO" | "MANUAL";

/**
 * Local per-title tracking preferences (mirrors TitleTrackingPreferences & MutedTitlesStore):
 * - Automatic and manual watch dates are stored separately so switching modes never loses data.
 * - Rating mode MANUAL calculates the arithmetic mean of rated episodes (>0) without overwriting
 *   the title's stored Auto rating.
 * - Muted turns off per-title notifications locally while keeping the title in the Release Calendar.
 */
export interface TitleTrackingRecord {
  animeId: string;
  ratingMode: RatingMode;
  datesMode: WatchDatesMode;
  /** ISO date YYYY-MM-DD */
  autoStartDate: string | null;
  autoFinishDate: string | null;
  manualStartDate: string | null;
  manualFinishDate: string | null;
  muted: boolean;
  updatedAt: number;
}

export interface EpisodeInfo {
  season: number;
  episode: number;
  title: string;
  airDate: string | null;
  runtimeMin: number | null;
  overview: string | null;
}

export interface SeasonInfo {
  seasonNumber: number;
  name: string;
  episodeCount: number;
  year: number | null;
  episodes: EpisodeInfo[];
}

export interface NextAiringInfo {
  episode: number;
  airingAtMs: number;
  seasonNumber?: number | null;
  source: string;
}

export interface TitleMetaResponse {
  description: string | null;
  bannerUrl: string | null;
  status: string | null; // RELEASING, FINISHED, NOT_YET_RELEASED, etc.
  isFinishedAiring: boolean;
  totalEpisodes: number | null;
  averageScore: number | null;
  seasons: SeasonInfo[];
  nextAiring: NextAiringInfo | null;
  externalLinks: Array<{ label: string; url: string }>;
}

export interface CalendarReleaseItem {
  id: string;
  animeId: string | null;
  anilistId: number | null;
  title: string;
  posterUrl: string | null;
  mediaType: MediaType;
  seasonNumber: number | null;
  episode: number | null;
  /** YYYY-MM-DD in local/UTC date */
  dateIso: string;
  airingAtMs: number;
  projected: boolean;
  inCollection: boolean;
  source: string;
}

/** Arithmetic mean of rated episodes (0..10 display scale, 1 decimal). Returns null if none rated. */
export function calculateEpisodeAverage(
  ratings: Array<{ ratingStored: number }>
): number | null {
  const valid = ratings.filter((r) => r.ratingStored > 0);
  if (valid.length === 0) return null;
  const sum = valid.reduce((acc, r) => acc + r.ratingStored, 0);
  const avgStored = sum / valid.length;
  return Number((avgStored / 10).toFixed(1));
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "…";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0].slice(2)}`;
}

export function formatWatchDatesLabel(
  tracking: TitleTrackingRecord | null | undefined
): string {
  if (!tracking) return "Auto";
  const start =
    tracking.datesMode === "MANUAL"
      ? tracking.manualStartDate
      : tracking.autoStartDate;
  const finish =
    tracking.datesMode === "MANUAL"
      ? tracking.manualFinishDate
      : tracking.autoFinishDate;

  if (!start && !finish) {
    return tracking.datesMode === "MANUAL" ? "Manual" : "Auto";
  }
  return `${formatShortDate(start)}–${formatShortDate(finish)}`;
}


// ============================================================================
// PHASE 4: AUDIOBOOKS, CHAPTERS, BOOKMARKS, PROGRESS & REMOTE CONNECTORS
// ============================================================================

export type AudiobookSourceKind =
  | "local"
  | "url"
  | "audiobookshelf"
  | "subsonic"
  | "catalog";

export interface AudiobookChapter {
  index: number;
  title: string;
  durationMs: number;
  /** Local IndexedDB file key (`audiobookFiles.id`) when imported from device. */
  localFileId?: string | null;
  /** Direct HTTP/HTTPS stream URL (or server proxy URL). */
  streamUrl?: string | null;
}

export interface AudiobookNarrationMeta {
  narrationId: string;
  narrators: string[];
  sourceKind: AudiobookSourceKind;
  chapters: AudiobookChapter[];
}

export interface AudiobookProgressRecord {
  workId: string;
  narrationId: string;
  chapterIdx: number;
  chapterOffsetMs: number;
  globalMs: number;
  totalMs: number;
  speed: number;
  finished: boolean;
  lastPausedAtMs: number | null;
  updatedAt: number;
  pendingSync: 0 | 1;
}

export interface AudiobookBookmark {
  id: string;
  chapterIdx: number;
  chapterOffsetMs: number;
  globalMs: number;
  note: string;
  createdAt: number;
}

export interface AudiobookBookmarkSetRecord {
  workId: string;
  narrationId: string;
  bookmarks: AudiobookBookmark[];
  updatedAt: number;
  pendingSync: 0 | 1;
}

export interface AudiobookLocalFileRecord {
  id: string; // `${workId}:${index}`
  workId: string;
  fileName: string;
  mimeType: string;
  blob: Blob;
}

export interface AudiobookServerConfig {
  type: "audiobookshelf" | "subsonic";
  baseUrl: string;
  token?: string;
  username?: string;
  password?: string;
}

export function parseBookNarration(work: AudiobookWorkRecord): AudiobookNarrationMeta {
  try {
    const parsed = JSON.parse(work.narrationsJson) as AudiobookNarrationMeta;
    if (parsed && Array.isArray(parsed.chapters)) {
      return parsed;
    }
  } catch {
    // fall through
  }
  return {
    narrationId: work.selectedNarrationId || `nar-${work.workId}`,
    narrators: [],
    sourceKind: "catalog",
    chapters: []
  };
}

export function formatAudioDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}


// ============================================================================
// PHASE 5: MANGA READER & STREAMING VIDEO PLAYER MODELS
// ============================================================================

export type MangaSourceKind = "mangadex" | "remanga";
export type MangaReaderLayout = "webtoon" | "paged-ltr" | "paged-rtl";

/**
 * Exact 3-step layout cycle from Vetro's ReaderLayout.kt:
 * Vertical Webtoon -> Paged LTR -> Paged RTL -> Vertical Webtoon
 */
export function nextMangaReaderLayout(current: MangaReaderLayout): MangaReaderLayout {
  if (current === "webtoon") return "paged-ltr";
  if (current === "paged-ltr") return "paged-rtl";
  return "webtoon";
}

export interface MangaChapterSummary {
  id: string;
  source: MangaSourceKind;
  mangaId: string;
  chapterNumber: string;
  volume: string | null;
  title: string | null;
  language: string;
  pages: number;
  scanlationGroup: string | null;
  publishedAt: string | null;
  paid?: boolean;
}

export interface MangaChaptersResponse {
  source: MangaSourceKind;
  mangaId: string | null;
  mangaTitle: string | null;
  chapters: MangaChapterSummary[];
  error?: string;
}

export interface MangaPagesResponse {
  source: MangaSourceKind;
  chapterId: string;
  pages: string[];
  dataSaverPages?: string[];
  error?: string;
}

export type SkipSegmentKind =
  | "OPENING"
  | "ENDING"
  | "RECAP"
  | "PREVIEW"
  | "POST_CREDITS";

export interface SkipSegment {
  kind: SkipSegmentKind;
  label: string;
  startSec: number;
  endSec: number;
  source: string;
}

export interface VideoSourcePreset {
  id: string;
  label: string;
  url: string;
  subtitleUrl?: string | null;
  isDemo?: boolean;
}


// ============================================================================
// PHASE 6: RECOMMENDATIONS, STATISTICS, AI CONNECT & SECRET FOLDER
// ============================================================================

export type FeedbackVerdict = "APPROVED" | "DISAPPROVED";

export interface RecommendationCandidate {
  key: string;
  title: string;
  altTitle: string | null;
  posterUrl: string | null;
  mediaType: MediaType;
  episodes: number;
  rating: number;
  releaseYear: number | null;
  genres: string[];
  description: string;
  reason: string;
  seedTitle: string | null;
  source: string;
  anilistId: number | null;
  malId: number | null;
  tmdbId: number | null;
  imdbId: string | null;
  baseScore: number;
}

export interface RecommendationFeedbackRecord {
  key: string;
  titleKeys: string[];
  verdict: FeedbackVerdict;
  genres: string[];
  seedTitle: string | null;
  mediaType: MediaType;
  atMillis: number;
}

export interface SecretTitleRecord {
  animeId: string;
  addedAt: number;
}

export interface StatsAiCacheRecord {
  cardId: string;
  snapshotHash: string;
  commentary: string;
  updatedAt: number;
}

export type AiProviderId = "openrouter" | "gemini" | "openai" | "anthropic";

export interface AiConnectConfig {
  provider: AiProviderId;
  apiKey: string;
  model: string;
}

import type { MediaType, SearchResultItem, TitleItem } from "@/types/media";

/**
 * Normalizes titles for strict cross-source matching (mirrors TitleNormalization.kt):
 * lowercases, strips punctuation/diacritics, collapses whitespace.
 */
export function normalizeForSearch(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0400-\u04ff\u3040-\u30ff\u4e00-\u9fff]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function titleKeysOf(fields: Array<string | null | undefined>): Set<string> {
  const set = new Set<string>();
  for (const f of fields) {
    const n = normalizeForSearch(f);
    if (n) set.add(n);
  }
  return set;
}

interface MatchableMedia {
  mediaType: MediaType;
  title: string;
  titleEn?: string | null;
  titleRu?: string | null;
  altTitle?: string | null;
  anilistId?: number | null;
  malId?: number | null;
  shikimoriId?: number | null;
  tmdbId?: number | null;
  imdbId?: string | null;
}

/**
 * Exact port of Vetro's DuplicateTitleRule.kt:
 * - Different mediaType is NEVER a duplicate (Anime & Manga with same title are separate).
 * - For MOVIE/SERIES: if both carry tmdbId, equality of tmdbId decides directly (remakes stay distinct).
 * - Otherwise matches on any shared external ID or strict normalized title equality.
 */
export function isDuplicateMedia(a: MatchableMedia, b: MatchableMedia): boolean {
  if (a.mediaType !== b.mediaType) return false;

  if (a.mediaType === "MOVIE" || a.mediaType === "SERIES") {
    if (a.tmdbId != null && b.tmdbId != null) {
      return a.tmdbId === b.tmdbId;
    }
    if (a.imdbId && b.imdbId) {
      return a.imdbId.toLowerCase() === b.imdbId.toLowerCase();
    }
  }

  if (a.anilistId != null && b.anilistId != null && a.anilistId === b.anilistId) {
    return true;
  }
  if (a.malId != null && b.malId != null && a.malId === b.malId) {
    return true;
  }
  if (a.shikimoriId != null && b.shikimoriId != null && a.shikimoriId === b.shikimoriId) {
    return true;
  }
  if (a.tmdbId != null && b.tmdbId != null && a.tmdbId === b.tmdbId) {
    return true;
  }
  if (a.imdbId && b.imdbId && a.imdbId.toLowerCase() === b.imdbId.toLowerCase()) {
    return true;
  }

  const aKeys = titleKeysOf([a.title, a.titleEn, a.titleRu, a.altTitle]);
  const bKeys = titleKeysOf([b.title, b.titleEn, b.titleRu, b.altTitle]);
  for (const k of aKeys) {
    if (bKeys.has(k)) return true;
  }
  return false;
}

export function findDuplicateInCollection(
  candidate: SearchResultItem,
  collection: TitleItem[]
): TitleItem | null {
  for (const item of collection) {
    if (item.deletedAt !== null) continue;
    if (isDuplicateMedia(candidate, item)) return item;
  }
  return null;
}

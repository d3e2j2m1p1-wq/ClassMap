import { db } from "@/db/localDb";
import type { MangaProgressRecord } from "@/types/media";

export function mangaProgressKey(animeId: string, chapterKey: string): string {
  return `${animeId}:${chapterKey}`;
}

export async function saveMangaChapterProgress(params: {
  animeId: string;
  chapterKey: string;
  pageIndex: number;
  pageCount: number;
  scrollOffsetFraction: number | null;
  markReadIfFinished?: boolean;
}): Promise<MangaProgressRecord> {
  const key = mangaProgressKey(params.animeId, params.chapterKey);
  const existing = await db.mangaProgress.get(key);
  const reachedEnd =
    params.pageCount > 0 && params.pageIndex >= Math.max(0, params.pageCount - 1);

  // Vetro progress_sync rule: `isRead` is sticky once true unless explicitly toggled off
  const isRead = Boolean(
    existing?.isRead || (params.markReadIfFinished !== false && reachedEnd)
  );

  const record: MangaProgressRecord = {
    key,
    animeId: params.animeId,
    chapterKey: params.chapterKey,
    pageIndex: Math.max(0, params.pageIndex),
    pageCount: Math.max(0, params.pageCount),
    isRead,
    scrollOffsetFraction: params.scrollOffsetFraction,
    updatedAt: Date.now(),
    pendingSync: 1
  };

  await db.mangaProgress.put(record);
  return record;
}

export async function setMangaChapterReadExplicit(
  animeId: string,
  chapterKey: string,
  isRead: boolean,
  pageCount = 0
): Promise<void> {
  const key = mangaProgressKey(animeId, chapterKey);
  const existing = await db.mangaProgress.get(key);
  await db.mangaProgress.put({
    key,
    animeId,
    chapterKey,
    pageIndex: isRead
      ? Math.max(0, (existing?.pageCount || pageCount) - 1)
      : existing?.pageIndex ?? 0,
    pageCount: existing?.pageCount || pageCount,
    isRead,
    scrollOffsetFraction: existing?.scrollOffsetFraction ?? null,
    updatedAt: Date.now(),
    pendingSync: 1
  });
}

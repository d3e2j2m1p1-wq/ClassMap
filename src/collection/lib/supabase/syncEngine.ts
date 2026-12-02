import { db } from "@/db/localDb";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  RatingScale,
  mediaTypeFromPersisted,
  watchStatusFromPersisted,
  type AnimeRemoteDto,
  type AnimeTagRemoteDto,
  type TitleItem
} from "@/types/media";

const META_LAST_PULL_KEY = "supabase_last_pull_iso";

export interface SyncRunResult {
  pushedTitles: number;
  pulledTitles: number;
  pushedProgress: number;
  syncedAt: string;
}

function toRemoteDto(item: TitleItem, userId: string): AnimeRemoteDto {
  // Never sync private local server URLs carrying access tokens (v3.6.5 privacy fix)
  const safeImagePath =
    item.imagePath && !/[?&](token|api_key|apikey|password|p)=/i.test(item.imagePath)
      ? item.imagePath
      : null;

  return {
    id: item.id,
    user_id: userId,
    title: item.title,
    image_path: safeImagePath,
    episodes: item.episodes,
    rating: RatingScale.displayToStored(item.rating),
    status: item.watchStatus ?? "",
    is_favorite: item.isFavorite,
    order_index: item.orderIndex,
    date_added: item.dateAdded,
    category_type: item.categoryType || item.mediaType,
    comment: item.comment,
    is_ai_recommendation: item.isAiRecommendation,
    anilist_id: item.anilistId,
    mal_id: item.malId,
    shikimori_id: item.shikimoriId,
    anilist_not_found_at: item.anilistNotFoundAt,
    mal_not_found_at: item.malNotFoundAt,
    shikimori_not_found_at: item.shikimoriNotFoundAt,
    is_private: item.isPrivate,
    encryption_iv: item.encryptionIv,
    created_at: item.createdAt,
    updated_at: new Date(item.updatedAt).toISOString(),
    deleted_at: item.deletedAt,
    media_type: item.mediaType,
    title_en: item.titleEn,
    title_en_checked_at: null,
    title_ru: item.titleRu,
    title_ru_checked_at: null
  };
}

function fromRemoteDto(
  dto: AnimeRemoteDto,
  tags: string[],
  existing?: TitleItem
): TitleItem {
  const remoteUpdatedMs = Date.parse(dto.updated_at) || Date.now();
  return {
    id: dto.id,
    title: dto.title,
    titleEn: dto.title_en ?? existing?.titleEn ?? null,
    titleRu: dto.title_ru ?? existing?.titleRu ?? null,
    episodes: dto.episodes ?? 0,
    rating: RatingScale.storedToDisplay(dto.rating ?? 0),
    imagePath: dto.image_path ?? existing?.imagePath ?? null,
    coverDataUrl: existing?.coverDataUrl ?? null,
    orderIndex: dto.order_index ?? 0,
    dateAdded: dto.date_added ?? dto.created_at ?? Date.now(),
    isFavorite: Boolean(dto.is_favorite),
    tags,
    categoryType: dto.category_type ?? dto.media_type ?? "ANIME",
    comment: dto.comment ?? "",
    isAiRecommendation: Boolean(dto.is_ai_recommendation),
    anilistId: dto.anilist_id ?? null,
    malId: dto.mal_id ?? null,
    shikimoriId: dto.shikimori_id ?? null,
    anilistNotFoundAt: dto.anilist_not_found_at ?? null,
    malNotFoundAt: dto.mal_not_found_at ?? null,
    shikimoriNotFoundAt: dto.shikimori_not_found_at ?? null,
    mediaType: mediaTypeFromPersisted(dto.media_type),
    tmdbId: existing?.tmdbId ?? null,
    kinopoiskId: existing?.kinopoiskId ?? null,
    tmdbNotFoundAt: existing?.tmdbNotFoundAt ?? null,
    kinopoiskNotFoundAt: existing?.kinopoiskNotFoundAt ?? null,
    imdbId: existing?.imdbId ?? null,
    watchStatus: watchStatusFromPersisted(dto.status),
    releaseYear: existing?.releaseYear ?? null,
    isPrivate: Boolean(dto.is_private),
    encryptionIv: dto.encryption_iv ?? null,
    createdAt: dto.created_at ?? remoteUpdatedMs,
    updatedAt: remoteUpdatedMs,
    deletedAt: dto.deleted_at ?? null,
    pendingSync: 0
  };
}

/**
 * Full two-way sync cycle against Vetro's Supabase tables:
 * 1. Push dirty local titles (including deleted_at tombstones) & anime_tags
 * 2. Push dirty episode_progress, episode_ratings, and manga_progress
 * 3. Pull incremental remote changes since cursor (LWW merge by updated_at)
 */
export async function runTwoWaySync(userId: string): Promise<SyncRunResult> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error("Supabase is not configured in .env.local.");
  }

  let pushedTitles = 0;
  let pushedProgress = 0;

  // Titles in the secret folder stay on this device: they, and their progress, are not uploaded
  // (they go up again if they leave the folder; see secretFolderRepository)
  const secret = new Set((await db.secretTitles.toArray()).map((r) => r.animeId));
  const notSecret = <T extends { animeId: string }>(rows: T[]) => rows.filter((r) => !secret.has(r.animeId));

  // --- 1. PUSH PENDING TITLES + TAGS ---
  const dirtyTitles = (await db.titles.where("pendingSync").equals(1).toArray()).filter((t) => !secret.has(t.id));
  if (dirtyTitles.length > 0) {
    const dtos = dirtyTitles.map((t) => toRemoteDto(t, userId));
    const { error: upsertErr } = await supabase
      .from("anime")
      .upsert(dtos, { onConflict: "user_id,id" });

    if (upsertErr) {
      throw new Error(`Push titles failed: ${upsertErr.message}`);
    }

    // Sync anime_tags for non-deleted dirty titles (replace per title)
    const activeDirty = dirtyTitles.filter((t) => t.deletedAt === null);
    for (const item of activeDirty) {
      await supabase
        .from("anime_tags")
        .delete()
        .eq("user_id", userId)
        .eq("anime_id", item.id);

      if (item.tags.length > 0) {
        const nowIso = new Date(item.updatedAt).toISOString();
        const tagRows: AnimeTagRemoteDto[] = item.tags.map((tag) => ({
          anime_id: item.id,
          user_id: userId,
          tag,
          updated_at: nowIso
        }));
        const { error: tagErr } = await supabase
          .from("anime_tags")
          .upsert(tagRows, { onConflict: "user_id,anime_id,tag" });
        if (tagErr) {
          console.warn("Tag sync warning:", tagErr.message);
        }
      }
    }

    await db.titles.bulkPut(
      dirtyTitles.map((t) => ({ ...t, pendingSync: 0 as const }))
    );
    pushedTitles = dirtyTitles.length;
  }

  // --- 2. PUSH PENDING EPISODE PROGRESS / RATINGS / MANGA PROGRESS ---
  const dirtyEp = notSecret(await db.episodeProgress.where("pendingSync").equals(1).toArray());
  if (dirtyEp.length > 0) {
    const { error } = await supabase.from("episode_progress").upsert(
      dirtyEp.map((p) => ({
        user_id: userId,
        anime_id: p.animeId,
        season: p.season,
        episode: p.episode,
        position_ms: p.positionMs,
        duration_ms: p.durationMs,
        updated_at: new Date(p.updatedAt).toISOString()
      })),
      { onConflict: "user_id,anime_id,season,episode" }
    );
    if (!error) {
      await db.episodeProgress.bulkPut(
        dirtyEp.map((p) => ({ ...p, pendingSync: 0 as const }))
      );
      pushedProgress += dirtyEp.length;
    }
  }

  const dirtyRatings = notSecret(await db.episodeRatings.where("pendingSync").equals(1).toArray());
  if (dirtyRatings.length > 0) {
    const { error } = await supabase.from("episode_ratings").upsert(
      dirtyRatings.map((r) => ({
        user_id: userId,
        anime_id: r.animeId,
        season: r.season,
        episode: r.episode,
        rating: r.ratingStored,
        updated_at: new Date(r.updatedAt).toISOString()
      })),
      { onConflict: "user_id,anime_id,season,episode" }
    );
    if (!error) {
      await db.episodeRatings.bulkPut(
        dirtyRatings.map((r) => ({ ...r, pendingSync: 0 as const }))
      );
      pushedProgress += dirtyRatings.length;
    }
  }

  const dirtyManga = notSecret(await db.mangaProgress.where("pendingSync").equals(1).toArray());
  if (dirtyManga.length > 0) {
    const { error } = await supabase.from("manga_progress").upsert(
      dirtyManga.map((m) => ({
        user_id: userId,
        anime_id: m.animeId,
        chapter_key: m.chapterKey,
        page_index: m.pageIndex,
        page_count: m.pageCount,
        is_read: m.isRead,
        scroll_offset_fraction: m.scrollOffsetFraction,
        updated_at: new Date(m.updatedAt).toISOString()
      })),
      { onConflict: "user_id,anime_id,chapter_key" }
    );
    if (!error) {
      await db.mangaProgress.bulkPut(
        dirtyManga.map((m) => ({ ...m, pendingSync: 0 as const }))
      );
      pushedProgress += dirtyManga.length;
    }
  }

  // --- 3. PULL INCREMENTAL REMOTE CHANGES (LWW BY updated_at) ---
  const cursorRow = await db.syncMeta.get(META_LAST_PULL_KEY);
  const lastPullIso = cursorRow?.value ?? null;

  let query = supabase
    .from("anime")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: true });

  if (lastPullIso) {
    query = query.gt("updated_at", lastPullIso);
  }

  const { data: remoteRows, error: pullErr } = await query;
  if (pullErr) {
    throw new Error(`Pull titles failed: ${pullErr.message}`);
  }

  const pulled = (remoteRows ?? []) as AnimeRemoteDto[];
  let maxUpdatedIso = lastPullIso ?? new Date().toISOString();

  if (pulled.length > 0) {
    const ids = pulled.map((r) => r.id);
    const { data: tagRows } = await supabase
      .from("anime_tags")
      .select("anime_id, tag")
      .eq("user_id", userId)
      .in("anime_id", ids);

    const tagsByAnime = new Map<string, string[]>();
    for (const row of (tagRows ?? []) as { anime_id: string; tag: string }[]) {
      const list = tagsByAnime.get(row.anime_id) ?? [];
      list.push(row.tag);
      tagsByAnime.set(row.anime_id, list);
    }

    const toPut: TitleItem[] = [];
    for (const remote of pulled) {
      const existing = await db.titles.get(remote.id);
      const remoteMs = Date.parse(remote.updated_at) || 0;
      // LWW: only apply remote if it is newer than local or local does not exist
      if (!existing || remoteMs >= existing.updatedAt) {
        const mergedTags = tagsByAnime.get(remote.id) ?? existing?.tags ?? [];
        toPut.push(fromRemoteDto(remote, mergedTags, existing));
      }
      if (remote.updated_at > maxUpdatedIso) {
        maxUpdatedIso = remote.updated_at;
      }
    }

    if (toPut.length > 0) {
      await db.titles.bulkPut(toPut);
    }
  }

  const syncedAt = new Date().toISOString();
  await db.syncMeta.put({ key: META_LAST_PULL_KEY, value: maxUpdatedIso });
  await db.syncMeta.put({ key: "supabase_last_synced_at", value: syncedAt });

  return {
    pushedTitles,
    pulledTitles: pulled.length,
    pushedProgress,
    syncedAt
  };
}

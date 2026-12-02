import { db } from "@/db/localDb";
import {
  RatingScale,
  calculateEpisodeAverage,
  type RatingMode,
  type TitleTrackingRecord,
  type WatchDatesMode
} from "@/types/media";

export function defaultTrackingRecord(animeId: string): TitleTrackingRecord {
  return {
    animeId,
    ratingMode: "AUTO",
    datesMode: "AUTO",
    autoStartDate: null,
    autoFinishDate: null,
    manualStartDate: null,
    manualFinishDate: null,
    muted: false,
    updatedAt: Date.now()
  };
}

export async function getOrCreateTracking(
  animeId: string
): Promise<TitleTrackingRecord> {
  const existing = await db.titleTracking.get(animeId);
  return existing ?? defaultTrackingRecord(animeId);
}

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function episodeKey(animeId: string, season: number, episode: number): string {
  return `${animeId}:${season}:${episode}`;
}

/**
 * Marks an episode watched/unwatched, synced via `episodeProgress` (durationMs=1, positionMs=1 when watched).
 * Also mirrors Vetro v3.4.4 auto watch-date rules:
 * - Opening/marking Ep 1 records autoStartDate (without overwriting existing date).
 * - Marking final episode records autoFinishDate & sets status COMPLETED when total is known & finished airing.
 */
export async function setEpisodeWatched(params: {
  animeId: string;
  season: number;
  episode: number;
  watched: boolean;
  totalEpisodes?: number | null;
  isFinishedAiring?: boolean;
}): Promise<void> {
  const {
    animeId,
    season,
    episode,
    watched,
    totalEpisodes = null,
    isFinishedAiring = true
  } = params;
  const key = episodeKey(animeId, season, episode);
  const now = Date.now();

  await db.episodeProgress.put({
    key,
    animeId,
    season,
    episode,
    positionMs: watched ? 1000 : 0,
    durationMs: 1000,
    updatedAt: now,
    pendingSync: 1
  });

  if (!watched) return;

  const [title, tracking] = await Promise.all([
    db.titles.get(animeId),
    getOrCreateTracking(animeId)
  ]);
  if (!title) return;

  let trackingChanged = false;
  const nextTracking = { ...tracking };

  if (season === 1 && episode === 1 && !nextTracking.autoStartDate) {
    nextTracking.autoStartDate = todayIso();
    trackingChanged = true;
  }

  const knownTotal = totalEpisodes && totalEpisodes > 0 ? totalEpisodes : title.episodes;
  const isFinalEpisode =
    isFinishedAiring && knownTotal > 0 && episode >= knownTotal;

  let nextStatus = title.watchStatus;
  if (isFinalEpisode) {
    if (!nextTracking.autoFinishDate) {
      nextTracking.autoFinishDate = todayIso();
      trackingChanged = true;
    }
    if (title.watchStatus !== "COMPLETED") {
      nextStatus = "COMPLETED";
    }
  } else if (
    title.watchStatus === null ||
    title.watchStatus === "NOT_STARTED" ||
    title.watchStatus === "PLANNED"
  ) {
    nextStatus = "WATCHING";
  }

  if (trackingChanged) {
    nextTracking.updatedAt = now;
    await db.titleTracking.put(nextTracking);
  }

  if (nextStatus !== title.watchStatus) {
    await db.titles.update(animeId, {
      watchStatus: nextStatus,
      updatedAt: now,
      pendingSync: 1
    });
  }
}

export async function setSeasonWatched(params: {
  animeId: string;
  season: number;
  episodeNumbers: number[];
  watched: boolean;
  totalEpisodes?: number | null;
  isFinishedAiring?: boolean;
}): Promise<void> {
  const { animeId, season, episodeNumbers, watched } = params;
  const now = Date.now();
  const rows = episodeNumbers.map((ep) => ({
    key: episodeKey(animeId, season, ep),
    animeId,
    season,
    episode: ep,
    positionMs: watched ? 1000 : 0,
    durationMs: 1000,
    updatedAt: now,
    pendingSync: 1 as const
  }));
  await db.episodeProgress.bulkPut(rows);

  if (watched && episodeNumbers.length > 0) {
    const lastEp = Math.max(...episodeNumbers);
    await setEpisodeWatched({
      animeId,
      season,
      episode: lastEp,
      watched: true,
      totalEpisodes: params.totalEpisodes,
      isFinishedAiring: params.isFinishedAiring
    });
  }
}

/**
 * Sets or clears an individual episode score (0..10 display, stored as 0..100 integer).
 * Keeps row with ratingStored=0 when cleared so LWW cloud sync propagates removal.
 * If Manual rating mode was active and the final episode rating is cleared, reverts to Auto.
 */
export async function setEpisodeRating(
  animeId: string,
  season: number,
  episode: number,
  ratingDisplay: number
): Promise<{ revertedToAuto: boolean; newAverage: number | null }> {
  const key = episodeKey(animeId, season, episode);
  const now = Date.now();
  const stored = RatingScale.displayToStored(ratingDisplay);

  await db.episodeRatings.put({
    key,
    animeId,
    season,
    episode,
    ratingStored: stored,
    updatedAt: now,
    pendingSync: 1
  });

  const allRatings = await db.episodeRatings
    .where("animeId")
    .equals(animeId)
    .toArray();
  const avg = calculateEpisodeAverage(allRatings);
  const tracking = await getOrCreateTracking(animeId);

  if (tracking.ratingMode === "MANUAL" && avg === null) {
    await db.titleTracking.put({
      ...tracking,
      ratingMode: "AUTO",
      updatedAt: now
    });
    return { revertedToAuto: true, newAverage: null };
  }

  return { revertedToAuto: false, newAverage: avg };
}

export async function setTitleRatingMode(
  animeId: string,
  mode: RatingMode
): Promise<{ ok: boolean; error?: string }> {
  if (mode === "MANUAL") {
    const ratings = await db.episodeRatings
      .where("animeId")
      .equals(animeId)
      .toArray();
    const hasAny = ratings.some((r) => r.ratingStored > 0);
    if (!hasAny) {
      return {
        ok: false,
        error: "Rate at least one episode first to enable episode-average rating."
      };
    }
  }
  const tracking = await getOrCreateTracking(animeId);
  await db.titleTracking.put({
    ...tracking,
    ratingMode: mode,
    updatedAt: Date.now()
  });
  return { ok: true };
}

export async function setTitleWatchDates(
  animeId: string,
  patch: {
    datesMode?: WatchDatesMode;
    manualStartDate?: string | null;
    manualFinishDate?: string | null;
  }
): Promise<{ ok: boolean; error?: string }> {
  const tracking = await getOrCreateTracking(animeId);
  const next: TitleTrackingRecord = {
    ...tracking,
    ...patch,
    updatedAt: Date.now()
  };

  if (
    next.datesMode === "MANUAL" &&
    next.manualStartDate &&
    next.manualFinishDate &&
    next.manualFinishDate < next.manualStartDate
  ) {
    return {
      ok: false,
      error: "Finish date cannot be earlier than start date."
    };
  }

  await db.titleTracking.put(next);

  // Vetro v3.4.4 rule: saving a manual finish date also marks the title as Completed
  if (next.datesMode === "MANUAL" && next.manualFinishDate) {
    await db.titles.update(animeId, {
      watchStatus: "COMPLETED",
      updatedAt: Date.now(),
      pendingSync: 1
    });
  }

  return { ok: true };
}

export async function toggleTitleMuted(animeId: string): Promise<boolean> {
  const tracking = await getOrCreateTracking(animeId);
  const nextMuted = !tracking.muted;
  await db.titleTracking.put({
    ...tracking,
    muted: nextMuted,
    updatedAt: Date.now()
  });
  return nextMuted;
}

import {
  effectiveWatchStatus,
  type AudiobookProgressRecord,
  type AudiobookWorkRecord,
  type EpisodeProgressRecord,
  type MangaProgressRecord,
  type MediaType,
  type TitleItem
} from "@/types/media";

export type ActivityFilter = "ALL" | "WATCH" | "READ" | "LISTEN";

export interface HeatmapCell {
  dateIso: string;
  units: number;
  level: 0 | 1 | 2 | 3 | 4;
  future: boolean;
}

export interface GenreQualityRow {
  genre: string;
  count: number;
  avgRating: number;
  completionRate: number;
}

export interface CollectionStatsSummary {
  totalTitles: number;
  totalAudiobooks: number;
  completedTitles: number;
  watchingTitles: number;
  avgRating: number;
  ratedCount: number;
  watchedEpisodes: number;
  readChapters: number;
  listenedHours: number;
  mediaBreakdown: Array<{ type: MediaType | "AUDIOBOOK"; label: string; count: number }>;
  ratingBuckets: Array<{ score: number; count: number }>;
  topGenres: GenreQualityRow[];
  heatmapWeeks: HeatmapCell[][];
  activeDays: number;
  totalActivityUnits: number;
  peakWeekday: string | null;
}

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function computeCollectionStats(params: {
  titles: TitleItem[];
  episodeProgress: EpisodeProgressRecord[];
  mangaProgress: MangaProgressRecord[];
  audiobooks: AudiobookWorkRecord[];
  audiobookProgress: AudiobookProgressRecord[];
  activityFilter: ActivityFilter;
}): CollectionStatsSummary {
  const {
    titles,
    episodeProgress,
    mangaProgress,
    audiobooks,
    audiobookProgress,
    activityFilter
  } = params;

  const visibleTitleIds = new Set(titles.map((t) => t.id));
  const filteredEp = episodeProgress.filter(
    (e) => visibleTitleIds.has(e.animeId) && e.positionMs > 0
  );
  const filteredManga = mangaProgress.filter(
    (m) => visibleTitleIds.has(m.animeId) && (m.isRead || m.pageIndex > 0)
  );

  let completedTitles = 0;
  let watchingTitles = 0;
  let ratingSum = 0;
  let ratedCount = 0;

  const typeCounts: Record<MediaType, number> = {
    ANIME: 0,
    MOVIE: 0,
    SERIES: 0,
    MANGA: 0
  };

  const bucketCounts = new Array<number>(10).fill(0);
  const genreAgg = new Map<
    string,
    { count: number; ratingSum: number; rated: number; completed: number }
  >();

  for (const item of titles) {
    typeCounts[item.mediaType] = (typeCounts[item.mediaType] ?? 0) + 1;
    const status = effectiveWatchStatus(item);
    if (status === "COMPLETED") completedTitles += 1;
    if (status === "WATCHING" || status === "REWATCHING") watchingTitles += 1;

    if (item.rating > 0) {
      ratingSum += item.rating;
      ratedCount += 1;
      const bucketIdx = Math.min(9, Math.max(0, Math.round(item.rating) - 1));
      bucketCounts[bucketIdx] += 1;
    }

    for (const g of item.tags) {
      const cur = genreAgg.get(g) ?? { count: 0, ratingSum: 0, rated: 0, completed: 0 };
      cur.count += 1;
      if (item.rating > 0) {
        cur.ratingSum += item.rating;
        cur.rated += 1;
      }
      if (status === "COMPLETED") cur.completed += 1;
      genreAgg.set(g, cur);
    }
  }

  const topGenres: GenreQualityRow[] = Array.from(genreAgg.entries())
    .map(([genre, v]) => ({
      genre,
      count: v.count,
      avgRating: v.rated > 0 ? Number((v.ratingSum / v.rated).toFixed(1)) : 0,
      completionRate: Math.round((v.completed / v.count) * 100)
    }))
    .sort((a, b) => b.count - a.count || b.avgRating - a.avgRating)
    .slice(0, 6);

  const listenedMs = audiobookProgress.reduce((acc, p) => acc + (p.globalMs || 0), 0);
  const listenedHours = Number((listenedMs / 3_600_000).toFixed(1));

  // Build 16-week activity heatmap (112 days ending this Saturday)
  const unitsByDay = new Map<string, number>();
  const weekdayTotals = new Array<number>(7).fill(0);

  const addUnit = (ms: number, units = 1) => {
    if (!Number.isFinite(ms) || ms <= 0) return;
    const d = new Date(ms);
    const iso = toIsoDate(d);
    unitsByDay.set(iso, (unitsByDay.get(iso) ?? 0) + units);
    weekdayTotals[d.getDay()] += units;
  };

  if (activityFilter === "ALL" || activityFilter === "WATCH") {
    for (const ep of filteredEp) addUnit(ep.updatedAt, 1);
  }
  if (activityFilter === "ALL" || activityFilter === "READ") {
    for (const ch of filteredManga) addUnit(ch.updatedAt, 1);
  }
  if (activityFilter === "ALL" || activityFilter === "LISTEN") {
    for (const ab of audiobookProgress) {
      if (ab.globalMs > 0) addUnit(ab.updatedAt, Math.max(1, Math.round(ab.globalMs / 1_500_000)));
    }
  }
  if (activityFilter === "ALL") {
    for (const t of titles) addUnit(t.dateAdded, 1);
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const endOfWeek = new Date(today);
  endOfWeek.setDate(today.getDate() + (6 - today.getDay()));
  const startDay = new Date(endOfWeek);
  startDay.setDate(endOfWeek.getDate() - (16 * 7 - 1));

  let activeDays = 0;
  let totalActivityUnits = 0;
  let maxUnits = 1;

  for (let i = 0; i < 16 * 7; i++) {
    const d = new Date(startDay);
    d.setDate(startDay.getDate() + i);
    if (d > today) continue;
    const u = unitsByDay.get(toIsoDate(d)) ?? 0;
    if (u > 0) {
      activeDays += 1;
      totalActivityUnits += u;
      if (u > maxUnits) maxUnits = u;
    }
  }

  const heatmapWeeks: HeatmapCell[][] = [];
  for (let w = 0; w < 16; w++) {
    const col: HeatmapCell[] = [];
    for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
      const d = new Date(startDay);
      d.setDate(startDay.getDate() + w * 7 + dayIdx);
      const iso = toIsoDate(d);
      const future = d > today;
      const units = future ? 0 : unitsByDay.get(iso) ?? 0;
      const ratio = units / maxUnits;
      const level: 0 | 1 | 2 | 3 | 4 =
        units === 0 ? 0 : ratio <= 0.25 ? 1 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 3 : 4;
      col.push({ dateIso: iso, units, level, future });
    }
    heatmapWeeks.push(col);
  }

  let peakWeekday: string | null = null;
  const peakVal = Math.max(...weekdayTotals);
  if (peakVal > 0) {
    peakWeekday = WEEKDAY_NAMES[weekdayTotals.indexOf(peakVal)];
  }

  return {
    totalTitles: titles.length,
    totalAudiobooks: audiobooks.length,
    completedTitles,
    watchingTitles,
    avgRating: ratedCount > 0 ? Number((ratingSum / ratedCount).toFixed(1)) : 0,
    ratedCount,
    watchedEpisodes: filteredEp.length,
    readChapters: filteredManga.length,
    listenedHours,
    mediaBreakdown: [
      { type: "ANIME", label: "Anime", count: typeCounts.ANIME },
      { type: "MOVIE", label: "Movies", count: typeCounts.MOVIE },
      { type: "SERIES", label: "Series", count: typeCounts.SERIES },
      { type: "MANGA", label: "Manga", count: typeCounts.MANGA },
      { type: "AUDIOBOOK", label: "Audiobooks", count: audiobooks.length }
    ],
    ratingBuckets: bucketCounts.map((count, idx) => ({ score: idx + 1, count })),
    topGenres,
    heatmapWeeks,
    activeDays,
    totalActivityUnits,
    peakWeekday
  };
}

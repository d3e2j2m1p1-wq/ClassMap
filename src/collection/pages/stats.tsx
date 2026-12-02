
import { pageOn } from "@/features";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "framer-motion";
import { Sparkles, BarChart3, Flame, Trophy } from "lucide-react";
import { db } from "@/db/localDb";
import {
  computeCollectionStats,
  type ActivityFilter
} from "@/lib/stats/collectionInsights";
import { FlipStatTile } from "@/components/stats/FlipStatTile";
import { GlassSurface } from "@/components/ui/GlassSurface";

const HEAT_COLORS = [
  "bg-black/8 dark:bg-white/10",
  "bg-vetro-orange/25",
  "bg-vetro-orange/50",
  "bg-vetro-orange/75",
  "bg-vetro-orange"
];

export default function StatsPage() {
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("ALL");

  const allTitles =
    useLiveQuery(
      async () => db.titles.filter((t) => t.deletedAt === null).toArray(),
      [],
      []
    ) ?? [];
  const secretRows = useLiveQuery(() => db.secretTitles.toArray(), [], []) ?? [];
  const episodeProgress =
    useLiveQuery(() => db.episodeProgress.toArray(), [], []) ?? [];
  const mangaProgress =
    useLiveQuery(() => db.mangaProgress.toArray(), [], []) ?? [];
  const audiobooks = useLiveQuery(() => db.audiobooks.toArray(), [], []) ?? [];
  const audiobookProgress =
    useLiveQuery(() => db.audiobookProgress.toArray(), [], []) ?? [];

  // Vetro v3.4.5 privacy rule: secret folder titles are excluded from all statistics
  const visibleTitles = useMemo(() => {
    const secretIds = new Set(secretRows.map((s) => s.animeId));
    return allTitles.filter((t) => !secretIds.has(t.id));
  }, [allTitles, secretRows]);

  const stats = useMemo(
    () =>
      computeCollectionStats({
        titles: visibleTitles,
        episodeProgress,
        mangaProgress,
        audiobooks,
        audiobookProgress,
        activityFilter
      }),
    [
      visibleTitles,
      episodeProgress,
      mangaProgress,
      audiobooks,
      audiobookProgress,
      activityFilter
    ]
  );

  const completionPct =
    stats.totalTitles > 0
      ? Math.round((stats.completedTitles / stats.totalTitles) * 100)
      : 0;
  const maxBucket = Math.max(1, ...stats.ratingBuckets.map((b) => b.count));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Statistics
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)]">
            {pageOn("/ai") ? "Tap any tile to flip it for metric explanations and AI commentary." : "Tap any tile to flip it for what the numbers mean."}
          </p>
        </div>

        {pageOn("/ai") && (
          <Link
            href="/settings"
            className="glass-thin inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-vetro-orange"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Connect
          </Link>
        )}
      </header>

      {/* Top Flip Tiles Grid (Vetro v3.4.8 tile grid replacing old deck) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Tile 1: Completion Ring & Totals */}
        <FlipStatTile
          cardId="overview"
          title="Library Overview"
          description="Tracks how much of your visible library is completed alongside total episodes watched, chapters read, and audiobook hours listened."
          snapshotSummary={`titles=${stats.totalTitles},completed=${stats.completedTitles},ep=${stats.watchedEpisodes},ch=${stats.readChapters},hrs=${stats.listenedHours}`}
          localFallbackInsight={
            stats.totalTitles === 0
              ? "Add a few titles to unlock personalized completion insights."
              : `You've finished ${completionPct}% of your ${stats.totalTitles} tracked titles (${stats.watchedEpisodes} episodes & ${stats.readChapters} chapters logged).`
          }
        >
          <div className="flex items-center gap-5">
            <div className="relative h-24 w-24 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  className="text-black/10 dark:text-white/10"
                />
                <motion.circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  style={{ stroke: "rgb(var(--cm-accent))" }}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 40}
                  initial={{ strokeDashoffset: 2 * Math.PI * 40 }}
                  animate={{
                    strokeDashoffset: 2 * Math.PI * 40 * (1 - completionPct / 100)
                  }}
                  transition={{ duration: 0.9, ease: "easeOut" }}
                />
              </svg>
              <div className="absolute text-center">
                <div className="text-lg font-black leading-none">{completionPct}%</div>
                <div className="text-[9px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Done
                </div>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="text-2xl font-black leading-none">
                {stats.totalTitles + stats.totalAudiobooks}
                <span className="ml-1 text-xs font-medium text-[var(--text-secondary)]">
                  items
                </span>
              </div>
              <div className="text-[var(--text-secondary)]">
                {stats.watchedEpisodes} ep watched · {stats.readChapters} ch read
              </div>
              <div className="text-[var(--text-secondary)]">
                {stats.listenedHours}h audiobooks · {stats.watchingTitles} active
              </div>
            </div>
          </div>
        </FlipStatTile>

        {/* Tile 2: Rating Distribution Bars */}
        <FlipStatTile
          cardId="ratings"
          title="Rating Distribution"
          description="Histogram of your 1–10 scores across visible titles, showing whether you're a tough critic or generous rater."
          snapshotSummary={`avg=${stats.avgRating},rated=${stats.ratedCount},buckets=${stats.ratingBuckets.map((b) => b.count).join(",")}`}
          localFallbackInsight={
            stats.ratedCount === 0
              ? "Rate a few titles to see your critic profile take shape."
              : stats.avgRating >= 8.2
              ? `With a ${stats.avgRating} average across ${stats.ratedCount} titles, you curate high-signal favorites rather than hate-watching.`
              : `Your ${stats.avgRating} mean across ${stats.ratedCount} titles reflects a balanced, discriminating scale.`
          }
        >
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-black text-vetro-orange">
                {stats.avgRating > 0 ? `★ ${stats.avgRating}` : "—"}
              </span>
              <span className="text-xs text-[var(--text-secondary)]">
                {stats.ratedCount} rated
              </span>
            </div>

            <div className="grid grid-cols-10 items-end gap-1.5 h-24 pt-2">
              {stats.ratingBuckets.map((b) => {
                const hPct = Math.max(8, Math.round((b.count / maxBucket) * 100));
                return (
                  <div key={b.score} className="flex flex-col items-center gap-1 h-full justify-end">
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${b.count > 0 ? hPct : 6}%` }}
                      transition={{ duration: 0.6, delay: b.score * 0.03 }}
                      className={`w-full rounded-t-md ${
                        b.count > 0
                          ? b.score <= 3
                            ? "bg-vetro-deepRed"
                            : b.score <= 6
                            ? "bg-vetro-sand"
                            : "bg-vetro-orange"
                          : "bg-black/10 dark:bg-white/10"
                      }`}
                      title={`Score ${b.score}: ${b.count}`}
                    />
                    <span className="text-[9px] font-mono text-[var(--text-secondary)]">
                      {b.score}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </FlipStatTile>

        {/* Tile 3: Media Mix */}
        <FlipStatTile
          cardId="mix"
          title="Format Breakdown"
          description="Distribution across Anime, Movies, Series, Manga, and Audiobooks in your non-secret collection."
          snapshotSummary={stats.mediaBreakdown.map((m) => `${m.label}:${m.count}`).join(",")}
          localFallbackInsight={
            (() => {
              const top = [...stats.mediaBreakdown].sort((a, b) => b.count - a.count)[0];
              return top && top.count > 0
                ? `${top.label} leads your library with ${top.count} entries.`
                : "Start adding anime, movies, manga, or books to build your mix.";
            })()
          }
        >
          <div className="space-y-2">
            {stats.mediaBreakdown.map((row) => {
              const total = Math.max(1, stats.totalTitles + stats.totalAudiobooks);
              const pct = Math.round((row.count / total) * 100);
              return (
                <div key={row.type} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{row.label}</span>
                    <span className="font-mono text-[var(--text-secondary)]">
                      {row.count}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.7 }}
                      className="h-full rounded-full bg-vetro-orange"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </FlipStatTile>
      </div>

      {/* 16-Week Activity Heatmap */}
      <GlassSurface variant="tier2" radius="lg" className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-vetro-orange" />
            <h2 className="text-sm font-bold">16-Week Activity Heatmap</h2>
          </div>

          <div className="flex rounded-full bg-black/5 dark:bg-white/10 p-0.5 text-[11px] font-semibold">
            {(["ALL", "WATCH", "READ", "LISTEN"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setActivityFilter(f)}
                className={`rounded-full px-2.5 py-1 ${
                  activityFilter === f
                    ? "bg-vetro-orange text-white"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {f === "ALL" ? "All" : f[0] + f.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto pb-1 no-scrollbar">
          <div className="inline-flex gap-1.5">
            {stats.heatmapWeeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1.5">
                {week.map((cell) => (
                  <div
                    key={cell.dateIso}
                    title={
                      cell.future
                        ? ""
                        : `${cell.dateIso}: ${cell.units} ${cell.units === 1 ? "unit" : "units"}`
                    }
                    className={`h-3.5 w-3.5 rounded-[4px] ${
                      cell.future ? "opacity-0" : HEAT_COLORS[cell.level]
                    }`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <span>
            <strong className="text-[var(--text-primary)]">{stats.activeDays}</strong> active days ·{" "}
            <strong className="text-[var(--text-primary)]">{stats.totalActivityUnits}</strong> logged units
          </span>
          {stats.peakWeekday && (
            <span>
              Peak day: <strong className="text-vetro-orange">{stats.peakWeekday}</strong>
            </span>
          )}
        </div>
      </GlassSurface>

      {/* Top Genres Quality Table */}
      {stats.topGenres.length > 0 && (
        <GlassSurface variant="tier2" radius="lg" className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-vetro-orange" />
            <h2 className="text-sm font-bold">Top Genres &amp; Completion</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {stats.topGenres.map((g) => (
              <div
                key={g.genre}
                className="rounded-ios-md bg-black/5 dark:bg-white/5 p-3.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{g.genre}</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {g.count} titles · {g.completionRate}% finished
                  </div>
                </div>
                {g.avgRating > 0 && (
                  <span className="shrink-0 rounded-full bg-vetro-orange/15 px-2.5 py-1 text-xs font-bold text-vetro-orange">
                    ★ {g.avgRating}
                  </span>
                )}
              </div>
            ))}
          </div>
        </GlassSurface>
      )}
    </div>
  );
}

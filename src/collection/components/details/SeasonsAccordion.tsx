
import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Star, CheckCheck, RotateCcw, Play } from "lucide-react";
import {
  RatingScale,
  type EpisodeProgressRecord,
  type EpisodeRatingRecord,
  type MediaType,
  type SeasonInfo
} from "@/types/media";
import { MotionTokens } from "@/theme/motion";

const WINDOW_SIZE = 50;

interface SeasonsAccordionProps {
  mediaType: MediaType;
  seasons: SeasonInfo[];
  progressMap: Map<string, EpisodeProgressRecord>;
  ratingMap: Map<string, EpisodeRatingRecord>;
  animeId: string;
  onToggleEpisode: (season: number, episode: number, watched: boolean) => void;
  onToggleSeason: (season: number, episodeNumbers: number[], watched: boolean) => void;
  onRateEpisode: (season: number, episode: number, rating: number) => void;
  onPlayEpisode?: (season: number, episode: number, title?: string) => void;
}

export function SeasonsAccordion({
  mediaType,
  seasons,
  progressMap,
  ratingMap,
  animeId,
  onToggleEpisode,
  onToggleSeason,
  onRateEpisode,
  onPlayEpisode
}: SeasonsAccordionProps) {
  const [expandedSeasons, setExpandedSeasons] = useState<Record<number, boolean>>({
    1: true
  });
  // Window index per season so 500+ chapter volumes render only 50 DOM rows at a time (Vetro v3.4.4 perf)
  const [seasonWindow, setSeasonWindow] = useState<Record<number, number>>({});
  const [ratingTarget, setRatingTarget] = useState<{
    season: number;
    episode: number;
  } | null>(null);

  const unitLabel = mediaType === "MANGA" ? "Ch." : "Ep.";

  if (seasons.length === 0) {
    return (
      <div className="rounded-ios-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 text-sm text-[var(--text-secondary)]">
        No episode list available yet. Set an episode/chapter count in Edit Title to
        track progress unit by unit.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {seasons.map((season) => {
        const isOpen = Boolean(expandedSeasons[season.seasonNumber]);
        const watchedInSeason = season.episodes.filter((ep) => {
          const p = progressMap.get(`${animeId}:${season.seasonNumber}:${ep.episode}`);
          return Boolean(p && p.positionMs > 0);
        }).length;
        const allWatched =
          season.episodes.length > 0 && watchedInSeason === season.episodes.length;

        const totalWindows = Math.ceil(season.episodes.length / WINDOW_SIZE);
        const activeWin = Math.min(
          seasonWindow[season.seasonNumber] ?? 0,
          Math.max(0, totalWindows - 1)
        );
        const visibleEpisodes =
          totalWindows > 1
            ? season.episodes.slice(
                activeWin * WINDOW_SIZE,
                (activeWin + 1) * WINDOW_SIZE
              )
            : season.episodes;

        return (
          <div
            key={season.seasonNumber}
            className="overflow-hidden rounded-ios-md bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            {/* Season Header */}
            <div className="flex items-center justify-between gap-2 px-4 py-3.5">
              <button
                type="button"
                onClick={() =>
                  setExpandedSeasons((prev) => ({
                    ...prev,
                    [season.seasonNumber]: !prev[season.seasonNumber]
                  }))
                }
                className="flex flex-1 items-center gap-3 text-left min-w-0"
              >
                <motion.span
                  animate={{ rotate: isOpen ? 180 : 0 }}
                  transition={MotionTokens.seasonExpansion}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/5 dark:bg-white/10 text-[var(--text-secondary)]"
                >
                  <ChevronDown className="h-4 w-4" />
                </motion.span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold truncate">{season.name}</span>
                    {season.year && (
                      <span className="text-xs text-[var(--text-secondary)]">
                        {season.year}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {watchedInSeason} / {season.episodes.length} watched
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  onToggleSeason(
                    season.seasonNumber,
                    season.episodes.map((e) => e.episode),
                    !allWatched
                  )
                }
                title={allWatched ? "Unmark season" : "Mark all watched"}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                  allWatched
                    ? "bg-vetro-green/15 text-vetro-green"
                    : "bg-black/5 dark:bg-white/10 text-[var(--text-secondary)] hover:text-vetro-orange"
                }`}
              >
                {allWatched ? (
                  <>
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </>
                ) : (
                  <>
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark All
                  </>
                )}
              </button>
            </div>

            {/* Spring-Animated Rows with Windowed Chunk Selector for 50+ items */}
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={MotionTokens.seasonExpansion}
                  className="overflow-hidden border-t border-[var(--divider-inset)]"
                >
                  {totalWindows > 1 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto px-4 py-2 bg-black/[0.03] dark:bg-white/[0.03] border-b border-[var(--divider-inset)] no-scrollbar">
                      {Array.from({ length: totalWindows }, (_, wIdx) => {
                        const startEp = season.episodes[wIdx * WINDOW_SIZE]?.episode ?? wIdx * WINDOW_SIZE + 1;
                        const endEp =
                          season.episodes[
                            Math.min(season.episodes.length - 1, (wIdx + 1) * WINDOW_SIZE - 1)
                          ]?.episode ?? (wIdx + 1) * WINDOW_SIZE;
                        return (
                          <button
                            key={wIdx}
                            type="button"
                            onClick={() =>
                              setSeasonWindow((prev) => ({
                                ...prev,
                                [season.seasonNumber]: wIdx
                              }))
                            }
                            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                              activeWin === wIdx
                                ? "bg-vetro-orange text-white"
                                : "bg-black/5 dark:bg-white/10 text-[var(--text-secondary)]"
                            }`}
                          >
                            {startEp}–{endEp}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="divide-y divide-[var(--divider-inset)] max-h-[540px] overflow-y-auto">
                    {visibleEpisodes.map((ep) => {
                      const key = `${animeId}:${season.seasonNumber}:${ep.episode}`;
                      const watched = Boolean(
                        progressMap.get(key) && progressMap.get(key)!.positionMs > 0
                      );
                      const ratingRec = ratingMap.get(key);
                      const epScore = ratingRec
                        ? RatingScale.storedToDisplay(ratingRec.ratingStored)
                        : 0;
                      const isRatingOpen =
                        ratingTarget?.season === season.seasonNumber &&
                        ratingTarget?.episode === ep.episode;

                      return (
                        <div key={key} className="px-4 py-2.5 space-y-2">
                          <div className="flex items-center gap-3">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.88 }}
                              transition={MotionTokens.press}
                              aria-label={`Mark ${unitLabel} ${ep.episode} as ${
                                watched ? "unwatched" : "watched"
                              }`}
                              onClick={() =>
                                onToggleEpisode(
                                  season.seasonNumber,
                                  ep.episode,
                                  !watched
                                )
                              }
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                watched
                                  ? "border-vetro-green bg-vetro-green text-white"
                                  : "border-[var(--border-subtle)] bg-black/5 dark:bg-white/5 text-transparent hover:border-vetro-orange"
                              }`}
                            >
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                            </motion.button>

                            <div className="min-w-0 flex-1">
                              <div
                                className={`text-sm font-medium leading-snug truncate ${
                                  watched ? "text-[var(--text-secondary)]" : ""
                                }`}
                              >
                                <span className="font-semibold text-vetro-orange mr-1.5">
                                  {unitLabel} {ep.episode}
                                </span>
                                {ep.title !== `Episode ${ep.episode}` &&
                                ep.title !== `Chapter ${ep.episode}`
                                  ? ep.title
                                  : ""}
                              </div>
                              {(ep.airDate || ep.runtimeMin) && (
                                <div className="text-[11px] text-[var(--text-secondary)]">
                                  {[
                                    ep.airDate,
                                    ep.runtimeMin ? `${ep.runtimeMin} min` : null
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </div>
                              )}
                            </div>

                            {onPlayEpisode && mediaType !== "MANGA" && (
                              <button
                                type="button"
                                onClick={() =>
                                  onPlayEpisode(season.seasonNumber, ep.episode, ep.title)
                                }
                                aria-label={`Play ${unitLabel} ${ep.episode}`}
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-vetro-orange/15 text-vetro-orange hover:bg-vetro-orange hover:text-white transition-colors"
                              >
                                <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setRatingTarget(
                                  isRatingOpen
                                    ? null
                                    : { season: season.seasonNumber, episode: ep.episode }
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                                epScore > 0
                                  ? "bg-vetro-orange/15 text-vetro-orange"
                                  : "bg-black/5 dark:bg-white/10 text-[var(--text-secondary)] hover:text-vetro-orange"
                              }`}
                            >
                              <Star
                                className={`h-3 w-3 ${
                                  epScore > 0 ? "fill-current" : ""
                                }`}
                              />
                              <span>{epScore > 0 ? RatingScale.format(epScore) : "Rate"}</span>
                            </button>
                          </div>

                          {/* Inline Quick 1-10 Episode Rating Picker */}
                          <AnimatePresence>
                            {isRatingOpen && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={MotionTokens.menuPop}
                                className="overflow-hidden pl-10"
                              >
                                <div className="flex flex-wrap items-center gap-1.5 pt-1 pb-1">
                                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => (
                                    <button
                                      key={score}
                                      type="button"
                                      onClick={() => {
                                        onRateEpisode(
                                          season.seasonNumber,
                                          ep.episode,
                                          score
                                        );
                                        setRatingTarget(null);
                                      }}
                                      className={`h-7 w-7 rounded-full text-xs font-bold transition-colors ${
                                        Math.round(epScore) === score
                                          ? "bg-vetro-orange text-white"
                                          : "bg-black/5 dark:bg-white/10 hover:bg-vetro-orange/20"
                                      }`}
                                    >
                                      {score}
                                    </button>
                                  ))}
                                  {epScore > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onRateEpisode(
                                          season.seasonNumber,
                                          ep.episode,
                                          0
                                        );
                                        setRatingTarget(null);
                                      }}
                                      className="rounded-full bg-vetro-deepRed/15 px-2.5 py-1 text-[11px] font-semibold text-red-400"
                                    >
                                      Clear
                                    </button>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

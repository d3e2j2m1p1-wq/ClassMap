
import { Cover } from "@/components/collection/ClassMapCards";
import React, { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Calendar as CalendarIcon,
  ChevronDown,
  Clock,
  Heart,
  Lock,
  MessageCirclePlus,
  Pencil,
  Play,
  Share2,
  Sparkles,
  Star,
  Trash2
} from "lucide-react";
import { db } from "@/db/localDb";
import { toggleTitleSecret } from "@/db/secretFolderRepository";
import {
  setCardComment,
  softDeleteTitle,
  toggleFavorite,
  updateTitle
} from "@/db/titleRepository";
import {
  defaultTrackingRecord,
  setEpisodeRating,
  setEpisodeWatched,
  setSeasonWatched,
  setTitleRatingMode,
  setTitleWatchDates,
  toggleTitleMuted
} from "@/db/trackingRepository";
import {
  MEDIA_TYPE_LABELS,
  RatingScale,
  WATCH_STATUSES,
  WATCH_STATUS_META,
  calculateEpisodeAverage,
  effectiveWatchStatus,
  formatWatchDatesLabel,
  type SeasonInfo,
  type TitleMetaResponse,
  type WatchStatus
} from "@/types/media";
import { MotionTokens } from "@/theme/motion";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { GlassSurface } from "@/components/ui/GlassSurface";
import { SpringBottomSheet, SpringPopupDialog } from "@/components/ui/SpringModal";
import { QuickTitleSheet } from "@/components/collection/QuickTitleSheet";
import { SeasonsAccordion } from "@/components/details/SeasonsAccordion";
import { NextReleaseCard } from "@/components/details/NextReleaseCard";
import { CardCommentSheet } from "@/components/details/CardCommentSheet";
import { ShareCardModal } from "@/components/share/ShareCardModal";
import { MangaFilesPanel } from "@/manga/MangaFilesPanel";
import { VideoPlayerModal } from "@/components/video/VideoPlayerModal";
import { VideoFilesPanel } from "@/components/video/VideoFilesPanel";
import { listVideos, videoURL } from "@/video/files";
import { TwinOrbit } from "@/components/ui/twin-orbit";

export default function TitleDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { notify } = useMiniNotification();
  const titleId = params.id;

  // Live IndexedDB queries
  const item = useLiveQuery(() => db.titles.get(titleId), [titleId], undefined);
  const trackingRow = useLiveQuery(
    () => db.titleTracking.get(titleId),
    [titleId],
    undefined
  );
  const episodeProgressRows =
    useLiveQuery(
      () => db.episodeProgress.where("animeId").equals(titleId).toArray(),
      [titleId],
      []
    ) ?? [];
  const episodeRatingRows =
    useLiveQuery(
      () => db.episodeRatings.where("animeId").equals(titleId).toArray(),
      [titleId],
      []
    ) ?? [];
  const cardCommentRow = useLiveQuery(
    () => db.cardComments.get(titleId),
    [titleId],
    undefined
  );
  const secretRow = useLiveQuery(
    () => db.secretTitles.get(titleId),
    [titleId],
    undefined
  );
  const isSecret = Boolean(secretRow);

  // Remote enrichment (seasons, full description, next episode countdown)
  const [meta, setMeta] = useState<TitleMetaResponse | null>(null);
  const [metaLoading, setMetaLoading] = useState(false);

  // Sheets & UI states
  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const [ratingSheetOpen, setRatingSheetOpen] = useState(false);
  const [datesSheetOpen, setDatesSheetOpen] = useState(false);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [commentSheetOpen, setCommentSheetOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [playerTarget, setPlayerTarget] = useState<{ season: number; episode: number; title?: string; url?: string | null } | null>(null);
  // an episode of your own (from the file names) plays straight away; else the player asks for a source
  const play = async (t: { season: number; episode: number; title?: string }) => {
    let url: string | null = null;
    try {
      const mine = await listVideos(titleId);
      const hit = item?.mediaType === "MOVIE" && mine.length === 1 ? mine[0]
        : mine.find((v) => v.episode === t.episode && (v.season == null || v.season === t.season));
      if (hit) url = await videoURL(hit.id);
    } catch { /* no saved videos */ }
    setPlayerTarget({ ...t, url });
  };
  const [descExpanded, setDescExpanded] = useState(false);
  const [commentDeleting, setCommentDeleting] = useState(false);
  const [confirmCommentDelete, setConfirmCommentDelete] = useState(false);

  // Local state inside Date Sheet & Rating Sheet
  const [autoRatingDraft, setAutoRatingDraft] = useState(0);
  const [manualStartDraft, setManualStartDraft] = useState("");
  const [manualFinishDraft, setManualFinishDraft] = useState("");

  const tracking = trackingRow ?? defaultTrackingRecord(titleId);
  const cardComment = cardCommentRow?.text ?? "";

  useEffect(() => {
    if (!item || item.deletedAt !== null) return;
    let active = true;
    setMetaLoading(true);

    const qs = new URLSearchParams({
      title: item.title,
      mediaType: item.mediaType
    });
    if (item.anilistId) qs.set("anilistId", String(item.anilistId));
    if (item.malId) qs.set("malId", String(item.malId));
    if (item.tmdbId) qs.set("tmdbId", String(item.tmdbId));
    if (item.imdbId) qs.set("imdbId", item.imdbId);

    fetch(`/api/vetro/title-meta?${qs.toString()}`)
      .then((r) => r.json())
      .then((data: TitleMetaResponse) => {
        if (active) setMeta(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setMetaLoading(false);
      });

    return () => {
      active = false;
    };
  }, [item?.id, item?.title, item?.mediaType, item?.anilistId, item?.malId, item?.tmdbId, item?.imdbId]);

  const progressMap = useMemo(() => {
    const m = new Map<string, (typeof episodeProgressRows)[number]>();
    for (const row of episodeProgressRows) m.set(row.key, row);
    return m;
  }, [episodeProgressRows]);

  const ratingMap = useMemo(() => {
    const m = new Map<string, (typeof episodeRatingRows)[number]>();
    for (const row of episodeRatingRows) m.set(row.key, row);
    return m;
  }, [episodeRatingRows]);

  const seasons: SeasonInfo[] = useMemo(() => {
    if (meta && meta.seasons.length > 0) return meta.seasons;
    if (!item) return [];
    const fallbackCount =
      item.episodes > 0 ? Math.min(item.episodes, 500) : item.mediaType === "MOVIE" ? 1 : 0;
    if (fallbackCount === 0) return [];
    const unitName = item.mediaType === "MANGA" ? "Chapter" : "Episode";
    return [
      {
        seasonNumber: 1,
        name:
          item.mediaType === "MOVIE"
            ? "Feature film"
            : item.mediaType === "MANGA"
            ? "Chapters"
            : "Season 1",
        episodeCount: fallbackCount,
        year: item.releaseYear,
        episodes: Array.from({ length: fallbackCount }, (_, idx) => ({
          season: 1,
          episode: idx + 1,
          title: item.mediaType === "MOVIE" ? item.title : `${unitName} ${idx + 1}`,
          airDate: null,
          runtimeMin: null,
          overview: null
        }))
      }
    ];
  }, [meta, item]);

  const watchedRows = useMemo(
    () => episodeProgressRows.filter((p) => p.positionMs > 0),
    [episodeProgressRows]
  );

  const totalUnits = useMemo(() => {
    const fromSeasons = seasons.reduce((acc, s) => acc + s.episodes.length, 0);
    if (fromSeasons > 0) return fromSeasons;
    return item?.episodes ?? 0;
  }, [seasons, item?.episodes]);

  const episodeAvg = useMemo(
    () => calculateEpisodeAverage(episodeRatingRows),
    [episodeRatingRows]
  );

  const effectiveRating = useMemo(() => {
    if (!item) return 0;
    if (tracking.ratingMode === "MANUAL" && episodeAvg !== null) {
      return episodeAvg;
    }
    return item.rating;
  }, [item, tracking.ratingMode, episodeAvg]);

  const currentUnitLabel = useMemo(() => {
    if (!item || watchedRows.length === 0) return null;
    const latest = [...watchedRows].sort((a, b) => {
      if (b.season !== a.season) return b.season - a.season;
      return b.episode - a.episode;
    })[0];
    if (item.mediaType === "MANGA") return `Ch. ${latest.episode}`;
    if (seasons.length > 1) return `S${latest.season} E${latest.episode}`;
    return `Ep. ${latest.episode}`;
  }, [item, watchedRows, seasons.length]);

  if (item === undefined) {
    return (
      <div role="status" className="flex flex-col items-center gap-2 py-20 text-center text-sm text-[var(--text-secondary)]">
        <TwinOrbit />
        Loading title…
      </div>
    );
  }

  if (!item || item.deletedAt !== null) {
    return (
      <GlassSurface variant="tier2" radius="lg" className="max-w-md mx-auto p-8 text-center space-y-4">
        <h1 className="text-lg font-bold">Title not found</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          This item may have been deleted from your collection.
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="rounded-full bg-vetro-orange px-5 py-2.5 text-xs font-semibold text-white"
        >
          Back to Collection
        </button>
      </GlassSurface>
    );
  }

  const posterSrc =
    item.coverDataUrl || (item.imagePath?.startsWith("http") ? item.imagePath : null);
  const status = effectiveWatchStatus(item);
  const statusMeta = WATCH_STATUS_META[status];
  const fullDescription = meta?.description || item.comment || "";
  const isFinishedAiring = meta?.isFinishedAiring ?? true;

  const openRatingSheet = () => {
    setAutoRatingDraft(item.rating);
    setRatingSheetOpen(true);
  };

  const openDatesSheet = () => {
    setManualStartDraft(tracking.manualStartDate ?? "");
    setManualFinishDraft(tracking.manualFinishDate ?? "");
    setDatesSheetOpen(true);
  };

  const handleToggleMute = async () => {
    const nextMuted = await toggleTitleMuted(item.id);
    notify({
      title: nextMuted ? "Notifications muted" : "Notifications enabled",
      subtitle: nextMuted
        ? "Still visible in Release Calendar."
        : "Episode alerts active for this title.",
      tone: "info",
      expanded: true
    });
  };

  const handleRateEpisode = async (season: number, ep: number, score: number) => {
    const res = await setEpisodeRating(item.id, season, ep, score);
    if (res.revertedToAuto) {
      notify({
        title: "Switched back to Auto rating",
        subtitle: "Last episode score was removed; your original title rating is restored.",
        tone: "info",
        expanded: true
      });
    } else if (score > 0) {
      notify({
        title: `Rated Ep. ${ep} ★ ${score}.0`,
        tone: "success"
      });
    }
  };

  const handleDeleteCommentConfirmed = async () => {
    setConfirmCommentDelete(false);
    setCommentDeleting(true);
    setTimeout(async () => {
      await setCardComment(item.id, "");
      setCommentDeleting(false);
      notify({ title: "Comment removed", tone: "info" });
    }, 340);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Frosted Hero Header */}
      <div className="cm-panel relative overflow-hidden rounded-[32px]">
        {/* Ambient blurred backdrop */}
        {(meta?.bannerUrl || posterSrc) && (
          <div className="absolute inset-0 overflow-hidden">
            <img
              src={meta?.bannerUrl || posterSrc || ""}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-35 blur-2xl scale-110"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-page)] via-[var(--bg-page)]/75 to-black/20" />
          </div>
        )}

        <div className="relative z-10 p-4 sm:p-6 space-y-5">
          {/* Top Action Bar */}
          <div className="flex items-center justify-between gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={MotionTokens.press}
              onClick={() => router.back()}
              className="glass-thin inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </motion.button>

            <div className="flex items-center gap-1.5">
              {/* Per-title Notification Bell (Vetro v3.5.6/v3.6.0) */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                animate={tracking.muted ? { rotate: 0 } : { rotate: [0, -14, 14, -8, 0] }}
                transition={{ duration: 0.45 }}
                onClick={() => void handleToggleMute()}
                aria-label={
                  tracking.muted ? "Notifications off" : "Notifications on"
                }
                className={`glass-thin flex h-9 w-9 items-center justify-center rounded-full ${
                  tracking.muted
                    ? "text-[var(--text-secondary)]"
                    : "text-vetro-orange"
                }`}
              >
                {tracking.muted ? (
                  <BellOff className="h-4 w-4" />
                ) : (
                  <Bell className="h-4 w-4" />
                )}
              </motion.button>

              {/* Card Comment Bubble */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={MotionTokens.press}
                onClick={() => setCommentSheetOpen(true)}
                aria-label="Edit card comment"
                className="glass-thin flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-primary)] hover:text-vetro-orange"
              >
                <MessageCirclePlus className="h-4 w-4" />
              </motion.button>

              {/* Share Card Bubble */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={MotionTokens.press}
                onClick={() => setShareOpen(true)}
                aria-label="Share Now Watching card"
                className="glass-thin flex h-9 w-9 items-center justify-center rounded-full text-vetro-orange"
              >
                <Share2 className="h-4 w-4" />
              </motion.button>

              {/* Favorite */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={MotionTokens.press}
                onClick={() => void toggleFavorite(item.id)}
                aria-label="Favorite"
                className={`glass-thin flex h-9 w-9 items-center justify-center rounded-full ${
                  item.isFavorite ? "text-vetro-orange" : "text-[var(--text-primary)]"
                }`}
              >
                <Heart className={`h-4 w-4 ${item.isFavorite ? "fill-current" : ""}`} />
              </motion.button>

              {/* Move to / Take out of the secret folder */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={MotionTokens.press}
                onClick={async () => {
                  const next = await toggleTitleSecret(item.id);
                  notify({
                    title: next ? "Moved to the secret folder" : "Returned to Collection",
                    subtitle: next
                      ? "Hidden from main feed, stats & recommendations."
                      : "Visible in Collection again.",
                    tone: "info",
                    expanded: true
                  });
                }}
                aria-label={isSecret ? "Take out of the secret folder" : "Move to the secret folder"}
                title={isSecret ? "In the secret folder (click to take it out)" : "Move to the secret folder"}
                className={`glass-thin flex h-9 w-9 items-center justify-center rounded-full ${
                  isSecret ? "text-vetro-orange bg-vetro-orange/20" : ""
                }`}
              >
                <Lock className="h-4 w-4" />
              </motion.button>

              {/* Edit */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={MotionTokens.press}
                onClick={() => setEditSheetOpen(true)}
                aria-label="Edit title"
                className="glass-thin flex h-9 w-9 items-center justify-center rounded-full"
              >
                <Pencil className="h-4 w-4" />
              </motion.button>

              {/* Delete */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={MotionTokens.press}
                onClick={() => setDeleteDialogOpen(true)}
                aria-label="Delete title"
                className="glass-thin flex h-9 w-9 items-center justify-center rounded-full text-red-500"
              >
                <Trash2 className="h-4 w-4" />
              </motion.button>
            </div>
          </div>

          {/* Poster + Core Info */}
          <div className="flex flex-col sm:flex-row gap-5">
            <div className="cm-notch relative h-64 w-[11.5rem] shrink-0 mx-auto sm:mx-0 overflow-hidden rounded-[26px] shadow-[0_24px_50px_-20px_rgba(0,0,0,0.75)] ring-1 ring-white/10" data-testid="title-cover">
              <Cover item={item} big />
            </div>

            <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left">
              <div className="flex flex-wrap justify-center sm:justify-start items-center gap-2">
                <span className="rounded-full bg-vetro-orange/15 px-3 py-1 text-xs font-semibold text-vetro-orange">
                  {MEDIA_TYPE_LABELS[item.mediaType]}
                </span>
                {item.releaseYear && (
                  <span className="rounded-full bg-black/5 dark:bg-white/10 px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
                    {item.releaseYear}
                  </span>
                )}
                {meta?.status && (
                  <span className="rounded-full bg-black/5 dark:bg-white/10 px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
                    {meta.status.replace(/_/g, " ")}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight">
                {item.title}
              </h1>

              {/* Tracking Pills Row: Watch Status + Auto/Manual Rating + Watch Dates */}
              <div className="flex flex-wrap justify-center sm:justify-start items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStatusSheetOpen(true)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${statusMeta.colorClass}`}
                >
                  <span>{statusMeta.label}</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-75" />
                </button>

                <button
                  type="button"
                  onClick={openRatingSheet}
                  className="inline-flex items-center gap-1.5 rounded-full bg-vetro-orange/15 px-3.5 py-1.5 text-xs font-semibold text-vetro-orange"
                >
                  <Star className="h-3.5 w-3.5 fill-current" />
                  <span>
                    {effectiveRating > 0
                      ? RatingScale.format(effectiveRating)
                      : "Unrated"}
                  </span>
                  <span className="text-[10px] opacity-75">
                    ({tracking.ratingMode === "MANUAL" ? "Ep Avg" : "Auto"})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={openDatesSheet}
                  className="inline-flex items-center gap-1.5 rounded-full bg-black/5 dark:bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                >
                  <Clock className="h-3.5 w-3.5 text-vetro-orange" />
                  <span>{formatWatchDatesLabel(tracking)}</span>
                </button>
              </div>

              {/* 10-Segment Progress Summary */}
              {totalUnits > 0 && (
                <div className="pt-2 space-y-1.5 max-w-md mx-auto sm:mx-0">
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span>
                      Progress: <strong className="text-[var(--text-primary)]">{watchedRows.length}</strong> /{" "}
                      {totalUnits} {item.mediaType === "MANGA" ? "chapters" : "episodes"}
                    </span>
                    <span className="font-semibold text-vetro-orange">
                      {Math.round((watchedRows.length / totalUnits) * 100)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-10 gap-1">
                    {Array.from({ length: 10 }, (_, idx) => {
                      const filled =
                        idx < Math.round((watchedRows.length / totalUnits) * 10);
                      return (
                        <div
                          key={idx}
                          className={`h-2 rounded-full transition-colors ${
                            filled
                              ? "bg-vetro-orange"
                              : "bg-black/10 dark:bg-white/15"
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Watch Stream CTA (Anime / Movie / Series) */}
              {item.mediaType !== "MANGA" && (
                <div className="pt-1 flex flex-wrap justify-center sm:justify-start gap-2">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    transition={MotionTokens.press}
                    onClick={() => void play({ season: 1, episode: Math.max(1, watchedRows.length + 1) })}
                    className="inline-flex items-center gap-2 rounded-full bg-vetro-orange px-5 py-2.5 text-xs font-semibold text-white shadow-sm"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>
                      {item.mediaType === "MOVIE"
                        ? "Watch the movie"
                        : `Watch Ep. ${Math.min(Math.max(1, watchedRows.length + 1), totalUnits || 999)}`}
                    </span>
                  </motion.button>
                </div>
              )}

              {/* Genres */}
              {item.tags.length > 0 && (
                <div className="flex flex-wrap justify-center sm:justify-start gap-1.5 pt-1">
                  {item.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-black/5 dark:bg-white/10 px-2.5 py-0.5 text-xs text-[var(--text-secondary)]"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Next Episode Countdown + External Links */}
      <NextReleaseCard
        nextAiring={meta?.nextAiring ?? null}
        externalLinks={meta?.externalLinks ?? []}
      />

      {/* "My Comment" 52-char section with spring red fly-off delete (Vetro v3.6.0) */}
      <AnimatePresence>
        {cardComment && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={
              commentDeleting
                ? { x: 420, opacity: 0, backgroundColor: "rgba(193, 8, 1, 0.35)" }
                : { x: 0, opacity: 1 }
            }
            exit={{ opacity: 0, height: 0 }}
            transition={MotionTokens.sheetPresent}
            className={`rounded-ios-md border p-4 flex items-center justify-between gap-3 ${
              commentDeleting
                ? "border-vetro-deepRed bg-vetro-deepRed/25"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            }`}
          >
            <button
              type="button"
              onClick={() => setCommentSheetOpen(true)}
              className="flex-1 text-left min-w-0 space-y-0.5"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-vetro-orange">
                My Comment (Share Bubble)
              </div>
              <p className="text-sm font-medium">&ldquo;{cardComment}&rdquo;</p>
            </button>
            <button
              type="button"
              aria-label="Remove comment"
              onClick={() => setConfirmCommentDelete(true)}
              className="rounded-full bg-black/5 dark:bg-white/10 p-2 text-[var(--text-secondary)] hover:text-red-500"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Expandable Description Card (Vetro v3.6.0 spring growth) */}
      {fullDescription && (
        <motion.section
          layout
          transition={MotionTokens.standard}
          className="rounded-ios-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-2"
        >
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Overview
          </div>
          <p
            className={`text-sm leading-relaxed text-[var(--text-secondary)] whitespace-pre-line ${
              descExpanded ? "" : "line-clamp-4"
            }`}
          >
            {fullDescription}
          </p>
          {fullDescription.length > 220 && (
            <button
              type="button"
              onClick={() => setDescExpanded((v) => !v)}
              className="text-xs font-semibold text-vetro-orange hover:underline"
            >
              {descExpanded ? "Show less" : "Show more"}
            </button>
          )}
        </motion.section>
      )}

      {/* Online Manga Reader Chapters (for Manga titles) */}
      {item.mediaType === "MANGA" ? <MangaFilesPanel item={item} />
        : <VideoFilesPanel item={item} onPlay={async (v) => setPlayerTarget({ season: v.season ?? 1, episode: v.episode ?? 1, title: v.name, url: await videoURL(v.id) })} />}

      {/* Seasons & Episodes Tracking Accordion */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            {item.mediaType === "MANGA" ? "Chapters" : "Episodes and seasons"}
          </h2>
          {metaLoading && (
            <span className="text-xs text-[var(--text-secondary)]">
              Refreshing episode metadata…
            </span>
          )}
        </div>

        <SeasonsAccordion
          mediaType={item.mediaType}
          seasons={seasons}
          progressMap={progressMap}
          ratingMap={ratingMap}
          animeId={item.id}
          onToggleEpisode={(season, ep, watched) =>
            void setEpisodeWatched({
              animeId: item.id,
              season,
              episode: ep,
              watched,
              totalEpisodes: totalUnits,
              isFinishedAiring
            })
          }
          onToggleSeason={(season, eps, watched) =>
            void setSeasonWatched({
              animeId: item.id,
              season,
              episodeNumbers: eps,
              watched,
              totalEpisodes: totalUnits,
              isFinishedAiring
            })
          }
          onRateEpisode={(season, ep, score) =>
            void handleRateEpisode(season, ep, score)
          }
          onPlayEpisode={(season, ep, epTitle) =>
            void play({ season, episode: ep, title: epTitle })
          }
        />
      </section>

      {/* --- BOTTOM SHEETS & MODALS --- */}

      {/* 1. Watch Status Sheet */}
      <SpringBottomSheet
        open={statusSheetOpen}
        onClose={() => setStatusSheetOpen(false)}
        title="Status"
      >
        <div className="space-y-1.5">
          {WATCH_STATUSES.map((st) => {
            const active = status === st;
            return (
              <button
                key={st}
                type="button"
                onClick={async () => {
                  await updateTitle(item.id, { watchStatus: st });
                  setStatusSheetOpen(false);
                  notify({ title: `Status: ${WATCH_STATUS_META[st].label}`, tone: "success" });
                }}
                className={`ios-row-press flex w-full items-center justify-between rounded-ios-sm px-3.5 py-2.5 text-left ${
                  active ? "bg-vetro-orange/15 text-vetro-orange" : "bg-black/5 dark:bg-white/5"
                }`}
              >
                <div>
                  <div className="text-sm font-semibold">{WATCH_STATUS_META[st].label}</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {WATCH_STATUS_META[st].hint}
                  </div>
                </div>
                {active && <span className="h-2.5 w-2.5 rounded-full bg-vetro-orange" />}
              </button>
            );
          })}
        </div>
      </SpringBottomSheet>

      {/* 2. Rating Mode Sheet (Auto vs Manual Episode Average) */}
      <SpringBottomSheet
        open={ratingSheetOpen}
        onClose={() => setRatingSheetOpen(false)}
        title="Title rating"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={async () => {
                await setTitleRatingMode(item.id, "AUTO");
                notify({ title: "Auto rating mode active", tone: "info" });
              }}
              className={`rounded-ios-md p-3 text-left border ${
                tracking.ratingMode === "AUTO"
                  ? "border-vetro-orange bg-vetro-orange/15"
                  : "border-[var(--border-subtle)] bg-black/5 dark:bg-white/5"
              }`}
            >
              <div className="text-sm font-bold">Automatic rating</div>
              <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Your direct title score ({item.rating > 0 ? RatingScale.format(item.rating) : "unrated"}).
              </div>
            </button>

            <button
              type="button"
              onClick={async () => {
                const res = await setTitleRatingMode(item.id, "MANUAL");
                if (!res.ok) {
                  notify({
                    title: "Cannot enable Manual mode",
                    subtitle: res.error,
                    tone: "error",
                    expanded: true
                  });
                } else {
                  notify({
                    title: `Episode average: ★ ${episodeAvg?.toFixed(1)}`,
                    tone: "success"
                  });
                }
              }}
              className={`rounded-ios-md p-3 text-left border ${
                tracking.ratingMode === "MANUAL"
                  ? "border-vetro-orange bg-vetro-orange/15"
                  : "border-[var(--border-subtle)] bg-black/5 dark:bg-white/5"
              }`}
            >
              <div className="text-sm font-bold">Manual (episode average)</div>
              <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {episodeAvg !== null
                  ? `Mean of rated episodes: ★ ${episodeAvg.toFixed(1)}`
                  : "Rate ≥ 1 episode below first."}
              </div>
            </button>
          </div>

          {tracking.ratingMode === "AUTO" ? (
            <div className="space-y-3 rounded-ios-md bg-black/5 dark:bg-white/5 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Your Score
                </span>
                <span className="text-lg font-black text-vetro-orange">
                  {autoRatingDraft > 0 ? `★ ${autoRatingDraft.toFixed(1)}` : "Unrated"}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={0.1}
                value={autoRatingDraft}
                onChange={(e) => setAutoRatingDraft(Number(e.target.value))}
                className="w-full accent-cm-teal"
              />
              <button
                type="button"
                onClick={async () => {
                  await updateTitle(item.id, { rating: autoRatingDraft });
                  setRatingSheetOpen(false);
                  notify({ title: "Rating saved", tone: "success" });
                }}
                className="w-full rounded-full bg-vetro-orange py-2.5 text-sm font-semibold text-white"
              >
                Save Score
              </button>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              While Manual mode is active, the title score updates automatically from
              your individual episode ratings. Switching back to Auto restores your
              original title rating without overwriting it.
            </p>
          )}
        </div>
      </SpringBottomSheet>

      {/* 3. Watch Start & Finish Dates Sheet */}
      <SpringBottomSheet
        open={datesSheetOpen}
        onClose={() => setDatesSheetOpen(false)}
        title="Watch dates"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={async () => {
                await setTitleWatchDates(item.id, { datesMode: "AUTO" });
                notify({ title: "Automatic watch dates active", tone: "info" });
              }}
              className={`rounded-ios-md p-3 text-left border ${
                tracking.datesMode === "AUTO"
                  ? "border-vetro-orange bg-vetro-orange/15"
                  : "border-[var(--border-subtle)] bg-black/5 dark:bg-white/5"
              }`}
            >
              <div className="text-sm font-bold">Automatic</div>
              <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Recorded when you watch Ep. 1 and the final episode.
              </div>
            </button>

            <button
              type="button"
              onClick={async () => {
                await setTitleWatchDates(item.id, { datesMode: "MANUAL" });
              }}
              className={`rounded-ios-md p-3 text-left border ${
                tracking.datesMode === "MANUAL"
                  ? "border-vetro-orange bg-vetro-orange/15"
                  : "border-[var(--border-subtle)] bg-black/5 dark:bg-white/5"
              }`}
            >
              <div className="text-sm font-bold">Manual</div>
              <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Pick start &amp; finish dates yourself (saved separately).
              </div>
            </button>
          </div>

          {tracking.datesMode === "AUTO" ? (
            <div className="rounded-ios-md bg-black/5 dark:bg-white/5 p-4 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Started on:</span>
                <span className="font-semibold">{tracking.autoStartDate ?? "Not recorded"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Finished on:</span>
                <span className="font-semibold">{tracking.autoFinishDate ?? "Not recorded"}</span>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={manualStartDraft}
                    onChange={(e) => setManualStartDraft(e.target.value)}
                    className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-vetro-orange"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Finish Date
                  </label>
                  <input
                    type="date"
                    value={manualFinishDraft}
                    onChange={(e) => setManualFinishDraft(e.target.value)}
                    className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-vetro-orange"
                  />
                </div>
              </div>

              <div className="flex gap-2">
                {manualFinishDraft && (
                  <button
                    type="button"
                    onClick={() => setManualFinishDraft("")}
                    className="rounded-full bg-black/5 dark:bg-white/10 px-4 py-2.5 text-xs font-semibold"
                  >
                    Clear Finish
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const res = await setTitleWatchDates(item.id, {
                      datesMode: "MANUAL",
                      manualStartDate: manualStartDraft || null,
                      manualFinishDate: manualFinishDraft || null
                    });
                    if (!res.ok) {
                      notify({
                        title: "Invalid dates",
                        subtitle: res.error,
                        tone: "error",
                        expanded: true
                      });
                    } else {
                      setDatesSheetOpen(false);
                      notify({
                        title: "Watch dates saved",
                        subtitle: manualFinishDraft
                          ? "Title also marked Completed."
                          : undefined,
                        tone: "success",
                        expanded: Boolean(manualFinishDraft)
                      });
                    }
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-vetro-orange py-2.5 text-sm font-semibold text-white"
                >
                  <CalendarIcon className="h-4 w-4" />
                  Save Dates
                </button>
              </div>
            </div>
          )}
        </div>
      </SpringBottomSheet>

      <QuickTitleSheet
        open={editSheetOpen}
        editing={item}
        onClose={() => setEditSheetOpen(false)}
      />

      <CardCommentSheet
        open={commentSheetOpen}
        initialText={cardComment}
        onSave={async (text) => {
          await setCardComment(item.id, text);
          notify({
            title: text ? "Comment saved" : "Comment cleared",
            tone: "success"
          });
        }}
        onClose={() => setCommentSheetOpen(false)}
      />

      <VideoPlayerModal
        open={Boolean(playerTarget)}
        item={item}
        season={playerTarget?.season ?? 1}
        episode={playerTarget?.episode ?? 1}
        episodeTitle={playerTarget?.title}
        totalEpisodes={totalUnits}
        isFinishedAiring={isFinishedAiring}
        startUrl={playerTarget?.url ?? null}
        onClose={() => { if (playerTarget?.url?.startsWith("blob:")) URL.revokeObjectURL(playerTarget.url); setPlayerTarget(null); }}
      />

      <ShareCardModal
        open={shareOpen}
        item={item}
        effectiveRating={effectiveRating}
        watchedCount={watchedRows.length}
        totalUnits={totalUnits}
        currentUnitLabel={currentUnitLabel}
        cleanedDescription={meta?.description ?? ""}
        cardComment={cardComment}
        onEditComment={() => {
          setShareOpen(false);
          setTimeout(() => setCommentSheetOpen(true), 220);
        }}
        onClose={() => setShareOpen(false)}
      />

      <SpringPopupDialog
        open={confirmCommentDelete}
        onClose={() => setConfirmCommentDelete(false)}
        title="Delete your comment?"
        description="Removes the 52-character share bubble comment from this title."
        actions={
          <>
            <button
              type="button"
              onClick={() => setConfirmCommentDelete(false)}
              className="flex-1 rounded-ios-sm bg-black/5 dark:bg-white/10 py-2.5 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteCommentConfirmed()}
              className="flex-1 rounded-ios-sm bg-vetro-deepRed py-2.5 text-sm font-semibold text-white"
            >
              Delete
            </button>
          </>
        }
      />

      <SpringPopupDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title="Delete title?"
        description={`"${item.title}" will be removed from your collection and tombstone-synced.`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setDeleteDialogOpen(false)}
              className="flex-1 rounded-ios-sm bg-black/5 dark:bg-white/10 py-2.5 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await softDeleteTitle(item.id);
                setDeleteDialogOpen(false);
                notify({ title: "Deleted title", tone: "info" });
                router.push("/");
              }}
              className="flex-1 rounded-ios-sm bg-vetro-deepRed py-2.5 text-sm font-semibold text-white"
            >
              Delete
            </button>
          </>
        }
      />
    </div>
  );
}

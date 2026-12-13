
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Radio,
  Library,
  Clock
} from "lucide-react";
import { db } from "@/db/localDb";
import type { CalendarReleaseItem } from "@/types/media";
import { MotionTokens } from "@/theme/motion";
import { GlassSurface } from "@/components/ui/GlassSurface";
import { TwinOrbit } from "@/components/ui/twin-orbit";

type CalendarViewMode = "month" | "week";
type FeedMode = "collection" | "radar";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

function startOfWeek(d: Date): Date {
  const next = new Date(d);
  next.setHours(0, 0, 0, 0);
  next.setDate(next.getDate() - next.getDay());
  return next;
}

function buildMonthGrid(year: number, month: number): Date[] {
  const firstOfMonth = new Date(year, month, 1);
  const gridStart = startOfWeek(firstOfMonth);
  return Array.from({ length: 42 }, (_, idx) => addDays(gridStart, idx));
}

export default function CalendarPage() {
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const todayIso = useMemo(() => toIsoDate(today), [today]);

  const [viewMode, setViewMode] = useState<CalendarViewMode>("month");
  const [feedMode, setFeedMode] = useState<FeedMode>("radar");
  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const [cursorDate, setCursorDate] = useState<Date>(today);
  const [releases, setReleases] = useState<CalendarReleaseItem[]>([]);
  const [loading, setLoading] = useState(false);

  const trackedTitles =
    useLiveQuery(
      async () => db.titles.filter((t) => t.deletedAt === null).toArray(),
      [],
      []
    ) ?? [];

  // Default to "collection" if the user has tracked AniList anime, otherwise show live "radar"
  useEffect(() => {
    const hasTrackedAnime = trackedTitles.some(
      (t) => t.mediaType === "ANIME" && t.anilistId
    );
    if (hasTrackedAnime) {
      setFeedMode("collection");
    }
  }, [trackedTitles.length]);

  const visibleRange = useMemo(() => {
    if (viewMode === "week") {
      const start = startOfWeek(cursorDate);
      const end = addDays(start, 7);
      return { startMs: start.getTime(), endMs: end.getTime() };
    }
    const start = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
    const gridStart = startOfWeek(start);
    const gridEnd = addDays(gridStart, 42);
    return { startMs: gridStart.getTime(), endMs: gridEnd.getTime() };
  }, [viewMode, cursorDate]);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const payload = {
      mode: feedMode,
      startMs: visibleRange.startMs,
      endMs: visibleRange.endMs,
      tracked: trackedTitles.map((t) => ({
        id: t.id,
        title: t.title,
        mediaType: t.mediaType,
        anilistId: t.anilistId,
        imdbId: t.imdbId,
        posterUrl: t.coverDataUrl || (t.imagePath?.startsWith("http") ? t.imagePath : null)
      }))
    };

    fetch("/api/vetro/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })
      .then((r) => r.json())
      .then((data: { releases?: CalendarReleaseItem[] }) => {
        if (active) setReleases(data.releases ?? []);
      })
      .catch(() => {
        if (active) setReleases([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [feedMode, visibleRange, trackedTitles]);

  const releasesByDate = useMemo(() => {
    const map = new Map<string, CalendarReleaseItem[]>();
    for (const rel of releases) {
      const list = map.get(rel.dateIso) ?? [];
      list.push(rel);
      map.set(rel.dateIso, list);
    }
    return map;
  }, [releases]);

  const selectedIso = toIsoDate(selectedDate);
  const selectedReleases = releasesByDate.get(selectedIso) ?? [];

  const daysToRender = useMemo(() => {
    if (viewMode === "week") {
      const start = startOfWeek(cursorDate);
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    return buildMonthGrid(cursorDate.getFullYear(), cursorDate.getMonth());
  }, [viewMode, cursorDate]);

  const stepCalendar = (dir: -1 | 1) => {
    if (viewMode === "week") {
      const next = addDays(cursorDate, dir * 7);
      setCursorDate(next);
      setSelectedDate(next);
    } else {
      setCursorDate(
        new Date(cursorDate.getFullYear(), cursorDate.getMonth() + dir, 1)
      );
    }
  };

  const handleSelectDay = (day: Date) => {
    setSelectedDate(day);
    setCursorDate(day);
    // Vetro v3.4.9 UX: tapping a day in month view folds into that day's week view
    if (viewMode === "month") {
      setViewMode("week");
    }
  };

  const monthHeading = cursorDate.toLocaleDateString(document.documentElement.lang === "es" ? "es" : "en-US", {
    month: "long",
    year: "numeric"
  });

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Release calendar
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)]">
            Tap any day to fold into Week view and browse scheduled episodes.
          </p>
        </div>

        {/* Feed Switch: My Collection vs Live Airing Radar */}
        <div className="flex rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setFeedMode("collection")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors ${
              feedMode === "collection"
                ? "bg-vetro-orange text-white"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <Library className="h-3.5 w-3.5" />
            My collection
          </button>
          <button
            type="button"
            onClick={() => setFeedMode("radar")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors ${
              feedMode === "radar"
                ? "bg-vetro-orange text-white"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Airing now
          </button>
        </div>
      </header>

      {/* Calendar Card */}
      <GlassSurface variant="tier2" radius="lg" className="p-4 sm:p-5 space-y-4">
        {/* Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepCalendar(-1)}
              aria-label="Previous period"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/5 dark:bg-white/10 hover:bg-vetro-orange/15"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="text-base font-bold min-w-[140px] text-center">
              {monthHeading}
            </h2>
            <button
              type="button"
              onClick={() => stepCalendar(1)}
              aria-label="Next period"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/5 dark:bg-white/10 hover:bg-vetro-orange/15"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCursorDate(today);
                setSelectedDate(today);
              }}
              className="rounded-full bg-black/5 dark:bg-white/10 px-3 py-1.5 text-xs font-semibold hover:text-vetro-orange"
            >
              Today
            </button>

            <div className="flex rounded-full bg-black/5 dark:bg-white/10 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode("month")}
                className={
                  viewMode === "month"
                    ? "rounded-full bg-vetro-orange px-3 py-1 text-white"
                    : "px-3 py-1 text-[var(--text-secondary)]"
                }
              >
                Month
              </button>
              <button
                type="button"
                onClick={() => setViewMode("week")}
                className={
                  viewMode === "week"
                    ? "rounded-full bg-vetro-orange px-3 py-1 text-white"
                    : "px-3 py-1 text-[var(--text-secondary)]"
                }
              >
                Week
              </button>
            </div>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          {WEEKDAYS.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>

        {/* Days Grid */}
        <motion.div
          layout
          transition={MotionTokens.seasonExpansion}
          className="grid grid-cols-7 gap-1.5"
        >
          {daysToRender.map((day) => {
            const iso = toIsoDate(day);
            const dayReleases = releasesByDate.get(iso) ?? [];
            const isSelected = iso === selectedIso;
            const isToday = iso === todayIso;
            const outsideMonth =
              viewMode === "month" && day.getMonth() !== cursorDate.getMonth();

            return (
              <button
                key={iso}
                type="button"
                onClick={() => handleSelectDay(day)}
                className={`relative flex flex-col items-center justify-center rounded-ios-sm py-2.5 transition-colors ${
                  isSelected
                    ? "bg-vetro-orange text-white shadow-sm"
                    : isToday
                    ? "bg-vetro-orange/15 text-vetro-orange font-bold"
                    : outsideMonth
                    ? "opacity-35 hover:bg-black/5 dark:hover:bg-white/5"
                    : "hover:bg-black/5 dark:hover:bg-white/10"
                }`}
              >
                <span className="text-sm font-semibold">{day.getDate()}</span>
                <div className="mt-1 flex h-1.5 items-center gap-0.5">
                  {dayReleases.slice(0, 3).map((r) => (
                    <span
                      key={r.id}
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? "bg-white" : "bg-vetro-orange"
                      }`}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </motion.div>

        {/* Handle under Week View to pull Month back open (Vetro v3.4.9) */}
        {viewMode === "week" && (
          <button
            type="button"
            onClick={() => setViewMode("month")}
            className="mx-auto flex flex-col items-center gap-1 pt-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-vetro-orange"
          >
            <span className="h-1 w-10 rounded-full bg-black/20 dark:bg-white/25" />
            <span>Show the month</span>
          </button>
        )}
      </GlassSurface>

      {/* Selected Day Release Feed */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 text-vetro-orange" />
            <span>
              {selectedDate.toLocaleDateString(document.documentElement.lang === "es" ? "es" : "en-US", {
                weekday: "long",
                month: "long",
                day: "numeric"
              })}
            </span>
          </h3>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <TwinOrbit size="sm" />
              Loading schedule…
            </span>
          )}
        </div>

        {!loading && selectedReleases.length === 0 ? (
          <GlassSurface variant="tier2" radius="md" className="p-6 text-center space-y-2">
            <p className="text-sm font-medium">No episodes scheduled for this day.</p>
            {feedMode === "collection" && (
              <p className="text-xs text-[var(--text-secondary)]">
                Only currently airing anime in your collection appear here. Switch to{" "}
                <button
                  type="button"
                  onClick={() => setFeedMode("radar")}
                  className="font-semibold text-vetro-orange underline"
                >
                  Airing now
                </button>{" "}
                to browse this week&apos;s global schedule.
              </p>
            )}
          </GlassSurface>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {selectedReleases.map((rel) => {
              const airTime = new Date(rel.airingAtMs).toLocaleTimeString(document.documentElement.lang === "es" ? "es" : "en-US", {
                hour: "numeric",
                minute: "2-digit"
              });
              const cardInner = (
                <div className="flex items-center gap-3.5 rounded-ios-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 hover:border-vetro-orange/50 transition-colors">
                  <div className="h-16 w-12 shrink-0 overflow-hidden rounded-ios-xs bg-gradient-to-br from-[#3A1E0D] to-[#141416]">
                    {rel.posterUrl && (
                      <img
                        src={rel.posterUrl}
                        alt={rel.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-vetro-orange/15 px-2 py-0.5 text-[10px] font-bold text-vetro-orange">
                        Ep. {rel.episode ?? "?"}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                        <Clock className="h-3 w-3" />
                        {airTime}
                      </span>
                      {rel.inCollection && (
                        <span className="rounded-full bg-vetro-green/15 px-2 py-0.5 text-[10px] font-semibold text-vetro-green">
                          In Library
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold leading-snug line-clamp-1">
                      {rel.title}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {rel.source}
                    </div>
                  </div>
                </div>
              );

              return rel.animeId ? (
                <Link key={rel.id} href={`/title/${rel.animeId}`}>
                  {cardInner}
                </Link>
              ) : (
                <div key={rel.id}>{cardInner}</div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

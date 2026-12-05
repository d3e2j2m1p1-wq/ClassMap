
import React, { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "framer-motion";
import {
  Search as SearchIcon,
  X,
  Loader2,
  Check,
  Sparkles,
  Camera,
  Zap
} from "lucide-react";
import { db } from "@/db/localDb";
import {
  MEDIA_TYPE_LABELS,
  RatingScale,
  type SearchApiResponse,
  type SearchDirection,
  type SearchResultItem
} from "@/types/media";
import { findDuplicateInCollection } from "@/lib/search/duplicateRule";
import { MotionTokens } from "@/theme/motion";
import { GlassSurface } from "@/components/ui/GlassSurface";
import { SearchPreviewSheet } from "@/components/search/SearchPreviewSheet";
import { FrameSearchPanel } from "@/components/search/FrameSearchPanel";

type SearchTab = SearchDirection | "FRAME";

const TABS: Array<{ id: SearchTab; label: string }> = [
  { id: "ANIME", label: "Anime" },
  { id: "TV_SERIES", label: "Movies and series" },
  { id: "MANGA", label: "Manga" },
  { id: "BOOKS", label: "Books" },
  { id: "FRAME", label: "By frame" }
];

const SUGGESTIONS: Record<SearchDirection, string[]> = {
  ANIME: ["Frieren", "Spirited Away", "Mob Psycho 100", "Dandadan"],
  TV_SERIES: ["Dune", "Severance", "Breaking Bad", "Interstellar"],
  MANGA: ["Berserk", "Vagabond", "SPY x FAMILY", "Chainsaw Man"],
  BOOKS: ["Three-Body Problem", "Dune", "The Name of the Wind", "Project Hail Mary"]
};

export default function SearchPage() {
  const [tab, setTab] = useState<SearchTab>("ANIME");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<SearchApiResponse | null>(null);
  const [selected, setSelected] = useState<SearchResultItem | null>(null);

  // Live collection subscription so "Added" badges always stay in sync (v3.4.5 fix)
  const collection =
    useLiveQuery(
      async () => db.titles.filter((t) => t.deletedAt === null).toArray(),
      [],
      []
    ) ?? [];

  // 300ms debounced parallel search (matching Vetro v3.4.5)
  useEffect(() => {
    if (tab === "FRAME") return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResponse(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/vetro/search?direction=${encodeURIComponent(tab)}&q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error(`Search failed (HTTP ${res.status})`);
        const data = (await res.json()) as SearchApiResponse;
        setResponse(data);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError(err instanceof Error ? err.message : "Search failed.");
        }
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, tab]);

  const selectedDuplicate = selected
    ? findDuplicateInCollection(selected, collection)
    : null;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Search</h1>
        <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)]">
          Parallel multi-source search across AniList, MAL, TMDB, TVMaze, MangaDex, Books &amp; trace.moe.
        </p>
      </header>

      {/* Direction Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={
              tab === t.id
                ? "shrink-0 inline-flex items-center gap-1.5 rounded-full bg-vetro-orange px-4 py-2 text-xs font-semibold text-white shadow-sm"
                : "shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)]"
            }
          >
            {t.id === "FRAME" && <Camera className="h-3.5 w-3.5" />}
            {t.label}
          </button>
        ))}
      </div>

      {tab === "FRAME" ? (
        <FrameSearchPanel
          collection={collection}
          onSelectMatch={(item) => setSelected(item)}
        />
      ) : (
        <>
          {/* Search Input */}
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${TABS.find((t) => t.id === tab)?.label.toLowerCase()}…`}
              className="w-full rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] pl-11 pr-10 py-3 text-sm outline-none focus:ring-2 focus:ring-vetro-orange"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Quick Suggestions when empty */}
          {query.trim().length < 2 && (
            <GlassSurface variant="tier2" radius="lg" className="p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-vetro-orange">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Try searching</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS[tab].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setQuery(s)}
                    className="rounded-full bg-black/5 dark:bg-white/10 px-3.5 py-1.5 text-xs font-medium hover:bg-vetro-orange/15 hover:text-vetro-orange transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </GlassSurface>
          )}

          {/* Source Telemetry Pill */}
          {response && !loading && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1 font-medium">
                <Zap className="h-3 w-3 text-vetro-orange" />
                {response.results.length} results in {response.tookMs}ms
                {response.cached ? " (cached)" : ""}
              </span>
              {response.sourcesSucceeded.map((src) => (
                <span
                  key={src}
                  className="rounded-full bg-vetro-green/15 px-2 py-0.5 text-vetro-green font-medium"
                >
                  {src}
                </span>
              ))}
              {response.sourcesFailed.map((src) => (
                <span
                  key={src}
                  className="rounded-full bg-vetro-deepRed/15 px-2 py-0.5 text-red-400 font-medium"
                >
                  {src} timed out
                </span>
              ))}
            </div>
          )}

          {loading && (
            <div className="flex items-center justify-center gap-2.5 py-12 text-sm text-[var(--text-secondary)]">
              <Loader2 className="h-5 w-5 animate-spin text-vetro-orange" />
              <span>Querying sources in parallel…</span>
            </div>
          )}

          {error && (
            <div className="rounded-ios-md bg-vetro-deepRed/15 border border-vetro-deepRed/30 px-4 py-3 text-xs text-red-400">
              {error}
            </div>
          )}

          {/* Results Grid */}
          {!loading && response && response.results.length === 0 && (
            <GlassSurface variant="tier2" radius="lg" className="p-8 text-center text-sm text-[var(--text-secondary)]">
              No results found for &ldquo;{response.query}&rdquo;.
            </GlassSurface>
          )}

          {!loading && response && response.results.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 sm:gap-4">
              {response.results.map((item) => {
                const isAdded = Boolean(
                  !item.isBook && findDuplicateInCollection(item, collection)
                );

                return (
                  <motion.button
                    key={item.key}
                    type="button"
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.96 }}
                    transition={MotionTokens.press}
                    onClick={() => setSelected(item)}
                    className="group relative aspect-[3/4.2] w-full overflow-hidden rounded-ios-md bg-gradient-to-br from-[#2B170B] to-[#121214] text-left text-white shadow-ios-card"
                  >
                    {item.posterUrl && (
                      <img
                        src={item.posterUrl}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/35" />

                    <div className="relative z-10 flex items-start justify-between gap-1 p-2.5">
                      <span className="rounded-full bg-black/50 backdrop-blur-md px-2 py-0.5 text-[10px] font-semibold">
                        {item.isBook ? "Book" : MEDIA_TYPE_LABELS[item.mediaType]}
                      </span>

                      {isAdded ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-vetro-green px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                          <Check className="h-3 w-3 stroke-[2.8]" />
                          Added
                        </span>
                      ) : item.rating > 0 ? (
                        <span className="rounded-full bg-vetro-orange px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                          ★ {RatingScale.format(item.rating)}
                        </span>
                      ) : null}
                    </div>

                    <div className="absolute inset-x-0 bottom-0 z-10 p-3 space-y-0.5">
                      <h3 className="text-sm font-bold leading-snug line-clamp-2">
                        {item.title}
                      </h3>
                      <div className="flex items-center justify-between text-[11px] text-white/75">
                        <span className="truncate">
                          {item.releaseYear ?? item.source}
                          {item.episodes > 0
                            ? ` · ${item.episodes} ${item.mediaType === "MANGA" ? "ch" : "ep"}`
                            : ""}
                        </span>
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}
        </>
      )}

      <SearchPreviewSheet
        item={selected}
        existingMatch={selectedDuplicate}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}


import { pageOn } from "@/features";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "framer-motion";
import {
  Plus,
  Search,
  SlidersHorizontal,
  Cloud,
  CloudOff,
  RefreshCw,
  Sparkles,
  Sun,
  Moon,
  X,
  BarChart3,
  Lock,
  Compass
} from "lucide-react";
import { db } from "@/db/localDb";
import {
  seedStarterTitles,
  softDeleteTitle,
  toggleFavorite
} from "@/db/titleRepository";
import { setTitleSecret } from "@/db/secretFolderRepository";
import {
  DEFAULT_LIBRARY_FILTER,
  MEDIA_TYPE_LABELS,
  countActiveFilters,
  matchesLibraryFilter,
  sortTitleItems,
  effectiveWatchStatus,
  type LibraryFilterState,
  type MediaType,
  type TitleItem
} from "@/types/media";
import { MotionTokens } from "@/theme/motion";
import { useVetroTheme } from "@/components/providers/ThemeProvider";
import { useVetroAuth } from "@/components/providers/AuthProvider";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { GlassSurface } from "@/components/ui/GlassSurface";
import { SpringPopupDialog } from "@/components/ui/SpringModal";
import { QuickTitleSheet } from "@/components/collection/QuickTitleSheet";
import { FanCards, FeatureCard, TitleRow, type TitleActions } from "@/components/collection/ClassMapCards";
import { useRouter } from "next/navigation";
import { FilterSortSheet } from "@/components/collection/FilterSortSheet";

const FAV_STRIP_PREF_KEY = "vetro_show_favorites_strip";

export default function HomePage() {
  const router = useRouter();
  const { resolvedTheme, setMode } = useVetroTheme();
  const { authMode, user, syncState, pendingCount, syncNow } = useVetroAuth();
  const { notify } = useMiniNotification();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TitleItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TitleItem | null>(null);
  const [typeFilter, setTypeFilter] = useState<MediaType | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<LibraryFilterState>(DEFAULT_LIBRARY_FILTER);
  const [showFavoritesStrip, setShowFavoritesStrip] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem(FAV_STRIP_PREF_KEY);
    if (saved === "false") setShowFavoritesStrip(false);
  }, []);

  const rawTitles = useLiveQuery(
    async () => db.titles.filter((t) => t.deletedAt === null).toArray(),
    [],
    undefined
  );
  const secretRows = useLiveQuery(() => db.secretTitles.toArray(), [], []) ?? [];

  // Vetro v3.4.5: hide Secret Folder titles from the main Collection feed
  const titles = useMemo(() => {
    if (rawTitles === undefined) return undefined;
    if (secretRows.length === 0) return rawTitles;
    const secretIds = new Set(secretRows.map((s) => s.animeId));
    return rawTitles.filter((t) => !secretIds.has(t.id));
  }, [rawTitles, secretRows]);

  const availableTags = useMemo(() => {
    if (!titles) return [];
    const counts = new Map<string, number>();
    for (const item of titles) {
      for (const t of item.tags) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([tag]) => tag);
  }, [titles]);

  const filteredAndSorted = useMemo(() => {
    if (!titles) return [];
    const byType =
      typeFilter === "ALL"
        ? titles
        : titles.filter((t) => t.mediaType === typeFilter);
    const matched = byType.filter((t) =>
      matchesLibraryFilter(t, filter, searchQuery)
    );
    return sortTitleItems(matched, filter.sortBy);
  }, [titles, typeFilter, filter, searchQuery]);

  // Vetro v3.4.4/v3.4.5 rule: favorites appear in the top strip and are NOT duplicated below
  const favoriteItems = useMemo(
    () => (showFavoritesStrip ? filteredAndSorted.filter((t) => t.isFavorite) : []),
    [filteredAndSorted, showFavoritesStrip]
  );

  const regularItems = useMemo(
    () =>
      showFavoritesStrip
        ? filteredAndSorted.filter((t) => !t.isFavorite)
        : filteredAndSorted,
    [filteredAndSorted, showFavoritesStrip]
  );

  const activeFilterCount = countActiveFilters(filter);

  const handleCopyTitle = async (item: TitleItem) => {
    try {
      await navigator.clipboard.writeText(item.title);
      notify({ title: "Copied!", tone: "success" });
    } catch {
      notify({ title: item.title, tone: "info" });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const titleName = deleteTarget.title;
    await softDeleteTitle(deleteTarget.id);
    setDeleteTarget(null);
    notify({
      title: "Deleted",
      subtitle: `${titleName} was removed.`,
      tone: "info",
      expanded: true
    });
  };

  const handleSeed = async () => {
    const added = await seedStarterTitles();
    if (added > 0) {
      notify({
        title: `Loaded ${added} starter titles`,
        subtitle: "Kept on this device.",
        tone: "success",
        expanded: true
      });
    }
  };

  // how far along each title is (episodes watched, chapters read)
  const progress = useLiveQuery(async () => {
    const m = new Map<string, number>();
    for (const p of await db.episodeProgress.toArray()) if (p.positionMs > 0) m.set(p.animeId, (m.get(p.animeId) || 0) + 1);
    for (const p of await db.mangaProgress.toArray()) if (p.isRead) m.set(p.animeId, (m.get(p.animeId) || 0) + 1);
    return m;
  }, [], new Map<string, number>()) ?? new Map<string, number>();

  // "Keep going": what's being watched or read, newest first, then what changed last
  const keepGoing = useMemo(() => {
    if (!titles) return [];
    const recent = [...titles].sort((a, b) => b.updatedAt - a.updatedAt);
    const busy = recent.filter((t) => ["WATCHING", "READING", "LISTENING"].includes(String(effectiveWatchStatus(t))));
    return [...busy, ...recent.filter((t) => !busy.includes(t))].slice(0, 4);
  }, [titles]);

  // the title in the big card
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = filteredAndSorted.find((t) => t.id === pickedId) || keepGoing.find((t) => filteredAndSorted.includes(t)) || filteredAndSorted[0] || null;
  const step = (d: number) => {
    if (!picked || !filteredAndSorted.length) return;
    const i = filteredAndSorted.indexOf(picked);
    setPickedId(filteredAndSorted[(i + d + filteredAndSorted.length) % filteredAndSorted.length].id);
  };
  const shuffle = () => {
    if (filteredAndSorted.length < 2) return;
    let next = picked;
    while (next === picked) next = filteredAndSorted[Math.floor(Math.random() * filteredAndSorted.length)];
    setPickedId(next!.id);
  };
  const actions: TitleActions = {
    onToggleFavorite: (i) => void toggleFavorite(i.id),
    onEdit: (i) => { setEditingItem(i); setSheetOpen(true); },
    onCopyTitle: (i) => void handleCopyTitle(i),
    onDelete: (i) => setDeleteTarget(i),
    onMoveToSecret: async (i) => {
      await setTitleSecret(i.id, true);
      notify({ title: "Moved to Secret Folder", subtitle: `${i.title} is hidden from the collection and stats.`, tone: "info", expanded: true });
    }
  };
  const wide = () => window.matchMedia("(min-width: 1024px)").matches;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,390px)] lg:gap-7">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3 lg:col-span-2">
        <div>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Collection</h1>
          <p className="mt-0.5 text-sm font-semibold text-[var(--text-secondary)]">
            {titles === undefined
              ? "Opening your collection…"
              : `${titles.length} ${titles.length === 1 ? "title" : "titles"} · ${authMode === "authenticated" ? "Synced" : "On this device"}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {authMode === "authenticated" && user ? (
            <button type="button" onClick={() => void syncNow()} className="cm-round h-10 gap-1.5 px-4 text-xs font-bold">
              {syncState === "syncing" ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5 text-vetro-green" />}
              <span>Sync</span>
              {pendingCount > 0 && <span className="rounded-full bg-vetro-orange px-1.5 text-[10px] text-white">{pendingCount}</span>}
            </button>
          ) : !pageOn("/login") ? null : (
            <Link href="/login" className="cm-round h-10 gap-1.5 px-4 text-xs font-bold"><CloudOff className="h-3.5 w-3.5" /><span>Sign In</span></Link>
          )}
          <motion.button type="button" whileTap={{ scale: 0.94 }} transition={MotionTokens.press}
            onClick={() => { setEditingItem(null); setSheetOpen(true); }}
            className="cm-cream h-10 gap-1.5 px-5 text-sm font-extrabold">
            <Plus className="h-4 w-4" /><span>Add</span>
          </motion.button>
        </div>
      </header>

      {titles !== undefined && titles.length === 0 ? (
        <div className="cm-panel mx-auto w-full max-w-lg space-y-4 rounded-[30px] p-8 text-center lg:col-span-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-vetro-orange/15 text-vetro-orange"><Sparkles className="h-7 w-7" /></div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-black">Your collection is empty</h2>
            <p className="text-sm text-[var(--text-secondary)]">Search AniList, TMDB, MangaDex and more to add anime, movies, series and manga with their covers, or load 4 starter titles to look around.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <Link href="/search" className="cm-cream h-11 gap-1.5 px-5 text-sm font-extrabold"><Search className="h-4 w-4" />Search to add</Link>
            <motion.button type="button" whileTap={{ scale: 0.96 }} transition={MotionTokens.press} onClick={() => void handleSeed()} className="cm-round h-11 px-5 text-sm font-bold">
              Load 4 Starter Titles
            </motion.button>
          </div>
        </div>
      ) : (
        <>
          {/* the big card: on the right on wide screens, on top on phones */}
          {picked && (
            <aside className="self-start lg:sticky lg:top-6 lg:col-start-2 lg:row-start-2 lg:row-span-2">
              <FeatureCard item={picked} done={progress.get(picked.id) || 0} onPrev={() => step(-1)} onNext={() => step(1)} onShuffle={shuffle} actions={actions} />
            </aside>
          )}

          <div className="min-w-0 lg:col-start-1 lg:row-start-2">
            <FanCards items={keepGoing} progress={progress} onToggleFavorite={actions.onToggleFavorite} />
          </div>

          {/* the list */}
          <section aria-label="All titles" className="cm-panel min-w-0 rounded-[30px] p-2.5 sm:p-3 lg:col-start-1 lg:row-start-3">
            <div className="flex flex-wrap items-center gap-2 p-1.5 pb-2.5">
              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Filter your collection by title, tag, or note…"
                  className="h-10 w-full rounded-full border border-[var(--glass-outer-stroke)] bg-[var(--cm-chip-bg)] pl-10 pr-9 text-sm font-semibold outline-none placeholder:text-[var(--text-secondary)] focus:ring-2 focus:ring-vetro-orange" />
                {searchQuery && (
                  <button type="button" onClick={() => setSearchQuery("")} aria-label="Clear filter query"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"><X className="h-4 w-4" /></button>
                )}
              </div>
              <button type="button" onClick={() => setFilterOpen(true)} className="cm-round relative h-10 gap-1.5 px-4 text-xs font-bold">
                <SlidersHorizontal className="h-4 w-4" /><span className="hidden sm:inline">Sort &amp; Filter</span>
                {activeFilterCount > 0 && <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-vetro-orange px-1 text-[10px] font-bold text-white">{activeFilterCount}</span>}
              </button>
              <div className="flex w-full items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(["ALL", "ANIME", "MOVIE", "SERIES", "MANGA"] as const).map((t) => (
                  <button key={t} type="button" onClick={() => setTypeFilter(t)} aria-pressed={typeFilter === t}
                    className={typeFilter === t
                      ? "shrink-0 rounded-full bg-cm-cream px-3.5 py-1.5 text-xs font-extrabold text-cm-ink"
                      : "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--cm-chip-bg)] hover:text-[var(--text-primary)]"}>
                    {t === "ALL" ? "All" : MEDIA_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>

            {filteredAndSorted.length === 0 ? (
              <div className="space-y-3 p-7 text-center">
                <p className="text-sm font-semibold">No titles match your current filters.</p>
                <button type="button" onClick={() => { setSearchQuery(""); setTypeFilter("ALL"); setFilter(DEFAULT_LIBRARY_FILTER); }}
                  className="rounded-full bg-vetro-orange/15 px-4 py-1.5 text-xs font-bold text-vetro-orange">Clear Filters</button>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--divider-inset)]" data-testid="title-list">
                {filteredAndSorted.map((item) => (
                  <TitleRow key={item.id} item={item} done={progress.get(item.id) || 0} selected={picked?.id === item.id}
                    onSelect={(i) => (wide() ? setPickedId(i.id) : router.push(`/title/${i.id}`))} actions={actions} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <QuickTitleSheet
        open={sheetOpen}
        editing={editingItem}
        onClose={() => setSheetOpen(false)}
      />

      <FilterSortSheet
        open={filterOpen}
        filter={filter}
        availableTags={availableTags}
        onChange={setFilter}
        onClose={() => setFilterOpen(false)}
      />

      <SpringPopupDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete title?"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" will be removed locally and tombstone-synced so cloud sync will not bring it back.`
            : undefined
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="flex-1 rounded-ios-sm bg-black/5 dark:bg-white/10 py-2.5 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void confirmDelete()}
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


import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { AnimatePresence, motion } from "framer-motion";
import {
  Plus,
  Headphones,
  ArrowLeft,
  Sparkles,
  Play,
  BookOpen
} from "lucide-react";
import { db } from "@/db/localDb";
import { seedDemoBookshelves } from "@/db/audiobookRepository";
import {
  formatAudioDuration,
  parseBookNarration,
  type AudiobookWorkRecord
} from "@/types/media";
import { MotionTokens } from "@/theme/motion";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { useAudiobookPlayer } from "@/components/audio/AudiobookPlayerProvider";
import { GlassSurface } from "@/components/ui/GlassSurface";
import { AuthorShelfCard, BookBox3D } from "@/components/books/BookShelf3D";
import { ImportBooksSheet } from "@/components/books/ImportBooksSheet";

export default function BooksHomePage() {
  const { notify } = useMiniNotification();
  const { playBook } = useAudiobookPlayer();
  const [importOpen, setImportOpen] = useState(false);
  const [openedAuthor, setOpenedAuthor] = useState<string | null>(null);

  const books = useLiveQuery(
    async () => db.audiobooks.toArray(),
    [],
    undefined
  );

  const progressRows =
    useLiveQuery(async () => db.audiobookProgress.toArray(), [], []) ?? [];

  const progressMap = useMemo(() => {
    const m = new Map<string, (typeof progressRows)[number]>();
    for (const p of progressRows) m.set(p.workId, p);
    return m;
  }, [progressRows]);

  // Group books into Author Shelves (sorted by book count, then name)
  const shelves = useMemo(() => {
    if (!books) return [];
    const grouped = new Map<string, AudiobookWorkRecord[]>();
    for (const b of books) {
      const author = b.authors[0]?.trim() || "Unknown Author";
      const list = grouped.get(author) ?? [];
      list.push(b);
      grouped.set(author, list);
    }
    return Array.from(grouped.entries())
      .map(([author, list]) => ({
        author,
        books: list.sort((a, b) => (a.seriesIndex ?? 999) - (b.seriesIndex ?? 999))
      }))
      .sort((a, b) => b.books.length - a.books.length || a.author.localeCompare(b.author));
  }, [books]);

  const activeShelf = useMemo(
    () => shelves.find((s) => s.author === openedAuthor) ?? null,
    [shelves, openedAuthor]
  );

  // Most recently listened book for "Continue Listening" banner
  const recentBook = useMemo(() => {
    if (!books || progressRows.length === 0) return null;
    const latest = [...progressRows]
      .filter((p) => !p.finished && p.globalMs > 0)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (!latest) return null;
    const match = books.find((b) => b.workId === latest.workId);
    return match ? { book: match, progress: latest } : null;
  }, [books, progressRows]);

  const handleSeedDemo = async () => {
    const added = await seedDemoBookshelves();
    if (added > 0) {
      notify({
        title: `Created ${added} playable demo books`,
        subtitle: "Includes a 2-book tilted shelf and a 4-book spine shelf.",
        tone: "success",
        expanded: true
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {activeShelf ? activeShelf.author : "Audiobooks"}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)]">
            {activeShelf
              ? `${activeShelf.books.length} books on this shelf`
              : books === undefined
              ? "Loading shelves…"
              : `${books.length} ${books.length === 1 ? "book" : "books"} across ${
                  shelves.length
                } author ${shelves.length === 1 ? "shelf" : "shelves"}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeShelf && (
            <button
              type="button"
              onClick={() => setOpenedAuthor(null)}
              className="glass-thin inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
            >
              <ArrowLeft className="h-4 w-4" />
              All Shelves
            </button>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            transition={MotionTokens.press}
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-vetro-orange px-4 py-2 text-xs font-semibold text-white shadow-sm"
          >
            <Plus className="h-4 w-4" />
            <span>Import or connect</span>
          </motion.button>
        </div>
      </header>

      {/* Continue Listening Quick Banner */}
      {!activeShelf && recentBook && (
        <GlassSurface
          variant="tier2"
          radius="lg"
          className="p-4 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-ios-sm bg-vetro-orange/15 text-vetro-orange">
              <Headphones className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-vetro-orange">
                Continue Listening
              </div>
              <div className="truncate text-sm font-bold">
                {recentBook.book.title}
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                {formatAudioDuration(recentBook.progress.globalMs)} /{" "}
                {formatAudioDuration(recentBook.progress.totalMs)}
              </div>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            transition={MotionTokens.press}
            onClick={() => void playBook(recentBook.book)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-vetro-orange text-white shadow-sm"
            aria-label="Resume audiobook"
          >
            <Play className="h-4 w-4 fill-current ml-0.5" />
          </motion.button>
        </GlassSurface>
      )}

      {/* Empty Library State */}
      {books !== undefined && books.length === 0 ? (
        <GlassSurface
          variant="tier2"
          radius="lg"
          className="p-8 text-center max-w-lg mx-auto space-y-4"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-vetro-orange/15 text-vetro-orange">
            <BookOpen className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold">Your bookshelves are empty</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Import a local folder of MP3/M4B chapters, connect Audiobookshelf or
              Subsonic, or load playable demo shelves to try the 3D boxes and live
              7-bar waveform right away.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              transition={MotionTokens.press}
              onClick={() => void handleSeedDemo()}
              className="inline-flex items-center gap-1.5 rounded-full bg-vetro-orange px-5 py-2.5 text-xs font-semibold text-white"
            >
              <Sparkles className="h-4 w-4" />
              Load Playable Demo Shelves
            </motion.button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-black/5 dark:bg-white/10 px-5 py-2.5 text-xs font-semibold"
            >
              Import Local Folder
            </button>
          </div>
        </GlassSurface>
      ) : (
        <AnimatePresence mode="wait">
          {activeShelf ? (
            /* Opened Shelf Two-Column / Responsive Flat Book Grid (Vetro v3.6.3/v3.6.6) */
            <motion.div
              key={`shelf-${activeShelf.author}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={MotionTokens.sheetPresent}
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5"
            >
              {activeShelf.books.map((book) => {
                const prog = progressMap.get(book.workId);
                const narration = parseBookNarration(book);
                return (
                  <Link
                    key={book.workId}
                    href={`/books/${book.workId}`}
                    className="group space-y-2.5"
                  >
                    <BookBox3D book={book} mode="flat" size="lg" />
                    <div className="px-0.5 space-y-0.5">
                      <div className="text-sm font-bold leading-snug line-clamp-2 group-hover:text-vetro-orange transition-colors">
                        {book.title}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {narration.chapters.length > 0
                          ? `${narration.chapters.length} ch.`
                          : "Catalog entry"}
                        {prog?.finished
                          ? " · Finished"
                          : prog && prog.totalMs > 0
                          ? ` · ${Math.round((prog.globalMs / prog.totalMs) * 100)}%`
                          : ""}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </motion.div>
          ) : (
            /* Author Shelves Grid */
            <motion.div
              key="all-shelves"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={MotionTokens.standard}
              className="grid grid-cols-1 lg:grid-cols-2 gap-4"
            >
              {shelves.map((shelf) => (
                <AuthorShelfCard
                  key={shelf.author}
                  author={shelf.author}
                  books={shelf.books}
                  onOpenShelf={() => setOpenedAuthor(shelf.author)}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      )}

      <ImportBooksSheet open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}

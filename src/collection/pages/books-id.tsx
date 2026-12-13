
import React, { useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Play,
  Pause,
  Heart,
  ArrowLeftRight,
  ImagePlus,
  CheckCircle2,
  Bookmark,
  Trash2,
  UserPen
} from "lucide-react";
import { db } from "@/db/localDb";
import {
  deleteAudiobook,
  markBookFinished,
  removeAudiobookBookmark,
  toggleBookFavorite,
  updateBookCover,
  updateBookPeople
} from "@/db/audiobookRepository";
import { compressCoverFile } from "@/lib/imageCompress";
import { formatAudioDuration, parseBookNarration } from "@/types/media";
import { MotionTokens } from "@/theme/motion";
import { useAudiobookPlayer } from "@/components/audio/AudiobookPlayerProvider";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { GlassSurface } from "@/components/ui/GlassSurface";
import { SpringBottomSheet, SpringPopupDialog } from "@/components/ui/SpringModal";
import { BookBox3D } from "@/components/books/BookShelf3D";
import { TwinOrbit } from "@/components/ui/twin-orbit";

export default function BookDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { notify } = useMiniNotification();
  const {
    activeBook,
    chapterIdx: playingChapterIdx,
    isPlaying,
    playBook,
    togglePlayPause
  } = useAudiobookPlayer();
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const workId = params.id;
  const book = useLiveQuery(() => db.audiobooks.get(workId), [workId], undefined);
  const progress = useLiveQuery(
    () => db.audiobookProgress.get(workId),
    [workId],
    undefined
  );
  const bookmarkSet = useLiveQuery(
    () => db.audiobookBookmarks.get(workId),
    [workId],
    undefined
  );

  const [peopleOpen, setPeopleOpen] = useState(false);
  const [authorDraft, setAuthorDraft] = useState("");
  const [narratorDraft, setNarratorDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (book === undefined) {
    return (
      <div role="status" className="flex flex-col items-center gap-2 py-20 text-center text-sm text-[var(--text-secondary)]">
        <TwinOrbit />
        Loading audiobook…
      </div>
    );
  }

  if (!book) {
    return (
      <GlassSurface
        variant="tier2"
        radius="lg"
        className="max-w-md mx-auto p-8 text-center space-y-4"
      >
        <h1 className="text-lg font-bold">Audiobook not found</h1>
        <button
          type="button"
          onClick={() => router.push("/books")}
          className="rounded-full bg-vetro-orange px-5 py-2.5 text-xs font-semibold text-white"
        >
          Back to Bookshelves
        </button>
      </GlassSurface>
    );
  }

  const narration = parseBookNarration(book);
  const totalDurationMs = narration.chapters.reduce((a, c) => a + c.durationMs, 0);
  const isCurrentBook = activeBook?.workId === book.workId;
  const bookmarks = bookmarkSet?.bookmarks ?? [];

  const openPeopleSheet = () => {
    setAuthorDraft(book.authors.join(", "));
    setNarratorDraft(narration.narrators.join(", "));
    setPeopleOpen(true);
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl } = await compressCoverFile(file);
      await updateBookCover(book.workId, dataUrl);
      notify({ title: "Book cover updated", tone: "success" });
    } catch {
      notify({ title: "Could not read image", tone: "error" });
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      {/* Header Card */}
      <GlassSurface variant="tier2" radius="lg" className="p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => router.push("/books")}
            className="glass-thin inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
          >
            <ArrowLeft className="h-4 w-4" />
            Shelves
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={openPeopleSheet}
              aria-label="Edit author and narrator"
              className="glass-thin flex h-9 w-9 items-center justify-center rounded-full hover:text-vetro-orange"
            >
              <UserPen className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              aria-label="Change book cover"
              className="glass-thin flex h-9 w-9 items-center justify-center rounded-full hover:text-vetro-orange"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={async () => {
                const next = !(progress?.finished ?? false);
                await markBookFinished(book.workId, next);
                notify({
                  title: next ? "Marked as listened" : "Marked as unfinished",
                  tone: "success"
                });
              }}
              aria-label="Mark as listened"
              className={`glass-thin flex h-9 w-9 items-center justify-center rounded-full ${
                progress?.finished ? "text-vetro-green" : ""
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void toggleBookFavorite(book.workId)}
              aria-label="Favorite book"
              className={`glass-thin flex h-9 w-9 items-center justify-center rounded-full ${
                book.isFavorite ? "text-vetro-orange" : ""
              }`}
            >
              <Heart className={`h-4 w-4 ${book.isFavorite ? "fill-current" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete book"
              className="glass-thin flex h-9 w-9 items-center justify-center rounded-full text-red-500"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <div className="w-[152px] shrink-0">
            <BookBox3D book={book} mode="flat" size="lg" />
          </div>

          <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left">
            <div className="flex flex-wrap justify-center sm:justify-start items-center gap-1.5">
              {book.seriesTitle && (
                <span className="rounded-full bg-vetro-orange/15 px-2.5 py-0.5 text-xs font-semibold text-vetro-orange">
                  {book.seriesTitle}
                  {book.seriesIndex ? ` #${book.seriesIndex}` : ""}
                </span>
              )}
              {book.year && (
                <span className="rounded-full bg-black/5 dark:bg-white/10 px-2.5 py-0.5 text-xs text-[var(--text-secondary)]">
                  {book.year}
                </span>
              )}
              {totalDurationMs > 0 && (
                <span className="rounded-full bg-black/5 dark:bg-white/10 px-2.5 py-0.5 text-xs text-[var(--text-secondary)]">
                  {formatAudioDuration(totalDurationMs)}
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {book.title}
            </h1>

            <div className="text-sm text-[var(--text-secondary)] space-y-0.5">
              <div>
                Author:{" "}
                <strong className="text-[var(--text-primary)]">
                  {book.authors.join(", ") || "Unknown"}
                </strong>
              </div>
              {narration.narrators.length > 0 && (
                <div>
                  Narrator:{" "}
                  <strong className="text-[var(--text-primary)]">
                    {narration.narrators.join(", ")}
                  </strong>
                </div>
              )}
            </div>

            {book.description && (
              <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]">
                {book.description}
              </p>
            )}

            {/* Primary Play / Pause CTA */}
            {narration.chapters.length > 0 && (
              <div className="pt-1">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={MotionTokens.press}
                  onClick={() => {
                    if (isCurrentBook) {
                      void togglePlayPause();
                    } else {
                      void playBook(book);
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-vetro-orange px-6 py-3 text-sm font-semibold text-white shadow-sm"
                >
                  {isCurrentBook && isPlaying ? (
                    <>
                      <Pause className="h-4 w-4 fill-current" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      <span>
                        {progress && progress.globalMs > 0
                          ? "Resume Listening"
                          : "Listen Now"}
                      </span>
                    </>
                  )}
                </motion.button>
              </div>
            )}
          </div>
        </div>
      </GlassSurface>

      {/* Bookmarks */}
      {bookmarks.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
            <Bookmark className="h-3.5 w-3.5 text-vetro-orange" />
            Bookmarks ({bookmarks.length})
          </h2>
          <div className="overflow-hidden rounded-ios-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--divider-inset)]">
            {bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <button
                  type="button"
                  onClick={() => void playBook(book, bm.chapterIdx, bm.chapterOffsetMs)}
                  className="flex-1 text-left min-w-0 hover:text-vetro-orange"
                >
                  <div className="text-sm font-semibold truncate">{bm.note}</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Chapter {bm.chapterIdx + 1} · {formatAudioDuration(bm.chapterOffsetMs)}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void removeAudiobookBookmark(book.workId, bm.id)}
                  className="p-1.5 text-[var(--text-secondary)] hover:text-red-500"
                  aria-label="Delete bookmark"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Chapters List */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          Chapters ({narration.chapters.length})
        </h2>

        {narration.chapters.length === 0 ? (
          <GlassSurface variant="tier2" radius="md" className="p-5 text-sm text-[var(--text-secondary)]">
            This book was added from catalog search without audio files attached yet.
            Use <strong>Import or connect</strong> on the Bookshelves page to import local
            MP3/M4B files or connect Audiobookshelf/Subsonic.
          </GlassSurface>
        ) : (
          <div className="overflow-hidden rounded-ios-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--divider-inset)]">
            {narration.chapters.map((ch) => {
              const active = isCurrentBook && playingChapterIdx === ch.index;
              return (
                <button
                  key={ch.index}
                  type="button"
                  onClick={() => void playBook(book, ch.index, 0)}
                  className={`ios-row-press flex w-full items-center justify-between gap-3 px-4 py-3 text-left ${
                    active ? "bg-vetro-orange/10" : ""
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        active
                          ? "bg-vetro-orange text-white"
                          : "bg-black/5 dark:bg-white/10 text-[var(--text-secondary)]"
                      }`}
                    >
                      {active && isPlaying ? (
                        <Pause className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                      )}
                    </span>
                    <span
                      className={`text-sm truncate ${
                        active ? "font-bold text-vetro-orange" : "font-medium"
                      }`}
                    >
                      {ch.title}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-xs text-[var(--text-secondary)]">
                    {formatAudioDuration(ch.durationMs)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleCoverUpload(e)}
      />

      {/* Author & Narrator Editor with Swap Button (Vetro v3.4.8) */}
      <SpringBottomSheet
        open={peopleOpen}
        onClose={() => setPeopleOpen(false)}
        title="Author and narrator"
      >
        <div className="space-y-3.5">
          <p className="text-xs text-[var(--text-secondary)]">
            Updating the author moves this book to the matching shelf automatically.
          </p>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              Author(s)
            </label>
            <input
              type="text"
              value={authorDraft}
              onChange={(e) => setAuthorDraft(e.target.value)}
              className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-vetro-orange"
            />
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                const a = authorDraft;
                setAuthorDraft(narratorDraft);
                setNarratorDraft(a);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-vetro-orange/15 px-3.5 py-1.5 text-xs font-semibold text-vetro-orange"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Swap Author &amp; Narrator
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              Narrator(s)
            </label>
            <input
              type="text"
              value={narratorDraft}
              onChange={(e) => setNarratorDraft(e.target.value)}
              className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-vetro-orange"
            />
          </div>

          <button
            type="button"
            onClick={async () => {
              const authors = authorDraft.split(",").map((s) => s.trim()).filter(Boolean);
              const narrators = narratorDraft.split(",").map((s) => s.trim()).filter(Boolean);
              await updateBookPeople(
                book.workId,
                authors.length ? authors : ["Unknown Author"],
                narrators
              );
              setPeopleOpen(false);
              notify({ title: "Author and narrator saved", tone: "success" });
            }}
            className="w-full rounded-full bg-vetro-orange py-3 text-sm font-semibold text-white"
          >
            Save
          </button>
        </div>
      </SpringBottomSheet>

      <SpringPopupDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete audiobook?"
        description={`Removes "${book.title}", its local audio cache, and bookmarks from this browser.`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="flex-1 rounded-ios-sm bg-black/5 dark:bg-white/10 py-2.5 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await deleteAudiobook(book.workId);
                setConfirmDelete(false);
                notify({ title: "Audiobook deleted", tone: "info" });
                router.push("/books");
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

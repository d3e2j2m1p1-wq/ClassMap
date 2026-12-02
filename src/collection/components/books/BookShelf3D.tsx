
import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import type { AudiobookWorkRecord } from "@/types/media";
import { MotionTokens } from "@/theme/motion";

const BOOK_PALETTES = [
  { bg: "from-[#5A240B] to-[#2B1206]", spine: "#3E1706", accent: "#E85002" },
  { bg: "from-[#1F3A4D] to-[#0E1C26]", spine: "#132633", accent: "#D9C3AB" },
  { bg: "from-[#2D3B28] to-[#131B11]", spine: "#1B2618", accent: "#A8C69F" },
  { bg: "from-[#4A1E2B] to-[#200C12]", spine: "#2E121B", accent: "#F16001" },
  { bg: "from-[#3A3022] to-[#19150E]", spine: "#262016", accent: "#D9C3AB" },
  { bg: "from-[#27272E] to-[#121216]", spine: "#1A1A20", accent: "#E85002" }
];

export function paletteForBook(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return BOOK_PALETTES[Math.abs(hash) % BOOK_PALETTES.length];
}

/**
 * Thin 3D perspective book box (cover plane + hinge + spine + cream page edge + contact shadow).
 * Used in <= 3 book shelves (slightly turned) and inside expanded author grids (nearly flat).
 */
export function BookBox3D({
  book,
  mode = "tilted",
  size = "sm"
}: {
  book: AudiobookWorkRecord;
  mode?: "tilted" | "flat";
  size?: "sm" | "lg";
}) {
  const palette = paletteForBook(book.title);
  const wClass = size === "lg" ? "w-full aspect-[2/3]" : "w-[88px] h-[132px]";
  const rotateY = mode === "tilted" ? -16 : -4;

  return (
    <div
      style={{ perspective: "760px" }}
      className={`relative ${size === "lg" ? "w-full" : "shrink-0"}`}
    >
      <motion.div
        whileHover={{ rotateY: mode === "tilted" ? -6 : 0, y: -4 }}
        transition={MotionTokens.sheetPresent}
        style={{
          transformStyle: "preserve-3d",
          transform: `rotateY(${rotateY}deg)`
        }}
        className={`relative ${wClass} rounded-r-[7px] rounded-l-[3px] shadow-[8px_12px_18px_-6px_rgba(0,0,0,0.48)]`}
      >
        {/* Left Spine Edge */}
        <div
          style={{ backgroundColor: palette.spine }}
          className="absolute inset-y-0 left-0 w-[9px] rounded-l-[3px] border-r border-black/40"
        />

        {/* Right Cream Page Block Edge */}
        <div
          className="absolute inset-y-[3px] -right-[4px] w-[5px] rounded-r-[2px] bg-gradient-to-r from-[#E6D9C6] via-[#F7EFE2] to-[#D4C4AE] shadow-inner"
          style={{ transform: "translateZ(-2px)" }}
        />

        {/* Front Cover Plane */}
        <div
          className={`relative h-full w-full overflow-hidden rounded-r-[7px] rounded-l-[3px] bg-gradient-to-br ${palette.bg} text-white`}
        >
          {book.coverUrl ? (
            <img
              src={book.coverUrl}
              alt={book.title}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col justify-between p-2.5 pl-4">
              <div
                className="h-1 w-7 rounded-full"
                style={{ backgroundColor: palette.accent }}
              />
              <div className="space-y-1">
                <div className="text-[11px] font-bold leading-tight line-clamp-3">
                  {book.title}
                </div>
                <div className="text-[9px] text-white/65 truncate">
                  {book.authors[0]}
                </div>
              </div>
            </div>
          )}

          {/* Book Binding Hinge Crease */}
          <div className="pointer-events-none absolute inset-y-0 left-[8px] w-[3px] bg-gradient-to-r from-black/45 via-white/15 to-transparent" />
        </div>
      </motion.div>

      {/* Contact Shadow on Shelf Line */}
      <div className="mx-auto mt-1 h-[5px] w-[86%] rounded-full bg-black/35 blur-[3px]" />
    </div>
  );
}

/**
 * Spine-out standing book used on shelves with > 3 books (Vetro v3.6.3/v3.6.4).
 */
function SpineBook({ book }: { book: AudiobookWorkRecord }) {
  const palette = paletteForBook(book.title);
  return (
    <Link
      href={`/books/${book.workId}`}
      title={`${book.title} — ${book.authors.join(", ")}`}
      className="group relative shrink-0 flex flex-col items-center"
    >
      <motion.div
        whileHover={{ y: -6 }}
        transition={MotionTokens.press}
        style={{ backgroundColor: palette.spine }}
        className="relative h-[138px] w-[34px] overflow-hidden rounded-[4px] border border-white/12 shadow-[3px_6px_12px_rgba(0,0,0,0.42)] flex items-center justify-center"
      >
        {/* Subtle tinted cover bleed through spine shade */}
        {book.coverUrl && (
          <img
            src={book.coverUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-luminosity"
          />
        )}
        <div
          className="absolute top-2 inset-x-1.5 h-[3px] rounded-full"
          style={{ backgroundColor: palette.accent }}
        />
        <span
          style={{ writingMode: "vertical-rl" }}
          className="relative z-10 max-h-[108px] truncate text-[10.5px] font-bold tracking-wide text-white/95 rotate-180"
        >
          {book.title}
        </span>
      </motion.div>
    </Link>
  );
}

interface AuthorShelfCardProps {
  author: string;
  books: AudiobookWorkRecord[];
  onOpenShelf: () => void;
}

export function AuthorShelfCard({
  author,
  books,
  onOpenShelf
}: AuthorShelfCardProps) {
  const isSpineMode = books.length > 3;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={MotionTokens.standard}
      className="overflow-hidden rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 shadow-ios-card space-y-3"
    >
      {/* Author Header */}
      <button
        type="button"
        onClick={onOpenShelf}
        className="flex w-full items-center justify-between gap-2 text-left group"
      >
        <div className="min-w-0">
          <h3 className="text-base font-bold truncate group-hover:text-vetro-orange transition-colors">
            {author}
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            {books.length} {books.length === 1 ? "book" : "books"} ·{" "}
            {isSpineMode ? "Spine shelf" : "Cover display"}
          </p>
        </div>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/5 dark:bg-white/10 text-[var(--text-secondary)] group-hover:text-vetro-orange">
          <ChevronRight className="h-4 w-4" />
        </span>
      </button>

      {/* Books standing on shelf line */}
      <div className="relative pt-2">
        {isSpineMode ? (
          <div className="flex items-end gap-1.5 overflow-x-auto pb-1.5 no-scrollbar px-1">
            {books.map((book) => (
              <SpineBook key={book.workId} book={book} />
            ))}
          </div>
        ) : (
          <div className="flex items-end justify-start gap-4 overflow-x-auto pb-1 no-scrollbar px-1">
            {books.map((book) => (
              <Link key={book.workId} href={`/books/${book.workId}`} className="shrink-0">
                <BookBox3D book={book} mode="tilted" size="sm" />
              </Link>
            ))}
          </div>
        )}

        {/* Physical Shelf Plank Line */}
        <div className="h-[6px] w-full rounded-full bg-gradient-to-b from-black/15 to-black/5 dark:from-white/18 dark:to-white/5" />
      </div>
    </motion.div>
  );
}


import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Heart, MoreHorizontal, Pencil, Copy, Trash2, Lock } from "lucide-react";
import {
  MEDIA_TYPE_LABELS,
  RatingScale,
  WATCH_STATUS_META,
  effectiveWatchStatus,
  type MediaType,
  type TitleItem
} from "@/types/media";
import { MotionTokens } from "@/theme/motion";

const FALLBACK_GRADIENTS: Record<MediaType, string> = {
  ANIME: "from-[#3A1E0D] via-[#1F120A] to-[#0B0B0D]",
  MOVIE: "from-[#282B36] via-[#171920] to-[#090A0D]",
  SERIES: "from-[#382C1E] via-[#1E1810] to-[#0B0A08]",
  MANGA: "from-[#173B30] via-[#0F241D] to-[#08120F]"
};

interface TitleCardProps {
  item: TitleItem;
  rankIndex?: number;
  compact?: boolean;
  onToggleFavorite: (item: TitleItem) => void;
  onEdit: (item: TitleItem) => void;
  onCopyTitle: (item: TitleItem) => void;
  onDelete: (item: TitleItem) => void;
  onMoveToSecret?: (item: TitleItem) => void;
}

export function TitleCard({
  item,
  rankIndex,
  compact = false,
  onToggleFavorite,
  onEdit,
  onCopyTitle,
  onDelete,
  onMoveToSecret
}: TitleCardProps) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  const posterSrc =
    item.coverDataUrl || (item.imagePath?.startsWith("http") ? item.imagePath : null);
  const status = effectiveWatchStatus(item);
  const statusMeta = WATCH_STATUS_META[status];

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={MotionTokens.standard}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenuOpen((v) => !v);
      }}
      className={`group relative overflow-hidden rounded-ios-md shadow-ios-card select-none ${
        compact ? "w-[172px] sm:w-[192px] shrink-0 aspect-[3/4.2]" : "aspect-[3/4.1] w-full"
      } bg-gradient-to-br ${FALLBACK_GRADIENTS[item.mediaType]}`}
    >
      {/* Full-bleed poster */}
      {posterSrc && (
        <img
          src={posterSrc}
          alt={item.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      )}

      {/* Adaptive top/bottom legibility gradient */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/35" />

      {/* Top Overlay Badges */}
      <div className="relative z-10 flex items-start justify-between gap-1.5 p-2.5">
        <div className="flex flex-wrap items-center gap-1">
          {rankIndex !== undefined && (
            <span className="rounded-full bg-vetro-orange px-2 py-0.5 text-[10px] font-black text-white shadow-sm">
              #{rankIndex + 1}
            </span>
          )}
          <span className="rounded-full bg-black/45 backdrop-blur-md px-2 py-0.5 text-[10px] font-semibold text-white">
            {MEDIA_TYPE_LABELS[item.mediaType]}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {item.rating > 0 && (
            <span className="rounded-full bg-vetro-orange/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
              ★ {RatingScale.format(item.rating)}
            </span>
          )}
          <button
            type="button"
            aria-label={`Actions for ${item.title}`}
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-black/45 backdrop-blur-md text-white hover:bg-black/65"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Title & Metadata */}
      <div
        onClick={() => router.push(`/title/${item.id}`)}
        className="absolute inset-x-0 bottom-0 z-10 cursor-pointer p-3 space-y-1 text-white"
      >
        <div className="flex items-center gap-1.5">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur-md ${statusMeta.colorClass}`}>
            {statusMeta.label}
          </span>
          {item.isFavorite && rankIndex === undefined && (
            <Heart className="h-3.5 w-3.5 fill-vetro-orangeBright text-vetro-orangeBright" />
          )}
        </div>
        <h3 className="text-sm font-bold leading-snug line-clamp-2 drop-shadow-sm">
          {item.title}
        </h3>
        <div className="flex items-center justify-between gap-2 text-[11px] text-white/75">
          <span className="truncate">
            {item.episodes > 0
              ? `${item.episodes} ${item.mediaType === "MANGA" ? "ch" : "ep"}`
              : item.tags[0] || "Tracked"}
            {item.releaseYear ? ` · ${item.releaseYear}` : ""}
          </span>
          {item.pendingSync === 1 && (
            <span className="shrink-0 text-[9px] uppercase tracking-wider text-orange-300">
              Local
            </span>
          )}
        </div>
      </div>

      {/* Floating Frosted Context Menu (Vetro Bonus Pattern: menuPop spring) */}
      <AnimatePresence>
        {menuOpen && (
          <>
            <div
              onClick={() => setMenuOpen(false)}
              className="absolute inset-0 z-20 bg-black/35 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.72, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: -6 }}
              transition={MotionTokens.menuPop}
              style={{ transformOrigin: "top right" }}
              className="absolute right-2 top-11 z-30 w-40 overflow-hidden rounded-[16px] glass-thick text-[var(--text-primary)] shadow-ios-popover divide-y divide-[var(--divider-inset)]"
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onToggleFavorite(item);
                }}
                className="ios-row-press flex w-full items-center gap-2.5 px-3 py-2.5 text-xs font-medium"
              >
                <Heart
                  className={`h-3.5 w-3.5 ${
                    item.isFavorite ? "fill-vetro-orange text-vetro-orange" : ""
                  }`}
                />
                <span>{item.isFavorite ? "Unfavorite" : "Favorite"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onEdit(item);
                }}
                className="ios-row-press flex w-full items-center gap-2.5 px-3 py-2.5 text-xs font-medium"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit title</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onCopyTitle(item);
                }}
                className="ios-row-press flex w-full items-center gap-2.5 px-3 py-2.5 text-xs font-medium"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy title</span>
              </button>
              {onMoveToSecret && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onMoveToSecret(item);
                  }}
                  className="ios-row-press flex w-full items-center gap-2.5 px-3 py-2.5 text-xs font-medium"
                >
                  <Lock className="h-3.5 w-3.5 text-vetro-orange" />
                  <span>Secret folder</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete(item);
                }}
                className="ios-row-press flex w-full items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-red-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

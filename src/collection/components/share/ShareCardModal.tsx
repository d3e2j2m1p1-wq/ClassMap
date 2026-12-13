
import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Download,
  Share2,
  SlidersHorizontal,
  MessageCircle,
  User
} from "lucide-react";
import { SpringBottomSheet } from "@/components/ui/SpringModal";
import {
  MEDIA_TYPE_LABELS,
  RatingScale,
  WATCH_STATUS_META,
  effectiveWatchStatus,
  type TitleItem
} from "@/types/media";
import { renderShareCardToCanvas } from "@/lib/share/renderShareCard";
import { useVetroTheme } from "@/components/providers/ThemeProvider";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { MotionTokens } from "@/theme/motion";
import { TwinOrbit } from "@/components/ui/twin-orbit";

const NICK_STORAGE_KEY = "vetro_share_nickname";

interface ShareCardModalProps {
  open: boolean;
  item: TitleItem;
  effectiveRating: number;
  watchedCount: number;
  totalUnits: number;
  currentUnitLabel: string | null;
  cleanedDescription: string;
  cardComment: string;
  onEditComment: () => void;
  onClose: () => void;
}

export function ShareCardModal({
  open,
  item,
  effectiveRating,
  watchedCount,
  totalUnits,
  currentUnitLabel,
  cleanedDescription,
  cardComment,
  onEditComment,
  onClose
}: ShareCardModalProps) {
  const { resolvedTheme } = useVetroTheme();
  const { notify } = useMiniNotification();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [nickname, setNickname] = useState("");
  const [editingNick, setEditingNick] = useState(false);
  const [minimal, setMinimal] = useState(false);
  const [showComment, setShowComment] = useState(true);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(NICK_STORAGE_KEY);
    if (saved) setNickname(saved);
  }, []);

  const saveNickname = (next: string) => {
    const clean = next.slice(0, 28);
    setNickname(clean);
    localStorage.setItem(NICK_STORAGE_KEY, clean);
  };

  const posterSrc =
    item.coverDataUrl || (item.imagePath?.startsWith("http") ? item.imagePath : null);
  const unitShort = item.mediaType === "MANGA" ? "ch." : "ep.";
  const status = effectiveWatchStatus(item);

  const progressText =
    totalUnits > 0
      ? `${watchedCount} / ${totalUnits} ${unitShort}`
      : watchedCount > 0
      ? `${watchedCount} ${unitShort}`
      : null;

  const fraction =
    totalUnits > 0 ? Math.min(1, watchedCount / totalUnits) : null;
  const progressPercent =
    fraction !== null ? Math.round(fraction * 100) : null;

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    let cancelled = false;
    setRendering(true);

    const noteSource = item.comment.trim() || cleanedDescription.trim() || null;

    void renderShareCardToCanvas(canvasRef.current, {
      nick: nickname,
      typeLabel: MEDIA_TYPE_LABELS[item.mediaType],
      year: item.releaseYear ? String(item.releaseYear) : "",
      statusLabel: WATCH_STATUS_META[status].label,
      title: item.title,
      progressText,
      progressPercent,
      fraction,
      ratingText:
        effectiveRating > 0 ? `★ ${RatingScale.format(effectiveRating)}/10` : null,
      currentUnit: currentUnitLabel,
      note: noteSource,
      noteQuoted: Boolean(item.comment.trim()),
      genres: item.tags.length > 0 ? item.tags.slice(0, 4).join(" · ") : null,
      comment: showComment && cardComment.trim() ? cardComment.trim() : null,
      minimal,
      dark: resolvedTheme === "dark",
      posterUrl: posterSrc
    }).finally(() => {
      if (!cancelled) setRendering(false);
    });

    return () => {
      cancelled = true;
    };
  }, [
    open,
    item,
    nickname,
    minimal,
    showComment,
    cardComment,
    resolvedTheme,
    posterSrc,
    effectiveRating,
    progressText,
    progressPercent,
    fraction,
    currentUnitLabel,
    cleanedDescription,
    status
  ]);

  const exportBlob = async (): Promise<Blob | null> => {
    if (!canvasRef.current) return null;
    return new Promise((resolve) => {
      canvasRef.current?.toBlob((b) => resolve(b), "image/png");
    });
  };

  const handleSavePng = async () => {
    const blob = await exportBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = item.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    a.href = url;
    a.download = `vetro-${slug || "card"}.png`;
    a.click();
    URL.revokeObjectURL(url);
    notify({ title: "Saved PNG card", tone: "success" });
  };

  const handleWebShare = async () => {
    const blob = await exportBlob();
    if (!blob) return;
    const file = new File([blob], "vetro-now-watching.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: item.title,
          text: `${item.title} — in my ClassMap collection`,
          files: [file]
        });
        return;
      } catch {
        // User cancelled or share unsupported — fall through cleanly
        return;
      }
    }
    await handleSavePng();
  };

  return (
    <SpringBottomSheet open={open} onClose={onClose} title="Now watching card">
      <div className="space-y-4">
        {/* Live Canvas Preview */}
        <div className="relative flex justify-center rounded-[22px] bg-black/10 dark:bg-white/5 p-2.5 overflow-hidden">
          {rendering && (
            <div className="absolute right-4 top-4 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white">
              <TwinOrbit size="sm" />
            </div>
          )}
          <motion.canvas
            layout
            ref={canvasRef}
            transition={MotionTokens.sheetPresent}
            className="w-full max-w-[340px] h-auto rounded-[18px] shadow-ios-popover"
          />
        </div>

        {/* Round Icon Controls + Nickname */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={MotionTokens.press}
              onClick={() => setMinimal((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                minimal
                  ? "bg-black/10 dark:bg-white/10 text-[var(--text-primary)]"
                  : "bg-vetro-orange/15 text-vetro-orange"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {minimal ? "Minimal" : "Full Data"}
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={MotionTokens.press}
              onClick={() => {
                if (!cardComment.trim()) {
                  onEditComment();
                } else {
                  setShowComment((v) => !v);
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                showComment && cardComment.trim()
                  ? "bg-vetro-orange/15 text-vetro-orange"
                  : "bg-black/10 dark:bg-white/10 text-[var(--text-secondary)]"
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              {cardComment.trim()
                ? showComment
                  ? "Bubble On"
                  : "Bubble Off"
                : "+ Bubble"}
            </motion.button>
          </div>

          <button
            type="button"
            onClick={() => setEditingNick((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full bg-black/5 dark:bg-white/10 px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <User className="h-3.5 w-3.5 text-vetro-orange" />
            <span>{nickname || "Set Nickname"}</span>
          </button>
        </div>

        {editingNick && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={28}
              value={nickname}
              onChange={(e) => saveNickname(e.target.value)}
              placeholder="Your nickname on the card…"
              className="flex-1 rounded-full bg-black/5 dark:bg-white/10 px-4 py-2 text-xs outline-none focus:ring-2 focus:ring-vetro-orange"
            />
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              {28 - nickname.length}
            </span>
          </div>
        )}

        {/* Export / Share Buttons */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={MotionTokens.press}
            onClick={() => void handleSavePng()}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-black/5 dark:bg-white/10 py-3 text-sm font-semibold"
          >
            <Download className="h-4 w-4 text-vetro-orange" />
            Save PNG
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={MotionTokens.press}
            onClick={() => void handleWebShare()}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-vetro-orange py-3 text-sm font-semibold text-white shadow-sm"
          >
            <Share2 className="h-4 w-4" />
            Share
          </motion.button>
        </div>
      </div>
    </SpringBottomSheet>
  );
}

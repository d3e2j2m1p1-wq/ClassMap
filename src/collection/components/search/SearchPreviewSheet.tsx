
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2, Plus, Sparkles, BookOpen } from "lucide-react";
import { SpringBottomSheet } from "@/components/ui/SpringModal";
import {
  MEDIA_TYPE_LABELS,
  RatingScale,
  type SearchResultItem,
  type TitleItem
} from "@/types/media";
import { createTitle } from "@/db/titleRepository";
import { MotionTokens } from "@/theme/motion";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { AttachFiles, emptyPicked } from "@/components/files/AttachFiles";
import { attachToTitle, kindFor, nothing } from "@/lib/files/sources";

interface SearchPreviewSheetProps {
  item: SearchResultItem | null;
  existingMatch: TitleItem | null;
  onClose: () => void;
}

export function SearchPreviewSheet({
  item,
  existingMatch,
  onClose
}: SearchPreviewSheetProps) {
  const router = useRouter();
  const { notify } = useMiniNotification();
  const [addedId, setAddedId] = useState<string | null>(null);
  const [addPhase, setAddPhase] = useState<"idle" | "saving" | "wave" | "added">("idle");
  const [picked, setPicked] = useState(emptyPicked);

  useEffect(() => {
    setAddPhase(existingMatch ? "added" : "idle");
    setAddedId(existingMatch?.id ?? null);
    setPicked(emptyPicked());
  }, [item?.key, existingMatch]);

  const handleAdd = async () => {
    if (!item || addPhase !== "idle") return;
    setAddPhase("saving");

    const created = await createTitle({
      title: item.title,
      mediaType: item.mediaType,
      episodes: item.episodes,
      rating: 0,
      tags: item.genres,
      comment: item.description.slice(0, 320),
      imagePath: item.posterUrl,
      releaseYear: item.releaseYear,
      anilistId: item.anilistId,
      malId: item.malId,
      shikimoriId: item.shikimoriId,
      tmdbId: item.tmdbId,
      imdbId: item.imdbId
    });

    let kept = "";
    if (!nothing(picked)) {
      try { kept = await attachToTitle(created.id, item.mediaType, picked); }
      catch { notify({ title: "The files couldn't be saved", subtitle: "The device may be out of space.", tone: "error", expanded: true }); }
    }

    // NameDrop-inspired pull & lens wave shimmer (Vetro v3.6.4)
    setAddedId(created.id);
    setAddPhase("wave");
    setTimeout(() => {
      setAddPhase("added");
      notify({
        title: "Added to Collection",
        tag: MEDIA_TYPE_LABELS[item.mediaType],
        subtitle: kept ? `${item.title}, with ${kept}` : item.title,
        tone: "success",
        expanded: true
      });
    }, 520);
  };

  return (
    <SpringBottomSheet open={Boolean(item)} onClose={onClose}>
      {item && (
        <motion.div
          animate={
            addPhase === "wave"
              ? { y: -8, filter: "blur(3px) brightness(1.12)" }
              : { y: 0, filter: "blur(0px) brightness(1)" }
          }
          transition={MotionTokens.sheetPresent}
          className="relative space-y-4 overflow-hidden"
        >
          {/* NameDrop lens wave sweep */}
          <AnimatePresence>
            {addPhase === "wave" && (
              <motion.div
                initial={{ y: "-120%", opacity: 0.9 }}
                animate={{ y: "140%", opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.55, ease: "easeOut" }}
                className="pointer-events-none absolute inset-x-0 top-0 z-30 h-32 bg-gradient-to-b from-vetro-orange/45 via-white/35 to-transparent blur-xl"
              />
            )}
          </AnimatePresence>

          {/* Header Poster + Metadata */}
          <div className="flex gap-4">
            <div className="relative h-36 w-24 shrink-0 overflow-hidden rounded-ios-sm bg-gradient-to-br from-[#3A1E0D] to-[#121212] shadow-ios-card">
              {item.posterUrl ? (
                <img
                  src={item.posterUrl}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-vetro-orange/60">
                  <Sparkles className="h-6 w-6" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-vetro-orange/15 px-2.5 py-0.5 text-[11px] font-semibold text-vetro-orange">
                  {item.isBook ? "Book" : MEDIA_TYPE_LABELS[item.mediaType]}
                </span>
                <span className="rounded-full bg-black/5 dark:bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  {item.source}
                </span>
                {item.rating > 0 && (
                  <span className="rounded-full bg-vetro-orange px-2 py-0.5 text-[11px] font-bold text-white">
                    ★ {RatingScale.format(item.rating)}
                  </span>
                )}
              </div>

              <h3 className="text-lg font-bold leading-snug">{item.title}</h3>

              {item.altTitle && (
                <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
                  {item.altTitle}
                </p>
              )}

              <div className="text-xs text-[var(--text-secondary)] pt-0.5">
                {item.releaseYear ? `${item.releaseYear}` : "Year unknown"}
                {item.episodes > 0
                  ? ` · ${item.episodes} ${item.mediaType === "MANGA" ? "chapters" : "episodes"}`
                  : ""}
              </div>
            </div>
          </div>

          {/* Genres */}
          {item.genres.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {item.genres.map((g) => (
                <span
                  key={g}
                  className="rounded-full bg-black/5 dark:bg-white/10 px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]"
                >
                  {g}
                </span>
              ))}
            </div>
          )}

          {/* Description */}
          {item.description && (
            <div className="rounded-ios-md bg-black/5 dark:bg-white/5 p-3.5 text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)] max-h-44 overflow-y-auto whitespace-pre-line">
              {item.description}
            </div>
          )}

          {/* your own files for it, from this computer, Google Drive or a link */}
          {addPhase === "idle" && <AttachFiles kind={item.isBook ? "audio" : kindFor(item.mediaType)} value={picked} onChange={setPicked} />}

          {/* Animated "+ Add" Pill or Book Phase 4 Notice */}
          <div className="pt-1">
            {item.isBook ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={MotionTokens.press}
                disabled={addPhase !== "idle"}
                onClick={async () => {
                  setAddPhase("saving");
                  try {
                    const { addToClassShelf } = await import("../../../library/quickadd.js");
                    const { tracks } = await addToClassShelf(item, picked.files);
                    notify({ title: "Added to the Class shelf", subtitle: tracks ? `${item.title}, with ${tracks} audio file${tracks === 1 ? "" : "s"}` : item.title, tone: "success", expanded: true });
                    onClose();
                    router.push("/books");
                  } catch {
                    setAddPhase("idle");
                    notify({ title: "The book couldn't be saved", subtitle: "The device may be out of space.", tone: "error", expanded: true });
                  }
                }}
                className="relative overflow-hidden flex w-full items-center justify-center gap-2 rounded-full bg-vetro-orange py-3 text-sm font-semibold text-white shadow-sm vetro-pill-glint"
              >
                {addPhase === "saving" ? <Loader2 className="h-5 w-5 animate-spin" /> : <><BookOpen className="h-4 w-4" /><span>Add to the Class shelf</span></>}
              </motion.button>
            ) : (
              <motion.button
                type="button"
                disabled={addPhase === "saving" || addPhase === "wave"}
                whileTap={addPhase === "idle" ? { scale: 0.96 } : undefined}
                transition={MotionTokens.press}
                onClick={() => {
                  if (addPhase === "added" && (addedId || existingMatch?.id)) {
                    onClose();
                    router.push(`/title/${addedId || existingMatch?.id}`);
                  } else {
                    void handleAdd();
                  }
                }}
                className={`relative overflow-hidden flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold shadow-sm transition-colors ${
                  addPhase === "added" || addPhase === "wave"
                    ? "bg-vetro-green text-white"
                    : "bg-vetro-orange text-white vetro-pill-glint"
                }`}
              >
                {addPhase === "idle" && (
                  <>
                    <Plus className="h-4 w-4 stroke-[2.6]" />
                    <span>Add to Collection</span>
                  </>
                )}
                {addPhase === "saving" && (
                  <Loader2 className="h-5 w-5 animate-spin" />
                )}
                {(addPhase === "wave" || addPhase === "added") && (
                  <motion.span
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={MotionTokens.menuPop}
                    className="inline-flex items-center gap-1.5"
                  >
                    <Check className="h-4 w-4 stroke-[2.8]" />
                    <span>Open Title Page</span>
                  </motion.span>
                )}
              </motion.button>
            )}
          </div>
        </motion.div>
      )}
    </SpringBottomSheet>
  );
}

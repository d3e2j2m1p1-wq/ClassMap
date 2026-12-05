
import React, { useEffect, useRef, useState } from "react";
import { ImagePlus, Link2, Trash2 } from "lucide-react";
import { SpringBottomSheet } from "@/components/ui/SpringModal";
import {
  MEDIA_TYPES,
  MEDIA_TYPE_LABELS,
  WATCH_STATUSES,
  WATCH_STATUS_META,
  type MediaType,
  type TitleItem,
  type WatchStatus
} from "@/types/media";
import { createTitle, updateTitle } from "@/db/titleRepository";
import { compressCoverFile } from "@/lib/imageCompress";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { AttachFiles, emptyPicked } from "@/components/files/AttachFiles";
import { attachToTitle, kindFor, nothing } from "@/lib/files/sources";

interface QuickTitleSheetProps {
  open: boolean;
  editing: TitleItem | null;
  onClose: () => void;
}

export function QuickTitleSheet({ open, editing, onClose }: QuickTitleSheetProps) {
  const { notify } = useMiniNotification();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState("");
  const [mediaType, setMediaType] = useState<MediaType>("ANIME");
  const [episodes, setEpisodes] = useState("12");
  const [rating, setRating] = useState("0");
  const [watchStatus, setWatchStatus] = useState<WatchStatus | "AUTO">("AUTO");
  const [tagsText, setTagsText] = useState("");
  const [comment, setComment] = useState("");
  const [releaseYear, setReleaseYear] = useState("");
  const [imdbId, setImdbId] = useState("");
  const [imagePath, setImagePath] = useState("");
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState(emptyPicked);

  // Clean state hydration (v3.6.5: new form never inherits previous cover; IMDb ID survives)
  useEffect(() => {
    if (!open) return;
    setPendingBlob(null);
    setPicked(emptyPicked());
    if (editing) {
      setTitle(editing.title);
      setMediaType(editing.mediaType);
      setEpisodes(String(editing.episodes));
      setRating(String(editing.rating));
      setWatchStatus(editing.watchStatus ?? "AUTO");
      setTagsText(editing.tags.join(", "));
      setComment(editing.comment);
      setReleaseYear(editing.releaseYear ? String(editing.releaseYear) : "");
      setImdbId(editing.imdbId ?? "");
      setImagePath(editing.imagePath ?? "");
      setCoverDataUrl(editing.coverDataUrl ?? null);
      setIsFavorite(editing.isFavorite);
    } else {
      setTitle("");
      setMediaType("ANIME");
      setEpisodes("12");
      setRating("0");
      setWatchStatus("AUTO");
      setTagsText("");
      setComment("");
      setReleaseYear("");
      setImdbId("");
      setImagePath("");
      setCoverDataUrl(null);
      setIsFavorite(false);
    }
  }, [open, editing]);

  const handleCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl, blob } = await compressCoverFile(file);
      setCoverDataUrl(dataUrl);
      setPendingBlob(blob);
      setImagePath("");
    } catch (err) {
      notify({
        title: "Cover error",
        subtitle: err instanceof Error ? err.message : "Could not process image",
        tone: "error",
        expanded: true
      });
    } finally {
      e.target.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);

    try {
      const parsedTags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const parsedYear = releaseYear.trim() ? Number(releaseYear) : null;

      let finalImagePath = imagePath.trim() || null;

      const payload = {
        title: title.trim(),
        mediaType,
        episodes: Number(episodes) || 0,
        rating: Number(rating) || 0,
        watchStatus: watchStatus === "AUTO" ? null : watchStatus,
        tags: parsedTags,
        comment,
        releaseYear: Number.isFinite(parsedYear) ? parsedYear : null,
        imdbId: imdbId.trim() || null,
        imagePath: finalImagePath,
        coverDataUrl,
        isFavorite
      };

      let id: string;
      if (editing) { await updateTitle(editing.id, payload); id = editing.id; }
      else id = (await createTitle(payload)).id;
      let kept = "";
      if (!nothing(picked)) {
        try { kept = await attachToTitle(id, mediaType, picked); }
        catch { notify({ title: "The files couldn't be saved", subtitle: "The device may be out of space.", tone: "error", expanded: true }); }
      }
      notify({ title: editing ? "Title updated" : "Added to collection", subtitle: kept ? `With ${kept}, kept on this device` : undefined, tone: "success", expanded: !!kept });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const previewSrc =
    coverDataUrl || (imagePath.startsWith("http") ? imagePath : null);

  return (
    <SpringBottomSheet
      open={open}
      onClose={onClose}
      title={editing ? "Edit title" : "Add a title"}
    >
      <form onSubmit={handleSave} className="space-y-3.5">
        {/* Cover Picker Row */}
        <div className="flex items-center gap-3.5">
          <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-ios-sm bg-gradient-to-br from-[#262626] to-[#3A1E0D] border border-[var(--border-subtle)] flex items-center justify-center">
            {previewSrc ? (
              <img
                src={previewSrc}
                alt="Cover preview"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <ImagePlus className="h-5 w-5 text-vetro-orange/80" />
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full bg-vetro-orange/15 px-3 py-1.5 text-xs font-semibold text-vetro-orange"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Upload cover
              </button>
              {(coverDataUrl || imagePath) && (
                <button
                  type="button"
                  onClick={() => {
                    setCoverDataUrl(null);
                    setImagePath("");
                    setPendingBlob(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-black/5 dark:bg-white/10 px-2.5 py-1.5 text-xs text-[var(--text-secondary)]"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </button>
              )}
            </div>
            <div className="relative">
              <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="url"
                value={imagePath}
                onChange={(e) => {
                  setImagePath(e.target.value);
                  if (e.target.value) setCoverDataUrl(null);
                }}
                placeholder="Or paste cover image URL…"
                className="w-full rounded-ios-xs bg-black/5 dark:bg-white/10 pl-8 pr-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-vetro-orange"
              />
            </div>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handleCoverFile(e)}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
            Title
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Frieren: Beyond Journey's End"
            className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-vetro-orange"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
            Type
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {MEDIA_TYPES.map((mt) => (
              <button
                key={mt}
                type="button"
                onClick={() => setMediaType(mt)}
                className={
                  mediaType === mt
                    ? "rounded-ios-sm bg-vetro-orange py-2 text-xs font-semibold text-white shadow-sm"
                    : "rounded-ios-sm bg-black/5 dark:bg-white/10 py-2 text-xs font-medium text-[var(--text-secondary)]"
                }
              >
                {MEDIA_TYPE_LABELS[mt]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              {mediaType === "MANGA" ? "Chapters" : "Episodes"}
            </label>
            <input
              type="number"
              min={0}
              value={episodes}
              onChange={(e) => setEpisodes(e.target.value)}
              className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vetro-orange"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              Rating (0–10)
            </label>
            <input
              type="number"
              min={0}
              max={10}
              step={0.1}
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vetro-orange"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              Year
            </label>
            <input
              type="number"
              min={1900}
              max={2100}
              value={releaseYear}
              onChange={(e) => setReleaseYear(e.target.value)}
              placeholder="2026"
              className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-vetro-orange"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              Status
            </label>
            <select
              value={watchStatus}
              onChange={(e) => setWatchStatus(e.target.value as WatchStatus | "AUTO")}
              className="w-full rounded-ios-sm bg-black/5 dark:bg-[#262626] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-vetro-orange"
            >
              <option value="AUTO">Auto (starts as Not started)</option>
              {WATCH_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {WATCH_STATUS_META[st].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              IMDb ID (optional)
            </label>
            <input
              type="text"
              value={imdbId}
              onChange={(e) => setImdbId(e.target.value)}
              placeholder="tt15239678"
              data-no-i18n
              className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-vetro-orange"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
            Genres and tags (separated by commas)
          </label>
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="Fantasy, Adventure, Drama"
            className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-vetro-orange"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
            Personal note
          </label>
          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Thoughts, dub studio preference, or where you left off..."
            className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-vetro-orange resize-none"
          />
        </div>

        <label className="flex items-center justify-between rounded-ios-sm bg-black/5 dark:bg-white/5 px-3.5 py-2.5 cursor-pointer">
          <span className="text-sm font-medium">Pin to favorites</span>
          <input
            type="checkbox"
            checked={isFavorite}
            onChange={(e) => setIsFavorite(e.target.checked)}
            className="h-4 w-4 accent-[#E85002]"
          />
        </label>

        <AttachFiles kind={kindFor(mediaType)} value={picked} onChange={setPicked} />

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-full bg-vetro-orange py-3 text-sm font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
        >
          {saving ? "Saving…" : editing ? "Save Changes" : "Add to Collection"}
        </button>
      </form>
    </SpringBottomSheet>
  );
}

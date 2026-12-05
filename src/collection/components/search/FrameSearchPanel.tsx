
import React, { useRef, useState } from "react";
import { motion } from "framer-motion";
import { Upload, Link2, Loader2, Film, Sparkles, Check } from "lucide-react";
import type { SearchResultItem, TitleItem, TraceMoeMatch } from "@/types/media";
import { findDuplicateInCollection } from "@/lib/search/duplicateRule";
import { MotionTokens } from "@/theme/motion";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";

interface FrameSearchPanelProps {
  collection: TitleItem[];
  onSelectMatch: (item: SearchResultItem) => void;
}

function formatTimestamp(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function toSearchResult(m: TraceMoeMatch): SearchResultItem {
  return {
    key: `tracemoe-${m.anilistId}`,
    source: `trace.moe · ${m.similarity}%`,
    title: m.title,
    altTitle: m.altTitle,
    titleEn: m.title,
    titleRu: null,
    posterUrl: m.posterUrl,
    mediaType: "ANIME",
    episodes: m.episodes,
    rating: m.rating,
    releaseYear: m.releaseYear,
    genres: m.genres,
    description: m.description,
    anilistId: m.anilistId,
    malId: m.malId,
    shikimoriId: null,
    tmdbId: null,
    imdbId: null
  };
}

export function FrameSearchPanel({
  collection,
  onSelectMatch
}: FrameSearchPanelProps) {
  const { notify } = useMiniNotification();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<TraceMoeMatch[]>([]);

  const searchFile = async (file: File) => {
    setError(null);
    setLoading(true);
    setMatches([]);
    setPreviewSrc(URL.createObjectURL(file));

    try {
      const form = new FormData();
      form.append("image", file);
      const res = await fetch("/api/vetro/tracemoe", { method: "POST", body: form });
      const data = (await res.json()) as { matches?: TraceMoeMatch[]; error?: string };
      if (!res.ok || data.error) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setMatches(data.matches ?? []);
      if ((data.matches ?? []).length === 0) {
        setError("No anime scenes matched that frame.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Frame search failed.";
      setError(msg);
      notify({ title: "Frame search didn't work", subtitle: msg, tone: "error", expanded: true });
    } finally {
      setLoading(false);
    }
  };

  const searchByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrl.trim()) return;
    setError(null);
    setLoading(true);
    setMatches([]);
    setPreviewSrc(imageUrl.trim());

    try {
      const res = await fetch("/api/vetro/tracemoe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: imageUrl.trim() })
      });
      const data = (await res.json()) as { matches?: TraceMoeMatch[]; error?: string };
      if (!res.ok || data.error) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setMatches(data.matches ?? []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Frame search failed.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Vetro Warm Gradient Frame Drop Zone (v3.4.9 style) */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          if (f && f.type.startsWith("image/")) void searchFile(f);
        }}
        className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#3A1E0D] via-[#22120A] to-[#121214] p-6 text-white border border-vetro-orange/25 shadow-ios-card"
      >
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="flex-1 space-y-2.5 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-vetro-orange/25 px-3 py-1 text-xs font-semibold text-orange-200">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Powered by trace.moe</span>
            </div>
            <h2 className="text-xl font-bold tracking-tight">
              Search Anime by Frame
            </h2>
            <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
              Drop or choose an anime screenshot to identify the exact series,
              episode, and timestamp — then add it straight to your collection.
            </p>
            <div className="pt-1 flex flex-wrap justify-center sm:justify-start gap-2.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                transition={MotionTokens.press}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-full bg-vetro-orange px-5 py-2.5 text-xs font-semibold text-white shadow-sm"
              >
                <Upload className="h-4 w-4" />
                Choose a Frame
              </motion.button>
            </div>
          </div>

          {previewSrc && (
            <div className="h-28 w-44 shrink-0 overflow-hidden rounded-ios-md border border-white/15 bg-black/40">
              <img
                src={previewSrc}
                alt="Uploaded frame"
                className="h-full w-full object-cover"
              />
            </div>
          )}
        </div>

        <form onSubmit={searchByUrl} className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50" />
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="Or paste an image URL…"
              className="w-full rounded-full bg-white/10 pl-9 pr-4 py-2 text-xs text-white placeholder:text-white/50 outline-none focus:ring-2 focus:ring-vetro-orange"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !imageUrl.trim()}
            className="rounded-full bg-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/25 disabled:opacity-40"
          >
            Scan URL
          </button>
        </form>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void searchFile(f);
            e.target.value = "";
          }}
        />
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2.5 py-8 text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin text-vetro-orange" />
          <span>Matching scene against trace.moe…</span>
        </div>
      )}

      {error && (
        <div className="rounded-ios-md bg-vetro-deepRed/15 border border-vetro-deepRed/30 px-4 py-3 text-xs text-red-400">
          {error}
        </div>
      )}

      {matches.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {matches.map((m) => {
            const asResult = toSearchResult(m);
            const alreadyAdded = Boolean(findDuplicateInCollection(asResult, collection));
            return (
              <motion.div
                key={`${m.anilistId}-${m.fromSec}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={MotionTokens.standard}
                onClick={() => onSelectMatch(asResult)}
                className="cursor-pointer overflow-hidden rounded-ios-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-ios-card hover:border-vetro-orange/50 transition-colors"
              >
                {m.previewVideoUrl ? (
                  <video
                    src={`${m.previewVideoUrl}&size=m`}
                    poster={m.previewImageUrl ?? undefined}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="h-40 w-full object-cover bg-black"
                  />
                ) : m.previewImageUrl ? (
                  <img
                    src={m.previewImageUrl}
                    alt={m.title}
                    className="h-40 w-full object-cover bg-black"
                  />
                ) : null}

                <div className="p-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span
                        className={`rounded-full px-2 py-0.5 font-bold ${
                          m.similarity >= 87
                            ? "bg-vetro-green/20 text-vetro-green"
                            : "bg-vetro-orange/20 text-vetro-orange"
                        }`}
                      >
                        {m.similarity}% match
                      </span>
                      <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                        <Film className="h-3 w-3" />
                        Ep {m.episode ?? "?"} · {formatTimestamp(m.fromSec)}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold line-clamp-1">{m.title}</h3>
                    {m.altTitle && (
                      <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
                        {m.altTitle}
                      </p>
                    )}
                  </div>

                  {alreadyAdded && (
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-vetro-green/15 px-2.5 py-1 text-[11px] font-semibold text-vetro-green">
                      <Check className="h-3 w-3" />
                      Added
                    </span>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

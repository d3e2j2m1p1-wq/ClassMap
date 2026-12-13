
import { pageOn } from "@/features";
import React, { useState } from "react";
import { motion } from "framer-motion";
import { RotateCw, Sparkles } from "lucide-react";
import { db } from "@/db/localDb";
import { loadAiConfig, requestAiInsight } from "@/lib/ai/aiConnect";
import { MotionTokens } from "@/theme/motion";
import { TwinOrbit } from "@/components/ui/twin-orbit";

interface FlipStatTileProps {
  cardId: string;
  title: string;
  description: string;
  snapshotSummary: string;
  localFallbackInsight: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Vetro v3.4.8 Flip-to-Back Statistics Tile:
 * Tap the tile to flip 180° in 3D to read the metric description and an AI commentary
 * (generated via BYOK OpenRouter/Gemini/OpenAI/Anthropic when connected, cached in IndexedDB).
 */
export function FlipStatTile({
  cardId,
  title,
  description,
  snapshotSummary,
  localFallbackInsight,
  children,
  className
}: FlipStatTileProps) {
  const [flipped, setFlipped] = useState(false);
  const [aiComment, setAiComment] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  const loadCommentIfNeeded = async () => {
    const hash = snapshotSummary;
    const cached = await db.statsAiCache.get(cardId);
    if (cached && cached.snapshotHash === hash) {
      setAiComment(cached.commentary);
      return;
    }

    const cfg = pageOn("/ai") ? loadAiConfig() : null; // the AI part comes in V3
    if (!cfg) {
      setAiComment(localFallbackInsight);
      return;
    }

    setLoadingAi(true);
    try {
      const text = await requestAiInsight({
        systemPrompt:
          "You are a witty, grounded companion for someone's personal anime, movie, series and manga collection. Reply in 2 concise sentences (under 45 words) commenting on the user's collection stat.",
        userPrompt: `Stat card: ${title}. Data: ${snapshotSummary}`
      });
      setAiComment(text);
      await db.statsAiCache.put({
        cardId,
        snapshotHash: hash,
        commentary: text,
        updatedAt: Date.now()
      });
    } catch {
      setAiComment(localFallbackInsight);
    } finally {
      setLoadingAi(false);
    }
  };

  const handleToggleFlip = () => {
    const next = !flipped;
    setFlipped(next);
    if (next) void loadCommentIfNeeded();
  };

  return (
    <div style={{ perspective: "1000px" }} className={className}>
      <motion.div
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={MotionTokens.heroCard}
        style={{ transformStyle: "preserve-3d" }}
        className="relative w-full h-full min-h-[210px]"
      >
        {/* Front Face */}
        <div
          style={{ backfaceVisibility: "hidden" }}
          onClick={handleToggleFlip}
          className="cursor-pointer h-full rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 shadow-ios-card flex flex-col justify-between gap-3 hover:border-vetro-orange/40 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              {title}
            </h3>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--text-secondary)] opacity-75">
              <RotateCw className="h-3 w-3" />
              Flip
            </span>
          </div>
          <div className="flex-1 flex flex-col justify-center">{children}</div>
        </div>

        {/* Back Face */}
        <div
          style={{
            backfaceVisibility: "hidden",
            transform: "rotateY(180deg)"
          }}
          onClick={handleToggleFlip}
          className="cursor-pointer absolute inset-0 rounded-[22px] bg-gradient-to-br from-[#2B1408] via-[#1C1C1E] to-[#121214] border border-vetro-orange/35 p-5 text-white shadow-ios-card flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-vetro-orangeBright">
              <Sparkles className="h-3.5 w-3.5" />
              {title} Insight
            </span>
            <span className="text-[10px] text-white/60">Tap to flip back</span>
          </div>

          <p className="text-xs text-white/70 leading-relaxed">{description}</p>

          <div className="rounded-ios-sm bg-white/10 p-3 text-xs leading-relaxed text-white">
            {loadingAi ? (
              <span className="inline-flex items-center gap-2 text-white/75">
                <TwinOrbit size="sm" />
                Generating AI commentary…
              </span>
            ) : (
              aiComment ?? localFallbackInsight
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}

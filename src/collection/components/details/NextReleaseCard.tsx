
import React, { useEffect, useState } from "react";
import { Clock, ExternalLink } from "lucide-react";
import type { NextAiringInfo } from "@/types/media";

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return "Airing now";
  const totalSec = Math.floor(msRemaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  return `${hours}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
}

export function NextReleaseCard({
  nextAiring,
  externalLinks
}: {
  nextAiring: NextAiringInfo | null;
  externalLinks: Array<{ label: string; url: string }>;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!nextAiring) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [nextAiring]);

  if (!nextAiring && externalLinks.length === 0) return null;

  return (
    <div className="rounded-ios-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-3">
      {nextAiring && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <Clock className="h-4 w-4 text-vetro-orange" />
            <span>
              Next episode (
              {nextAiring.seasonNumber ? `S${nextAiring.seasonNumber} ` : ""}Ep.{" "}
              {nextAiring.episode}) in:
            </span>
          </div>
          <span className="rounded-full bg-vetro-orange/15 px-3 py-1 font-mono text-xs font-bold text-vetro-orange whitespace-nowrap">
            {formatCountdown(nextAiring.airingAtMs - now)}
          </span>
        </div>
      )}

      {externalLinks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--divider-inset)] first:border-t-0 first:pt-0">
          <span className="text-xs font-medium text-[var(--text-secondary)] mr-1">
            Links:
          </span>
          {externalLinks.map((link) => (
            <a
              key={link.url}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full bg-black/5 dark:bg-white/10 px-3 py-1 text-xs font-semibold hover:bg-vetro-orange/15 hover:text-vetro-orange transition-colors"
            >
              <span>{link.label}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

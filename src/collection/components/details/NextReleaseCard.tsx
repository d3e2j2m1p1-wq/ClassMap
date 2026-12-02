
import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";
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

  if (!nextAiring) return null;   // (ClassMap shows no links to streaming or store sites)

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

    </div>
  );
}

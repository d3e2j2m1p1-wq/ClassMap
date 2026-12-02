import { NextRequest, NextResponse } from "./next-server";
import type { SkipSegment, SkipSegmentKind } from "../../src/collection/types/media";

export const dynamic = "force-dynamic";

const ANISKIP_LABELS: Record<string, { kind: SkipSegmentKind; label: string }> = {
  op: { kind: "OPENING", label: "Skip Intro" },
  "mixed-op": { kind: "OPENING", label: "Skip Intro" },
  ed: { kind: "ENDING", label: "Skip Ending" },
  "mixed-ed": { kind: "ENDING", label: "Skip Ending" },
  recap: { kind: "RECAP", label: "Skip Recap" }
};

const INTRODB_LABELS: Record<string, { kind: SkipSegmentKind; label: string }> = {
  intro: { kind: "OPENING", label: "Skip Intro" },
  recap: { kind: "RECAP", label: "Skip Recap" },
  outro: { kind: "ENDING", label: "Skip Credits" },
  post_credits: { kind: "POST_CREDITS", label: "Skip to Post-Credits" }
};

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const malId = searchParams.get("malId")?.trim();
  const imdbId = searchParams.get("imdbId")?.trim();
  const season = Number(searchParams.get("season") ?? "1") || 1;
  const episode = Number(searchParams.get("episode") ?? "1") || 1;
  const isMovie = searchParams.get("isMovie") === "true";

  const segments: SkipSegment[] = [];

  // 1. AniSkip for Anime (by MAL ID + episode number, episodeLength=0 as in AniSkipSegmentProvider.kt)
  if (malId && /^\d+$/.test(malId)) {
    try {
      const url = `https://api.aniskip.com/v2/skip-times/${malId}/${episode}?types=op&types=ed&types=recap&episodeLength=0`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(4500),
        headers: { Accept: "application/json" }
      });
      if (res.ok) {
        const json = (await res.json()) as {
          found?: boolean;
          results?: Array<{
            skipType?: string;
            interval?: { startTime?: number; endTime?: number };
          }>;
        };
        if (json.found && Array.isArray(json.results)) {
          for (const r of json.results) {
            const meta = r.skipType ? ANISKIP_LABELS[r.skipType] : null;
            const start = r.interval?.startTime;
            const end = r.interval?.endTime;
            if (meta && typeof start === "number" && typeof end === "number" && end > start) {
              segments.push({
                kind: meta.kind,
                label: meta.label,
                startSec: start,
                endSec: end,
                source: "AniSkip"
              });
            }
          }
        }
      }
    } catch {
      // Best effort
    }
  }

  // 2. IntroDB for Movies & TV Series (by IMDb ID)
  if (imdbId && /^tt\d+$/i.test(imdbId)) {
    try {
      const qs = isMovie
        ? `imdb_id=${encodeURIComponent(imdbId)}&is_movie=true`
        : `imdb_id=${encodeURIComponent(imdbId)}&season=${season}&episode=${episode}`;
      const res = await fetch(`https://api.introdb.app/segments?${qs}`, {
        signal: AbortSignal.timeout(4500),
        headers: { Accept: "application/json" }
      });
      if (res.ok) {
        const json = (await res.json()) as Record<
          string,
          { start_sec?: number; end_sec?: number; start_ms?: number; end_ms?: number } | null
        >;
        for (const [key, meta] of Object.entries(INTRODB_LABELS)) {
          const seg = json[key];
          if (!seg) continue;
          const start =
            typeof seg.start_sec === "number"
              ? seg.start_sec
              : typeof seg.start_ms === "number"
              ? seg.start_ms / 1000
              : null;
          const end =
            typeof seg.end_sec === "number"
              ? seg.end_sec
              : typeof seg.end_ms === "number"
              ? seg.end_ms / 1000
              : null;
          if (start !== null && end !== null && end > start) {
            segments.push({
              kind: meta.kind,
              label: meta.label,
              startSec: start,
              endSec: end,
              source: "IntroDB"
            });
          }
        }
      }
    } catch {
      // Best effort
    }
  }

  segments.sort((a, b) => a.startSec - b.startSec);
  return NextResponse.json({ segments });
}

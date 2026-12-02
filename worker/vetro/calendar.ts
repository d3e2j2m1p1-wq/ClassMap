import { NextRequest, NextResponse } from "./next-server";
import type { CalendarReleaseItem, MediaType } from "../../src/collection/types/media";

export const dynamic = "force-dynamic";

interface TrackedInput {
  id: string;
  title: string;
  mediaType: MediaType;
  anilistId?: number | null;
  imdbId?: string | null;
  posterUrl?: string | null;
}

function toIsoDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

async function queryAniListSchedules(
  trackedAnime: TrackedInput[],
  startSec: number,
  endSec: number
): Promise<CalendarReleaseItem[]> {
  const byAnilistId = new Map<number, TrackedInput>();
  for (const t of trackedAnime) {
    if (t.anilistId) byAnilistId.set(t.anilistId, t);
  }
  const ids = Array.from(byAnilistId.keys());
  if (ids.length === 0) return [];

  const gql = `
    query ($ids: [Int], $start: Int, $end: Int) {
      Page(page: 1, perPage: 50) {
        airingSchedules(mediaId_in: $ids, airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
          id
          episode
          airingAt
          media {
            id
            title { english romaji }
            coverImage { large }
          }
        }
      }
    }
  `;

  interface Resp {
    data?: {
      Page?: {
        airingSchedules?: Array<{
          id: number;
          episode: number;
          airingAt: number;
          media: {
            id: number;
            title?: { english?: string | null; romaji?: string | null };
            coverImage?: { large?: string | null };
          };
        }>;
      };
    };
  }

  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    signal: AbortSignal.timeout(7000),
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      query: gql,
      variables: { ids, start: startSec, end: endSec }
    })
  });
  if (!res.ok) return [];
  const json = (await res.json()) as Resp;

  return (json.data?.Page?.airingSchedules ?? []).map((row) => {
    const tracked = byAnilistId.get(row.media.id);
    const ms = row.airingAt * 1000;
    return {
      id: `al-sched-${row.id}`,
      animeId: tracked?.id ?? null,
      anilistId: row.media.id,
      title:
        tracked?.title ||
        row.media.title?.english ||
        row.media.title?.romaji ||
        "Untitled",
      posterUrl: tracked?.posterUrl || row.media.coverImage?.large || null,
      mediaType: "ANIME",
      seasonNumber: null,
      episode: row.episode,
      dateIso: toIsoDate(ms),
      airingAtMs: ms,
      projected: false,
      inCollection: Boolean(tracked),
      source: "AniList"
    };
  });
}

async function queryAniListRadar(
  startSec: number,
  endSec: number,
  ownedByAnilist: Map<number, TrackedInput>
): Promise<CalendarReleaseItem[]> {
  const gql = `
    query ($start: Int, $end: Int) {
      Page(page: 1, perPage: 45) {
        airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
          id
          episode
          airingAt
          media {
            id
            isAdult
            popularity
            title { english romaji }
            coverImage { large }
          }
        }
      }
    }
  `;

  interface Resp {
    data?: {
      Page?: {
        airingSchedules?: Array<{
          id: number;
          episode: number;
          airingAt: number;
          media: {
            id: number;
            isAdult?: boolean;
            popularity?: number;
            title?: { english?: string | null; romaji?: string | null };
            coverImage?: { large?: string | null };
          };
        }>;
      };
    };
  }

  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    signal: AbortSignal.timeout(7000),
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      query: gql,
      variables: { start: startSec, end: endSec }
    })
  });
  if (!res.ok) return [];
  const json = (await res.json()) as Resp;

  return (json.data?.Page?.airingSchedules ?? [])
    .filter((row) => !row.media.isAdult && (row.media.popularity ?? 0) >= 4000)
    .map((row) => {
      const owned = ownedByAnilist.get(row.media.id);
      const ms = row.airingAt * 1000;
      return {
        id: `al-radar-${row.id}`,
        animeId: owned?.id ?? null,
        anilistId: row.media.id,
        title:
          owned?.title ||
          row.media.title?.english ||
          row.media.title?.romaji ||
          "Untitled",
        posterUrl: owned?.posterUrl || row.media.coverImage?.large || null,
        mediaType: "ANIME",
        seasonNumber: null,
        episode: row.episode,
        dateIso: toIsoDate(ms),
        airingAtMs: ms,
        projected: false,
        inCollection: Boolean(owned),
        source: "AniList"
      };
    });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      tracked?: TrackedInput[];
      mode?: "collection" | "radar";
      startMs?: number;
      endMs?: number;
    };

    const now = Date.now();
    const startSec = Math.floor((body.startMs ?? now - 7 * 86400_000) / 1000);
    const endSec = Math.floor((body.endMs ?? now + 35 * 86400_000) / 1000);
    const tracked = body.tracked ?? [];
    const mode = body.mode === "radar" ? "radar" : "collection";

    const ownedByAnilist = new Map<number, TrackedInput>();
    for (const t of tracked) {
      if (t.anilistId) ownedByAnilist.set(t.anilistId, t);
    }

    const releases =
      mode === "radar"
        ? await queryAniListRadar(startSec, endSec, ownedByAnilist)
        : await queryAniListSchedules(
            tracked.filter((t) => t.mediaType === "ANIME"),
            startSec,
            endSec
          );

    return NextResponse.json({ releases });
  } catch (err) {
    return NextResponse.json(
      { releases: [], error: err instanceof Error ? err.message : "Calendar load failed" },
      { status: 200 }
    );
  }
}

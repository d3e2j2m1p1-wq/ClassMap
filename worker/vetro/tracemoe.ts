import { NextRequest, NextResponse } from "./next-server";
import type { TraceMoeMatch } from "../../src/collection/types/media";
import { cleanDescription } from "../../src/collection/lib/search/cleanDescription";

export const dynamic = "force-dynamic";

interface TraceMoeApiResponse {
  error?: string;
  result?: Array<{
    anilist:
      | number
      | {
          id: number;
          idMal?: number | null;
          title?: { romaji?: string | null; english?: string | null; native?: string | null };
          isAdult?: boolean;
        };
    episode?: string | number | null;
    from?: number;
    to?: number;
    similarity?: number;
    video?: string;
    image?: string;
  }>;
}

interface AniListBatchResp {
  data?: {
    Page?: {
      media?: Array<{
        id: number;
        idMal?: number | null;
        title?: { romaji?: string | null; english?: string | null; native?: string | null };
        coverImage?: { extraLarge?: string | null; large?: string | null };
        episodes?: number | null;
        averageScore?: number | null;
        seasonYear?: number | null;
        startDate?: { year?: number | null };
        genres?: string[];
        description?: string | null;
      }>;
    };
  };
}

async function enrichAnilistIds(ids: number[]) {
  const map = new Map<
    number,
    NonNullable<NonNullable<NonNullable<AniListBatchResp["data"]>["Page"]>["media"]>[number]
  >();
  if (ids.length === 0) return map;

  try {
    const gql = `
      query ($ids: [Int]) {
        Page(page: 1, perPage: 10) {
          media(id_in: $ids, type: ANIME) {
            id
            idMal
            title { romaji english native }
            coverImage { large extraLarge }
            episodes
            averageScore
            seasonYear
            startDate { year }
            genres
            description(asHtml: false)
          }
        }
      }
    `;
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: gql, variables: { ids } })
    });
    if (!res.ok) return map;
    const json = (await res.json()) as AniListBatchResp;
    for (const m of json.data?.Page?.media ?? []) {
      map.set(m.id, m);
    }
  } catch {
    // Enrichment is best-effort; Trace.moe result still renders cleanly without it.
  }
  return map;
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") ?? "";
    let traceRes: Response;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("image");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Missing image file." }, { status: 400 });
      }
      if (file.size > 12 * 1024 * 1024) {
        return NextResponse.json({ error: "Image must be under 12 MB." }, { status: 400 });
      }
      const bytes = await file.arrayBuffer();
      traceRes = await fetch("https://api.trace.moe/search?anilistInfo&cutBorders", {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        headers: {
          "Content-Type": file.type || "image/jpeg"
        },
        body: bytes
      });
    } else {
      const body = (await req.json()) as { imageUrl?: string };
      const imageUrl = body.imageUrl?.trim();
      if (!imageUrl || !/^https?:\/\//i.test(imageUrl)) {
        return NextResponse.json(
          { error: "Provide a valid http(s) image URL." },
          { status: 400 }
        );
      }
      traceRes = await fetch(
        `https://api.trace.moe/search?anilistInfo&cutBorders&url=${encodeURIComponent(imageUrl)}`,
        {
          method: "GET",
          signal: AbortSignal.timeout(12000)
        }
      );
    }

    if (!traceRes.ok) {
      return NextResponse.json(
        { error: `trace.moe returned HTTP ${traceRes.status}` },
        { status: 502 }
      );
    }

    const data = (await traceRes.json()) as TraceMoeApiResponse;
    if (data.error) {
      return NextResponse.json({ error: data.error }, { status: 400 });
    }

    // Deduplicate by anilistId keeping highest similarity, skip adult-only hits
    const deduped: NonNullable<TraceMoeApiResponse["result"]> = [];
    const seenIds = new Set<number>();
    for (const row of data.result ?? []) {
      const alObj = typeof row.anilist === "object" && row.anilist !== null ? row.anilist : null;
      if (alObj?.isAdult) continue;
      const id = alObj ? alObj.id : Number(row.anilist);
      if (!Number.isFinite(id) || seenIds.has(id)) continue;
      seenIds.add(id);
      deduped.push(row);
      if (deduped.length >= 6) break;
    }

    const enriched = await enrichAnilistIds(Array.from(seenIds));

    const matches: TraceMoeMatch[] = deduped.map((row) => {
      const alObj = typeof row.anilist === "object" && row.anilist !== null ? row.anilist : null;
      const id = alObj ? alObj.id : Number(row.anilist);
      const rich = enriched.get(id);

      const primary =
        rich?.title?.english ||
        alObj?.title?.english ||
        rich?.title?.romaji ||
        alObj?.title?.romaji ||
        alObj?.title?.native ||
        `AniList #${id}`;
      const alt =
        (rich?.title?.romaji || alObj?.title?.romaji) !== primary
          ? rich?.title?.romaji || alObj?.title?.romaji || null
          : null;

      return {
        anilistId: id,
        malId: rich?.idMal ?? alObj?.idMal ?? null,
        title: primary,
        altTitle: alt,
        similarity: Number(((row.similarity ?? 0) * 100).toFixed(1)),
        episode: row.episode ?? null,
        fromSec: Math.round(row.from ?? 0),
        toSec: Math.round(row.to ?? 0),
        previewImageUrl: row.image ?? null,
        previewVideoUrl: row.video ?? null,
        posterUrl: rich?.coverImage?.extraLarge || rich?.coverImage?.large || row.image || null,
        episodes: rich?.episodes ?? 0,
        rating: rich?.averageScore ? Number((rich.averageScore / 10).toFixed(1)) : 0,
        releaseYear: rich?.seasonYear ?? rich?.startDate?.year ?? null,
        genres: (rich?.genres ?? []).slice(0, 6),
        description: cleanDescription(rich?.description)
      };
    });

    return NextResponse.json({ matches });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Frame search failed." },
      { status: 500 }
    );
  }
}

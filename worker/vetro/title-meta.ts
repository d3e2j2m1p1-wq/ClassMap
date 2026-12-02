import { NextRequest, NextResponse } from "./next-server";
import type { EpisodeInfo, SeasonInfo, TitleMetaResponse } from "../../src/collection/types/media";
import { cleanDescription } from "../../src/collection/lib/search/cleanDescription";

export const dynamic = "force-dynamic";

async function fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(6500),
    headers: {
      "User-Agent": "VetroWeb/0.4",
      Accept: "application/json",
      ...(init.headers ?? {})
    }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

async function fetchAniListMeta(params: {
  anilistId?: number | null;
  malId?: number | null;
  title: string;
  mediaType: "ANIME" | "MANGA";
}): Promise<TitleMetaResponse | null> {
  const gql = `
    query ($id: Int, $idMal: Int, $search: String, $type: MediaType) {
      Media(id: $id, idMal: $idMal, search: $search, type: $type) {
        id
        idMal
        siteUrl
        status
        episodes
        chapters
        averageScore
        bannerImage
        seasonYear
        startDate { year }
        description(asHtml: false)
        nextAiringEpisode {
          episode
          airingAt
        }
        streamingEpisodes {
          title
        }
      }
    }
  `;

  interface AniListMediaResp {
    data?: {
      Media?: {
        id: number;
        idMal?: number | null;
        siteUrl?: string | null;
        status?: string | null;
        episodes?: number | null;
        chapters?: number | null;
        averageScore?: number | null;
        bannerImage?: string | null;
        seasonYear?: number | null;
        startDate?: { year?: number | null };
        description?: string | null;
        nextAiringEpisode?: { episode: number; airingAt: number } | null;
        streamingEpisodes?: Array<{ title?: string | null }>;
      };
    };
  }

  const variables: Record<string, unknown> = { type: params.mediaType };
  if (params.anilistId) variables.id = params.anilistId;
  else if (params.malId) variables.idMal = params.malId;
  else variables.search = params.title;

  const data = await fetchJson<AniListMediaResp>("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: gql, variables })
  });

  const m = data.data?.Media;
  if (!m) return null;

  const totalCount =
    params.mediaType === "MANGA"
      ? m.chapters ?? null
      : m.episodes ?? (m.nextAiringEpisode ? m.nextAiringEpisode.episode : null);

  const count = totalCount && totalCount > 0 ? Math.min(totalCount, 500) : 0;
  const streamTitles = m.streamingEpisodes ?? [];

  const episodes: EpisodeInfo[] = Array.from({ length: count }, (_, idx) => {
    const epNum = idx + 1;
    const rawTitle = streamTitles[idx]?.title?.trim();
    return {
      season: 1,
      episode: epNum,
      title: rawTitle || `${params.mediaType === "MANGA" ? "Chapter" : "Episode"} ${epNum}`,
      airDate: null,
      runtimeMin: null,
      overview: null
    };
  });

  const seasons: SeasonInfo[] =
    episodes.length > 0
      ? [
          {
            seasonNumber: 1,
            name: params.mediaType === "MANGA" ? "Chapters" : "Season 1",
            episodeCount: episodes.length,
            year: m.seasonYear ?? m.startDate?.year ?? null,
            episodes
          }
        ]
      : [];

  const links: Array<{ label: string; url: string }> = [];
  if (m.siteUrl) links.push({ label: "AniList", url: m.siteUrl });
  if (m.idMal) {
    links.push({
      label: "MyAnimeList",
      url: `https://myanimelist.net/${params.mediaType.toLowerCase()}/${m.idMal}`
    });
  }

  return {
    description: cleanDescription(m.description) || null,
    bannerUrl: m.bannerImage ?? null,
    status: m.status ?? null,
    isFinishedAiring: m.status === "FINISHED",
    totalEpisodes: totalCount,
    averageScore: m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : null,
    seasons,
    nextAiring: m.nextAiringEpisode
      ? {
          episode: m.nextAiringEpisode.episode,
          airingAtMs: m.nextAiringEpisode.airingAt * 1000,
          seasonNumber: 1,
          source: "AniList"
        }
      : null,
    externalLinks: links
  };
}

async function fetchTvMazeSeriesMeta(
  title: string,
  imdbId?: string | null
): Promise<TitleMetaResponse | null> {
  interface TvShow {
    id: number;
    url?: string;
    name: string;
    status?: string;
    summary?: string | null;
    rating?: { average?: number | null };
    externals?: { imdb?: string | null };
    _embedded?: {
      episodes?: Array<{
        season: number;
        number: number | null;
        name: string;
        airdate?: string | null;
        airstamp?: string | null;
        runtime?: number | null;
        summary?: string | null;
      }>;
    };
  }

  let show: TvShow | null = null;
  if (imdbId) {
    try {
      const lookup = await fetchJson<{ id: number }>(
        `https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(imdbId)}`
      );
      show = await fetchJson<TvShow>(
        `https://api.tvmaze.com/shows/${lookup.id}?embed=episodes`
      );
    } catch {
      show = null;
    }
  }

  if (!show) {
    show = await fetchJson<TvShow>(
      `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(title)}&embed=episodes`
    );
  }
  if (!show) return null;

  const eps = show._embedded?.episodes ?? [];
  const bySeason = new Map<number, EpisodeInfo[]>();
  const now = Date.now();
  let nextAiring: TitleMetaResponse["nextAiring"] = null;

  for (const ep of eps) {
    if (!ep.number || ep.season <= 0) continue;
    const list = bySeason.get(ep.season) ?? [];
    list.push({
      season: ep.season,
      episode: ep.number,
      title: ep.name || `Episode ${ep.number}`,
      airDate: ep.airdate ?? null,
      runtimeMin: ep.runtime ?? null,
      overview: cleanDescription(ep.summary) || null
    });
    bySeason.set(ep.season, list);

    if (ep.airstamp) {
      const ts = Date.parse(ep.airstamp);
      if (Number.isFinite(ts) && ts > now) {
        if (!nextAiring || ts < nextAiring.airingAtMs) {
          nextAiring = {
            episode: ep.number,
            seasonNumber: ep.season,
            airingAtMs: ts,
            source: "TVMaze"
          };
        }
      }
    }
  }

  const seasons: SeasonInfo[] = Array.from(bySeason.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([seasonNumber, list]) => ({
      seasonNumber,
      name: `Season ${seasonNumber}`,
      episodeCount: list.length,
      year: list[0]?.airDate ? Number(list[0].airDate.slice(0, 4)) : null,
      episodes: list.sort((a, b) => a.episode - b.episode)
    }));

  const links: Array<{ label: string; url: string }> = [];
  if (show.url) links.push({ label: "TVMaze", url: show.url });
  const resolvedImdb = imdbId || show.externals?.imdb;
  if (resolvedImdb) {
    links.push({ label: "IMDb", url: `https://www.imdb.com/title/${resolvedImdb}/` });
  }

  return {
    description: cleanDescription(show.summary) || null,
    bannerUrl: null,
    status: show.status ?? null,
    isFinishedAiring: show.status?.toLowerCase() === "ended",
    totalEpisodes: eps.length > 0 ? eps.length : null,
    averageScore: show.rating?.average ? Number(show.rating.average.toFixed(1)) : null,
    seasons,
    nextAiring,
    externalLinks: links
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = (searchParams.get("title") ?? "").trim();
  const mediaType = (searchParams.get("mediaType") ?? "ANIME").toUpperCase();
  const anilistId = searchParams.get("anilistId")
    ? Number(searchParams.get("anilistId"))
    : null;
  const malId = searchParams.get("malId") ? Number(searchParams.get("malId")) : null;
  const tmdbId = searchParams.get("tmdbId") ? Number(searchParams.get("tmdbId")) : null;
  const imdbId = searchParams.get("imdbId")?.trim() || null;

  if (!title && !anilistId && !malId && !tmdbId) {
    return NextResponse.json({ error: "Missing title or external id" }, { status: 400 });
  }

  try {
    if (mediaType === "ANIME" || mediaType === "MANGA") {
      const meta = await fetchAniListMeta({
        anilistId,
        malId,
        title,
        mediaType: mediaType === "MANGA" ? "MANGA" : "ANIME"
      });
      if (meta) return NextResponse.json(meta);
    }

    if (mediaType === "SERIES") {
      const meta = await fetchTvMazeSeriesMeta(title, imdbId);
      if (meta) return NextResponse.json(meta);
    }

    // Fallback empty response for movies or offline/unknown titles
    const links: Array<{ label: string; url: string }> = [];
    if (tmdbId) {
      links.push({
        label: "TMDB",
        url: `https://www.themoviedb.org/${mediaType === "SERIES" ? "tv" : "movie"}/${tmdbId}`
      });
    }
    if (imdbId) {
      links.push({ label: "IMDb", url: `https://www.imdb.com/title/${imdbId}/` });
    }

    const fallback: TitleMetaResponse = {
      description: null,
      bannerUrl: null,
      status: null,
      isFinishedAiring: mediaType === "MOVIE",
      totalEpisodes: mediaType === "MOVIE" ? 1 : null,
      averageScore: null,
      seasons: [],
      nextAiring: null,
      externalLinks: links
    };
    return NextResponse.json(fallback);
  } catch {
    return NextResponse.json<TitleMetaResponse>({
      description: null,
      bannerUrl: null,
      status: null,
      isFinishedAiring: false,
      totalEpisodes: null,
      averageScore: null,
      seasons: [],
      nextAiring: null,
      externalLinks: []
    });
  }
}

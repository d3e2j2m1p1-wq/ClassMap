import { NextRequest, NextResponse } from "./next-server";
import type {
  SearchApiResponse,
  SearchDirection,
  SearchResultItem
} from "../../src/collection/types/media";
import { mapTmdbGenreIds } from "../../src/collection/lib/search/tmdbGenres";
import { cleanDescription } from "../../src/collection/lib/search/cleanDescription";
import { normalizeForSearch } from "../../src/collection/lib/search/duplicateRule";

export const dynamic = "force-dynamic";

const SOURCE_TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes (matches Vetro v3.4.5)

interface CacheEntry {
  expiresAt: number;
  payload: SearchApiResponse;
}

const searchCache = new Map<string, CacheEntry>();

function getCached(key: string): SearchApiResponse | null {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    searchCache.delete(key);
    return null;
  }
  return { ...entry.payload, cached: true };
}

function setCached(key: string, payload: SearchApiResponse) {
  if (searchCache.size > 150) {
    const oldest = searchCache.keys().next().value;
    if (oldest) searchCache.delete(oldest);
  }
  searchCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    payload
  });
}

async function fetchJsonWithTimeout<T>(
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
    headers: {
      "User-Agent": "VetroWeb/0.3 (+https://github.com/vetro)",
      Accept: "application/json",
      ...(init.headers ?? {})
    }
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

// ---- SOURCE 1: AniList GraphQL (Anime or Manga) ----------------------------
async function searchAniList(
  query: string,
  type: "ANIME" | "MANGA"
): Promise<SearchResultItem[]> {
  const gql = `
    query ($search: String, $type: MediaType) {
      Page(page: 1, perPage: 16) {
        media(search: $search, type: $type, isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
          id
          idMal
          title { romaji english native }
          coverImage { large extraLarge }
          episodes
          chapters
          averageScore
          seasonYear
          startDate { year }
          genres
          description(asHtml: false)
        }
      }
    }
  `;

  interface AniListResponse {
    data?: {
      Page?: {
        media?: Array<{
          id: number;
          idMal?: number | null;
          title?: { romaji?: string | null; english?: string | null; native?: string | null };
          coverImage?: { large?: string | null; extraLarge?: string | null };
          episodes?: number | null;
          chapters?: number | null;
          averageScore?: number | null;
          seasonYear?: number | null;
          startDate?: { year?: number | null };
          genres?: string[];
          description?: string | null;
        }>;
      };
    };
  }

  const data = await fetchJsonWithTimeout<AniListResponse>(
    "https://graphql.anilist.co",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: gql, variables: { search: query, type } })
    }
  );

  const items = data.data?.Page?.media ?? [];
  return items.map((m) => {
    const primary = m.title?.english || m.title?.romaji || m.title?.native || "Untitled";
    const alt =
      m.title?.romaji && m.title.romaji !== primary
        ? m.title.romaji
        : m.title?.native && m.title.native !== primary
        ? m.title.native
        : null;
    const score = m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : 0;
    return {
      key: `anilist-${type.toLowerCase()}-${m.id}`,
      source: "AniList",
      title: primary,
      altTitle: alt,
      titleEn: m.title?.english ?? null,
      titleRu: null,
      posterUrl: m.coverImage?.extraLarge || m.coverImage?.large || null,
      mediaType: type === "MANGA" ? "MANGA" : "ANIME",
      episodes: type === "MANGA" ? m.chapters ?? 0 : m.episodes ?? 0,
      rating: score,
      releaseYear: m.seasonYear ?? m.startDate?.year ?? null,
      genres: (m.genres ?? []).slice(0, 6),
      description: cleanDescription(m.description),
      anilistId: m.id,
      malId: m.idMal ?? null,
      shikimoriId: null,
      tmdbId: null,
      imdbId: null
    };
  });
}

// ---- SOURCE 2: Jikan v4 (MyAnimeList fallback for Anime) -------------------
async function searchJikanAnime(query: string): Promise<SearchResultItem[]> {
  interface JikanResp {
    data?: Array<{
      mal_id: number;
      title?: string;
      title_english?: string | null;
      images?: { jpg?: { large_image_url?: string; image_url?: string } };
      episodes?: number | null;
      score?: number | null;
      year?: number | null;
      aired?: { prop?: { from?: { year?: number | null } } };
      genres?: Array<{ name: string }>;
      synopsis?: string | null;
    }>;
  }

  const url = `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(query)}&limit=12&sfw=true`;
  const data = await fetchJsonWithTimeout<JikanResp>(url);
  return (data.data ?? []).map((item) => {
    const primary = item.title_english || item.title || "Untitled";
    const alt = item.title && item.title !== primary ? item.title : null;
    return {
      key: `jikan-${item.mal_id}`,
      source: "MAL",
      title: primary,
      altTitle: alt,
      titleEn: item.title_english ?? null,
      titleRu: null,
      posterUrl: item.images?.jpg?.large_image_url || item.images?.jpg?.image_url || null,
      mediaType: "ANIME",
      episodes: item.episodes ?? 0,
      rating: item.score ? Number(item.score.toFixed(1)) : 0,
      releaseYear: item.year ?? item.aired?.prop?.from?.year ?? null,
      genres: (item.genres ?? []).map((g) => g.name).slice(0, 6),
      description: cleanDescription(item.synopsis),
      anilistId: null,
      malId: item.mal_id,
      shikimoriId: null,
      tmdbId: null,
      imdbId: null
    };
  });
}

// ---- SOURCE 3: MangaDex (Matches MangaDexRemoteDataSource.kt) --------------
async function searchMangaDex(query: string): Promise<SearchResultItem[]> {
  interface MdResp {
    data?: Array<{
      id: string;
      attributes: {
        title: Record<string, string>;
        altTitles?: Array<Record<string, string>>;
        description?: Record<string, string>;
        year?: number | null;
        lastChapter?: string | null;
        tags?: Array<{ attributes?: { name?: Record<string, string> } }>;
      };
      relationships?: Array<{
        type: string;
        attributes?: { fileName?: string };
      }>;
    }>;
  }

  const params = new URLSearchParams({
    title: query,
    limit: "15",
    "order[relevance]": "desc"
  });
  params.append("includes[]", "cover_art");
  params.append("contentRating[]", "safe");
  params.append("contentRating[]", "suggestive");

  const data = await fetchJsonWithTimeout<MdResp>(
    `https://api.mangadex.org/manga?${params.toString()}`
  );

  return (data.data ?? []).map((m) => {
    const titleObj = m.attributes.title ?? {};
    const primary =
      titleObj.en ||
      titleObj["ja-ro"] ||
      Object.values(titleObj)[0] ||
      "Untitled";

    let alt: string | null = null;
    for (const altObj of m.attributes.altTitles ?? []) {
      const candidate = altObj.en || altObj["ja-ro"] || altObj.ja || altObj.ru;
      if (candidate && candidate.toLowerCase() !== primary.toLowerCase()) {
        alt = candidate;
        break;
      }
    }

    const coverFile = m.relationships?.find((r) => r.type === "cover_art")?.attributes?.fileName;
    const posterUrl = coverFile
      ? `https://uploads.mangadex.org/covers/${m.id}/${coverFile}.512.jpg`
      : null;

    const descObj = m.attributes.description ?? {};
    const desc = descObj.en || Object.values(descObj)[0] || "";
    const parsedCh = m.attributes.lastChapter ? Math.floor(Number(m.attributes.lastChapter)) : 0;

    const genres = (m.attributes.tags ?? [])
      .map((t) => t.attributes?.name?.en)
      .filter((x): x is string => Boolean(x))
      .slice(0, 6);

    return {
      key: `mangadex-${m.id}`,
      source: "MangaDex",
      title: primary,
      altTitle: alt,
      titleEn: titleObj.en ?? null,
      titleRu: titleObj.ru ?? null,
      posterUrl,
      mediaType: "MANGA",
      episodes: Number.isFinite(parsedCh) && parsedCh > 0 ? parsedCh : 0,
      rating: 0,
      releaseYear: m.attributes.year ?? null,
      genres,
      description: cleanDescription(desc),
      anilistId: null,
      malId: null,
      shikimoriId: null,
      tmdbId: null,
      imdbId: null
    };
  });
}

// ---- SOURCE 4: TMDB Multi (Movies + TV Series when TMDB_API_KEY is set) ----
async function searchTmdb(query: string, apiKey: string): Promise<SearchResultItem[]> {
  interface TmdbMultiResp {
    results?: Array<{
      id: number;
      media_type: "movie" | "tv" | "person";
      title?: string;
      original_title?: string;
      name?: string;
      original_name?: string;
      poster_path?: string | null;
      vote_average?: number;
      release_date?: string;
      first_air_date?: string;
      genre_ids?: number[];
      overview?: string;
    }>;
  }

  const url = `https://api.themoviedb.org/3/search/multi?api_key=${encodeURIComponent(
    apiKey
  )}&query=${encodeURIComponent(query)}&include_adult=false&language=en-US&page=1`;

  const data = await fetchJsonWithTimeout<TmdbMultiResp>(url);
  return (data.results ?? [])
    .filter((r) => r.media_type === "movie" || r.media_type === "tv")
    .slice(0, 18)
    .map((r) => {
      const isTv = r.media_type === "tv";
      const primary = (isTv ? r.name : r.title) || "Untitled";
      const orig = isTv ? r.original_name : r.original_title;
      const dateStr = isTv ? r.first_air_date : r.release_date;
      const year = dateStr ? Number(dateStr.slice(0, 4)) : null;

      return {
        key: `tmdb-${r.media_type}-${r.id}`,
        source: "TMDB",
        title: primary,
        altTitle: orig && orig !== primary ? orig : null,
        titleEn: primary,
        titleRu: null,
        posterUrl: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : null,
        mediaType: isTv ? "SERIES" : "MOVIE",
        episodes: isTv ? 0 : 1,
        rating: r.vote_average ? Number(r.vote_average.toFixed(1)) : 0,
        releaseYear: year && Number.isFinite(year) ? year : null,
        genres: mapTmdbGenreIds(r.genre_ids, isTv),
        description: cleanDescription(r.overview),
        anilistId: null,
        malId: null,
        shikimoriId: null,
        tmdbId: r.id,
        imdbId: null
      };
    });
}

// ---- SOURCE 5: Free Fallbacks for Movies & Series (TVMaze + iTunes Movies) -
async function searchTvMaze(query: string): Promise<SearchResultItem[]> {
  type TvMazeRow = {
    show: {
      id: number;
      name: string;
      image?: { medium?: string; original?: string } | null;
      rating?: { average?: number | null };
      premiered?: string | null;
      genres?: string[];
      summary?: string | null;
      externals?: { imdb?: string | null };
    };
  };

  const data = await fetchJsonWithTimeout<TvMazeRow[]>(
    `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`
  );

  return data.slice(0, 10).map(({ show }) => {
    const year = show.premiered ? Number(show.premiered.slice(0, 4)) : null;
    return {
      key: `tvmaze-${show.id}`,
      source: "TVMaze",
      title: show.name,
      altTitle: null,
      titleEn: show.name,
      titleRu: null,
      posterUrl: show.image?.original || show.image?.medium || null,
      mediaType: "SERIES",
      episodes: 0,
      rating: show.rating?.average ? Number(show.rating.average.toFixed(1)) : 0,
      releaseYear: year && Number.isFinite(year) ? year : null,
      genres: (show.genres ?? []).slice(0, 6),
      description: cleanDescription(show.summary),
      anilistId: null,
      malId: null,
      shikimoriId: null,
      tmdbId: null,
      imdbId: show.externals?.imdb ?? null
    };
  });
}

async function searchItunesMovies(query: string): Promise<SearchResultItem[]> {
  interface ItunesResp {
    results?: Array<{
      trackId: number;
      trackName?: string;
      artworkUrl100?: string;
      releaseDate?: string;
      primaryGenreName?: string;
      longDescription?: string;
      shortDescription?: string;
    }>;
  }

  const data = await fetchJsonWithTimeout<ItunesResp>(
    `https://itunes.apple.com/search?media=movie&entity=movie&limit=10&term=${encodeURIComponent(query)}`
  );

  return (data.results ?? []).map((m) => {
    const year = m.releaseDate ? Number(m.releaseDate.slice(0, 4)) : null;
    const poster = m.artworkUrl100
      ? m.artworkUrl100.replace(/100x100bb/i, "600x600bb")
      : null;
    return {
      key: `itunes-movie-${m.trackId}`,
      source: "Apple Movies",
      title: m.trackName || "Untitled",
      altTitle: null,
      titleEn: m.trackName ?? null,
      titleRu: null,
      posterUrl: poster,
      mediaType: "MOVIE",
      episodes: 1,
      rating: 0,
      releaseYear: year && Number.isFinite(year) ? year : null,
      genres: m.primaryGenreName ? [m.primaryGenreName] : [],
      description: cleanDescription(m.longDescription || m.shortDescription),
      anilistId: null,
      malId: null,
      shikimoriId: null,
      tmdbId: null,
      imdbId: null
    };
  });
}

// ---- SOURCE 6: Books / Audiobooks (Open Library + Apple Audiobooks) --------
async function searchOpenLibrary(query: string): Promise<SearchResultItem[]> {
  interface OlResp {
    docs?: Array<{
      key: string;
      title?: string;
      author_name?: string[];
      cover_i?: number;
      first_publish_year?: number;
      subject?: string[];
    }>;
  }

  const data = await fetchJsonWithTimeout<OlResp>(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=12`
  );

  return (data.docs ?? []).map((doc) => ({
    key: `openlibrary-${doc.key}`,
    source: "Open Library",
    title: doc.title || "Untitled",
    altTitle: doc.author_name?.[0] ?? null,
    titleEn: doc.title ?? null,
    titleRu: null,
    posterUrl: doc.cover_i
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`
      : null,
    mediaType: "SERIES",
    isBook: true,
    authors: doc.author_name ?? [],
    episodes: 0,
    rating: 0,
    releaseYear: doc.first_publish_year ?? null,
    genres: (doc.subject ?? []).slice(0, 4),
    description: doc.author_name?.length
      ? `Written by ${doc.author_name.join(", ")}. Full 3D bookshelves & player arrive in Phase 4.`
      : "",
    anilistId: null,
    malId: null,
    shikimoriId: null,
    tmdbId: null,
    imdbId: null
  }));
}

async function searchItunesAudiobooks(query: string): Promise<SearchResultItem[]> {
  interface ItunesBookResp {
    results?: Array<{
      collectionId: number;
      collectionName?: string;
      artistName?: string;
      artworkUrl100?: string;
      releaseDate?: string;
      primaryGenreName?: string;
      description?: string;
    }>;
  }

  const data = await fetchJsonWithTimeout<ItunesBookResp>(
    `https://itunes.apple.com/search?media=audiobook&limit=10&term=${encodeURIComponent(query)}`
  );

  return (data.results ?? []).map((b) => {
    const year = b.releaseDate ? Number(b.releaseDate.slice(0, 4)) : null;
    const poster = b.artworkUrl100
      ? b.artworkUrl100.replace(/100x100bb/i, "600x600bb")
      : null;
    return {
      key: `itunes-book-${b.collectionId}`,
      source: "Apple Books",
      title: b.collectionName || "Untitled",
      altTitle: b.artistName ?? null,
      titleEn: b.collectionName ?? null,
      titleRu: null,
      posterUrl: poster,
      mediaType: "SERIES",
      isBook: true,
      authors: b.artistName ? [b.artistName] : [],
      episodes: 0,
      rating: 0,
      releaseYear: year && Number.isFinite(year) ? year : null,
      genres: b.primaryGenreName ? [b.primaryGenreName] : [],
      description: cleanDescription(b.description),
      anilistId: null,
      malId: null,
      shikimoriId: null,
      tmdbId: null,
      imdbId: null
    };
  });
}

// ---- Merge & Deduplicate Multi-Source Results ------------------------------
function mergeResults(lists: SearchResultItem[][]): SearchResultItem[] {
  const out: SearchResultItem[] = [];
  const seen = new Set<string>();

  for (const list of lists) {
    for (const item of list) {
      const idKey =
        item.anilistId
          ? `al:${item.mediaType}:${item.anilistId}`
          : item.malId
          ? `mal:${item.mediaType}:${item.malId}`
          : item.tmdbId
          ? `tmdb:${item.mediaType}:${item.tmdbId}`
          : `${item.mediaType}:${item.isBook ? "book" : "media"}:${normalizeForSearch(item.title)}:${item.releaseYear ?? ""}`;

      if (seen.has(idKey)) continue;
      seen.add(idKey);
      out.push(item);
    }
  }
  return out;
}

export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") ?? "").trim();
  const rawDir = (searchParams.get("direction") ?? "ANIME").toUpperCase();
  const direction: SearchDirection =
    rawDir === "TV_SERIES" || rawDir === "MANGA" || rawDir === "BOOKS"
      ? rawDir
      : "ANIME";

  if (query.length < 2) {
    const empty: SearchApiResponse = {
      query,
      direction,
      results: [],
      sourcesQueried: [],
      sourcesSucceeded: [],
      sourcesFailed: [],
      cached: false,
      tookMs: 0
    };
    return NextResponse.json(empty);
  }

  const cacheKey = `${direction}::${query.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) {
    return NextResponse.json(cached);
  }

  const tasks: Array<{ name: string; run: () => Promise<SearchResultItem[]> }> = [];

  if (direction === "ANIME") {
    tasks.push({ name: "AniList", run: () => searchAniList(query, "ANIME") });
    tasks.push({ name: "MAL (Jikan)", run: () => searchJikanAnime(query) });
  } else if (direction === "TV_SERIES") {
    const tmdbKey = process.env.TMDB_API_KEY?.trim();
    if (tmdbKey) {
      tasks.push({ name: "TMDB", run: () => searchTmdb(query, tmdbKey) });
    }
    tasks.push({ name: "TVMaze", run: () => searchTvMaze(query) });
    tasks.push({ name: "Apple Movies", run: () => searchItunesMovies(query) });
  } else if (direction === "MANGA") {
    tasks.push({ name: "MangaDex", run: () => searchMangaDex(query) });
    tasks.push({ name: "AniList Manga", run: () => searchAniList(query, "MANGA") });
  } else if (direction === "BOOKS") {
    tasks.push({ name: "Apple Books", run: () => searchItunesAudiobooks(query) });
    tasks.push({ name: "Open Library", run: () => searchOpenLibrary(query) });
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.run()));
  const succeededLists: SearchResultItem[][] = [];
  const sourcesSucceeded: string[] = [];
  const sourcesFailed: string[] = [];

  settled.forEach((res, idx) => {
    const name = tasks[idx].name;
    if (res.status === "fulfilled") {
      sourcesSucceeded.push(name);
      succeededLists.push(res.value);
    } else {
      sourcesFailed.push(name);
    }
  });

  const merged = mergeResults(succeededLists);
  const payload: SearchApiResponse = {
    query,
    direction,
    results: merged,
    sourcesQueried: tasks.map((t) => t.name),
    sourcesSucceeded,
    sourcesFailed,
    cached: false,
    tookMs: Date.now() - startedAt
  };

  // Only cache complete results (v3.4.5 rule: incomplete results are not cached)
  if (sourcesFailed.length === 0 && merged.length > 0) {
    setCached(cacheKey, payload);
  }

  return NextResponse.json(payload);
}

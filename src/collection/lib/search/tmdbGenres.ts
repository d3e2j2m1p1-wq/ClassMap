const MOVIE_GENRES: Record<number, string[]> = {
  28: ["Action"],
  12: ["Adventure"],
  16: ["Animation"],
  35: ["Comedy"],
  80: ["Crime"],
  99: ["Documentary"],
  18: ["Drama"],
  10751: ["Family"],
  14: ["Fantasy"],
  36: ["History"],
  27: ["Horror"],
  10402: ["Music"],
  9648: ["Mystery"],
  10749: ["Romance"],
  878: ["Sci-Fi"],
  10770: ["TV Movie"],
  53: ["Thriller"],
  10752: ["War"],
  37: ["Western"]
};

const TV_GENRES: Record<number, string[]> = {
  10759: ["Action", "Adventure"],
  16: ["Animation"],
  35: ["Comedy"],
  80: ["Crime"],
  99: ["Documentary"],
  18: ["Drama"],
  10751: ["Family"],
  10762: ["Kids"],
  9648: ["Mystery"],
  10763: ["News"],
  10764: ["Reality"],
  10765: ["Sci-Fi", "Fantasy"],
  10766: ["Soap"],
  10767: ["Talk"],
  10768: ["War", "Politics"],
  37: ["Western"]
};

export function mapTmdbGenreIds(ids: number[] | undefined, isTv: boolean): string[] {
  if (!ids || ids.length === 0) return [];
  const table = isTv ? TV_GENRES : MOVIE_GENRES;
  const out = new Set<string>();
  for (const id of ids) {
    const names = table[id];
    if (names) {
      for (const n of names) out.add(n);
    }
  }
  return Array.from(out);
}

// ═══════════════════════════════════════════════
//  ClassMap Library · My collection (Vetro): its lookups, on ClassMap's worker.
//    /api/vetro/search?direction=…&q=…   titles from TMDB, AniList, Shikimori, TVmaze, Jikan…
//    /api/vetro/title-meta?…              seasons, episodes and next release for one title
//    /api/vetro/image-proxy?url=…         a cover from one of a few picture sites (for share cards)
//    /api/vetro/calendar (POST)            upcoming episodes for the titles you follow (AniList)
//    /api/vetro/skip-segments?…            opening/ending times to skip (AniSkip, IntroDB)
//    /api/vetro/tracemoe (POST)            which anime a screenshot comes from (trace.moe)
//    /api/vetro/ai/chat (POST)             a short AI comment, with the person's own AI key
//    /api/vetro/abs (POST)                 Audiobookshelf's book list, when the browser can't ask it directly
//  Vetro's own route code (worker/vetro/*.ts). Only the search words or title ids are sent on;
//  nothing about the person is sent or kept. TMDB needs a key, set as a Cloudflare secret
//  (npx wrangler secret put TMDB_API_KEY); without it, movies and series come from TVmaze only.
// ═══════════════════════════════════════════════
import * as search from "./search";
import * as titleMeta from "./title-meta";
import * as imageProxy from "./image-proxy";
import * as calendar from "./calendar";
import * as skipSegments from "./skip-segments";
import * as tracemoe from "./tracemoe";
import * as aiChat from "./ai-chat";
import * as abs from "./abs";

type Env = Record<string, unknown>;
const ROUTES: Record<string, { GET?: (req: Request) => Promise<Response>; POST?: (req: Request) => Promise<Response> }> = {
  search, "title-meta": titleMeta, "image-proxy": imageProxy,
  calendar, "skip-segments": skipSegments, tracemoe,
  "ai/chat": aiChat, abs,
};

export async function vetro(request: Request, url: URL, env: Env): Promise<Response> {
  const name = url.pathname.slice("/api/vetro/".length).replace(/\/+$/, "");
  const route = ROUTES[name];
  if (!route) return Response.json({ error: "not found" }, { status: 404 });
  const handler = (route as Record<string, ((req: Request) => Promise<Response>) | undefined>)[request.method];
  if (!handler) return Response.json({ error: "method not allowed" }, { status: 405 });
  // Vetro's routes read their keys from process.env, as on a Node server
  const g = globalThis as unknown as { process?: { env: Record<string, string> } };
  g.process ??= { env: {} };
  for (const k of ["TMDB_API_KEY"]) if (typeof env[k] === "string") g.process.env[k] = env[k] as string;
  try {
    return await handler(request);
  } catch {
    return Response.json({ error: "lookup failed" }, { status: 502 });
  }
}

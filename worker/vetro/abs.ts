// ClassMap Library: Audiobookshelf's book list, for when the teacher's server doesn't let the
// browser ask it directly (no CORS). Only three read-only pages of Audiobookshelf's API, only on
// public https servers, and nothing is kept: not the address, not the token, not the list.
// (Playing never comes here: audio streams from the server to the browser.)
import { NextResponse } from "./next-server";

const PATH = /^\/api\/(libraries|libraries\/[\w-]{1,64}\/items\?[\w=&.%-]{0,200}|items\/[\w-]{1,64}\?expanded=1)$/;

// no local or private addresses: this is for servers on the internet
export function publicHttps(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".lan") || h.endsWith(".home.arpa")) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return null;
  }
  if (h.includes(":")) return null; // IPv6 literals: use a name
  return u;
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 4000) return NextResponse.json({ error: "Too long." }, { status: 413 });
  let body: { server?: string; token?: string; path?: string };
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Bad request." }, { status: 400 }); }
  const server = publicHttps(String(body.server || "").replace(/\/+$/, ""));
  const token = String(body.token || "").trim();
  const path = String(body.path || "");
  if (!server) return NextResponse.json({ error: "The server needs a public https:// address." }, { status: 400 });
  if (!token || token.length > 2000) return NextResponse.json({ error: "The API token is missing." }, { status: 400 });
  if (!PATH.test(path)) return NextResponse.json({ error: "Not an Audiobookshelf page ClassMap asks for." }, { status: 400 });

  const res = await fetch(server.origin + server.pathname.replace(/\/+$/, "") + path, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    redirect: "manual",
    signal: AbortSignal.timeout(12000),
  });
  if (res.status === 401 || res.status === 403) return NextResponse.json({ error: "token" }, { status: res.status });
  if (!res.ok) return NextResponse.json({ error: `The server answered ${res.status}.` }, { status: 502 });
  const text = await res.text();
  if (text.length > 8_000_000) return NextResponse.json({ error: "Too big." }, { status: 502 });
  try { return NextResponse.json(JSON.parse(text)); } catch { return NextResponse.json({ error: "That isn't Audiobookshelf." }, { status: 502 }); }
}

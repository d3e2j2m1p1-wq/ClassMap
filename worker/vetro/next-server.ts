// The two pieces of next/server that Vetro's routes use, for ClassMap's Cloudflare worker.
export type NextRequest = Request;
export class NextResponse extends Response {
  static json(body: unknown, init: ResponseInit = {}) {
    const headers = new Headers(init.headers);
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    return new Response(JSON.stringify(body), { ...init, headers });
  }
}

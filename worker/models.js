// ═══════════════════════════════════════════════
//  /models/… — the files of ClassMap Slides' optional AI helper model, from classmap.dev.
//  The browser asks only this site; the Worker passes on a fixed list of files from one pinned
//  revision of the model (Qwen3 1.7B, Apache 2.0, converted for WebLLM by MLC) and its WebGPU
//  program, and Cloudflare keeps a copy near the teacher. Anything not on the list is 404.
//  Nothing about the person asking is sent on or kept: no cookies, no query strings, GET only.
// ═══════════════════════════════════════════════
const MODEL = 'https://huggingface.co/mlc-ai/Qwen3-1.7B-q4f16_1-MLC/resolve/80b3abcec6c3b3f5355dc0cc99cc4fb578f192bc/';
const LIBS = 'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_84/base/';
const FILES = new Set(['mlc-chat-config.json', 'tensor-cache.json', 'ndarray-cache.json', 'tokenizer.json', 'tokenizer_config.json', 'vocab.json', 'merges.txt']);
const SHARDS = 30;
const LIB = 'Qwen3-1.7B-q4f16_1_cs1k-webgpu.wasm';
const TYPES = { json: 'application/json', txt: 'text/plain; charset=utf-8', bin: 'application/octet-stream', wasm: 'application/wasm' };

// /models/qwen3-1.7b/resolve/main/<file> or /models/lib/<program> → the pinned address, or null
export function modelUpstream(pathname) {
  let m = pathname.match(/^\/models\/qwen3-1\.7b\/resolve\/main\/([A-Za-z0-9_.-]+)$/);
  if (m) {
    const f = m[1], shard = f.match(/^params_shard_(\d{1,2})\.bin$/);
    if (FILES.has(f) || (shard && +shard[1] < SHARDS && String(+shard[1]) === shard[1])) return MODEL + f;
    return null;
  }
  m = pathname.match(/^\/models\/lib\/([A-Za-z0-9_.-]+)$/);
  return m && m[1] === LIB ? LIBS + LIB : null;
}

export async function models(request, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  const up = url.search ? null : modelUpstream(url.pathname);
  if (!up) return new Response('Not found', { status: 404 });
  let res;
  try {
    res = await fetch(up, { method: request.method, redirect: 'follow', cf: { cacheEverything: true, cacheTtl: 60 * 60 * 24 * 30 } });
  } catch {
    return new Response('The model download is not available right now.', { status: 502 });
  }
  if (!res.ok) return new Response('The model download is not available right now.', { status: res.status === 404 ? 404 : 502 });
  const ext = url.pathname.split('.').pop();
  const headers = new Headers({ 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  const len = res.headers.get('Content-Length');
  if (len && !res.headers.get('Content-Encoding')) headers.set('Content-Length', len);
  return new Response(res.body, { status: 200, headers });
}

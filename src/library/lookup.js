// ═══════════════════════════════════════════════
//  ClassMap Library: finding a book on Open Library (openlibrary.org, free, no key).
//  The browser asks Open Library itself; only if it can't (a school network that blocks it, or
//  a browser that refuses the answer) does it ask ClassMap's worker (/api/books), which passes on
//  the same answer and keeps nothing. Either way only the ISBN or the search words are sent.
//  findIsbn / search throw Error('offline') when neither can be reached.
// ═══════════════════════════════════════════════
import { isbn13, isbnUrl, searchUrl, coverUrl, fromIsbnAnswer, fromSearchAnswer } from './books.js';

const WAIT = 8000;
const ask = (url, opts = {}) => fetch(url, { ...opts, signal: AbortSignal.timeout(WAIT) });

async function viaWorker(path) {
  let res;
  try { res = await ask('/api/books/' + path); } catch { throw new Error('offline'); }
  if (res.status === 404) return null;
  if (!res.ok || !(res.headers.get('Content-Type') || '').includes('json')) throw new Error('offline');
  return res.json();
}

// One book by ISBN → book | null (Open Library doesn't know it)
export async function findIsbn(isbn) {
  const n = isbn13(isbn);
  if (!n) return null;
  try {
    const res = await ask(isbnUrl(n));
    if (res.ok) return fromIsbnAnswer(await res.json(), n);
  } catch { /* blocked or offline: try ClassMap's worker */ }
  const o = await viaWorker('isbn/' + n);
  return o?.book || null;
}

// Words (title, author) → up to 12 books
export async function search(q) {
  q = String(q).trim().slice(0, 100);
  if (q.length < 2) return [];
  try {
    const res = await ask(searchUrl(q));
    if (res.ok) return fromSearchAnswer(await res.json());
  } catch { /* try ClassMap's worker */ }
  const o = await viaWorker('search?q=' + encodeURIComponent(q));
  return o?.books || [];
}

// A cover picture from Open Library → a small JPEG Blob, or null
export async function fetchCover(id) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const okImage = r => r.ok && /^image\//.test(r.headers.get('Content-Type') || '');
  let blob = null;
  try {
    const r = await ask(coverUrl(id) + '?default=false');
    if (okImage(r)) blob = await r.blob();
  } catch { /* try ClassMap's worker */ }
  if (!blob) {
    try {
      const r = await ask('/api/books/cover/' + id);
      if (okImage(r)) blob = await r.blob();
    } catch { /* no cover then */ }
  }
  if (!blob || blob.size < 200) return null;   // Open Library's "no picture" placeholder is tiny
  try { return await shrinkImage(blob); } catch { return null; }
}

// A picture (a photo of a cover, a downloaded cover) → a JPEG at most 600 px tall or wide
export async function shrinkImage(blob, max = 600, quality = 0.82) {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('jpeg'))), 'image/jpeg', quality));
}

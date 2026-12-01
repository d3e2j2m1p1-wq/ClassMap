// ═══════════════════════════════════════════════
//  ClassMap Library: the class library on this device (IndexedDB), nothing anywhere else.
//    books  { id, title, subtitle, authors[], isbn, publisher, year, pages, level, genres[],
//             copies, notes, favorite, cover, addedAt, updatedAt }
//    covers { hash, blob, type }   cover pictures, stored once by fingerprint
//  Backups: one .cmlibrary file (compressed JSON) with the books and their covers.
// ═══════════════════════════════════════════════

const DB = 'library:books';
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('books', { keyPath: 'id' });
      db.createObjectStore('covers', { keyPath: 'hash' });
    };
    req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); dbp = null; }; resolve(db); };
    req.onerror = () => reject(req.error);
  });
  return dbp;
}
const done = tx => new Promise((res, rej) => { tx.oncomplete = res; tx.onabort = tx.onerror = () => rej(tx.error || new Error('Storage error')); });
const get = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

export const newId = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// A book with every field, whatever it came from (an old backup, a lookup, the form)
export function fixBook(b = {}) {
  const words = (a, n, max) => (Array.isArray(a) ? a : String(a ?? '').split(',')).map(x => String(x).trim().slice(0, max)).filter(Boolean).slice(0, n);
  const now = Date.now();
  const int = v => (Number.isFinite(+v) && +v > 0 ? Math.round(+v) : null);
  return {
    id: typeof b.id === 'string' && b.id ? b.id.slice(0, 40) : newId(),
    title: String(b.title ?? '').trim().slice(0, 200),
    subtitle: String(b.subtitle ?? '').trim().slice(0, 200),
    authors: words(b.authors, 6, 120),
    isbn: String(b.isbn ?? '').replace(/[^0-9X]/gi, '').toUpperCase().slice(0, 13),
    publisher: String(b.publisher ?? '').trim().slice(0, 120),
    year: int(b.year) && b.year < 3000 ? int(b.year) : null,
    pages: int(b.pages) && b.pages < 100000 ? int(b.pages) : null,
    level: String(b.level ?? '').trim().slice(0, 40),
    genres: words(b.genres, 8, 40),
    copies: Math.max(0, Math.min(999, Number.isFinite(+b.copies) ? Math.round(+b.copies) : 1)),
    notes: String(b.notes ?? '').slice(0, 2000),
    favorite: !!b.favorite,
    cover: typeof b.cover === 'string' && /^[0-9a-f]{64}$/.test(b.cover) ? b.cover : null,
    addedAt: +b.addedAt || now,
    updatedAt: +b.updatedAt || now,
  };
}

export async function listBooks() {
  const db = await open();
  return (await get(db.transaction('books').objectStore('books').getAll())).map(fixBook);
}
export async function getBook(id) {
  const db = await open();
  const b = await get(db.transaction('books').objectStore('books').get(id));
  return b ? fixBook(b) : null;
}
export async function saveBook(book) {
  const b = fixBook({ ...book, updatedAt: Date.now() });
  const db = await open();
  const tx = db.transaction('books', 'readwrite');
  tx.objectStore('books').put(b);
  await done(tx);
  return b;
}
export async function deleteBook(id) {
  const db = await open();
  const tx = db.transaction('books', 'readwrite');
  tx.objectStore('books').delete(id);
  await done(tx);
  await dropUnusedCovers();
}

// ── Covers ──
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export async function saveCover(blob) {
  const hash = hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  const db = await open();
  const tx = db.transaction('covers', 'readwrite');
  tx.objectStore('covers').put({ hash, blob, type: blob.type || 'image/jpeg' });
  await done(tx);
  return hash;
}
const urls = new Map();
export async function coverURL(hash) {
  if (!hash) return '';
  if (urls.has(hash)) return urls.get(hash);
  const db = await open();
  const c = await get(db.transaction('covers').objectStore('covers').get(hash));
  const u = c ? URL.createObjectURL(c.blob) : '';
  urls.set(hash, u);
  return u;
}
async function dropUnusedCovers() {
  const db = await open();
  const books = await get(db.transaction('books').objectStore('books').getAll());
  const used = new Set(books.map(b => b.cover).filter(Boolean));
  const keys = await get(db.transaction('covers').objectStore('covers').getAllKeys());
  const tx = db.transaction('covers', 'readwrite');
  for (const k of keys) if (!used.has(k)) { tx.objectStore('covers').delete(k); urls.delete(k); }
  await done(tx);
}

// Ask the browser to keep this site's storage (so it isn't cleared when the device is low on space)
export const persist = () => navigator.storage?.persist?.().catch(() => {});

// ── Backups ──
const KIND = 'classmap-library';
const b64 = async blob => { let s = ''; const a = new Uint8Array(await blob.arrayBuffer()); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s, type) => { const bin = atob(s); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type }); };
const gzip = async bytes => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
const gunzip = async bytes => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

export async function backupBlob() {
  const db = await open();
  const books = (await get(db.transaction('books').objectStore('books').getAll())).map(fixBook);
  const used = new Set(books.map(b => b.cover).filter(Boolean));
  const covers = [];
  for (const c of await get(db.transaction('covers').objectStore('covers').getAll())) if (used.has(c.hash)) covers.push({ hash: c.hash, type: c.type, data: await b64(c.blob) });
  const json = JSON.stringify({ kind: KIND, version: 1, exportedAt: new Date().toISOString(), books, covers });
  return new Blob([await gzip(new TextEncoder().encode(json))], { type: 'application/octet-stream' });
}

// A backup file → { books, covers } (throws 'not-a-backup' for anything else)
export async function readBackup(file) {
  let bytes = new Uint8Array(await file.arrayBuffer());
  try { if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await gunzip(bytes); } catch { throw new Error('not-a-backup'); }
  let o;
  try { o = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error('not-a-backup'); }
  if (o?.kind !== KIND || !Array.isArray(o.books)) throw new Error('not-a-backup');
  return { books: o.books.slice(0, 20000).map(fixBook).filter(b => b.title), covers: Array.isArray(o.covers) ? o.covers : [] };
}

// Add a backup's books: new ones are added, ones already here are kept unless the backup's is newer
export async function restore({ books, covers }) {
  const db = await open();
  const have = new Map((await get(db.transaction('books').objectStore('books').getAll())).map(b => [b.id, b]));
  let added = 0, updated = 0;
  const tx = db.transaction(['books', 'covers'], 'readwrite');
  for (const c of covers) {
    if (typeof c?.hash !== 'string' || !/^[0-9a-f]{64}$/.test(c.hash) || typeof c.data !== 'string') continue;
    try { tx.objectStore('covers').put({ hash: c.hash, blob: unb64(c.data, /^image\/(jpeg|png|webp|gif)$/.test(c.type) ? c.type : 'image/jpeg'), type: c.type }); } catch { /* a broken picture: the book keeps no cover */ }
  }
  for (const b of books) {
    const old = have.get(b.id);
    if (!old) added++;
    else if (b.updatedAt > (old.updatedAt || 0)) updated++;
    else continue;
    tx.objectStore('books').put(b);
  }
  await done(tx);
  return { added, updated };
}

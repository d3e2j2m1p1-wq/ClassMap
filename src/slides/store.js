// ═══════════════════════════════════════════════
//  ClassMap Slides: decks on this device (IndexedDB), nothing anywhere else.
//    decks  { id, …deck }          the whole deck
//    meta   { id, title, … }       what Your decks lists, without loading every slide
//    assets { hash, blob, type }   pictures, stored once by fingerprint and shared by every deck
//  Backups: one .cmslides file (compressed JSON) with the decks and their pictures.
// ═══════════════════════════════════════════════
import { fixDeck, metaOf, deckAssets } from './model.js';

const DB = 'slides:decks';
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('decks', { keyPath: 'id' });
      db.createObjectStore('meta', { keyPath: 'id' });
      db.createObjectStore('assets', { keyPath: 'hash' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}
const done = tx => new Promise((res, rej) => { tx.oncomplete = res; tx.onabort = tx.onerror = () => rej(tx.error || new Error('Storage error')); });
const get = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

export async function listDecks() {
  const db = await open();
  return get(db.transaction('meta').objectStore('meta').getAll());
}
export async function loadDeck(id) {
  const db = await open();
  const d = await get(db.transaction('decks').objectStore('decks').get(id));
  if (!d) throw new Error('missing');
  return fixDeck(d);
}
export async function saveDeck(deck) {
  const db = await open();
  const tx = db.transaction(['decks', 'meta'], 'readwrite');
  tx.objectStore('decks').put(deck);
  tx.objectStore('meta').put(metaOf(deck));
  await done(tx);
}
export async function deleteDeck(id) {
  const db = await open();
  const tx = db.transaction(['decks', 'meta'], 'readwrite');
  tx.objectStore('decks').delete(id);
  tx.objectStore('meta').delete(id);
  await done(tx);
}

// ── Pictures ──
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export async function putAsset(blob) {
  const bytes = await blob.arrayBuffer();
  const hash = hex(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 32);
  const db = await open();
  const tx = db.transaction('assets', 'readwrite');
  tx.objectStore('assets').put({ hash, blob: new Blob([bytes], { type: blob.type || 'image/png' }), type: blob.type || 'image/png' });
  await done(tx);
  return hash;
}
export async function getAsset(hash) {
  const db = await open();
  return get(db.transaction('assets').objectStore('assets').get(hash));
}
const urls = new Map();
// An address the page can show the picture from (made once per picture)
export async function assetURL(hash) {
  if (urls.has(hash)) return urls.get(hash);
  const a = await getAsset(hash).catch(() => null);
  if (!a) return '';
  const u = URL.createObjectURL(a.blob);
  urls.set(hash, u);
  return u;
}

// Ask the browser not to clear the decks when space runs low (Safari may still say no)
export async function persist() {
  try { return await navigator.storage?.persist?.(); } catch { return false; }
}

// ── Backup and restore ──
const KIND = 'classmap-slides-backup';
async function gzip(bytes, back) {
  const s = new Blob([bytes]).stream().pipeThrough(back ? new DecompressionStream('gzip') : new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = str => { const s = atob(str); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

// Decks (whole) plus every picture they use, as one compressed file
export async function encodeDecks(decks) {
  const hashes = [...new Set(decks.flatMap(deckAssets))];
  const assets = [];
  for (const h of hashes) {
    const a = await getAsset(h).catch(() => null);
    if (a) assets.push({ hash: h, type: a.type, data: b64(new Uint8Array(await a.blob.arrayBuffer())) });
  }
  const json = JSON.stringify({ kind: KIND, v: 1, exportedAt: new Date().toISOString(), decks, assets });
  return gzip(new TextEncoder().encode(json));
}
export async function allDecks() {
  const db = await open();
  return (await get(db.transaction('decks').objectStore('decks').getAll())).map(fixDeck);
}
export async function decodeDecks(bytes) {
  let o;
  try { o = JSON.parse(new TextDecoder().decode(await gzip(bytes, true))); } catch { throw new Error('not-backup'); }
  if (o?.kind !== KIND || !Array.isArray(o.decks)) throw new Error('not-backup');
  return { decks: o.decks.map(fixDeck), assets: Array.isArray(o.assets) ? o.assets : [] };
}
export async function putAssetsFromBackup(assets) {
  const db = await open();
  const tx = db.transaction('assets', 'readwrite');
  for (const a of assets) {
    if (!a?.hash || !a.data) continue;
    tx.objectStore('assets').put({ hash: a.hash, blob: new Blob([unb64(a.data)], { type: a.type || 'image/png' }), type: a.type || 'image/png' });
  }
  await done(tx);
}

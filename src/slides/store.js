// ═══════════════════════════════════════════════
//  ClassMap Slides: decks on this device (IndexedDB), nothing anywhere else.
//    decks  { id, …deck }          the whole deck
//    meta   { id, title, … }       what Your decks lists, without loading every slide
//    assets { hash, blob, type }   pictures, stored once by fingerprint and shared by every deck
//    snaps  { key, deckId, at, … }  automatic versions of each deck (version history)
//  Backups: one .cmslides file (compressed JSON) with the decks and their pictures.
//  A locked .cmslides file is the same, encrypted with a password (AES-256-GCM, key from
//  PBKDF2-SHA-256): without the password it can't be opened, by anyone, ClassMap included.
// ═══════════════════════════════════════════════
import { fixDeck, metaOf, deckAssets } from './model.js';

const DB = 'slides:decks';
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = e => {
      const db = req.result;
      if (e.oldVersion < 1) {
        db.createObjectStore('decks', { keyPath: 'id' });
        db.createObjectStore('meta', { keyPath: 'id' });
        db.createObjectStore('assets', { keyPath: 'hash' });
      }
      if (e.oldVersion < 2) db.createObjectStore('snaps', { keyPath: 'key' }).createIndex('deck', 'deckId');
    };
    req.onblocked = () => { /* another tab has the old version open; it closes on versionchange */ };
    req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); dbp = null; }; resolve(db); };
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
  const tx = db.transaction(['decks', 'meta', 'snaps'], 'readwrite');
  tx.objectStore('decks').delete(id);
  tx.objectStore('meta').delete(id);
  tx.objectStore('snaps').delete(IDBKeyRange.bound(id + ':', id + ':\uffff'));
  await done(tx);
}

// ── Version history: a snapshot of the deck now and then while it's edited ──
// Kept: every snapshot from the last day, then one a day for 30 days; at most 60 per deck.
const SNAP_GAP = 10 * 60 * 1000;
export async function listSnapshots(deckId) {
  const db = await open();
  const all = await get(db.transaction('snaps').objectStore('snaps').index('deck').getAll(deckId));
  return all.map(({ deck, ...m }) => m).sort((a, b) => b.at - a.at);
}
export async function getSnapshot(key) {
  const db = await open();
  const s = await get(db.transaction('snaps').objectStore('snaps').get(key));
  return s ? { ...s, deck: fixDeck(s.deck) } : null;
}
// force: take one even if the last is recent (before a restore, an import over the deck…)
export async function snapshot(deck, { force = false, why = '' } = {}) {
  const db = await open();
  const list = await listSnapshots(deck.id);
  const now = Date.now();
  if (!force && list[0] && now - list[0].at < SNAP_GAP) return false;
  if (list[0] && list[0].updatedAt === deck.updatedAt) return false;     // nothing changed since
  const tx = db.transaction('snaps', 'readwrite');
  const os = tx.objectStore('snaps');
  os.put({ key: `${deck.id}:${String(now).padStart(15, '0')}`, deckId: deck.id, at: now, why, updatedAt: deck.updatedAt, title: deck.title, slides: deck.slides.length, deck: structuredClone(deck) });
  // thin out the old ones
  const day = 86400000, keep = new Set(), seenDay = new Set();
  for (const s of [{ at: now }, ...list]) {
    if (now - s.at < day) { keep.add(s.at); continue; }
    const d = Math.floor(s.at / day);
    if (now - s.at < 30 * day && !seenDay.has(d)) { seenDay.add(d); keep.add(s.at); }
  }
  [...list].filter((s, i) => !keep.has(s.at) || i >= 59).forEach(s => os.delete(s.key));
  await done(tx);
  return true;
}

// ── Locked files ──
const MAGIC = new TextEncoder().encode('CMSLOCK1');
const ITER = 600000;
export const isLocked = bytes => bytes.length > 40 && MAGIC.every((b, i) => bytes[i] === b);
async function pwKey(pw, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pw).normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function lockBytes(bytes, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: MAGIC }, await pwKey(pw, salt), bytes));
  const out = new Uint8Array(MAGIC.length + 28 + ct.length);
  out.set(MAGIC); out.set(salt, 8); out.set(iv, 24); out.set(ct, 36);
  return out;
}
export async function unlockBytes(bytes, pw) {
  if (!isLocked(bytes)) return bytes;
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(24, 36), additionalData: MAGIC }, await pwKey(pw, bytes.slice(8, 24)), bytes.slice(36)));
  } catch { throw new Error('wrong-password'); }
}

// ── Pictures ──
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export async function putAsset(blob) {
  const bytes = await blob.arrayBuffer();
  const hash = hex(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 32);
  const db = await open();
  const tx = db.transaction('assets', 'readwrite');
  const store = tx.objectStore('assets');
  const rq = store.get(hash);   // keep the date it was first added
  rq.onsuccess = () => store.put({ hash, blob: new Blob([bytes], { type: blob.type || 'image/png' }), type: blob.type || 'image/png', at: rq.result?.at || Date.now() });
  await done(tx);
  return hash;
}
export async function getAsset(hash) {
  const db = await open();
  return get(db.transaction('assets').objectStore('assets').get(hash));
}
// Your pictures (Slides 11): every picture on this device, newest first (older ones, saved before
// the date was kept, come last). Only what the list needs: no picture is read here.
export async function listAssets() {
  const db = await open();
  const store = db.transaction('assets').objectStore('assets');
  const rows = await new Promise((res, rej) => {
    const out = [];
    const rq = store.openCursor();
    rq.onsuccess = () => { const c = rq.result; if (!c) return res(out); const v = c.value; out.push({ hash: v.hash, type: v.type || v.blob?.type || '', at: v.at || 0, size: v.blob?.size || 0 }); c.continue(); };
    rq.onerror = () => rej(rq.error);
  });
  return rows.filter(r => /^image\//.test(r.type) && !/svg/.test(r.type)).sort((a, b) => b.at - a.at);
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

// Decks plus their pictures as one plain object (a backup file, or what Send & receive sends)
export async function bundleDecks(decks) {
  const hashes = [...new Set(decks.flatMap(deckAssets))];
  const assets = [];
  for (const h of hashes) {
    const a = await getAsset(h).catch(() => null);
    if (a) assets.push({ hash: h, type: a.type, data: b64(new Uint8Array(await a.blob.arrayBuffer())) });
  }
  return { kind: KIND, v: 1, exportedAt: new Date().toISOString(), decks, assets };
}
export const readBundle = o => {
  if (o?.kind !== KIND || !Array.isArray(o.decks)) throw new Error('not-backup');
  return { decks: o.decks.map(fixDeck), assets: Array.isArray(o.assets) ? o.assets : [] };
};
// Decks (whole) plus every picture they use, as one compressed file
export async function encodeDecks(decks) {
  return gzip(new TextEncoder().encode(JSON.stringify(await bundleDecks(decks))));
}
export async function allDecks() {
  const db = await open();
  return (await get(db.transaction('decks').objectStore('decks').getAll())).map(fixDeck);
}
export async function decodeDecks(bytes) {
  let o;
  try { o = JSON.parse(new TextDecoder().decode(await gzip(bytes, true))); } catch { throw new Error('not-backup'); }
  return readBundle(o);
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

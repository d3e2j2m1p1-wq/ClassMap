// ═══════════════════════════════════════════════
//  ClassMap Library: the class library on this device (IndexedDB), nothing anywhere else.
//    books  { id, title, subtitle, authors[], isbn, publisher, year, pages, level, genres[],
//             copies, notes, favorite, cover, addedAt, updatedAt }
//    covers { hash, blob, type }   cover pictures, stored once by fingerprint
//    loans  { id, bookId, title, classId, studentId, name, out, due, back, updatedAt }
//           a copy checked out to a student (back = when it came back; null while it's out)
//    logs   { id, classId, studentId, name, bookId, title, date, pages, minutes, stars, finished, note, updatedAt }
//           a student's reading log
//    tracks { id, bookId, index, name, size, type, duration, remote?, drive?, updatedAt }   an audiobook's files, in chapter order
//      (remote = { item, ino }: the file is on the teacher's Audiobookshelf server and streams from it; see abs.js)
//      (drive = { ids, ours }: the file is in Google Drive too, so other devices can get it. The list of
//      tracks syncs; a track from another device has no audio here until it is got from Drive.)
//    audio  { id, blob }                                         the audio itself (big; kept apart)
//    listen { bookId, track, time, rate, pausedAt, updatedAt }   where listening stopped
//    marks  { id, bookId, track, time, note, at }                bookmarks
//  Students come from the seating chart's classes on this device; each loan and log keeps the
//  student's name too, so it still reads right after the student leaves the class.
//  Backups: one .cmlibrary file (compressed JSON) with the books, covers, loans, logs, bookmarks and
//  where each audiobook was left. Not the audio files (too big): the teacher keeps those.
// ═══════════════════════════════════════════════
import { fileGone, filesChanged } from './filenotes.js';

const DB = 'library:books';
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 3);
    req.onupgradeneeded = e => {
      const db = req.result;
      if (e.oldVersion < 1) {
        db.createObjectStore('books', { keyPath: 'id' });
        db.createObjectStore('covers', { keyPath: 'hash' });
      }
      if (e.oldVersion < 2) {
        db.createObjectStore('loans', { keyPath: 'id' });
        db.createObjectStore('logs', { keyPath: 'id' });
      }
      if (e.oldVersion < 3) {
        db.createObjectStore('tracks', { keyPath: 'id' }).createIndex('book', 'bookId');
        db.createObjectStore('audio', { keyPath: 'id' });
        db.createObjectStore('listen', { keyPath: 'bookId' });
        db.createObjectStore('marks', { keyPath: 'id' }).createIndex('book', 'bookId');
      }
    };
    req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); dbp = null; }; resolve(db); };
    req.onerror = () => reject(req.error);
  });
  return dbp;
}
const done = tx => new Promise((res, rej) => { tx.oncomplete = res; tx.onabort = tx.onerror = () => rej(tx.error || new Error('Storage error')); });
const get = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

// ── for Google Drive sync (src/collection/lib/google/librarySync.ts) ──
// A change to books, check-outs or reading logs says so (sync runs a few seconds later), and a
// deletion leaves a note with its time, so another device's older copy doesn't bring it back.
const GONE_KEY = 'cm-lib-gone';
const SYNCED = new Set(['books', 'loans', 'logs']);
export const changed = () => { try { dispatchEvent(new CustomEvent('cm-library-change')); } catch { /* no window */ } };
export function gone() { try { return JSON.parse(localStorage.getItem(GONE_KEY)) || {}; } catch { return {}; } }
export function setGone(g) { try { localStorage.setItem(GONE_KEY, JSON.stringify(g)); } catch { /* full */ } }
function tomb(store, id) { const g = gone(); (g[store] ||= {})[id] = Date.now(); setGone(g); changed(); }
// Records another device deleted: gone here too (no notes, no events: this is the sync itself)
export async function dropSynced(store, ids) {
  if (!ids.length) return;
  const db = await open();
  const tx = db.transaction(store, 'readwrite');
  for (const id of ids) tx.objectStore(store).delete(id);
  await done(tx);
  if (store === 'books') await dropUnusedCovers();
}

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
  changed();
  return b;
}
export async function deleteBook(id) {
  const db = await open();
  const tx = db.transaction('books', 'readwrite');
  tx.objectStore('books').delete(id);
  await done(tx);
  tomb('books', id);
  await deleteAudio(id);
  await dropUnusedCovers();
}

// ── Audiobooks ──
// "Chapter 2" before "Chapter 10" (Vetro's natural order)
export function naturalOrder(a, b) {
  let i = 0, j = 0;
  const dig = c => c >= '0' && c <= '9';
  const runEnd = (s, k, d) => { while (k < s.length && dig(s[k]) === d) k++; return k; };
  while (i < a.length && j < b.length) {
    if (dig(a[i]) && dig(b[j])) {
      const ae = runEnd(a, i, true), be = runEnd(b, j, true);
      const an = a.slice(i, ae).replace(/^0+/, '') || '0', bn = b.slice(j, be).replace(/^0+/, '') || '0';
      if (an.length !== bn.length) return an.length - bn.length;
      if (an !== bn) return an < bn ? -1 : 1;
      i = ae; j = be;
    } else {
      const ca = a[i].toLowerCase(), cb = b[j].toLowerCase();
      if (ca !== cb) return ca < cb ? -1 : 1;
      i++; j++;
    }
  }
  if (i === a.length && j === b.length) return a < b ? -1 : a > b ? 1 : 0;
  return (a.length - i) - (b.length - j);
}
export const isAudioFile = f => /^audio\//.test(f.type) || /\.(mp3|m4a|m4b|aac|ogg|oga|opus|wav|flac|webm)$/i.test(f.name);

export async function listTracks(bookId) {
  const db = await open();
  return (await get(db.transaction('tracks').objectStore('tracks').index('book').getAll(bookId))).sort((a, b) => a.index - b.index);
}
// every book's audio, briefly: Map(bookId → { count, size, duration })
export async function audioSummary() {
  const db = await open();
  const m = new Map();
  for (const t of await get(db.transaction('tracks').objectStore('tracks').getAll())) {
    const s = m.get(t.bookId) || { count: 0, size: 0, duration: 0 };
    s.count++; s.size += t.size; s.duration += t.duration || 0;
    m.set(t.bookId, s);
  }
  return m;
}
export async function getAudio(id) {
  const db = await open();
  return (await get(db.transaction('audio').objectStore('audio').get(id)))?.blob || null;
}
// Add files to a book's audio: all its files end up in natural order by name.
// files: [{ file, duration }]; onEach(n) after each one is stored
export async function addTracks(bookId, files, onEach = () => {}) {
  const have = await listTracks(bookId);
  const added = [];
  let n = 0;
  for (const { file, duration } of files) {
    const id = newId().replace(/^b/, 'a');
    const db = await open();
    const tx = db.transaction(['audio', 'tracks'], 'readwrite');
    tx.objectStore('audio').put({ id, blob: file });
    const rec = { id, bookId, index: 0, name: String(file.webkitRelativePath || file.name).slice(0, 300), size: file.size, type: file.type || '', duration: Number.isFinite(duration) ? duration : 0, updatedAt: Date.now(), ...(file.driveId ? { drive: { ids: [file.driveId], ours: false } } : {}) };
    tx.objectStore('tracks').put(rec);
    await done(tx);
    added.push(rec);
    onEach(++n);
  }
  const all = [...have, ...added].sort((a, b) => naturalOrder(a.name, b.name));
  const db = await open();
  const tx = db.transaction('tracks', 'readwrite');
  all.forEach((t, i) => { if (t.index !== i || added.includes(t)) { t.index = i; t.updatedAt = Date.now(); } tx.objectStore('tracks').put(t); });
  await done(tx);
  filesChanged();
  return all;
}
// Audiobookshelf books: tracks that stream from the server instead of audio kept here
export async function addRemoteTracks(bookId, files) {
  const db = await open();
  const tx = db.transaction('tracks', 'readwrite');
  const recs = files.map((f, i) => ({ id: newId().replace(/^b/, 'a'), bookId, index: i, name: String(f.name || '').slice(0, 300), size: 0, type: f.type || '', duration: +f.duration || 0, remote: { item: String(f.item), ino: String(f.ino) } }));
  for (const r of recs) tx.objectStore('tracks').put(r);
  await done(tx);
  return recs;
}
// the Audiobookshelf items already on the shelf
export async function remoteItems() {
  const db = await open();
  return new Set((await get(db.transaction('tracks').objectStore('tracks').getAll())).filter(t => t.remote).map(t => t.remote.item));
}
// The audio goes; the book stays. → bytes freed
export async function deleteAudio(bookId, quiet = false) {
  const tracks = await listTracks(bookId);
  if (!quiet) for (const t of tracks) if (!t.remote) fileGone('audio', t);   // other devices delete it too
  const db = await open();
  const tx = db.transaction(['tracks', 'audio', 'listen', 'marks'], 'readwrite');
  for (const t of tracks) { tx.objectStore('tracks').delete(t.id); tx.objectStore('audio').delete(t.id); }
  tx.objectStore('listen').delete(bookId);
  try { localStorage.removeItem(quickKey(bookId)); } catch { /* fine */ }
  const mk = tx.objectStore('marks').index('book').getAllKeys(bookId);
  mk.onsuccess = () => mk.result.forEach(k => tx.objectStore('marks').delete(k));
  await done(tx);
  return tracks.reduce((n, t) => n + t.size, 0);
}
// ── for the sync and Google Drive (src/collection/lib/files/cloud.ts) ──
// every track kept here or in Drive (not Audiobookshelf ones), with here = its audio is on this device
export async function allTrackMeta() {
  const db = await open();
  const tracks = (await get(db.transaction('tracks').objectStore('tracks').getAll())).filter(t => !t.remote);
  const have = new Set(await get(db.transaction('audio').objectStore('audio').getAllKeys()));
  return tracks.map(t => ({ ...t, here: have.has(t.id) }));
}
export async function tracksHere(bookId) {
  const db = await open();
  const have = new Set(await get(db.transaction('audio').objectStore('audio').getAllKeys()));
  return (await listTracks(bookId)).map(t => ({ ...t, here: !!t.remote || have.has(t.id) }));
}
export async function putTrackMeta(t) {
  const { here, ...rec } = t;
  await put('tracks', rec);
}
export async function dropTrack(id) {
  const db = await open();
  const tx = db.transaction(['tracks', 'audio'], 'readwrite');
  tx.objectStore('tracks').delete(id); tx.objectStore('audio').delete(id);
  await done(tx);
}
export async function setTrackDrive(id, drive) {
  const db = await open();
  const t = await get(db.transaction('tracks').objectStore('tracks').get(id));
  if (!t) return;
  await put('tracks', { ...t, drive, updatedAt: Date.now() });
  filesChanged();
}
export async function trackUpload(id) {
  const db = await open();
  const t = await get(db.transaction('tracks').objectStore('tracks').get(id));
  const blob = await getAudio(id);
  return t && blob ? { blob, name: t.name.split('/').pop(), type: t.type || blob.type || 'audio/mpeg', zip: false } : null;
}
export async function fillTrack(id, blobs) {
  if (blobs[0]) await put('audio', { id, blob: blobs[0] });
}

// Where listening stopped. Also kept in localStorage, which is written at once: a page that closes
// or reloads right after a pause may not finish writing to IndexedDB. The newer of the two wins.
const quickKey = id => 'cm-lib-pos-' + id;
export async function getListen(bookId) {
  const db = await open();
  const slow = (await get(db.transaction('listen').objectStore('listen').get(bookId))) || null;
  let quick = null;
  try { quick = JSON.parse(localStorage.getItem(quickKey(bookId)) || 'null'); } catch { /* none */ }
  return quick && (!slow || quick.updatedAt > slow.updatedAt) ? { ...quick, bookId } : slow;
}
export function saveListen(r) {
  const rec = { bookId: r.bookId, track: Math.max(0, r.track | 0), time: Math.max(0, +r.time || 0), rate: +r.rate || 1, pausedAt: +r.pausedAt || 0, updatedAt: Date.now() };
  try { localStorage.setItem(quickKey(r.bookId), JSON.stringify(rec)); } catch { /* full or private: IndexedDB still has it */ }
  return put('listen', rec);
}
export async function listMarks(bookId) {
  const db = await open();
  return (await get(db.transaction('marks').objectStore('marks').index('book').getAll(bookId))).sort((a, b) => a.track - b.track || a.time - b.time);
}
export const saveMark = m => put('marks', { id: m.id || newId().replace(/^b/, 'm'), bookId: m.bookId, track: m.track | 0, time: +m.time || 0, note: String(m.note ?? '').slice(0, 200), at: m.at || Date.now() });
export const deleteMark = id => drop('marks', id);

// ── Loans and reading logs ──
const day = /^\d{4}-\d\d-\d\d$/;
const short = (v, n) => String(v ?? '').trim().slice(0, n);
export function fixLoan(l = {}) {
  return {
    id: short(l.id, 40) || newId().replace(/^b/, 'l'),
    bookId: short(l.bookId, 40), title: short(l.title, 200),
    classId: short(l.classId, 60), className: short(l.className, 80), studentId: short(l.studentId, 80), name: short(l.name, 120),
    out: +l.out || Date.now(), due: day.test(l.due) ? l.due : '', back: +l.back || null,
    updatedAt: +l.updatedAt || Date.now(),
  };
}
export function fixLog(g = {}) {
  const int = (v, max) => (Number.isFinite(+v) && +v > 0 ? Math.min(max, Math.round(+v)) : null);
  return {
    id: short(g.id, 40) || newId().replace(/^b/, 'g'),
    classId: short(g.classId, 60), studentId: short(g.studentId, 80), name: short(g.name, 120),
    bookId: short(g.bookId, 40), title: short(g.title, 200),
    date: day.test(g.date) ? g.date : '', pages: int(g.pages, 100000), minutes: int(g.minutes, 10000),
    stars: Math.max(0, Math.min(5, Math.round(+g.stars || 0))), finished: !!g.finished, note: String(g.note ?? '').slice(0, 1000),
    updatedAt: +g.updatedAt || Date.now(),
  };
}
async function all(store, fix) {
  const db = await open();
  return (await get(db.transaction(store).objectStore(store).getAll())).map(fix);
}
async function put(store, rec) {
  const db = await open();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(rec);
  await done(tx);
  if (SYNCED.has(store)) changed();
  return rec;
}
async function drop(store, id) {
  const db = await open();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(id);
  await done(tx);
  if (SYNCED.has(store)) tomb(store, id);
}
export const listLoans = () => all('loans', fixLoan);
export const saveLoan = l => put('loans', fixLoan({ ...l, updatedAt: Date.now() }));
export const deleteLoan = id => drop('loans', id);
export const listLogs = () => all('logs', fixLog);
export const saveLog = g => put('logs', fixLog({ ...g, updatedAt: Date.now() }));
export const deleteLog = id => drop('logs', id);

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
export async function coverBlob(hash) {
  const db = await open();
  return (await get(db.transaction('covers').objectStore('covers').get(hash)))?.blob || null;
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

// Everything in the library but the audio, as one object (for backups and Send & receive)
export async function libraryObject() {
  const db = await open();
  const books = (await get(db.transaction('books').objectStore('books').getAll())).map(fixBook);
  const used = new Set(books.map(b => b.cover).filter(Boolean));
  const covers = [];
  for (const c of await get(db.transaction('covers').objectStore('covers').getAll())) if (used.has(c.hash)) covers.push({ hash: c.hash, type: c.type, data: await b64(c.blob) });
  const loans = (await get(db.transaction('loans').objectStore('loans').getAll())).map(fixLoan);
  const logs = (await get(db.transaction('logs').objectStore('logs').getAll())).map(fixLog);
  const listen = await get(db.transaction('listen').objectStore('listen').getAll());
  const marks = await get(db.transaction('marks').objectStore('marks').getAll());
  return { kind: KIND, version: 3, exportedAt: new Date().toISOString(), books, covers, loans, logs, listen, marks };
}
export async function backupBlob() {
  const json = JSON.stringify(await libraryObject());
  return new Blob([await gzip(new TextEncoder().encode(json))], { type: 'application/octet-stream' });
}

// A backup file → { books, covers } (throws 'not-a-backup' for anything else)
export async function readBackup(file) {
  let bytes = new Uint8Array(await file.arrayBuffer());
  try { if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await gunzip(bytes); } catch { throw new Error('not-a-backup'); }
  let o;
  try { o = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error('not-a-backup'); }
  return readLibraryObject(o);
}
// a library object (from a backup or another device) → checked parts (throws 'not-a-backup')
export function readLibraryObject(o) {
  if (o?.kind !== KIND || !Array.isArray(o.books)) throw new Error('not-a-backup');
  const list = (a, fix, n) => (Array.isArray(a) ? a.slice(0, n).map(fix) : []);
  return { books: o.books.slice(0, 20000).map(fixBook).filter(b => b.title), covers: Array.isArray(o.covers) ? o.covers : [], loans: list(o.loans, fixLoan, 100000), logs: list(o.logs, fixLog, 200000),
    listen: list(o.listen, r => ({ bookId: String(r?.bookId || ''), track: Math.max(0, r?.track | 0), time: Math.max(0, +r?.time || 0), rate: +r?.rate || 1, pausedAt: +r?.pausedAt || 0, updatedAt: +r?.updatedAt || 0 }), 20000).filter(r => r.bookId),
    marks: list(o.marks, m => ({ id: String(m?.id || ''), bookId: String(m?.bookId || ''), track: m?.track | 0, time: +m?.time || 0, note: String(m?.note ?? '').slice(0, 200), at: +m?.at || 0 }), 100000).filter(m => m.id && m.bookId) };
}

// Add a backup's books: new ones are added, ones already here are kept unless the backup's is newer
export async function restore({ books, covers, loans = [], logs = [], listen = [], marks = [] }) {
  const db = await open();
  const have = new Map((await get(db.transaction('books').objectStore('books').getAll())).map(b => [b.id, b]));
  let added = 0, updated = 0;
  const tx = db.transaction(['books', 'covers', 'loans', 'logs', 'listen', 'marks'], 'readwrite');
  for (const r of listen) { const os = tx.objectStore('listen'); const q = os.get(r.bookId); q.onsuccess = () => { if (!q.result || r.updatedAt > (q.result.updatedAt || 0)) os.put(r); }; }
  for (const m of marks) tx.objectStore('marks').put(m);
  // loans and logs: the newer copy of each wins
  for (const [store, recs] of [['loans', loans], ['logs', logs]]) {
    const os = tx.objectStore(store);
    for (const r of recs) {
      const q = os.get(r.id);
      q.onsuccess = () => { if (!q.result || r.updatedAt > (q.result.updatedAt || 0)) os.put(r); };
    }
  }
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
  changed();
  return { added, updated };
}

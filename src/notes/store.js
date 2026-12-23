// ═══════════════════════════════════════════════
//  The new ClassMap Notes: where notes are kept. Everything stays in this browser (IndexedDB
//  'cm-notes'); nothing is sent anywhere.
//
//  Every note is a Yjs document, whatever kind it is (page, list or board), so live boards in N5
//  and shared lists later need no change of format. The database has three parts:
//    notes    one small record per note, for lists and search without opening the note:
//             { id, kind, title, createdAt, updatedAt, trashedAt (0 = not in the trash), pinned }
//    docs     the note's Yjs document, saved whole: { id, state, at }
//    updates  the changes made since then, each one a Yjs update: { note, u, at }
//  Changes are saved straight after they're made, before anything else runs (changes made
//  together become one update), and again when the page is hidden or closed. Now and then a note's updates are folded into its saved
//  document, all in one transaction, so nothing is lost if the browser stops halfway.
//
//  Two tabs: what one tab saves is passed to the other (BroadcastChannel), so a note open in
//  both stays the same. Even without that, Yjs merges both tabs' changes the next time it opens.
//
//  Two more parts, for lists (N1):
//    past     items added before, for suggestions while typing: { key, text, count, last, heading }
//    usual    what was on a list the last time it was finished, by the list's name: { key, title, entries, at }
//
//  And one for pages (N2):
//    files    pictures in pages, kept apart from the document so it stays small: { id, note, blob, type, at }.
//             The page holds only the file's id. Deleted with the note.
//
//  The trash: a deleted note gets trashedAt and stays for trashDays() days (days.js); then
//  purgeTrash() deletes it for good. deleteForever() only ever deletes a note that is in the trash.
// ═══════════════════════════════════════════════
import * as Y from 'yjs';
import { trashDays, isExpired } from './days.js';

const DB_NAME = 'cm-notes';
const VERSION = 3;            // 2: past and usual (N1) · 3: files (N2)
export const KINDS = ['page', 'list', 'board'];
const COMPACT_AT = 80;        // updates waiting before a note is folded into its saved document

const LOAD = Symbol('load'), REMOTE = Symbol('remote');
export const changes = new EventTarget();        // 'change': a note was made, changed, trashed or deleted
const changed = id => changes.dispatchEvent(new CustomEvent('change', { detail: { id } }));

// ── the database ──
let dbp = null;
export function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    let r;
    try { r = indexedDB.open(DB_NAME, VERSION); } catch (e) { rej(e); return; }
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('notes')) db.createObjectStore('notes', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('updates')) db.createObjectStore('updates', { autoIncrement: true }).createIndex('note', 'note');
      if (!db.objectStoreNames.contains('past')) db.createObjectStore('past', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('usual')) db.createObjectStore('usual', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' }).createIndex('note', 'note');
    };
    r.onsuccess = () => {
      const db = r.result;
      db.onversionchange = () => { db.close(); dbp = null; };   // a newer version in another tab
      res(db);
    };
    r.onerror = () => rej(r.error);
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error || new Error('aborted')); });
async function tx(stores, mode, work) {
  const db = await openDB();
  const t = db.transaction(stores, mode);
  const end = done(t);
  let out;
  try { out = await work(t); } catch (e) { try { t.abort(); } catch { /* already over */ } await end.catch(() => {}); throw e; }
  await end;
  return out;
}

export function newId() {
  const b = new Uint8Array(9);
  crypto.getRandomValues(b);
  return Array.from(b, x => (x % 36).toString(36)).join('');
}

// ── notes (the small records) ──
export async function createNote({ kind = 'page', title = '' } = {}) {
  if (!KINDS.includes(kind)) throw new Error('unknown kind: ' + kind);
  const now = Date.now();
  const note = { id: newId(), kind, title: String(title), createdAt: now, updatedAt: now, trashedAt: 0, pinned: false };
  const empty = new Y.Doc();
  const state = Y.encodeStateAsUpdate(empty);
  empty.destroy();
  await tx(['notes', 'docs'], 'readwrite', t => {
    t.objectStore('notes').add(note);
    t.objectStore('docs').put({ id: note.id, state, at: now });
  });
  changed(note.id); tell({ type: 'changed', id: note.id });
  return note;
}

export const getNote = id => tx(['notes'], 'readonly', t => req(t.objectStore('notes').get(id)));

// listNotes(): the notes not in the trash, newest change first. listNotes({ trashed: true }): the trash, newest first.
export async function listNotes({ trashed = false } = {}) {
  const all = await tx(['notes'], 'readonly', t => req(t.objectStore('notes').getAll()));
  return all.filter(n => !!n.trashedAt === trashed)
    .sort((a, b) => trashed ? b.trashedAt - a.trashedAt : b.updatedAt - a.updatedAt);
}

export async function updateNote(id, patch, { touch = true } = {}) {
  const note = await tx(['notes'], 'readwrite', async t => {
    const s = t.objectStore('notes'), n = await req(s.get(id));
    if (!n) return null;
    const { id: _ignored, ...rest } = patch;
    Object.assign(n, rest);
    if (touch) n.updatedAt = Date.now();
    s.put(n);
    return n;
  });
  if (note) { changed(id); tell({ type: 'changed', id }); }
  return note;
}

// ── the trash ──
export const trashNote = id => updateNote(id, { trashedAt: Date.now() }, { touch: false });
export const restoreNote = id => updateNote(id, { trashedAt: 0 }, { touch: false });

// Deletes a note for good: its record, its document and its updates, in one transaction.
// Only a note that is in the trash; anything else is left alone (returns false).
export async function deleteForever(id) {
  const gone = await tx(['notes', 'docs', 'updates', 'files'], 'readwrite', async t => {
    const n = await req(t.objectStore('notes').get(id));
    if (!n?.trashedAt) return false;
    t.objectStore('notes').delete(id);
    t.objectStore('docs').delete(id);
    const keys = await req(t.objectStore('updates').index('note').getAllKeys(id));
    for (const k of keys) t.objectStore('updates').delete(k);
    for (const k of await req(t.objectStore('files').index('note').getAllKeys(id))) t.objectStore('files').delete(k);
    return true;
  });
  if (gone) { drop(id); changed(id); tell({ type: 'changed', id }); }
  return gone;
}

export async function emptyTrash() {
  let n = 0;
  for (const note of await listNotes({ trashed: true })) if (await deleteForever(note.id)) n++;
  return n;
}

// Deletes what has been in the trash longer than the trash keeps things. Returns how many.
export async function purgeTrash({ now = Date.now(), days = trashDays() } = {}) {
  let n = 0;
  for (const note of await listNotes({ trashed: true })) if (isExpired(note, now, days) && await deleteForever(note.id)) n++;
  return n;
}

// ── documents ──
const open = new Map();   // id → { id, doc, refs, pending, timer }

// Opens a note's Yjs document. Every change made to it is saved; close() when done with it.
// Opening the same note twice in one tab gives the same document.
export async function openDoc(id) {
  let e = open.get(id);
  if (e) { e.refs++; return handle(e); }
  const { snap, ups } = await tx(['notes', 'docs', 'updates'], 'readonly', async t => {
    const n = await req(t.objectStore('notes').get(id));
    if (!n) throw new Error('That note is no longer on this device.');
    return { snap: await req(t.objectStore('docs').get(id)), ups: await req(t.objectStore('updates').index('note').getAll(id)) };
  });
  e = open.get(id);           // opened by another call while this one was reading
  if (e) { e.refs++; return handle(e); }
  const doc = new Y.Doc({ guid: id });
  doc.transact(() => {
    if (snap?.state) Y.applyUpdate(doc, snap.state, LOAD);
    for (const u of ups) Y.applyUpdate(doc, u.u, LOAD);
  }, LOAD);
  e = { id, doc, refs: 1, pending: [], timer: 0 };
  doc.on('update', (u, origin) => {
    if (origin === LOAD || origin === REMOTE) return;
    e.pending.push(u);
    if (e.timer) return;
    e.timer = 1;
    queueMicrotask(() => { e.timer = 0; save(e).catch(() => {}); });
  });
  open.set(id, e);
  if (ups.length >= COMPACT_AT) compact(id).catch(() => {});
  return handle(e);
}
const handle = e => ({ doc: e.doc, flush: () => save(e), close: () => closeDoc(e) });

async function save(e) {
  if (!e.pending.length) return;
  const u = e.pending.length === 1 ? e.pending[0] : Y.mergeUpdates(e.pending);
  e.pending = [];
  const at = Date.now();
  try {
    await tx(['notes', 'updates'], 'readwrite', async t => {
      t.objectStore('updates').add({ note: e.id, u, at });
      const s = t.objectStore('notes'), n = await req(s.get(e.id));
      if (n) { n.updatedAt = at; s.put(n); }
    });
  } catch (err) {
    e.pending.unshift(u);       // keep it, to try again with the next change
    throw err;
  }
  tell({ type: 'update', id: e.id, u });
  changed(e.id);
}

async function closeDoc(e) {
  await save(e).catch(() => {});
  if (--e.refs > 0) return;
  open.delete(e.id);
  e.doc.destroy();
  compact(e.id).catch(() => {});     // in the background: the next screen doesn't wait for it
}
function drop(id) {           // a note deleted for good: forget its open document, unsaved changes too
  const e = open.get(id);
  if (!e) return;
  e.pending = [];
  open.delete(id);
  e.doc.destroy();
}

// Folds a note's updates into its saved document (one transaction: all or nothing)
export async function compact(id) {
  return tx(['docs', 'updates'], 'readwrite', async t => {
    const snap = await req(t.objectStore('docs').get(id));
    if (!snap) return 0;
    const idx = t.objectStore('updates').index('note');
    const [keys, ups] = await Promise.all([req(idx.getAllKeys(id)), req(idx.getAll(id))]);
    if (!keys.length) return 0;
    const d = new Y.Doc();
    Y.applyUpdate(d, snap.state);
    for (const u of ups) Y.applyUpdate(d, u.u);
    t.objectStore('docs').put({ id, state: Y.encodeStateAsUpdate(d), at: Date.now() });
    d.destroy();
    for (const k of keys) t.objectStore('updates').delete(k);
    return keys.length;
  });
}

// Saves every open note now (the page is being hidden or closed)
export function flushAll() { return Promise.all([...open.values()].map(e => save(e).catch(() => {}))); }

// ── past items and usual items (lists) ──
const key = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const PAST_MAX = 1500;        // the most items remembered; the ones used least and longest ago go first

// An item was added to a list: remember it (and the heading it went under) for suggestions
export async function rememberItem(text, heading = '') {
  const k = key(text);
  if (!k) return;
  await tx(['past'], 'readwrite', async t => {
    const s = t.objectStore('past'), p = await req(s.get(k));
    s.put({ key: k, text: String(text).trim(), count: (p?.count || 0) + 1, last: Date.now(), heading: String(heading || '') });
    if (!p && (await req(s.count())) > PAST_MAX) {
      const all = await req(s.getAll());
      all.sort((a, b) => (a.count - b.count) || (a.last - b.last));
      for (const old of all.slice(0, all.length - PAST_MAX)) s.delete(old.key);
    }
  });
}
export const pastItems = () => tx(['past'], 'readonly', t => req(t.objectStore('past').getAll()));
export const forgetItem = text => tx(['past'], 'readwrite', t => { t.objectStore('past').delete(key(text)); });

export async function saveUsual(title, entries) {
  const k = key(title);
  if (!k || !entries?.length) return;
  await tx(['usual'], 'readwrite', t => { t.objectStore('usual').put({ key: k, title: String(title).trim(), entries, at: Date.now() }); });
}
export const getUsual = title => key(title) ? tx(['usual'], 'readonly', t => req(t.objectStore('usual').get(key(title)))) : Promise.resolve(undefined);

// ── files (pictures in pages) ──
// (id: kept as it is, for a picture that came from a live board's guest)
export async function saveFile(note, blob, id) {
  const f = { id: typeof id === 'string' && /^[a-z0-9]{6,40}$/.test(id) ? id : newId() + newId().slice(0, 4), note, blob, type: blob.type || 'application/octet-stream', at: Date.now() };
  await tx(['files'], 'readwrite', t => { t.objectStore('files').put(f); });
  return f.id;
}
export const getFile = id => tx(['files'], 'readonly', t => req(t.objectStore('files').get(id)));
const urls = new Map();
// A URL a picture can be shown from (made once per file, kept while Notes is open)
export async function fileURL(id) {
  if (urls.has(id)) return urls.get(id);
  const f = await getFile(id).catch(() => null);
  if (!f?.blob) return null;
  const u = URL.createObjectURL(f.blob);
  urls.set(id, u);
  return u;
}

// ── other tabs ──
let channel = null;
try { channel = new BroadcastChannel('cm-notes'); } catch { /* old browser: each tab on its own */ }
function tell(msg) { try { channel?.postMessage(msg); } catch { /* closed */ } }
channel?.addEventListener('message', ({ data: m }) => {
  if (!m?.id) return;
  if (m.type === 'update' && m.u) { const e = open.get(m.id); if (e) Y.applyUpdate(e.doc, m.u, REMOTE); }
  changed(m.id);
});

// Asks the browser to keep these notes even when the device is short of space
export async function persist() {
  try { return await navigator.storage?.persist?.(); } catch { return false; }
}

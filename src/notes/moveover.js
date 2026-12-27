// ═══════════════════════════════════════════════
//  The new ClassMap Notes, moving over (N7): the notes the old Notes (/notes, the AFFiNE fork)
//  kept in this browser come into the new Notes, the first time it opens, and again from
//  Settings → Saving → Bring in notes from the old Notes (for anything written there since).
//   • Reads only: the old Notes' notebooks stay exactly as they were. Nothing leaves the device.
//   • Each old page becomes a page, or a board when it was a whiteboard (both sides are kept: a
//     page's whiteboard is on the other side of Flip, and the other way round); pictures come along;
//     links between pages point to the new notes; favorites are pinned; the top folder comes along
//     (a second notebook's notes go in a folder named after it); pages in the old trash go to the
//     trash here.
//   • Each old page comes over once (remembered in cm-notes-moved), so running it again only
//     brings what's new.
//  The old Notes' storage: AFFiNE's web storage (MIT), IndexedDB 'local:workspace:<id>':
//  'snapshots' and 'updates' (Yjs, per document), 'blobs' and 'blobData' (pictures). affine.js reads
//  the documents.
// ═══════════════════════════════════════════════
import * as Y from 'yjs';
import * as S from './store.js';
import * as B from './board.js';
import * as A from './affine.js';
import { summaryOf } from './connect.js';
import { folderNames, setFolderNames, setPref } from './prefs.js';

const LIST_KEY = 'affine-local-workspace';          // the old Notes' list of notebooks
const MOVED_KEY = 'cm-notes-moved';                 // { '<notebook>/<page>': new id }
const CHECKED_KEY = 'cm-notes-moved-checked';       // the first open has looked
const STARTER_FOLDERS = ['Templates', 'Plantillas'];
const dbName = id => `local:workspace:${id}`;

const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || '') ?? d; } catch { return d; } };
const moved = () => { const m = readJSON(MOVED_KEY, {}); return m && typeof m === 'object' ? m : {}; };
const remember = m => { try { localStorage.setItem(MOVED_KEY, JSON.stringify(m)); } catch { /* full */ } };
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// ── finding the old notebooks (without ever making a database that isn't there) ──
let known = false;
export const hasOld = () => known;                   // Settings shows "Bring in notes from the old Notes" only then
export async function lookForOld() { try { known = (await oldNotebooks()).length > 0; } catch { known = false; } return known; }
export async function oldNotebooks() {
  const ids = new Set();
  const list = readJSON(LIST_KEY, []);
  if (Array.isArray(list)) list.forEach(x => { const id = typeof x === 'string' ? x : x?.id; if (typeof id === 'string' && id) ids.add(id); });
  try { for (const d of await indexedDB.databases()) { const m = /^local:workspace:(.+)$/.exec(d.name || ''); if (m) ids.add(m[1]); } } catch { /* this browser can't list them: the old Notes' own list will do */ }
  return [...ids];
}
function openOld(id) {
  return new Promise(res => {
    let fresh = false;
    const r = indexedDB.open(dbName(id));
    r.onupgradeneeded = e => { if (e.oldVersion === 0) { fresh = true; r.transaction.abort(); } };
    r.onsuccess = () => { if (fresh) { r.result.close(); res(null); } else res(r.result); };
    r.onerror = () => res(null);
    r.onblocked = () => res(null);
  });
}
const all = (db, store) => new Promise(res => {
  if (!db.objectStoreNames.contains(store)) { res([]); return; }
  const q = db.transaction(store, 'readonly').objectStore(store).getAll();
  q.onsuccess = () => res(q.result || []); q.onerror = () => res([]);
});
const one = (db, store, key) => new Promise(res => {
  if (!db.objectStoreNames.contains(store)) { res(null); return; }
  const q = db.transaction(store, 'readonly').objectStore(store).get(key);
  q.onsuccess = () => res(q.result || null); q.onerror = () => res(null);
});
const bytes = v => (v instanceof Uint8Array ? v : v instanceof ArrayBuffer ? new Uint8Array(v) : ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : null);

// every document of one notebook, as Yjs updates (its snapshot and the updates since, merged)
async function readNotebook(id) {
  const db = await openOld(id);
  if (!db) return null;
  try {
    const parts = new Map();
    const add = (docId, bin) => { const b = bytes(bin); if (!docId || !b?.length) return; let p = parts.get(docId); if (!p) { p = []; parts.set(docId, p); } p.push(b); };
    for (const s of await all(db, 'snapshots')) add(s.docId, s.bin ?? s.blob);
    for (const u of await all(db, 'updates')) add(u.docId, u.bin ?? u.blob);
    const docs = new Map();
    for (const [docId, p] of parts) { try { docs.set(docId, p.length === 1 ? p[0] : Y.mergeUpdates(p)); } catch { /* a damaged document is skipped */ } }
    const blobs = new Map((await all(db, 'blobs')).filter(b => !b.deletedAt).map(b => [b.key, b.mime]));
    return { db, docs, blobs, picture: async key => { const d = await one(db, 'blobData', key); const b = bytes(d?.data); return b ? new Blob([b], { type: blobs.get(key) || 'image/png' }) : null; } };
  } catch { db.close(); return null; }
}
const ydoc = u => { const d = new Y.Doc(); if (u) try { Y.applyUpdate(d, u); } catch { /* damaged */ } return d; };

// What's waiting to come over: { notebooks, pages } (pages not brought in yet, the trash included)
export async function waiting() {
  const m = moved();
  let pages = 0, notebooks = 0;
  for (const id of await oldNotebooks()) {
    const nb = await readNotebook(id);
    if (!nb) continue;
    try {
      const root = nb.docs.get(id);
      if (!root) continue;
      notebooks++;
      pages += A.workspaceInfo(ydoc(root)).pages.filter(p => !m[`${id}/${p.id}`]).length;
    } finally { nb.db.close(); }
  }
  return { notebooks, pages };
}

// Brings everything that hasn't come over yet. Returns { pages, boards, pictures, notebooks }.
export async function moveOver({ progress = () => {} } = {}) {
  const m = moved();
  const out = { pages: 0, boards: 0, pictures: 0, notebooks: 0 };
  const ids = await oldNotebooks();
  const books = [];
  for (const id of ids) { const nb = await readNotebook(id); if (nb?.docs.get(id)) books.push({ id, nb }); else nb?.db.close(); }
  const many = books.length > 1;
  const folders = new Set();
  const { fillPage } = await import('./editor.js');
  try {
    // every page's new id first, so links between pages can point at them
    const plan = [];
    for (const { id, nb } of books) {
      const info = A.workspaceInfo(ydoc(nb.docs.get(id)));
      const tops = A.topFolders(A.tableRows(ydoc(nb.docs.get('db$folders'))));
      const props = A.docProps(A.tableRows(ydoc(nb.docs.get('db$docProperties'))));
      const favs = A.favoriteIds(A.tableRows(ydoc(nb.docs.get('userdata$__local__$favorite'))));
      const titles = new Map(info.pages.map(p => [p.id, String(p.title || '')]));
      for (const p of info.pages) {
        const key = `${id}/${p.id}`;
        if (!m[key]) plan.push({ id, nb, p, key, nid: newId(), info, tops, props, favs, titles });
      }
    }
    const ids2 = new Map(plan.map(x => [x.key, x.nid]));
    const link = (book, pageId) => { const n = m[`${book}/${pageId}`] || ids2.get(`${book}/${pageId}`); return n ? '#/open/' + n : null; };
    let done = 0;
    for (const x of plan) {
      progress(++done, plan.length);
      const doc = ydoc(x.nb.docs.get(x.p.id));
      // pictures first (the new note keeps its own copies)
      const files = new Map();
      for (const k of A.pictureKeys(doc)) {
        const blob = await x.nb.picture(k).catch(() => null);
        if (blob) { files.set(k, await S.saveFile(x.nid, blob)); out.pictures++; }
      }
      const ctx = { file: k => files.get(String(k)) || null, link: pid => link(x.id, pid), title: pid => x.titles.get(pid) || '' };
      const content = A.pageContent(doc, ctx), items = A.boardItems(doc, ctx);
      const mode = x.props.get(x.p.id)?.primaryMode;
      const kind = (mode === 'edgeless' && items.length) || (!content.length && items.length) ? 'board' : 'page';
      const fresh = new Y.Doc();
      if (content.length) {
        try { fillPage(fresh, { type: 'doc', content }); }
        catch { fillPage(fresh, { type: 'doc', content: plainLines(content) }); }   // something the editor can't take: its words, at least
      }
      if (items.length) fresh.transact(() => { for (const it of items) B.add(fresh, it); });
      let folder = x.tops.get(x.p.id) || (many ? (x.info.name || '').trim().slice(0, 40) : '');
      if (folder) folders.add(folder);
      const now = Date.now();
      const title = String(x.p.title || A.pageTitle(doc) || '').trim().slice(0, 120);
      const rec = {
        id: x.nid, kind, title, createdAt: Number(x.p.createDate) || now, updatedAt: Number(x.p.updatedDate) || Number(x.p.createDate) || now,
        openedAt: 0, pinned: x.favs.has(x.p.id), folder, trashedAt: x.p.trash ? now : 0, metaAt: now, from: 'old-notes',
      };
      await S.mergeNote(rec, Y.encodeStateAsUpdate(fresh));
      await summaryOf(x.nid).catch(() => {});
      m[x.key] = x.nid;
      remember(m);
      out[kind === 'board' ? 'boards' : 'pages']++;
    }
    out.notebooks = books.length;
    // folders: the ones that came along; folders on if any held more than the starter templates
    if (folders.size) {
      const mine = folderNames();
      setFolderNames([...mine, ...[...folders].filter(f => !mine.includes(f))]);
      if ([...folders].some(f => !STARTER_FOLDERS.includes(f))) setPref('folders', true);
    }
  } finally { books.forEach(b => b.nb.db.close()); }
  return out;
}
// a page as plain paragraphs (the fallback)
function plainLines(content) {
  const lines = [];
  (function walk(nodes) { for (const n of nodes || []) { if (n.type === 'text') continue; const t = (n.content || []).filter(c => c.type === 'text').map(c => c.text).join(''); if (t) lines.push(t); walk(n.content); } })(content);
  return lines.map(t => ({ type: 'paragraph', content: [{ type: 'text', text: t }] }));
}

// The first time the new Notes opens on a device: look, and bring them in
export async function firstOpen({ toast, t, go }) {
  try { if (localStorage.getItem(CHECKED_KEY)) return; } catch { return; }
  let w;
  try { w = await waiting(); } catch { return; }
  if (!w.pages) { try { localStorage.setItem(CHECKED_KEY, String(Date.now())); } catch { /* private */ } return; }
  toast(t('Bringing in your notes from the old Notes…'), { ms: 60000 });
  try {
    const r = await moveOver();
    localStorage.setItem(CHECKED_KEY, String(Date.now()));
    const n = r.pages + r.boards;
    toast(n === 1 ? t('Brought in 1 note from the old Notes.') : t('Brought in {} notes from the old Notes.', n), { ms: 10000, actions: [{ label: t('See them'), run: () => go() }] });
  } catch { toast(t('Couldn’t bring in the old notes. Try again from Settings → Saving.'), { ms: 10000 }); }
}
export const resetFirstOpen = () => { try { localStorage.removeItem(CHECKED_KEY); } catch { /* private */ } };
export const markChecked = () => { try { localStorage.setItem(CHECKED_KEY, String(Date.now())); } catch { /* private */ } };
// the note an old page became (null: it hasn't come over)
export const movedId = (notebook, page) => moved()[`${notebook}/${page}`] || null;
export const movedKeys = () => new Set(Object.keys(moved()));

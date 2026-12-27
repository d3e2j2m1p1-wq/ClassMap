// ═══════════════════════════════════════════════
//  The new ClassMap Notes, connected (N6): Notes and the other ClassMap apps on this device.
//   • Recent (the app bar's clock, src/site/catalog.js): opening a note puts it there. Its link is
//     #/open/<id>, which finds the note whatever kind it has become.
//   • A readable copy of each page and list for the other apps (IndexedDB 'classmap-notes-index',
//     the same place the Notes fork wrote, keys 'nn/<id>'): Slides and Seating's From ClassMap
//     pick them up (a page as slides, a list as names). Kept up to date in the background; the
//     fork's own copies go once their pages have come over (moveover.js).
//   • From ClassMap (grab): a seating chart, a class list, a deck, a book or Pixel art into a page;
//     a class list's names into a list; a picture or names (as sticky notes) onto a board.
//   • Send to Slides: a page or a list, as slides.
//   • #take: what another app sent to Notes (a deck's outline, a book) becomes a new page; a class
//     list becomes a list. (The AFFiNE fork's #cm-take works too, for a tab opened before N8.)
//  Nothing leaves the browser.
// ═══════════════════════════════════════════════
import * as S from './store.js';
import * as L from './list.js';
import * as B from './board.js';
import { pageSummary } from './page.js';
import { pageOutline, listOutline, outlineToPage, namesContent, bookContent, pictureContent } from './outline.js';
import { noteName } from './names.js';
import { t } from './i18n.js';
import { toast } from './ui.js';
import { noteRecent, forgetRecent, renameRecent, listRecent, sendTo, takeParcel } from '../site/catalog.js';
import { movedKeys } from './moveover.js';

const INDEX = 'classmap-notes-index', PREFIX = 'nn/';

// ── a note's card on the home screen, from its writing (after merging another copy) ──
export async function summaryOf(id) {
  const n = await S.getNote(id);
  if (!n) return;
  const h = await S.openDoc(id);
  try {
    const sum = n.kind === 'list' ? L.summary(L.read(h.doc)) : n.kind === 'board' ? B.boardSummary(h.doc) : pageSummary(h.doc);
    await S.updateNote(id, sum, { touch: false });
  } finally { await h.close(); }
}

// ── Recent ──
export async function opened(id) {
  const n = await S.getNote(id).catch(() => null);
  if (n && !n.trashedAt) noteRecent({ app: 'notes', kind: 'new', id, title: noteName(n) });
}
export const forgotten = id => forgetRecent('notes', id);

// ── readable copies for the other apps ──
function indexDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(INDEX, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pages', { keyPath: 'key' });   // the same shape the fork and catalog.js make
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function indexRun(mode, work) {
  const db = await indexDB();
  try {
    return await new Promise((res, rej) => {
      const tx = db.transaction('pages', mode), st = tx.objectStore('pages');
      let out;
      Promise.resolve(work(st)).then(v => { out = v; }, rej);
      tx.oncomplete = () => res(out); tx.onerror = tx.onabort = () => rej(tx.error);
    });
  } finally { db.close(); }
}
const get = (st, req = st.getAll()) => new Promise(res => { req.onsuccess = () => res(req.result); req.onerror = () => res(null); });

// The outline of a page or a list (what the other apps read)
export async function outlineOf(n) {
  const h = await S.openDoc(n.id);
  try { return n.kind === 'list' ? listOutline(L.read(h.doc)) : pageOutline(h.doc); } finally { await h.close(); }
}

let copying = null, again = false;
// Brings every copy up to date: new and changed pages and lists in, deleted and trashed ones out
export function refreshCopies() {
  if (copying) { again = true; return copying; }
  copying = (async () => {
    try {
      const notes = (await S.allNotes()).filter(n => !n.trashedAt && !n.archivedAt && (n.kind === 'page' || n.kind === 'list'));
      const everything = (await indexRun('readonly', st => get(st))) || [];
      const copies = new Map(everything.filter(p => String(p.key).startsWith(PREFIX)).map(p => [p.page, p]));
      const want = new Set(notes.map(n => n.id));
      const stale = [...copies.keys()].filter(id => !want.has(id));
      // the old Notes' copies of pages that have come over (they'd show twice in the other apps)
      const came = movedKeys();
      const oldCopies = everything.filter(p => !String(p.key).startsWith(PREFIX) && came.has(`${p.ws}/${p.page}`)).map(p => p.key);
      const fresh = [];
      for (const n of notes) {
        const c = copies.get(n.id), at = Math.max(n.updatedAt || 0, n.metaAt || 0);
        if (c && c.updatedAt >= at && c.title === n.title) continue;
        fresh.push({ key: PREFIX + n.id, ws: 'nn', page: n.id, notebook: n.folder || t('Notes'), title: n.title || '', kind: n.kind, updatedAt: at, items: await outlineOf(n).catch(() => []), pictures: [] });
      }
      if (stale.length || fresh.length || oldCopies.length) await indexRun('readwrite', st => { stale.forEach(id => st.delete(PREFIX + id)); oldCopies.forEach(k => st.delete(k)); fresh.forEach(p => st.put(p)); });
      // Recent: notes in the trash or deleted leave it
      const here = new Map((await S.allNotes()).filter(n => !n.trashedAt).map(n => [n.id, n]));
      for (const r of listRecent()) {
        if (r.app !== 'notes' || r.kind !== 'new') continue;
        if (!here.has(r.id)) forgetRecent('notes', r.id); else renameRecent('notes', r.id, noteName(here.get(r.id)));    // renamed since
      }
    } catch { /* this browser is blocking storage: the other apps just don't see Notes */ }
    finally {
      copying = null;
      if (again) { again = false; setTimeout(refreshCopies, 0); }
    }
  })();
  return copying;
}
let copyTimer = 0;
export function keepCopies() {
  refreshCopies();
  S.changes.addEventListener('change', () => { clearTimeout(copyTimer); copyTimer = setTimeout(refreshCopies, 2500); });
}

// ── pictures that came from another app ──
async function pictureFile(noteId, blob) {
  return S.saveFile(noteId, blob);
}
async function sizeOf(blob) {
  try { const b = await createImageBitmap(blob); const s = { w: b.width, h: b.height }; b.close?.(); return s; } catch { return { w: 800, h: 600 }; }
}

// ── From ClassMap ──
const pickerFor = {
  page: { apps: ['seating', 'slides', 'library', 'pixel'], uses: { list: ['todo', 'text'], deck: ['outline'], book: ['book', 'picture'] } },
  list: { apps: ['seating'], kinds: ['list'], uses: { list: ['text'] } },
  board: { apps: ['seating', 'library', 'pixel'], uses: { list: ['stickies'], book: ['picture'] } },
};
async function pick(kind) {
  const { grabFrom } = await import('../site/grab.js');
  return grabFrom(pickerFor[kind]);
}
// into a page, where the cursor is
export async function grabIntoPage(editor, noteId) {
  const r = await pick('page');
  if (!r || !editor) return false;
  const p = r.parcel;
  let content;
  if (p.type === 'picture') content = pictureContent(await pictureFile(noteId, p.blob), p.alt || p.title || '');
  else if (p.type === 'names') content = namesContent(p, r.as);
  else if (p.type === 'book') content = bookContent(p, p.cover ? await pictureFile(noteId, p.cover) : '', bookWords());
  else if (p.type === 'outline') content = [{ type: 'heading', attrs: { level: 2 }, content: p.title ? [{ type: 'text', text: p.title }] : [] }, ...outlineToPage(p.items || []).content];
  else return false;
  editor.chain().focus().insertContent(content).run();
  toast(t('Added from ClassMap'));
  return true;
}
const bookWords = () => ({ by: t('by {}'), level: t('Level: {}'), pages: t('Pages: {}'), year: t('Published: {}') });
// a class list's names into a list, under its name
export async function grabIntoList(doc) {
  const r = await pick('list');
  if (!r || r.parcel?.type !== 'names') return 0;
  const p = r.parcel, names = p.names.filter(n => String(n).trim());
  doc.transact(() => {
    if (p.title) L.add(doc, { text: p.title, kind: 'heading' });
    for (const n of names) L.add(doc, { text: n });
  });
  toast(t('Added {} names', names.length));
  return names.length;
}
// onto a board: a picture in the middle; names as sticky notes in rows
export async function grabOntoBoard(put, noteId) {
  const r = await pick('board');
  if (!r) return false;
  const p = r.parcel;
  if (p.type === 'picture') {
    const fid = await pictureFile(noteId, p.blob), s = await sizeOf(p.blob);
    const w = Math.min(1200, s.w), h = Math.round(w * s.h / Math.max(1, s.w));
    put({ type: 'image', file: fid, x: Math.round((B.W - w) / 2), y: Math.max(0, Math.round((B.H - h) / 2)), w, h: Math.min(B.H, h) });
    return true;
  }
  if (p.type === 'names') {
    const names = p.names.filter(n => String(n).trim()).slice(0, 60), cols = Math.min(8, Math.max(1, Math.ceil(Math.sqrt(names.length * 1.8))));
    const gap = 30, size = B.STICKY, left = Math.max(0, Math.round((B.W - cols * (size + gap)) / 2));
    names.forEach((n, i) => put({ type: 'sticky', color: B.STICKY_COLORS[i % B.STICKY_COLORS.length], x: left + (i % cols) * (size + gap), y: 120 + Math.floor(i / cols) * (size + gap), w: size, h: size, text: n }));
    toast(t('Added {} names', names.length));
    return true;
  }
  return false;
}

// ── Send to Slides (call straight from the tap, so the new tab may open) ──
export function sendToSlides(n) {
  return sendTo('slides', async () => { await S.flushAll(); return { type: 'outline', title: noteName(n), items: await outlineOf(n) }; })
    .catch(() => toast(t('Couldn’t send it. Try again.')));
}

// ── #take: what another ClassMap app sent here ──
export async function take() {
  toast(t('Getting what you sent…'), { ms: 30000 });
  const p = await takeParcel({ to: 'notes' }).catch(() => null);
  if (!p) { toast(t('Nothing arrived. Try sending it again.'), { ms: 6000 }); return '#/'; }
  if (p.type === 'names') {
    const n = await S.createNote({ kind: 'list', title: p.title || '' });
    const h = await S.openDoc(n.id);
    h.doc.transact(() => { for (const name of p.names) if (String(name).trim()) L.add(h.doc, { text: name }); });
    await S.updateNote(n.id, L.summary(L.read(h.doc)), { touch: false });
    await h.close();
    toast(t('Got it'));
    return '#/list/' + n.id;
  }
  const n = await S.createNote({ kind: 'page', title: p.title || '' });
  let content;
  if (p.type === 'outline') content = outlineToPage(p.items || []).content;
  else if (p.type === 'book') content = bookContent(p, p.cover ? await pictureFile(n.id, p.cover) : '', bookWords()).slice(1);
  else if (p.type === 'picture' && p.blob) content = pictureContent(await pictureFile(n.id, p.blob), p.alt || '');
  else content = [];
  const { fillPage } = await import('./editor.js');
  const h = await S.openDoc(n.id);
  fillPage(h.doc, { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] });
  await S.updateNote(n.id, pageSummary(h.doc), { touch: false });
  await h.close();
  toast(t('Got it'));
  return '#/page/' + n.id;
}

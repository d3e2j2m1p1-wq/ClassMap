// ═══════════════════════════════════════════════
//  The shared catalog: what every ClassMap app has made on this device, in one list, and the
//  ways one app hands work to another. All the apps are on the same site, so each reads the
//  others' saved work straight from this browser's storage. Nothing goes to a server.
//
//    listItems(app)          → items: { app, kind, id, title, at, … }
//        seating: kind 'list' (a list and its people) and 'chart' (a seating chart)
//        notes:   kind 'page' (from the readable copy Notes keeps of each page; see below; the new
//                 Notes (src/notes/) writes its pages and lists there, keys 'nn/<id>'; a 'page' is one
//                 from the AFFiNE fork that Notes replaced in N8: its link goes to /notes/workspace/…,
//                 which Notes sends on to the note it became)
//        slides:  kind 'deck'      library: kind 'book'      pixel: kind 'art'
//    itemThumb(item)         → a picture address for the item, or '' (decks: the host draws them)
//    toParcel(item, as)      → what another app receives:
//        { type: 'picture', blob, alt, pixel }       a chart, Pixel art, a book's cover
//        { type: 'names', id, title, names }         a list's people
//        { type: 'book', title, authors, level, year, pages, cover }   a book (cover: a Blob or null)
//        { type: 'slides', id, title }               a deck's slides
//        { type: 'outline', title, items }           headings, text and lists (a Notes page, a deck)
//          items as Slides reads pasted text: { kind: 'h1'|'h2'|'h3'|'p'|'li'|'table', text, level, ordered, rows }
//    sendTo('slides' | 'notes', makeParcel)   opens that app in a new tab and leaves the parcel for it
//    takeParcel({ to })                       (in that app) picks up what was left for it, once
//    Recent: noteRecent(), listRecent(), renameRecent(), forgetRecent(), clearRecent(), recentHref()
//
//  Each app's data is read with that app's own storage code (loaded only when needed), so a
//  database is always opened and upgraded the way its app expects.
// ═══════════════════════════════════════════════
import { seatingSVG } from './seatingdraw.js';

export const CATALOG_APPS = ['seating', 'notes', 'slides', 'library', 'pixel'];
// Pixel and Slides are retiring (Dec 2026): each is offered only on a device that already has art or
// decks, so they can still go into Notes and Library; nobody new is pointed to them.
export const RETIRED = ['pixel', 'slides'];
export async function shownApps(apps) {
  const out = [];
  for (const a of apps) if (!RETIRED.includes(a) || (await listItems(a)).length) out.push(a);
  return out;
}

// ── Notes: ClassMap Notes keeps a readable copy of each page here, refreshed as it's edited
//    (classmap/… in the Notes fork). The same database shape on both sides, so either may make it.
//    pages: { key: notebook id + '/' + page id, ws, page, notebook, title, updatedAt, items, pictures }
function notesIndexDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('classmap-notes-index', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pages', { keyPath: 'key' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function notesPages() {
  const db = await notesIndexDB();
  const all = await new Promise(res => { const q = db.transaction('pages').objectStore('pages').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); });
  db.close();
  return all;
}
const itemText = it => (it.kind === 'table' ? (it.rows || []).map(r => r.join(' ')).join(' ') : String(it.text || ''));
const unbox = s => String(s).replace(/^[☐☑]\s*/, '');

// ── Seating charts (IndexedDB 'classmap', key 'landingData'; older devices: localStorage) ──
function readSeatingIDB() {
  return new Promise(resolve => {
    let req;
    try { req = indexedDB.open('classmap', 1); } catch { resolve(null); return; }
    req.onupgradeneeded = () => req.result.createObjectStore('kv');     // the same shape the seating app makes
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const q = db.transaction('kv').objectStore('kv').get('landingData');
        q.onsuccess = () => { db.close(); resolve(q.result || null); };
        q.onerror = () => { db.close(); resolve(null); };
      } catch { db.close(); resolve(null); }
    };
  });
}
export async function seatingData() {
  let d = await readSeatingIDB();
  if (!d) { try { d = JSON.parse(localStorage.getItem('classmap_data') || 'null'); } catch { d = null; } }
  return { classes: Array.isArray(d?.classes) ? d.classes : [], charts: Array.isArray(d?.charts) ? d.charts : [] };
}
const dayOf = ts => { const d = new Date(ts || Date.now()), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const people = c => (Array.isArray(c?.students) ? c.students : []).filter(s => s && String(s.name || '').trim());

// The words on a seating chart picture (the fixtures), in the page's language
let chartLabels = { board: 'Board', teacher: 'Teacher', door: 'Door' };
export const setChartLabels = l => { chartLabels = { ...chartLabels, ...l }; };

// ── Listing ──
export async function listItems(app) {
  try {
    if (app === 'seating') {
      const { classes, charts } = await seatingData();
      const byId = new Map(classes.map(c => [c.id, c]));
      const lists = classes.filter(c => c?.id).map(c => ({ app, kind: 'list', id: String(c.id), title: String(c.name || ''), count: people(c).length, color: c.color || '', at: 0 }));
      const drawn = charts.filter(ch => ch?.id && (ch.data?.layoutItems || []).length).map(ch => {
        const list = byId.get(ch.classId);
        return { app, kind: 'chart', id: String(ch.id), title: String(ch.name || ''), list: String(list?.name || ''), date: ch.date || dayOf(ch.savedAt), at: ch.savedAt || 0 };
      }).sort((a, b) => (b.date === a.date ? b.at - a.at : b.date.localeCompare(a.date)));
      return [...drawn, ...lists];
    }
    if (app === 'notes') {
      return (await notesPages()).filter(p => p?.key && Array.isArray(p.items)).map(p => ({ app, kind: 'page', id: p.key, ws: p.ws, page: p.page, title: p.title || '', notebook: p.notebook || '',
        preview: p.items.slice(0, 8).map(itemText).join('\n').slice(0, 240), at: p.updatedAt || 0 })).sort((a, b) => b.at - a.at);
    }
    if (app === 'slides') {
      const { listDecks } = await import('../slides/store.js');
      return (await listDecks()).filter(m => !m.template).map(m => ({ app, kind: 'deck', id: m.id, title: m.title || '', count: m.slides || 0, at: m.updatedAt || 0, meta: m }))
        .sort((a, b) => b.at - a.at);
    }
    if (app === 'library') {
      const { listBooks } = await import('../library/store.js');
      return (await listBooks()).map(b => ({ app, kind: 'book', id: b.id, title: b.title || '', authors: b.authors || [], cover: b.cover || '', at: b.updatedAt || b.addedAt || 0 }))
        .sort((a, b) => a.title.localeCompare(b.title));
    }
    if (app === 'pixel') {
      const { listArtwork } = await import('../pixel/storage/db.js');
      return (await listArtwork()).map(m => ({ app, kind: 'art', id: m.id, title: m.name || '', w: m.width, h: m.height, paint: m.kind === 'paint', thumb: m.thumb || '', at: m.updatedAt || 0 }))
        .sort((a, b) => b.at - a.at);
    }
  } catch { /* that app has nothing on this device yet */ }
  return [];
}

// ── Pictures for the picker ──
const svgURL = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
export async function chartSVG(id, { inline = true } = {}) {
  const { classes, charts } = await seatingData();
  const ch = charts.find(c => String(c.id) === String(id));
  if (!ch) return '';
  const list = classes.find(c => c.id === ch.classId);
  return seatingSVG(ch, list, { ...chartLabels, aria: ch.name || '' }, { inline });
}
export async function itemThumb(item) {
  try {
    if (item.kind === 'chart') { const s = await chartSVG(item.id); return s ? svgURL(s) : ''; }
    if (item.kind === 'art') return item.thumb || '';
    if (item.kind === 'book' && item.cover) { const { coverURL } = await import('../library/store.js'); return (await coverURL(item.cover)) || ''; }
  } catch { /* no picture */ }
  return '';
}

// ── Handing over ──
// An SVG drawing → a PNG at twice its size (sharp on a projector)
async function svgToPNG(svg, scale = 2) {
  const img = new Image();
  img.src = svgURL(svg);
  await img.decode();
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * scale)); c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('too-big'))), 'image/png'));
}
// Pixel art: a PNG, or a GIF when it moves. Paint pictures come from Paint's own renderer.
export async function artBlob(id) {
  const db = await import('../pixel/storage/db.js');
  const sp = await db.loadArtwork(id);
  if (sp.kind === 'paint') {
    const { paintBlob } = await import('../pixel/paint/flat.js');
    return { blob: await paintBlob(sp), alt: sp.name || '', pixel: false };
  }
  const [{ finalFrame }, { encodeGIF }] = await Promise.all([import('../pixel/core/compose.js'), import('../pixel/core/gif.js')]);
  const W = sp.width, H = sp.height;
  let blob;
  if (sp.frames.length > 1) {
    const frames = sp.frames.map(f => ({ pixels: finalFrame(sp, f.id), delayMs: f.durationMs || 100 }));
    blob = new Blob([encodeGIF(frames, W, H)], { type: 'image/gif' });
  } else {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(finalFrame(sp, sp.frames[0].id)), W, H), 0, 0);
    blob = await new Promise(r => c.toBlob(r, 'image/png'));
  }
  return { blob, alt: sp.name || '', pixel: true };
}
async function bookOf(id) {
  const { getBook, coverBlob } = await import('../library/store.js');
  const b = await getBook(id);
  if (!b) throw new Error('gone');
  const cover = b.cover ? await coverBlob(b.cover).catch(() => null) : null;
  return { b, cover };
}

// What each kind can become, the first being what a tap gives
// (the app taking it can ask for others: Notes takes a list as a checklist and a deck as an outline)
export const USES = { chart: ['picture'], list: ['names', 'text'], art: ['picture'], book: ['book', 'picture'], deck: ['slides'], page: ['slides', 'names'] };

// A deck's words as an outline: each slide's title, then its lines
async function deckOutline(id) {
  const [{ loadDeck }, { slideTitle, slideText }] = await Promise.all([import('../slides/store.js'), import('../slides/model.js')]);
  const deck = await loadDeck(id);
  const items = [];
  for (const s of deck.slides) {
    const head = slideTitle(s), lines = slideText(s).split('\n').map(l => l.trim()).filter(Boolean);
    if (head) items.push({ kind: 'h2', text: head });
    lines.filter((l, i) => !(i === 0 && l === head)).forEach(l => items.push({ kind: 'li', level: 0, text: l }));
  }
  return { type: 'outline', title: deck.title || '', items };
}

export async function toParcel(item, as = USES[item.kind][0]) {
  if (item.kind === 'chart') {
    const svg = await chartSVG(item.id);
    if (!svg) throw new Error('gone');
    return { type: 'picture', blob: await svgToPNG(svg), alt: [item.list, item.title].filter(Boolean).join(' · '), pixel: false, title: item.title || item.list };
  }
  if (item.kind === 'list') {
    const { classes } = await seatingData();
    const c = classes.find(x => String(x.id) === String(item.id));
    if (!c) throw new Error('gone');
    return { type: 'names', id: String(c.id), title: String(c.name || ''), names: people(c).map(s => String(s.name).trim()) };
  }
  if (item.kind === 'art') { const a = await artBlob(item.id); return { type: 'picture', ...a, title: a.alt }; }
  if (item.kind === 'book') {
    const { b, cover } = await bookOf(item.id);
    if (as === 'picture') { if (!cover) throw new Error('no-cover'); return { type: 'picture', blob: cover, alt: b.title, pixel: false, title: b.title }; }
    return { type: 'book', title: b.title, subtitle: b.subtitle || '', authors: b.authors || [], level: b.level || '', year: b.year || '', pages: b.pages || '', cover };
  }
  if (item.kind === 'deck') return as === 'outline' ? deckOutline(item.id) : { type: 'slides', id: item.id, title: item.title };
  if (item.kind === 'page') {
    const p = (await notesPages()).find(x => x.key === item.id);
    if (!p) throw new Error('gone');
    if (as === 'names') {
      const li = p.items.filter(x => x.kind === 'li').map(x => unbox(x.text).trim()).filter(Boolean);
      const names = li.length ? li : p.items.filter(x => x.kind === 'p').flatMap(x => String(x.text).split(/\n|,/)).map(x => x.trim()).filter(Boolean);
      return { type: 'names', id: null, title: p.title || '', names: names.slice(0, 200) };
    }
    return { type: 'outline', title: p.title || '', items: p.items };
  }
  throw new Error('unknown');
}

// ── Send to: the parcel waits in this browser (IndexedDB 'classmap-handoff', the same place
//    Notes leaves a page for Slides) until the other app picks it up ──
function handoffDB() {
  return new Promise((res, rej) => { const r = indexedDB.open('classmap-handoff', 1); r.onupgradeneeded = () => r.result.createObjectStore('items'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
// one waiting parcel per app it's for ('parcel:slides', 'parcel:notes')
const keyFor = to => 'parcel:' + (to || 'slides'), STALE = 10 * 60000;
export async function putParcel(p) {
  const db = await handoffDB();
  await new Promise((res, rej) => { const tx = db.transaction('items', 'readwrite'); tx.objectStore('items').put({ ...p, at: Date.now() }, keyFor(p.to)); tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error); });
  db.close();
}
// waits up to `wait` ms: the sender opens this tab first and leaves the parcel a moment later
export async function takeParcel({ wait = 30000, to = 'slides' } = {}) {
  const KEY = keyFor(to);
  const db = await handoffDB();
  const get = () => new Promise(res => { const q = db.transaction('items').objectStore('items').get(KEY); q.onsuccess = () => res(q.result); q.onerror = () => res(null); });
  let v = null;
  for (let t0 = Date.now(); !v && Date.now() - t0 <= wait;) {
    v = await get();
    if (v && Date.now() - (v.at || 0) > STALE) v = null;
    if (!v) await new Promise(r => setTimeout(r, 200));
  }
  if (v) await new Promise(res => { const tx = db.transaction('items', 'readwrite'); tx.objectStore('items').delete(KEY); tx.oncomplete = res; tx.onerror = res; });
  db.close();
  return v || null;
}
const WHERE = { slides: '/slides/#take', notes: '/notes/#take' };
// Call straight from the tap, so the browser lets the new tab open
export async function sendTo(app, makeParcel) {
  let w = null;
  try { w = window.open(WHERE[app], '_blank'); } catch { w = null; }
  let p;
  try { p = await makeParcel(); } catch (e) { try { w?.close(); } catch { /* */ } throw e; }
  await putParcel({ ...p, to: app });
  if (!w) location.href = WHERE[app];          // no new tab (an installed app, or blocked): go there here
}

// ── Recent: what was opened lately in any app, newest first (this device only) ──
const RKEY = 'cm-recent', MAX = 12;
const readRecent = () => { try { const v = JSON.parse(localStorage.getItem(RKEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
function writeRecent(list) {
  try { localStorage.setItem(RKEY, JSON.stringify(list)); } catch { /* full or private */ }
  try { dispatchEvent(new CustomEvent('cm-recent')); } catch { /* not in a page */ }
}
export function noteRecent({ app, kind, id, title }) {
  if (!app || !kind || id == null) return;
  const key = `${app}:${kind}:${id}`;
  writeRecent([{ app, kind, id: String(id), title: String(title || '').slice(0, 120), at: Date.now() }, ...readRecent().filter(r => `${r.app}:${r.kind}:${r.id}` !== key)].slice(0, MAX));
}
export const listRecent = () => readRecent().filter(r => recentHref(r));
// A new name for something already in Recent, where it is in the list
export function renameRecent(app, id, title) {
  const list = readRecent(), r = list.find(x => x.app === app && x.id === String(id));
  if (r && r.title !== String(title || '').slice(0, 120)) { r.title = String(title || '').slice(0, 120); writeRecent(list); }
}
export function forgetRecent(app, id) { writeRecent(readRecent().filter(r => !(r.app === app && r.id === String(id)))); }
export const clearRecent = () => writeRecent([]);
export function recentHref(r) {
  if (r.app === 'notes' && r.kind === 'new') return /^[a-z0-9]+$/.test(String(r.id)) ? '/notes/#/open/' + r.id : '';   // a note in Notes (src/notes/)
  if (r.app === 'notes' && r.kind === 'page') { const [ws, page] = String(r.id).split('/'); return ws && page ? `/notes/workspace/${encodeURIComponent(ws)}/${encodeURIComponent(page)}` : ''; }
  const id = encodeURIComponent(r.id);
  return { 'seating:chart': '/app/#chart=' + id, 'slides:deck': '/slides/#/deck/' + id, 'library:book': '/library/#book=' + id, 'pixel:art': '/pixel/#/art/' + id }[`${r.app}:${r.kind}`] || '';
}

// ═══════════════════════════════════════════════
//  The new ClassMap Notes, lists: what is inside a list's Yjs document, and the changes made to it.
//  No browser parts here, so the unit tests (unit/notes) run all of it in Node.
//
//  A list is one Y.Array 'items' in the note's document. Each entry is a Y.Map:
//    { id, kind: 'item' | 'heading', text, done (items only), doneAt }
//  Headings sit in the same row of entries as the items: the items after a heading, up to the next
//  one, are under it (Costco, Safeway, Pasta Alfredo). Items before the first heading are under no
//  heading. Keeping one flat array means two devices editing the same list later (shared lists)
//  merge without conflicts.
// ═══════════════════════════════════════════════
import * as Y from 'yjs';

export const ITEMS = 'items';
const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const itemsOf = doc => doc.getArray(ITEMS);

// The entries as plain objects, in order
export const read = doc => itemsOf(doc).toArray().map(m => ({
  id: m.get('id'), kind: m.get('kind') === 'heading' ? 'heading' : 'item',
  text: m.get('text') || '', done: !!m.get('done'), doneAt: m.get('doneAt') || 0,
}));

const entry = ({ kind = 'item', text = '', done = false }) => {
  const m = new Y.Map();
  m.set('id', rid());
  m.set('kind', kind === 'heading' ? 'heading' : 'item');
  m.set('text', String(text).trim());
  if (kind !== 'heading') { m.set('done', !!done); m.set('doneAt', done ? Date.now() : 0); }
  return m;
};
const indexOf = (doc, id) => itemsOf(doc).toArray().findIndex(m => m.get('id') === id);
const find = (doc, id) => itemsOf(doc).toArray().find(m => m.get('id') === id);

// Adds an item (or a heading) and returns its id. under: a heading's id puts an item at the end of
// that heading's items; no heading puts it at the end of the list. A new heading always goes last.
export function add(doc, { text, kind = 'item', under = null }) {
  text = String(text || '').trim();
  if (!text) return null;
  const arr = itemsOf(doc), m = entry({ kind, text });
  let at = arr.length;
  if (kind === 'item' && under) {
    const all = arr.toArray(), h = all.findIndex(x => x.get('id') === under && x.get('kind') === 'heading');
    if (h >= 0) {
      at = all.length;
      for (let i = h + 1; i < all.length; i++) if (all[i].get('kind') === 'heading') { at = i; break; }
    }
  }
  arr.insert(at, [m]);
  return m.get('id');
}

export function setDone(doc, id, done) {
  const m = find(doc, id);
  if (!m || m.get('kind') === 'heading') return false;
  doc.transact(() => { m.set('done', !!done); m.set('doneAt', done ? Date.now() : 0); });
  return true;
}
export const toggle = (doc, id) => { const m = find(doc, id); return m ? setDone(doc, id, !m.get('done')) && !!m.get('done') : false; };

export function setText(doc, id, text) {
  const m = find(doc, id);
  text = String(text || '').trim();
  if (!m || !text) return false;
  if (m.get('text') !== text) m.set('text', text);
  return true;
}

// Removes an item, or a heading (its items stay, under the heading before it)
export function remove(doc, id) {
  const i = indexOf(doc, id);
  if (i < 0) return false;
  itemsOf(doc).delete(i, 1);
  return true;
}

// Puts an entry back where it was (Undo after deleting): keeps its id, text and crossed-off state
export function insertAt(doc, at, e) {
  const m = new Y.Map();
  m.set('id', e.id || rid());
  m.set('kind', e.kind === 'heading' ? 'heading' : 'item');
  m.set('text', String(e.text || '').trim());
  if (e.kind !== 'heading') { m.set('done', !!e.done); m.set('doneAt', e.doneAt || 0); }
  const arr = itemsOf(doc);
  arr.insert(Math.max(0, Math.min(at, arr.length)), [m]);
}

export const uncheckAll = doc => doc.transact(() => {
  for (const m of itemsOf(doc).toArray()) if (m.get('done')) { m.set('done', false); m.set('doneAt', 0); }
});

// Fills an empty list (or adds to the end) from saved entries: [{ kind, text, done }]
export function fill(doc, entries) {
  const ms = (entries || []).filter(e => String(e?.text || '').trim()).map(e => entry({ kind: e.kind, text: e.text, done: e.kind !== 'heading' && !!e.done }));
  if (ms.length) itemsOf(doc).push(ms);
  return ms.length;
}

// The entries grouped under their headings: [{ heading: entry | null, items: [entries] }]
export function sections(list) {
  const out = [{ heading: null, items: [] }];
  for (const e of list) {
    if (e.kind === 'heading') out.push({ heading: e, items: [] });
    else out[out.length - 1].items.push(e);
  }
  if (!out[0].items.length && out.length > 1) out.shift();
  return out;
}

// How a list looks from outside: for the cards on the home screen and for search
export function summary(list) {
  const items = list.filter(e => e.kind === 'item');
  const left = items.filter(e => !e.done);
  return {
    total: items.length,
    left: left.length,
    preview: left.slice(0, 3).map(e => e.text),
    text: list.map(e => e.text).join(' · ').slice(0, 4000),
  };
}

// Finished: there was something on it, and all of it is crossed off
export const isDone = list => { const s = summary(list); return s.total > 0 && s.left === 0; };

// What "Start again" brings back: the headings and items, none of them crossed off
export const usualOf = list => list.map(e => ({ kind: e.kind, text: e.text }));

// For search and suggestions: lower case, no accents, single spaces
export const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Suggestions from past items for what is being typed: words that start with it come first
// past: [{ key, text, count, last, heading }]; skip: the texts already on the list, not crossed off
export function suggest(past, typed, skip = [], max = 4) {
  const q = norm(typed);
  if (!q) return [];
  const no = new Set(skip.map(norm));
  const score = p => {
    const k = p.key || norm(p.text);
    if (no.has(k) || k === q) return -1;
    if (k.startsWith(q)) return 2;
    if (k.split(' ').some(w => w.startsWith(q))) return 1;
    return -1;
  };
  return past.map(p => ({ p, s: score(p) })).filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s || (b.p.count || 0) - (a.p.count || 0) || (b.p.last || 0) - (a.p.last || 0))
    .slice(0, max).map(x => x.p);
}

// ═══════════════════════════════════════════════
//  The new ClassMap Notes, live boards: the rules, with no browser parts (unit/notes/live.test.js
//  runs all of it in Node).
//    What guests can do   'edit'      everything, like the host
//                         'approve'   add things, which wait for the host's approval; change only
//                                     what they added and is still waiting
//                         'stickies'  (a class) the same, with sticky notes only
//    Locked               guests can't change anything
//    Offline              a guest who lost the connection can keep adding things; when they're
//                         back, those wait for approval too, even when everyone else can edit
//  Things a guest adds carry who added them (by, byName) and, while they wait, wait: true (and
//  off: true when they were added offline). The host's device checks every change a guest sends
//  (Watch + guard) and puts back anything the guest wasn't allowed to change.
// ═══════════════════════════════════════════════
import * as B from '../board.js';

export const GUEST_MODES = ['edit', 'approve', 'stickies'];
export const CURSOR_COLORS = ['#E8505B', '#2E86DE', '#F5A524', '#3BA55C', '#8E5CD9', '#E07A2E', '#0E8A9E', '#D63C8C'];

// Is the guest's own device holding back to adding only? (the board view asks before every change)
const strictFor = ({ mode, locked, offline }) => locked || offline || mode !== 'edit';

// May this guest select, move, change or rub out this item?
export function guestMay(item, s) {
  if (!item || s.locked) return false;
  if (item.by === s.me && item.wait) return true;           // what they added that's still waiting
  return !strictFor(s);
}
// The tools a guest has (null: all of them)
export function guestTools(s) {
  if (s.locked) return [];
  if (s.mode === 'stickies') return ['select', 'sticky'];
  return null;
}
// What a guest's device adds to a new item: who added it, and whether it waits
export function stamp(item, s) {
  const out = { ...item, by: s.me, byName: s.name };
  if (strictFor(s)) out.wait = true;
  if (s.offline) out.off = true;
  return out;
}

// ── on the host: which items each change touched, and what they were before ──
//  isGuest(origin): the origin of an update that came from a guest (their link)
export class Watch {
  constructor(doc, isGuest) {
    this.map = B.itemsOf(doc);
    this.cache = new Map();
    for (const [id, m] of this.map) this.cache.set(id, JSON.stringify(m.toJSON()));
    this.changes = [];             // from the last guest update: { id, before, after } (JSON or undefined)
    this.on = (events, tr) => {
      const ids = new Set();
      for (const e of events) {
        if (e.target === this.map) for (const k of e.keys.keys()) ids.add(k);
        else {
          let t = e.target;
          while (t && t.parent !== this.map) t = t.parent;
          const k = t?._item?.parentSub ?? t?.get?.('id');
          if (k) ids.add(k);
        }
      }
      const guest = isGuest(tr.origin);
      for (const id of ids) {
        const m = this.map.get(id), after = m ? JSON.stringify(m.toJSON()) : undefined, before = this.cache.get(id);
        if (guest && before !== after) this.changes.push({ id, before, after, origin: tr.origin });
        if (after === undefined) this.cache.delete(id); else this.cache.set(id, after);
      }
    };
    this.map.observeDeep(this.on);
  }
  take() { const c = this.changes; this.changes = []; return c; }
  stop() { this.map.unobserveDeep(this.on); }
}

// What the host does about a guest's changes:
//   restore  items to put back as they were (plain objects)
//   drop     ids of new items that aren't allowed (a locked board; a picture on a sticky-notes-only board)
//   mark     { id, patch } for new items: who added them, and whether they wait
export function guard(changes, { guest, name, mode, locked, offline, autoApprove }) {
  const strict = strictFor({ mode, locked, offline });
  const restore = [], drop = [], mark = [];
  for (const c of changes) {
    const before = c.before ? JSON.parse(c.before) : null, after = c.after ? JSON.parse(c.after) : null;
    if (!before) {
      if (!after) continue;
      if (locked || (mode === 'stickies' && after.type !== 'sticky')) { drop.push(c.id); continue; }
      const off = !!(offline || (after.off && after.by === guest));
      const wait = (strict || off) && !(autoApprove && !off);
      const want = { by: guest, byName: name, wait: wait || undefined, off: (wait && off) || undefined };
      const patch = {};
      for (const [k, v] of Object.entries(want)) if (after[k] !== v) patch[k] = v;
      if (Object.keys(patch).length) mark.push({ id: c.id, patch });
      continue;
    }
    const theirs = before.by === guest && before.wait;
    if (!strict && !theirs) continue;               // everyone can edit
    if (theirs) {
      // their own waiting thing: they may change or remove it, but not let it in themselves
      if (after && (!after.wait || after.by !== guest || after.byName !== before.byName)) mark.push({ id: c.id, patch: { by: guest, byName: before.byName, wait: true, ...(before.off ? { off: true } : {}) } });
      continue;
    }
    restore.push(before);
  }
  return { restore, drop, mark };
}

// Puts the host's answer on the board (one change, from the host)
export function applyGuard(doc, { restore, drop, mark }, origin) {
  if (!restore.length && !drop.length && !mark.length) return false;
  const map = B.itemsOf(doc);
  doc.transact(() => {
    for (const item of restore) putBack(doc, item);
    for (const id of drop) map.delete(id);
    for (const { id, patch } of mark) {
      const m = map.get(id);
      if (!m) continue;
      for (const [k, v] of Object.entries(patch)) { if (v === undefined) m.delete(k); else m.set(k, v); }
    }
  }, origin);
  return true;
}
// An item exactly as it was (its fields set back, or the whole item again when it was removed)
export function putBack(doc, item) {
  const map = B.itemsOf(doc), m = map.get(item.id);
  if (!m) { B.add(doc, item); return; }
  for (const k of [...m.keys()]) if (!(k in item)) m.delete(k);
  for (const [k, v] of Object.entries(item)) if (JSON.stringify(m.get(k)) !== JSON.stringify(v)) m.set(k, v);
}

// ── waiting for approval: one frame per person ──
export function waitingGroups(items) {
  const g = new Map();
  for (const i of items) {
    if (!i.wait || !i.by) continue;
    let w = g.get(i.by);
    if (!w) { w = { by: i.by, name: i.byName || '', ids: [], off: false, box: null }; g.set(i.by, w); }
    w.ids.push(i.id);
    w.off = w.off || !!i.off;
    const b = B.boxOf(i);
    w.box = w.box ? { x: Math.min(w.box.x, b.x), y: Math.min(w.box.y, b.y), x2: Math.max(w.box.x2, b.x + b.w), y2: Math.max(w.box.y2, b.y + b.h) } : { x: b.x, y: b.y, x2: b.x + b.w, y2: b.y + b.h };
  }
  return [...g.values()].map(w => ({ ...w, count: w.ids.length, box: { x: w.box.x, y: w.box.y, w: w.box.x2 - w.box.x, h: w.box.y2 - w.box.y } }));
}
// Approve: the frame goes, the things stay. Reject: both go. by: one person, or null for everyone
export function approve(doc, by, origin) {
  const map = B.itemsOf(doc);
  doc.transact(() => { for (const [, m] of map) if (m.get('wait') && (by == null || m.get('by') === by)) { m.delete('wait'); m.delete('off'); } }, origin);
}
export function reject(doc, by, origin) {
  const map = B.itemsOf(doc), gone = [];
  for (const [id, m] of map) if (m.get('wait') && (by == null || m.get('by') === by)) gone.push(id);
  if (gone.length) B.remove(doc, gone, origin);
  return gone.length;
}

// ── the host's board while it's live: a copy holding only the board ──
// (a page flipped from the board shares its document, and none of the page goes to the guests)
export function copyBoard(from, to, origin = null) {
  const items = B.read(from);
  to.transact(() => { for (const i of items) B.add(to, i); }, origin);
}
// Keeps `to`'s board the same as `from`'s, change by change. Returns a function that stops it.
export function mirror(from, to, origin) {
  const map = B.itemsOf(from), out = B.itemsOf(to);
  const on = (events) => {
    const ids = new Set();
    for (const e of events) {
      if (e.target === map) for (const k of e.keys.keys()) ids.add(k);
      else { let t = e.target; while (t && t.parent !== map) t = t.parent; const k = t?._item?.parentSub ?? t?.get?.('id'); if (k) ids.add(k); }
    }
    if (!ids.size) return;
    to.transact(() => {
      for (const id of ids) {
        const m = map.get(id);
        if (!m) out.delete(id); else putBack(to, m.toJSON());
      }
    }, origin);
  };
  map.observeDeep(on);
  return () => map.unobserveDeep(on);
}
// A guest's copy to keep: the board as it is, with nothing still waiting and no names on it
export const keptItems = items => items.filter(i => !i.wait).map(({ by, byName, wait, off, ...rest }) => rest);

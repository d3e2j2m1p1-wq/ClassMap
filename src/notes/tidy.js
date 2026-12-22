// ═══════════════════════════════════════════════
//  The new ClassMap Notes: what keeps the home screen calm, as rules with no browser parts (the
//  unit tests run them in Node).
//    stacks(notes)          notes of the same kind with the same name, as one stack (newest first)
//    staleNotes(notes, …)   what tidy-up would archive: not opened for N months, not pinned, not
//                           archived, not a list still in progress that was changed lately
//    homeSections(notes, …) Pinned, Lists in progress and Recent, with stacks folded and caps
// ═══════════════════════════════════════════════
import { norm } from './list.js';

export const MONTH = 30.44 * 24 * 60 * 60 * 1000;
export const seen = n => n.openedAt || n.updatedAt || n.createdAt || 0;
export const isLive = n => n.kind === 'list' && !(n.total > 0 && n.left === 0);
export const stackKey = n => (n.title?.trim() ? n.kind + ':' + norm(n.title) : null);

// [{ key, notes: [newest first], top: newest }] — a note with no name is its own stack of one
export function stacks(notes) {
  const by = new Map(), out = [];
  for (const n of [...notes].sort((a, b) => seen(b) - seen(a))) {
    const k = stackKey(n);
    if (k && by.has(k)) { by.get(k).notes.push(n); continue; }
    const s = { key: k || 'one:' + n.id, notes: [n], top: n };
    if (k) by.set(k, s);
    out.push(s);
  }
  return out;
}

export function staleNotes(notes, { now = Date.now(), months = 3 } = {}) {
  const cut = now - months * MONTH;
  return notes.filter(n => !n.trashedAt && !n.archivedAt && !n.pinned && seen(n) < cut);
}

// The home screen's sections. Caps keep a year of notes calm: the rest is one tap away (Show all).
export const CAPS = { lists: 8, recent: 12 };
export function homeSections(notes, { useStacks = true, folder = null, show = { pinned: true, lists: true, recent: true } } = {}) {
  let live = notes.filter(n => !n.archivedAt && !n.trashedAt);
  if (folder) live = live.filter(n => (n.folder || '') === folder);
  const group = list => (useStacks ? stacks(list) : [...list].sort((a, b) => seen(b) - seen(a)).map(n => ({ key: 'one:' + n.id, notes: [n], top: n })));
  const pinned = show.pinned ? group(live.filter(n => n.pinned)) : [];
  const lists = show.lists ? group(live.filter(n => !n.pinned && isLive(n))).sort((a, b) => b.top.updatedAt - a.top.updatedAt) : [];
  const listIds = new Set(lists.flatMap(s => s.notes.map(n => n.id)));
  const recent = show.recent ? group(live.filter(n => !n.pinned && !listIds.has(n.id) && (!show.lists || !isLive(n)))) : [];
  return { pinned, lists, recent };
}

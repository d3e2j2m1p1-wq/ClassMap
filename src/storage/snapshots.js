// ═══════════════════════════════════════════════
//  BEFORE SYNC: a copy of every list and chart, saved on this device just before a sync
//  (or a restored backup) changes them. ⚙ → Before sync shows them; Bring back puts anything
//  missing back, and adds changed lists as copies. Nothing current is removed.
//  Kept 30 days, at most 15. In their own database, so they never slow the main one down.
// ═══════════════════════════════════════════════
const DB = 'classmap-snapshots', STORE = 'snaps', KEEP_MS = 30 * 86400000, KEEP_MAX = 15;

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no IndexedDB')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode), s = t.objectStore(STORE);
      let out;
      Promise.resolve(fn(s)).then(v => { out = v; });
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally { db.close(); }
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

/** reason: 'sync' | 'restore' | 'bringback'; data: the whole landingData */
export async function takeSnapshot(reason, data, device = '') {
  try {
    const at = Date.now();
    const snap = { id: 'snap_' + at, at, reason, device, lists: (data.classes || []).length, charts: (data.charts || []).length, data: structuredClone(data) };
    await tx('readwrite', s => s.put(snap));
    await prune();
    return snap.id;
  } catch (e) { console.warn('Snapshot:', e); return null; }
}
export async function listSnapshots() {
  try {
    const all = await tx('readonly', s => req(s.getAll()));
    return (all || []).map(({ data, ...meta }) => ({ ...meta, names: (data.classes || []).map(c => c.name) })).sort((a, b) => b.at - a.at);
  } catch { return []; }
}
export async function getSnapshot(id) {
  try { return await tx('readonly', s => req(s.get(id))); } catch { return null; }
}
async function prune() {
  const all = (await tx('readonly', s => req(s.getAll()))) || [];
  const cutoff = Date.now() - KEEP_MS;
  const drop = all.sort((a, b) => b.at - a.at).filter((s, i) => i >= KEEP_MAX || s.at < cutoff).map(s => s.id);
  if (drop.length) await tx('readwrite', s => { drop.forEach(id => s.delete(id)); });
}

/**
 * Put a snapshot's lists back next to what's here now. Nothing current is removed:
 *  • a list that's gone comes back (and its charts), and stays even if it was deleted on purpose
 *  • a list that's here but different comes back as a copy, "Name (Dec 7)"
 */
export function bringBack(current, snapData, { now = Date.now(), label = '' } = {}) {
  const out = structuredClone(current);
  const have = new Map(out.classes.map(c => [c.id, c]));
  const sig = c => { const { changedAt, changedOn, restoredAt, ...rest } = c; return JSON.stringify(rest); };   // eslint-disable-line no-unused-vars
  let lists = 0, charts = 0;
  for (const c of snapData.classes || []) {
    const now_ = have.get(c.id);
    const theirCharts = (snapData.charts || []).filter(ch => ch.classId === c.id);
    if (!now_) {
      out.classes.push({ ...structuredClone(c), restoredAt: now, changedAt: now });
      const ids = new Set(out.charts.map(ch => ch.id));
      theirCharts.forEach(ch => { if (!ids.has(ch.id)) { out.charts.push({ ...structuredClone(ch), savedAt: now }); charts++; } });
      out.deleted = (out.deleted || []).filter(d => d.id !== c.id && !theirCharts.some(ch => ch.id === d.id));
      lists++;
    } else if (sig(now_) !== sig(c)) {
      const id = c.id + '_' + now.toString(36);
      out.classes.push({ ...structuredClone(c), id, name: `${c.name} (${label})`, changedAt: now, restoredAt: now });
      theirCharts.forEach(ch => { out.charts.push({ ...structuredClone(ch), id: ch.id + '_' + now.toString(36), classId: id, savedAt: now }); charts++; });
      lists++;
    }
  }
  out.updatedAt = now;
  return { data: out, lists, charts };
}

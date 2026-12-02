// ═══════════════════════════════════════════════
//  ClassMap Library: the small notes that let your own files follow you through Google Drive.
//    • deletions: which manga chapters, videos and audiobook files were deleted, and when, so
//      other devices delete them too (cm-files-gone)
//    • "Keep in Google Drive": which titles and books keep a copy of their files in Drive
//      (cm-files-keep)
//    • copies to put in Drive's bin: Drive copies Library made of files that were deleted here
//      (cm-files-trash; done at the next sync)
//  The files themselves stay in their own stores (manga/files.ts, video/files.ts, store.js).
// ═══════════════════════════════════════════════
const GONE = 'cm-files-gone', KEEP = 'cm-files-keep', TRASH = 'cm-files-trash';
const KEEP_GONE = 180 * 864e5;
const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or private */ } };

// something changed that the sync should carry
export const filesChanged = () => dispatchEvent(new Event('cm-library-change'));

// ── deletions ──
export const filesGone = () => readJSON(GONE, {}) || {};
export function setFilesGone(g) {
  const cut = Date.now() - KEEP_GONE, out = {};
  for (const [kind, m] of Object.entries(g || {})) for (const [id, at] of Object.entries(m || {})) if (at > cut) (out[kind] ||= {})[id] = at;
  writeJSON(GONE, out);
}
// a file deleted here (rec: what was deleted, for its Drive copy)
export function fileGone(kind, rec) {
  if (!rec?.id) return;
  const g = filesGone();
  (g[kind] ||= {})[rec.id] = Date.now();
  setFilesGone(g);
  if (rec.drive?.ours) trashLater(rec.drive.ids);
  filesChanged();
}

// ── Keep in Google Drive ──  records: { id: titleId or bookId, kind, on, updatedAt }
export const keepList = () => Object.values(readJSON(KEEP, {}) || {});
export const keepOn = id => !!(readJSON(KEEP, {}) || {})[id]?.on;
export function setKeep(kind, id, on) {
  const all = readJSON(KEEP, {}) || {};
  all[id] = { id, kind, on: !!on, updatedAt: Date.now() };
  writeJSON(KEEP, all);
  filesChanged();
}
// from the sync (not a new change)
export function putKeep(recs) {
  const all = readJSON(KEEP, {}) || {};
  for (const r of recs) if (r && typeof r.id === 'string') all[r.id] = { id: r.id, kind: String(r.kind || ''), on: !!r.on, updatedAt: +r.updatedAt || 0 };
  writeJSON(KEEP, all);
}
export function dropKeep(ids) {
  const all = readJSON(KEEP, {}) || {};
  for (const id of ids) delete all[id];
  writeJSON(KEEP, all);
}

// ── Drive copies to put in the bin ──
export const trashQueue = () => readJSON(TRASH, []) || [];
export const setTrashQueue = ids => writeJSON(TRASH, ids);
export function trashLater(ids) { setTrashQueue([...new Set([...trashQueue(), ...(ids || [])])]); }

// Is Google Drive sync on on this device? (Library's Settings, or the button at the top)
export const syncOn = () => !!readJSON('cm-lib-sync', {})?.email;

// ═══════════════════════════════════════════════
//  The new ClassMap Notes, connected (N6): every note in one piece, and merging another copy in.
//  Used by Drive saving (drive.js) and by backups (backup.js). The same shape in both:
//    { app: 'classmap-notes', v: 1, at, notes: [{ note, state }], gone: { id: when }, files: { id: { note, type } }, folders }
//      note   the note's record (store.js) · state  its whole Yjs document, base64
//      gone   notes deleted for good (so another copy doesn't bring them back)
//      files  its pictures (Drive keeps each as a file of its own; a backup keeps them in the zip)
//  Merging: Yjs merges the writing (nothing typed on either side is lost); for a note's name, pin,
//  folder, archive and trash, the newer choice wins; a note deleted for good on either side goes.
// ═══════════════════════════════════════════════
import * as S from './store.js';
import { folderNames, setFolderNames } from './prefs.js';
import { summaryOf } from './connect.js';

export const APP = 'classmap-notes';
const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = str => { const s = atob(str); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

// Everything on this device (the notes in the trash too)
export async function snapshot() {
  const notes = [];
  for (const note of await S.allNotes()) notes.push({ note, state: b64(await S.noteState(note.id)) });
  const files = {};
  for (const f of await S.fileList()) files[f.id] = { note: f.note };
  return { app: APP, v: 1, at: Date.now(), notes, gone: S.gone(), files, folders: folderNames() };
}

// Another copy merged in. getFile(id) → a Blob or null, for a picture this device doesn't have.
// Returns { added, changed, removed }.
export async function mergeIn(data, getFile = async () => null) {
  if (!data || data.app !== APP || !Array.isArray(data.notes)) throw new Error('not-notes');
  const out = { added: 0, changed: 0, removed: 0 };
  const goneHere = S.gone();
  // deleted for good somewhere: gone here too (unless changed here since)
  for (const [id, at] of Object.entries(data.gone || {})) {
    if (typeof at !== 'number') continue;
    const n = await S.getNote(id);
    if (n && (n.updatedAt || 0) <= at && await S.forget(id)) out.removed++;
    S.markGone(id, at);
  }
  for (const { note, state } of data.notes) {
    if (!note?.id || typeof state !== 'string' || (goneHere[note.id] && goneHere[note.id] >= (note.updatedAt || 0)) || data.gone?.[note.id]) continue;
    let what;
    try { what = await S.mergeNote(note, unb64(state)); } catch { continue; }
    if (what === 'same') continue;
    out[what === 'new' ? 'added' : 'changed']++;
    await summaryOf(note.id).catch(() => {});   // its card on the home screen, from the merged writing
  }
  // pictures this device doesn't have yet
  const have = new Set((await S.fileList()).map(f => f.id));
  for (const [fid, f] of Object.entries(data.files || {})) {
    if (have.has(fid) || !f?.note || !(await S.getNote(f.note))) continue;
    const blob = await getFile(fid, f).catch(() => null);
    if (blob) await S.saveFile(f.note, blob, fid);
  }
  if (Array.isArray(data.folders)) { const mine = folderNames(); const all = [...mine, ...data.folders.filter(x => typeof x === 'string' && !mine.includes(x))]; if (all.length !== mine.length) setFolderNames(all); }
  return out;
}

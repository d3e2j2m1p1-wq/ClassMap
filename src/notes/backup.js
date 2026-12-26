// ═══════════════════════════════════════════════
//  The new ClassMap Notes, connected (N6): Export everything, and bringing a backup back.
//  One .zip, made in the browser (JSZip, MIT):
//    ClassMap Notes backup.json   every note, as merge.js writes it (what Bring back reads)
//    pictures/<id>                each picture once
//    Pages/<name>.md · Lists/<name>.txt · Boards/<name>.txt   the same notes, to read anywhere
//  Bringing it back merges it in, the way Drive saving does: nothing on this device is lost.
// ═══════════════════════════════════════════════
import JSZip from 'jszip';
import * as S from './store.js';
import * as B from './board.js';
import { snapshot, mergeIn } from './merge.js';
import { outlineOf } from './connect.js';
import { outlineMarkdown } from './outline.js';
import { noteName } from './names.js';

export const BACKUP = 'ClassMap Notes backup.json';
const EXT = { 'image/webp': '.webp', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/svg+xml': '.svg' };
const safe = s => String(s || '').replace(/[\\/:*?"<>|#%&{}$!'@+`=]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Untitled';

export async function exportAll() {
  await S.flushAll();
  const snap = await snapshot();
  const zip = new JSZip();
  const used = new Set();
  const name = (folder, n, ext) => { let base = `${folder}/${safe(noteName(n))}`, k = 2, p = base + ext; while (used.has(p.toLowerCase())) p = `${base} (${k++})${ext}`; used.add(p.toLowerCase()); return p; };
  for (const { note } of snap.notes) {
    if (note.trashedAt) continue;
    try {
      if (note.kind === 'page') zip.file(name('Pages', note, '.md'), outlineMarkdown(noteName(note), await outlineOf(note)));
      else if (note.kind === 'list') zip.file(name('Lists', note, '.txt'), outlineMarkdown(noteName(note), await outlineOf(note)));
      else {
        const h = await S.openDoc(note.id);
        const words = B.read(h.doc).filter(i => String(i.text || '').trim()).sort((a, b) => a.y - b.y || a.x - b.x).map(i => '- ' + String(i.text).replace(/\s+/g, ' ').trim());
        await h.close();
        zip.file(name('Boards', note, '.txt'), `${noteName(note)}\n\n${words.join('\n')}\n`);
      }
    } catch { /* that one stays in the backup file only */ }
  }
  for (const fid of Object.keys(snap.files)) {
    const f = await S.getFile(fid).catch(() => null);
    if (!f?.blob) { delete snap.files[fid]; continue; }
    snap.files[fid].type = f.type;
    zip.file(`pictures/${fid}${EXT[f.type] || ''}`, f.blob);
  }
  zip.file(BACKUP, JSON.stringify(snap));
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
export const backupName = (d = new Date()) => `ClassMap Notes ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.zip`;

// A backup (the .zip, or its .json on its own) merged into this device → { added, changed, removed }
export async function importBackup(file) {
  let data, zip = null;
  if (/\.json$/i.test(file.name) || file.type === 'application/json') data = JSON.parse(await file.text());
  else {
    zip = await JSZip.loadAsync(file);
    const entry = zip.file(BACKUP);
    if (!entry) throw new Error('not-notes');
    data = JSON.parse(await entry.async('string'));
  }
  return mergeIn(data, async (fid, f) => {
    if (!zip) return null;
    const entry = zip.file(new RegExp('^pictures/' + fid.replace(/[^a-z0-9]/gi, '') + '(\\.[a-z]+)?$'))[0];
    return entry ? new Blob([await entry.async('arraybuffer')], { type: f?.type || 'image/webp' }) : null;
  });
}

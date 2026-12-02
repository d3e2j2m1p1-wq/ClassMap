// ═══════════════════════════════════════════════
//  ClassMap Library: putting a book on the Class shelf from elsewhere in Library (a book found
//  in Search), and an audiobook's files with a book (from this computer or Google Drive).
//  Small on purpose: the rest of the Class shelf's code loads only when the Class shelf opens.
// ═══════════════════════════════════════════════
import { saveBook, fixBook, saveCover, addTracks, isAudioFile } from './store.js';
import { shrinkImage } from './lookup.js';

// How long an audio file plays (0 if the browser can't tell)
export function durationOf(file) {
  return new Promise(res => {
    const a = new Audio(), u = URL.createObjectURL(file);
    let over = false;
    const end = d => { if (over) return; over = true; URL.revokeObjectURL(u); a.removeAttribute('src'); res(Number.isFinite(d) ? d : 0); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => end(a.duration);
    a.onerror = () => end(0);
    setTimeout(() => end(0), 8000);
    a.src = u;
  });
}

// Audio files → a book's audiobook. Throws 'no-room' when the device can't hold them.
export async function addAudioFiles(bookId, files, onEach = () => {}) {
  const list = files.filter(isAudioFile);
  if (!list.length) return 0;
  const size = list.reduce((n, f) => n + f.size, 0);
  try {
    const est = await navigator.storage?.estimate?.();
    if (est?.quota && est.usage + size > est.quota * 0.95) throw new Error('no-room');
  } catch (e) { if (e.message === 'no-room') throw e; /* can't tell: try anyway */ }
  const withTime = [];
  for (const f of list) withTime.push({ file: f, duration: await durationOf(f) });
  await addTracks(bookId, withTime, onEach);
  return list.length;
}

// A book from Library's search (title, authors, year, cover picture) → the Class shelf
export async function addToClassShelf(item, audio = []) {
  let cover = null;
  if (item.posterUrl) {
    try { const r = await fetch(item.posterUrl); if (r.ok) cover = await saveCover(await shrinkImage(await r.blob())); } catch { /* no picture: the shelf draws one */ }
  }
  const book = await saveBook(fixBook({ title: item.title, subtitle: item.altTitle || '', authors: item.authors || [], year: item.releaseYear, genres: (item.genres || []).slice(0, 8), notes: String(item.description || '').slice(0, 2000), copies: 1, cover }));
  const tracks = audio.length ? await addAudioFiles(book.id, audio) : 0;
  return { book, tracks };
}

// ═══════════════════════════════════════════════
//  ClassMap Library: what the shelves, the checkouts and the readers all use —
//  the library on this device (state), names and dates, and the covers.
// ═══════════════════════════════════════════════
import { t, getLang } from './i18n.js';
import { $$, esc } from './ui.js';
import { coverURL } from './store.js';
import { GENRES } from './books.js';

// books, loans and logs as last read from storage; classes from the seating charts
export const state = { books: [], loans: [], logs: [], classes: [], view: { tab: 'shelves', shelves: 'author', sort: 'title', fav: false, q: '', cls: '' } };
// set by main.js: read everything again and redraw
export const hooks = { reload: async () => {} };

export const ARTICLES = /^(the|a|an|el|la|los|las|un|una|unos|unas)\s+/i;
export const titleKey = b => b.title.replace(ARTICLES, '').toLocaleLowerCase();
export const lastName = a => (a || '').trim().split(/\s+/).at(-1).toLocaleLowerCase();
export const letterOf = a => { const c = norm(lastName(a).replace(/^[^\p{L}\d]+/u, ''))[0] || ''; return /[a-z]/.test(c) ? c.toUpperCase() : '#'; };
export const cmp = (a, b) => a.localeCompare(b, getLang(), { numeric: true, sensitivity: 'base' });
export const byLine = b => b.authors.length ? b.authors.join(', ') : t('Unknown author');
export const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// the genres Library suggests are shown in the current language; genres people typed stay as typed
export const genreWord = g => (GENRES.some(([en]) => en === g) ? t(g) : g);

// Covers drawn in ClassMap's colours when a book has no picture
export const PALETTES = [['#0E8A9E', '#0A5F6E'], ['#F25F6B', '#B23A45'], ['#1C8C5E', '#11603F'], ['#6E4FC0', '#4B3389'], ['#B86E0C', '#7F4B06'], ['#2B1D1A', '#120B09'], ['#0B7D90', '#0E434D']];
export const paletteFor = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return PALETTES[Math.abs(h) % PALETTES.length]; };

export function coverHTML(b, big = false) {
  const [a, d] = paletteFor(b.title || '?');
  return `<span class="lb-cover${big ? ' big' : ''}" style="--c1:${a};--c2:${d}">
    <span class="lb-cover-drawn"><i></i><b>${esc(b.title)}</b><small>${esc(b.authors[0] || '')}</small></span>
    ${b.cover ? `<img alt="" data-cover="${b.cover}" hidden>` : ''}
    <span class="lb-cover-spine"></span><span class="lb-cover-pages"></span></span>`;
}
// fill in the pictures once they're read from storage
export async function paintCovers(root = document) {
  for (const img of $$('img[data-cover]', root)) {
    const u = await coverURL(img.dataset.cover);
    if (u) { img.src = u; img.hidden = false; img.closest('.lb-cover')?.classList.add('has-pic'); }
  }
}


// ── checkouts ──
const p2 = n => String(n).padStart(2, '0');
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const today = () => dayOf();
export const addDays = (day, n) => { const [y, m, d] = day.split('-').map(Number); return dayOf(new Date(y, m - 1, d + n)); };
export const daysBetween = (a, b) => { const f = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((f(b) - f(a)) / 86400000); };
export const fmtDay = day => { if (!day) return ''; const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(getLang(), { month: 'short', day: 'numeric', ...(y !== new Date().getFullYear() ? { year: 'numeric' } : {}) }); };
export const openLoans = () => state.loans.filter(l => !l.back);
export const loansOf = bookId => openLoans().filter(l => l.bookId === bookId);
export const available = b => Math.max(0, b.copies - loansOf(b.id).length);
// a student as Library shows them: their name now (if still in the class), else the name kept with the loan or log
export function studentName(r) {
  const c = state.classes.find(c => c.id === r.classId);
  const s = c?.students.find(s => s.id === r.studentId);
  return s ? s.name : r.name;
}
export const leftClass = r => !!r.classId && !state.classes.find(c => c.id === r.classId)?.students.some(s => s.id === r.studentId);
export const className = id => state.classes.find(c => c.id === id)?.name || '';

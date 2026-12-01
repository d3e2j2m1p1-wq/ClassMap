// ═══════════════════════════════════════════════
//  ClassMap Library: reading numbers for a class and for one student, and the flip tiles that
//  show them (tap a tile to see the other side). Worked out on this device from the loans and
//  reading logs; nothing is sent anywhere.
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { $$, esc } from './ui.js';

const key = r => r.classId + '|' + r.studentId;
const monthOf = day => day.slice(0, 7);
const lastMonth = month => { const [y, m] = month.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
const top = map => [...map].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0] || null;

// A class: { finishedMonth, finishedLastMonth, finishedAll, pagesMonth, minutesMonth, readersMonth, students,
//            out, late, mostBorrowed: { title, n } | null, topGenre: { genre, n } | null }
export function classStats(cls, { books, loans, logs }, today) {
  const month = monthOf(today), prev = lastMonth(month);
  const inClass = r => r.classId === cls.id;
  const L = logs.filter(inClass), O = loans.filter(inClass);
  const fin = L.filter(g => g.finished);
  const thisMonth = L.filter(g => monthOf(g.date) === month);
  const borrowed = new Map();
  for (const l of O) borrowed.set(l.title, (borrowed.get(l.title) || 0) + 1);
  const byId = new Map(books.map(b => [b.id, b]));
  const genres = new Map();
  for (const g of fin) for (const x of byId.get(g.bookId)?.genres || []) genres.set(x, (genres.get(x) || 0) + 1);
  const mb = top(borrowed), tg = top(genres);
  const open = O.filter(l => !l.back);
  return {
    finishedMonth: fin.filter(g => monthOf(g.date) === month).length,
    finishedLastMonth: fin.filter(g => monthOf(g.date) === prev).length,
    finishedAll: fin.length,
    pagesMonth: thisMonth.reduce((n, g) => n + (g.pages || 0), 0),
    minutesMonth: thisMonth.reduce((n, g) => n + (g.minutes || 0), 0),
    readersMonth: new Set(thisMonth.map(key)).size,
    students: cls.students.length,
    out: open.length,
    late: open.filter(l => l.due && l.due < today).length,
    mostBorrowed: mb ? { title: mb[0], n: mb[1] } : null,
    topGenre: tg ? { genre: tg[0], n: tg[1] } : null,
  };
}

// One student: { finishedAll, finishedMonth, pagesMonth, pagesAll, minutesMonth, minutesAll, stars, rated, favGenre, titles }
export function studentStats(who, { books, logs }, today) {
  const month = monthOf(today);
  const L = logs.filter(g => key(g) === key(who));
  const fin = L.filter(g => g.finished).sort((a, b) => b.date.localeCompare(a.date));
  const sum = (list, f) => list.reduce((n, g) => n + (g[f] || 0), 0);
  const M = L.filter(g => monthOf(g.date) === month);
  const rated = L.filter(g => g.stars > 0);
  const byId = new Map(books.map(b => [b.id, b]));
  const genres = new Map();
  for (const g of fin) for (const x of byId.get(g.bookId)?.genres || []) genres.set(x, (genres.get(x) || 0) + 1);
  const fg = top(genres);
  return {
    finishedAll: fin.length, finishedMonth: fin.filter(g => monthOf(g.date) === month).length,
    pagesMonth: sum(M, 'pages'), pagesAll: sum(L, 'pages'), minutesMonth: sum(M, 'minutes'), minutesAll: sum(L, 'minutes'),
    stars: rated.length ? Math.round((rated.reduce((n, g) => n + g.stars, 0) / rated.length) * 10) / 10 : 0, rated: rated.length,
    favGenre: fg ? fg[0] : '',
    titles: [...new Set(fin.map(g => g.title))],
  };
}

// tiles: [{ big, label, back }] → HTML; tap (or Enter) flips one
export const tilesHTML = tiles => `<div class="lb-tiles">${tiles.map(x => `<button type="button" class="lb-tile" aria-pressed="false">
  <span class="lb-tile-front"><b class="lb-tile-big">${esc(x.big)}</b><span class="lb-tile-label">${esc(x.label)}</span></span>
  <span class="lb-tile-back">${esc(x.back)}</span></button>`).join('')}</div>`;
export function wireTiles(root) {
  $$('.lb-tile', root).forEach(b => b.addEventListener('click', () => {
    const on = !b.classList.contains('flipped');
    b.classList.toggle('flipped', on);
    b.setAttribute('aria-pressed', String(on));
  }));
}

// What the class tiles say. genreWord: the genre in the current language
export function classTiles(s, genreWord) {
  return [
    { big: String(s.finishedMonth), label: t('books finished this month'), back: t('{} last month · {} in all', s.finishedLastMonth, s.finishedAll) },
    { big: String(s.pagesMonth), label: t('pages read this month'), back: tn(s.minutesMonth, '{} minute of reading logged this month', '{} minutes of reading logged this month') },
    { big: String(s.readersMonth), label: t('readers this month'), back: t('{} of {} students logged reading this month', s.readersMonth, s.students) },
    { big: String(s.out), label: t('books checked out'), back: s.late ? tn(s.late, '{} is late', '{} are late') : t('None are late') },
    { big: s.mostBorrowed?.title || '—', label: t('most borrowed'), back: s.mostBorrowed ? tn(s.mostBorrowed.n, 'Borrowed {} time', 'Borrowed {} times') : t('Nothing borrowed yet') },
    { big: s.topGenre ? genreWord(s.topGenre.genre) : '—', label: t('favourite genre'), back: s.topGenre ? tn(s.topGenre.n, '{} book finished in it', '{} books finished in it') : t('Add genres to books to see this') },
  ];
}
export function studentTiles(s, genreWord) {
  return [
    { big: String(s.finishedAll), label: t('books finished'), back: tn(s.finishedMonth, '{} this month', '{} this month') },
    { big: String(s.pagesMonth), label: t('pages this month'), back: t('{} in all', s.pagesAll) },
    { big: String(s.minutesMonth), label: t('minutes this month'), back: t('{} in all', s.minutesAll) },
    { big: s.rated ? '★ ' + s.stars : '—', label: t('average stars'), back: tn(s.rated, 'From {} rating', 'From {} ratings') },
    { big: s.favGenre ? genreWord(s.favGenre) : '—', label: t('favourite genre'), back: s.favGenre ? t('From the books they finished') : t('Add genres to books to see this') },
  ];
}

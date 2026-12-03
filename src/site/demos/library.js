// ═══════════════════════════════════════════════
//  Library, in small: the Class shelf with six covers in the app's own cover style, and the
//  book card: Check out → who is taking it → "1 of 2 on the shelf". Nothing is saved.
// ═══════════════════════════════════════════════
import { lang, onLang } from '../shell.js';

const BOOKS = {
  en: [['The Quiet Lighthouse', 'R. Alder', 'Fiction'], ['Fox and the Kite', 'M. Ortega', 'Picture book'], ['Ocean Maps', 'J. Park', 'Science'], ['Starlight Bakery', 'L. Moreno', 'Fiction'], ['Small Big Ideas', 'T. Hale', 'Nonfiction'], ['The Clockwork Garden', 'A. Reyes', 'Fantasy']],
  es: [['El faro silencioso', 'R. Alder', 'Ficción'], ['El zorro y la cometa', 'M. Ortega', 'Álbum ilustrado'], ['Mapas del océano', 'J. Park', 'Ciencias'], ['La panadería de las estrellas', 'L. Moreno', 'Ficción'], ['Grandes ideas pequeñas', 'T. Hale', 'No ficción'], ['El jardín de relojería', 'A. Reyes', 'Fantasía']],
};
const COLORS = [['#C27A12', '#8E520A'], ['#0E8A9E', '#08525F'], ['#F25F6B', '#B93A47'], ['#1C8C5E', '#11603F'], ['#6E4FC0', '#4B3389'], ['#B86E0C', '#7A4806']];
const TILT = [0, -2, 1, 0, 2, -1];
const READERS = ['Ava', 'Mia', 'Noah'];
const T = {
  en: { collection: 'Collection', shelf: 'Class shelf', search: 'Search', calendar: 'Calendar', title: 'Class library', add: 'Add a book', books: 'books', onShelf: 'on the shelf', of: 'of', has: 'has a copy', level: 'Grade 3', checkout: 'Check out', who: 'Who is taking it?', back: 'Return', done: 'Done', close: 'Close', out: 'out' },
  es: { collection: 'Colección', shelf: 'Estante de clase', search: 'Buscar', calendar: 'Calendario', title: 'Biblioteca de clase', add: 'Añadir un libro', books: 'libros', onShelf: 'en el estante', of: 'de', has: 'tiene uno', level: '3.º grado', checkout: 'Prestar', who: '¿Quién se lo lleva?', back: 'Devolver', done: 'Listo', close: 'Cerrar', out: 'fuera' },
};
const cover = (i, extra = '') => `style="background:linear-gradient(160deg,${COLORS[i][0]},${COLORS[i][1]});${extra}"`;

export function mountLibrary(root) {
  let sel = null, choosing = false;
  const out = {};
  root.classList.add('dm', 'dm-lib');

  function render() {
    const t = T[lang()], books = BOOKS[lang()], n = Object.keys(out).length;
    let dialog = '';
    if (sel !== null) {
      const [title, author, genre] = books[sel], who = out[sel];
      const status = `${who ? 1 : 2} ${t.of} 2 ${t.onShelf}${who ? ` · ${who} ${t.has}` : ''}`;
      dialog = `<div class="dl-veil"><div class="dl-dialog" role="dialog" aria-label="${title}">
        <div class="dl-dh"><b>${title}</b><button type="button" data-act="close" aria-label="${t.close}">✕</button></div>
        <div class="dl-row"><span class="dl-cover sm" ${cover(sel)}><i></i><u></u></span>
          <div class="dl-info"><b>${author}</b><div class="dl-tags"><span>${genre}</span><span>${t.level}</span></div>
            <div class="dl-box">${who ? '' : choosing ? `<span class="dl-who">${t.who}</span>${READERS.map(r => `<button type="button" class="dl-reader" data-reader="${r}">${r}</button>`).join('')}` : `<button type="button" class="dl-main" data-act="checkout">${t.checkout}</button>`}
              <span class="dl-status">${status}</span>${who ? `<button type="button" class="dl-ghost" data-act="return">${t.back}</button>` : ''}</div></div></div>
        <div class="dl-end"><button type="button" class="dl-main" data-act="close">${t.done}</button></div></div></div>`;
    }
    root.innerHTML = `
      <div class="dl-tabs" aria-hidden="true"><span>${t.collection}</span><span class="on">${t.shelf}</span><span>${t.search}</span><span>${t.calendar}</span></div>
      <div class="dl-panel">
        <div class="dl-head"><div><div class="dl-brand"><img src="/art/wren.webp" width="804" height="728" alt="">ClassMap <em>Library</em></div><b>${t.title}</b><span>6 ${t.books} · ${12 - n} ${t.onShelf}</span></div><span class="dl-add" aria-hidden="true">+ ${t.add}</span></div>
        <div class="dl-shelf">${books.map(([title, author], i) => `<button type="button" class="dl-cover${sel === i ? ' lift' : ''}" data-book="${i}" aria-label="${title}" ${cover(i, `--tilt:${TILT[i]}deg`)}><i></i><u></u><b>${title}</b><small>${author}</small><em>${out[i] ? '1 ' + t.out : '×2'}</em></button>`).join('')}</div>
        <div class="dl-plank"></div>
      </div>${dialog}`;
    if (sel !== null) root.querySelector('.dl-dialog button')?.focus({ preventScroll: true });
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.book) { sel = +b.dataset.book; choosing = false; }
    else if (b.dataset.act === 'close') { const last = sel; sel = null; choosing = false; render(); root.querySelector(`[data-book="${last}"]`)?.focus({ preventScroll: true }); return; }
    else if (b.dataset.act === 'checkout') choosing = true;
    else if (b.dataset.reader) { out[sel] = b.dataset.reader; choosing = false; }
    else if (b.dataset.act === 'return') delete out[sel];
    else return;
    render();
  });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && sel !== null) { sel = null; render(); } });

  const off = onLang(render);
  render();
  return { destroy: off };
}

// ═══════════════════════════════════════════════
//  ClassMap Library — the class library (classmap.dev/library).
//  Phase L1: shelves and catalogue. Add books by ISBN (typed or scanned), by searching
//  Open Library, or by hand with a photo of the cover; shelves by author, level or genre;
//  search, sort, favourites, copies; backups. Everything stays on this device.
// ═══════════════════════════════════════════════
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import '@fontsource/caveat/latin-700.css';
import '../styles/theme-switch.css';
import './library.css';

import { t, tn, getLang, setLang } from './i18n.js';
import { $, $$, el, esc, ICONS, openDialog, confirmBox, toast, menu, pickFile, download } from './ui.js';
import { initThemeSwitch } from '../ui/themeSwitch.js';
import { listBooks, saveBook, deleteBook, saveCover, coverURL, fixBook, backupBlob, readBackup, restore, persist } from './store.js';
import { findIsbn, search, fetchCover, shrinkImage } from './lookup.js';
import { cleanIsbn, validIsbn, isbn13, looksLikeIsbn, genresFrom, GENRES } from './books.js';
import { canScan, scanIsbn } from './scan.js';

document.body.classList.toggle('light', document.documentElement.classList.contains('pre-light'));
document.documentElement.classList.remove('pre-light');
document.documentElement.lang = getLang();

const main = $('#lib');
const state = { books: [], view: { shelves: 'author', sort: 'title', fav: false, q: '' } };
try { Object.assign(state.view, JSON.parse(localStorage.getItem('cm-lib-view') || '{}'), { q: '' }); } catch { /* defaults */ }
const saveView = () => { try { const { q, ...v } = state.view; localStorage.setItem('cm-lib-view', JSON.stringify(v)); } catch { /* private mode */ } };

// ── words in the page itself ──
function words() {
  $('.lb-brand').setAttribute('aria-label', t('ClassMap home'));
  $('.lb-top-links').setAttribute('aria-label', t('ClassMap apps'));
  const links = $$('.lb-top-links a');
  links[0].textContent = t('Notes'); links[1].textContent = t('Slides'); links[2].textContent = t('Seating charts');
  $('.lb-lang').setAttribute('aria-label', t('Language'));
  $('#themeBtn').title = t('Light / dark — tap, or drag the lens');
  $('#themeBtn').setAttribute('aria-label', t('Dark mode'));
  document.title = t('ClassMap Library — your class library');
}
words();
const lang = $('.lb-lang');
lang.value = getLang();
lang.addEventListener('change', () => { setLang(lang.value); location.reload(); });
initThemeSwitch();

// ── helpers ──
const ARTICLES = /^(the|a|an|el|la|los|las|un|una|unos|unas)\s+/i;
const titleKey = b => b.title.replace(ARTICLES, '').toLocaleLowerCase();
const lastName = a => (a || '').trim().split(/\s+/).at(-1).toLocaleLowerCase();
const letterOf = a => { const c = norm(lastName(a).replace(/^[^\p{L}\d]+/u, ''))[0] || ''; return /[a-z]/.test(c) ? c.toUpperCase() : '#'; };
const cmp = (a, b) => a.localeCompare(b, getLang(), { numeric: true, sensitivity: 'base' });
const byLine = b => b.authors.length ? b.authors.join(', ') : t('Unknown author');
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// the genres Library suggests are shown in the current language; genres people typed stay as typed
const genreWord = g => (GENRES.some(([en]) => en === g) ? t(g) : g);

// Covers drawn in ClassMap's colours when a book has no picture
const PALETTES = [['#0E8A9E', '#0A5F6E'], ['#F25F6B', '#B23A45'], ['#1C8C5E', '#11603F'], ['#6E4FC0', '#4B3389'], ['#B86E0C', '#7F4B06'], ['#2B1D1A', '#120B09'], ['#0B7D90', '#0E434D']];
const paletteFor = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return PALETTES[Math.abs(h) % PALETTES.length]; };

function coverHTML(b, big = false) {
  const [a, d] = paletteFor(b.title || '?');
  return `<span class="lb-cover${big ? ' big' : ''}" style="--c1:${a};--c2:${d}">
    <span class="lb-cover-drawn"><i></i><b>${esc(b.title)}</b><small>${esc(b.authors[0] || '')}</small></span>
    ${b.cover ? `<img alt="" data-cover="${b.cover}" hidden>` : ''}
    <span class="lb-cover-spine"></span><span class="lb-cover-pages"></span></span>`;
}
// fill in the pictures once they're read from storage
async function paintCovers(root = document) {
  for (const img of $$('img[data-cover]', root)) {
    const u = await coverURL(img.dataset.cover);
    if (u) { img.src = u; img.hidden = false; img.closest('.lb-cover')?.classList.add('has-pic'); }
  }
}

// ── the library ──
async function load() {
  state.books = await listBooks();
  render();
}

function visible() {
  const { q, fav } = state.view;
  const words = norm(q).split(/\s+/).filter(Boolean);
  return state.books.filter(b => {
    if (fav && !b.favorite) return false;
    if (!words.length) return true;
    const hay = norm([b.title, b.subtitle, ...b.authors, b.isbn, b.level, ...b.genres.map(genreWord), ...b.genres, b.publisher].join(' '));
    return words.every(w => hay.includes(w));
  });
}
function sorted(list) {
  const s = state.view.sort;
  const by = s === 'author' ? (a, b) => cmp(lastName(a.authors[0]), lastName(b.authors[0])) || cmp(titleKey(a), titleKey(b))
    : s === 'newest' ? (a, b) => b.addedAt - a.addedAt
    : (a, b) => cmp(titleKey(a), titleKey(b));
  return [...list].sort(by);
}
// shelves: [{ name, books }]
function shelves(list) {
  const mode = state.view.shelves;
  if (mode === 'one') return [{ name: t('All books'), books: sorted(list) }];
  const map = new Map();
  const put = (k, b) => { if (!map.has(k)) map.set(k, []); map.get(k).push(b); };
  for (const b of list) {
    if (mode === 'author') put(b.authors[0] ? letterOf(b.authors[0]) : '', b);   // A, B, C… by last name, like a classroom library
    else if (mode === 'level') put(b.level || '', b);
    else (b.genres.length ? b.genres : ['']).forEach(g => put(g, b));
  }
  const none = mode === 'author' ? t('Unknown author') : mode === 'level' ? t('No level') : t('No genre');
  const keys = [...map.keys()].sort((a, b) => (!a) - (!b) || (a === '#') - (b === '#') || cmp(mode === 'genre' ? genreWord(a) : a, mode === 'genre' ? genreWord(b) : b));
  return keys.map(k => ({ name: k ? (mode === 'genre' ? genreWord(k) : k) : none, books: sorted(map.get(k)), none: !k, letter: mode === 'author' && !!k }));
}

function bookButton(b) {
  const extra = [b.copies !== 1 ? `<span class="lb-copies" title="${esc(tn(b.copies, '{} copy', '{} copies'))}">×${b.copies}</span>` : '', b.favorite ? `<span class="lb-fav" title="${esc(t('Favourite'))}">${ICONS.star}</span>` : ''].join('');
  return `<button type="button" class="lb-book" data-id="${esc(b.id)}" aria-label="${esc(t('{} by {}', b.title, byLine(b)))}">
    ${coverHTML(b)}${extra}
    <span class="lb-book-title">${esc(b.title)}</span><span class="lb-book-by">${esc(b.authors[0] || '')}</span></button>`;
}

function render() {
  const all = state.books;
  const copies = all.reduce((n, b) => n + b.copies, 0);
  const list = visible();
  const v = state.view;
  main.innerHTML = `
    <div class="lb-head">
      <div><h1>${esc(t('Class library'))}</h1>
        <p class="lb-sub">${all.length ? esc(t('{} · {}', tn(all.length, '{} book', '{} books'), tn(copies, '{} copy', '{} copies'))) : esc(t('Every book in your classroom, on one shelf. It stays on this device.'))}</p></div>
      <div class="lb-head-actions">
        <button type="button" class="lb-btn lb-btn-primary lb-add">${ICONS.plus}<span>${esc(t('Add a book'))}</span></button>
        <button type="button" class="lb-btn lb-btn-ghost lb-more" aria-label="${esc(t('More'))}" title="${esc(t('More'))}">${ICONS.more}</button>
      </div>
    </div>
    ${all.length ? `<div class="lb-tools">
      <label class="lb-search">${ICONS.search}<input type="search" class="lb-q" placeholder="${esc(t('Search titles, authors, levels…'))}" aria-label="${esc(t('Search the library'))}" value="${esc(v.q)}"></label>
      <label class="lb-pick"><span>${esc(t('Shelves'))}</span><select class="lb-shelves">
        ${[['author', 'By author'], ['level', 'By level'], ['genre', 'By genre'], ['one', 'One shelf']].map(([k, w]) => `<option value="${k}"${v.shelves === k ? ' selected' : ''}>${esc(t(w))}</option>`).join('')}</select></label>
      <label class="lb-pick"><span>${esc(t('Sort'))}</span><select class="lb-sort">
        ${[['title', 'Title'], ['author', 'Author'], ['newest', 'Newest first']].map(([k, w]) => `<option value="${k}"${v.sort === k ? ' selected' : ''}>${esc(t(w))}</option>`).join('')}</select></label>
      <button type="button" class="lb-chip lb-fav-only${v.fav ? ' on' : ''}" aria-pressed="${v.fav}">${ICONS.star}<span>${esc(t('Favourites'))}</span></button>
    </div>` : ''}
    <div class="lb-shelf-area"></div>`;

  const area = $('.lb-shelf-area', main);
  if (!all.length) {
    area.innerHTML = `<div class="lb-empty">
      <div class="lb-empty-shelf" aria-hidden="true">${['#0E8A9E', '#F25F6B', '#1C8C5E', '#B86E0C', '#6E4FC0'].map((c, i) => `<i style="--c:${c};--h:${[78, 92, 70, 86, 64][i]}px"></i>`).join('')}</div>
      <h2>${esc(t('Your shelf is empty'))}</h2>
      <p>${esc(t('Add a book by its ISBN (the number over the barcode), scan it with the camera, or search by title.'))}</p>
      <div class="lb-empty-actions"><button type="button" class="lb-btn lb-btn-primary lb-add">${ICONS.plus}<span>${esc(t('Add a book'))}</span></button>
      <button type="button" class="lb-btn lb-btn-ghost lb-restore">${ICONS.upload}<span>${esc(t('Restore from a backup'))}</span></button></div></div>`;
  } else if (!list.length) {
    area.innerHTML = `<p class="lb-none">${esc(v.fav && !v.q ? t('No favourites yet. Open a book and tap the star.') : t('No book matches “{}”.', v.q))}</p>`;
  } else {
    const favs = !v.q && !v.fav ? sorted(all.filter(b => b.favorite)) : [];
    const groups = [...(favs.length ? [{ name: t('Favourites'), books: favs, fav: true }] : []), ...shelves(list)];
    area.innerHTML = groups.map(g => `<section class="lb-shelf${g.fav ? ' lb-shelf-fav' : ''}${g.none ? ' lb-shelf-none' : ''}${g.letter ? ' lb-shelf-letter' : ''}" aria-label="${esc(g.name)}">
      <h2><span>${esc(g.name)}</span><small>${esc(tn(g.books.length, '{} book', '{} books'))}</small></h2>
      <div class="lb-row">${g.books.map(bookButton).join('')}</div><div class="lb-plank" aria-hidden="true"></div></section>`).join('');
    paintCovers(area);
  }

  // wiring
  $$('.lb-add', main).forEach(b => b.addEventListener('click', () => addBook()));
  $('.lb-restore', main)?.addEventListener('click', restoreBackup);
  $('.lb-more', main).addEventListener('click', async e => {
    const r = await menu(e.currentTarget, [
      { label: t('Add a list of ISBNs'), value: 'bulk' },
      { sep: true },
      { label: t('Back up the library'), value: 'backup', hidden: !all.length },
      { label: t('Restore from a backup'), value: 'restore' },
    ]);
    if (r === 'bulk') addMany();
    if (r === 'backup') backup();
    if (r === 'restore') restoreBackup();
  });
  const q = $('.lb-q', main);
  q?.addEventListener('input', () => { state.view.q = q.value; const at = q.selectionStart; render(); const n = $('.lb-q', main); n.focus(); n.setSelectionRange(at, at); });
  $('.lb-shelves', main)?.addEventListener('change', e => { state.view.shelves = e.target.value; saveView(); render(); });
  $('.lb-sort', main)?.addEventListener('change', e => { state.view.sort = e.target.value; saveView(); render(); });
  $('.lb-fav-only', main)?.addEventListener('click', () => { state.view.fav = !state.view.fav; saveView(); render(); $('.lb-fav-only', main).focus(); });
  area.addEventListener('click', e => { const b = e.target.closest('.lb-book'); if (b) openBook(b.dataset.id); });
}

// "/" jumps to the search box
addEventListener('keydown', e => {
  if (e.key === '/' && !e.target.closest('input, textarea, select, [contenteditable]') && !$('.lb-overlay')) { const q = $('.lb-q'); if (q) { e.preventDefault(); q.focus(); } }
});

// ── one book ──
async function openBook(id) {
  const b = state.books.find(x => x.id === id);
  if (!b) return;
  const facts = [[t('ISBN'), b.isbn], [t('Level'), b.level], [t('Publisher'), b.publisher], [t('Year'), b.year], [t('Pages'), b.pages]].filter(([, v]) => v);
  const body = el('div', { class: 'lb-sheet' }, `
    <div class="lb-sheet-cover">${coverHTML(b, true)}</div>
    <div class="lb-sheet-info">
      ${b.subtitle ? `<p class="lb-sheet-subtitle">${esc(b.subtitle)}</p>` : ''}
      <p class="lb-sheet-by">${esc(byLine(b))}</p>
      ${b.genres.length ? `<p class="lb-genres">${b.genres.map(g => `<span>${esc(genreWord(g))}</span>`).join('')}</p>` : ''}
      ${facts.length ? `<dl class="lb-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
      <div class="lb-copies-row"><span class="lb-mini-label">${esc(t('Copies in the classroom'))}</span>
        <div class="lb-stepper"><button type="button" class="lb-icon-btn lb-less" aria-label="${esc(t('One copy fewer'))}">${ICONS.minus}</button><output class="lb-count" aria-live="polite">${b.copies}</output><button type="button" class="lb-icon-btn lb-more-copies" aria-label="${esc(t('One more copy'))}">${ICONS.plus}</button></div></div>
      <button type="button" class="lb-chip lb-star${b.favorite ? ' on' : ''}" aria-pressed="${b.favorite}">${ICONS.star}<span>${esc(b.favorite ? t('A favourite') : t('Mark as a favourite'))}</span></button>
      ${b.notes ? `<p class="lb-notes">${esc(b.notes)}</p>` : ''}
    </div>`);
  paintCovers(body);
  const change = async patch => {
    Object.assign(b, patch);
    const saved = await saveBook(b);
    Object.assign(b, saved);
    render();
  };
  $('.lb-less', body).addEventListener('click', async () => { if (b.copies > 0) { await change({ copies: b.copies - 1 }); $('.lb-count', body).textContent = b.copies; } });
  $('.lb-more-copies', body).addEventListener('click', async () => { if (b.copies < 999) { await change({ copies: b.copies + 1 }); $('.lb-count', body).textContent = b.copies; } });
  $('.lb-star', body).addEventListener('click', async e => {
    const s = e.currentTarget;
    await change({ favorite: !b.favorite });
    s.classList.toggle('on', b.favorite); s.setAttribute('aria-pressed', b.favorite);
    $('span', s).textContent = b.favorite ? t('A favourite') : t('Mark as a favourite');
  });
  const r = await openDialog({
    title: b.title, body, className: 'lb-book-dialog',
    actions: [
      { label: t('Delete'), value: 'delete', className: 'lb-btn-del' },
      { label: t('Edit'), value: 'edit' },
      { label: t('Done'), kind: 'primary', value: null },
    ],
  });
  if (r === 'edit') editBook(b);
  if (r === 'delete' && await confirmBox(t('Delete this book?'), t('“{}” comes off the shelf on this device. This can’t be undone, unless you have a backup.', b.title), { ok: t('Delete'), danger: true })) {
    await deleteBook(b.id);
    toast(t('Deleted “{}”', b.title));
    load();
  }
}

// ── adding ──
const sameIsbn = isbn => { const n = isbn13(isbn); return n ? state.books.find(b => isbn13(b.isbn) === n) : null; };

async function offerCopy(have) {
  const yes = await confirmBox(t('Already on your shelf'), t('“{}” is already in the library. Add another copy?', have.title), { ok: t('Add a copy') });
  if (!yes) return false;
  have.copies += 1;
  await saveBook(have);
  toast(t('“{}” now has {}', have.title, tn(have.copies, '{} copy', '{} copies')));
  await load();
  return true;
}

function addBook(start = '') {
  const body = el('div', { class: 'lb-add-box' }, `
    <form class="lb-find" role="search">
      <label class="lb-field"><span>${esc(t('ISBN, title or author'))}</span>
        <input type="text" class="lb-find-q" autocomplete="off" autofocus data-enter="1" inputmode="search" value="${esc(start)}" placeholder="${esc(t('978… or Charlotte’s Web'))}"></label>
      <div class="lb-find-btns">
        <button type="submit" class="lb-btn lb-btn-primary lb-find-go">${ICONS.search}<span>${esc(t('Find'))}</span></button>
        ${canScan() ? `<button type="button" class="lb-btn lb-btn-ghost lb-scan-btn">${ICONS.scan}<span>${esc(t('Scan'))}</span></button>` : ''}
      </div>
    </form>
    <div class="lb-find-out" aria-live="polite"></div>
    <p class="lb-find-alt"><button type="button" class="lb-link-btn lb-by-hand">${esc(t('Type it in yourself'))}</button> · <button type="button" class="lb-link-btn lb-bulk">${esc(t('Add a list of ISBNs'))}</button></p>`);
  const out = $('.lb-find-out', body);
  const input = $('.lb-find-q', body);
  let api;
  const say = (msg, more = '') => { out.innerHTML = `<p class="lb-msg">${esc(msg)}</p>${more}`; };
  const handTyped = extra => { api.close(null); editBook(fixBook({ title: '', ...extra }), { isNew: true }); };

  const byIsbn = async raw => {
    if (!validIsbn(raw)) { say(t('That ISBN doesn’t look right. Check the numbers (10 or 13 digits).')); return; }
    const have = sameIsbn(raw);
    if (have) { api.close(null); await offerCopy(have); return; }
    say(t('Looking it up…'));
    let book;
    try { book = await findIsbn(raw); } catch {
      say(t('Couldn’t reach the book lookup. You can type the book in instead.'), `<button type="button" class="lb-btn lb-btn-ghost lb-hand-isbn">${esc(t('Type it in'))}</button>`);
      $('.lb-hand-isbn', out).addEventListener('click', () => handTyped({ isbn: isbn13(raw) }));
      return;
    }
    if (!book) {
      say(t('Open Library doesn’t know this ISBN. You can type the book in.'), `<button type="button" class="lb-btn lb-btn-ghost lb-hand-isbn">${esc(t('Type it in'))}</button>`);
      $('.lb-hand-isbn', out).addEventListener('click', () => handTyped({ isbn: isbn13(raw) }));
      return;
    }
    api.close(null);
    editBook(fromLookup(book), { isNew: true, coverId: book.coverId });
  };

  const bySearch = async q => {
    if (q.trim().length < 2) { say(t('Type at least 2 letters.')); return; }
    say(t('Searching…'));
    let list;
    try { list = await search(q); } catch {
      say(t('Couldn’t reach the book lookup. You can type the book in instead.'), `<button type="button" class="lb-btn lb-btn-ghost lb-hand-title">${esc(t('Type it in'))}</button>`);
      $('.lb-hand-title', out).addEventListener('click', () => handTyped({ title: q.trim() }));
      return;
    }
    if (!list.length) { say(t('Nothing found for “{}”.', q.trim()), `<button type="button" class="lb-btn lb-btn-ghost lb-hand-title">${esc(t('Type it in'))}</button>`); $('.lb-hand-title', out).addEventListener('click', () => handTyped({ title: q.trim() })); return; }
    out.innerHTML = `<p class="lb-msg">${esc(t('Pick the right book:'))}</p><ul class="lb-results">${list.map((r, i) => `<li><button type="button" class="lb-result" data-i="${i}">
      <span class="lb-result-text"><b>${esc(r.title)}</b><small>${esc([r.authors.join(', '), r.year].filter(Boolean).join(' · '))}</small></span></button></li>`).join('')}</ul>`;
    $$('.lb-result', out).forEach(btn => btn.addEventListener('click', async () => {
      const r = list[+btn.dataset.i];
      const have = r.isbn && sameIsbn(r.isbn);
      api.close(null);
      if (have) { await offerCopy(have); return; }
      editBook(fromLookup(r), { isNew: true, coverId: r.coverId });
    }));
    $('.lb-result', out)?.focus();
  };

  const go = () => { const v = input.value.trim(); if (!v) { input.focus(); return; } (looksLikeIsbn(v) ? byIsbn(v) : bySearch(v)); };
  $('.lb-find', body).addEventListener('submit', e => { e.preventDefault(); go(); });
  $('.lb-by-hand', body).addEventListener('click', () => handTyped(looksLikeIsbn(input.value) ? { isbn: isbn13(input.value) || cleanIsbn(input.value) } : { title: input.value.trim() }));
  $('.lb-bulk', body).addEventListener('click', () => { api.close(null); addMany(); });
  $('.lb-scan-btn', body)?.addEventListener('click', async () => {
    const code = await scanIsbn();
    if (code === 'no-camera') { say(t('The camera isn’t available. Type the ISBN instead.')); input.focus(); return; }
    if (code) { input.value = code; byIsbn(code); }
  });
  openDialog({ title: t('Add a book'), body, className: 'lb-add-dialog', actions: [], onOpen: (ov, a) => { api = a; if (start) go(); } });
}

const fromLookup = r => fixBook({ title: r.title, subtitle: r.subtitle, authors: r.authors, isbn: r.isbn, publisher: r.publisher, year: r.year, pages: r.pages, genres: genresFrom(r.subjects || []), copies: 1 });

// The form for a new or changed book. opts: { isNew, coverId } (a cover to download from Open Library)
async function editBook(book, { isNew = false, coverId = null } = {}) {
  const b = fixBook(book);
  let photo = null, dropCover = false;
  const levels = [...new Set(state.books.map(x => x.level).filter(Boolean))].sort(cmp);
  const genres = [...new Set([...GENRES.map(([g]) => genreWord(g)), ...state.books.flatMap(x => x.genres.map(genreWord))])].sort(cmp);
  const body = el('form', { class: 'lb-edit', novalidate: true }, `
    <div class="lb-edit-cover">
      <div class="lb-edit-pic">${coverHTML(b, true)}</div>
      <button type="button" class="lb-btn lb-btn-ghost lb-photo">${ICONS.camera}<span>${esc(t('Photo of the cover'))}</span></button>
      <button type="button" class="lb-link-btn lb-photo-off"${b.cover || coverId ? '' : ' hidden'}>${esc(t('No picture'))}</button>
      ${coverId ? `<p class="lb-hint">${esc(t('The cover comes from Open Library.'))}</p>` : ''}
    </div>
    <div class="lb-edit-fields">
      <label class="lb-field"><span>${esc(t('Title'))}</span><input name="title" maxlength="200" required value="${esc(b.title)}"${b.title ? '' : ' autofocus'}></label>
      <label class="lb-field"><span>${esc(t('Author (several: commas between)'))}</span><input name="authors" maxlength="400" value="${esc(b.authors.join(', '))}"></label>
      <div class="lb-two">
        <label class="lb-field"><span>${esc(t('Reading level'))}</span><input name="level" maxlength="40" list="lb-levels" value="${esc(b.level)}" placeholder="${esc(t('e.g. M, 650L, Grade 3'))}"${b.title ? ' autofocus' : ''}></label>
        <label class="lb-field"><span>${esc(t('Copies'))}</span><input name="copies" type="number" min="0" max="999" inputmode="numeric" value="${b.copies}"></label>
      </div>
      <div class="lb-field"><label class="lb-field"><span>${esc(t('Genres (commas between)'))}</span><input name="genres" maxlength="300" value="${esc(b.genres.map(genreWord).join(', '))}"></label>
        <div class="lb-genre-picks" role="group" aria-label="${esc(t('Add a genre'))}">${genres.map(g => `<button type="button" class="lb-genre-pick" aria-pressed="false">${esc(g)}</button>`).join('')}</div></div>
      <details class="lb-more-fields"${isNew ? '' : ' open'}><summary>${esc(t('More details'))}</summary>
        <label class="lb-field"><span>${esc(t('Subtitle'))}</span><input name="subtitle" maxlength="200" value="${esc(b.subtitle)}"></label>
        <div class="lb-two">
          <label class="lb-field"><span>${esc(t('ISBN'))}</span><input name="isbn" maxlength="20" inputmode="numeric" value="${esc(b.isbn)}"></label>
          <label class="lb-field"><span>${esc(t('Year'))}</span><input name="year" type="number" min="1400" max="2999" inputmode="numeric" value="${b.year ?? ''}"></label>
        </div>
        <div class="lb-two">
          <label class="lb-field"><span>${esc(t('Publisher'))}</span><input name="publisher" maxlength="120" value="${esc(b.publisher)}"></label>
          <label class="lb-field"><span>${esc(t('Pages'))}</span><input name="pages" type="number" min="1" max="99999" inputmode="numeric" value="${b.pages ?? ''}"></label>
        </div>
        <label class="lb-field"><span>${esc(t('Notes'))}</span><textarea name="notes" rows="3" maxlength="2000">${esc(b.notes)}</textarea></label>
      </details>
      <label class="lb-check"><input type="checkbox" name="favorite"${b.favorite ? ' checked' : ''}><span>${esc(t('A favourite'))}</span></label>
      <p class="lb-err" role="alert"></p>
    </div>
    <datalist id="lb-levels">${levels.map(l => `<option value="${esc(l)}">`).join('')}</datalist>
`);
  body.addEventListener('submit', e => e.preventDefault());
  const pic = $('.lb-edit-pic', body);
  const showPic = url => {
    const c = $('.lb-cover', pic);
    $('img', c)?.remove();
    if (url) { c.append(el('img', { alt: '', src: url })); c.classList.add('has-pic'); } else c.classList.remove('has-pic');
  };
  paintCovers(pic);
  // the Open Library cover shows while the form is open; it's kept only if the book is saved
  let olCover = null;
  const olP = coverId ? fetchCover(coverId).then(blob => { if (blob && !photo && !dropCover) { olCover = blob; showPic(URL.createObjectURL(blob)); } return blob; }) : null;
  $('.lb-photo', body).addEventListener('click', async () => {
    const f = await pickFile({ accept: 'image/*', capture: 'environment' });
    if (!f) return;
    try { photo = await shrinkImage(f); dropCover = false; showPic(URL.createObjectURL(photo)); $('.lb-photo-off', body).hidden = false; }
    catch { toast(t('That picture couldn’t be opened.')); }
  });
  $('.lb-photo-off', body).addEventListener('click', e => { photo = null; olCover = null; dropCover = true; showPic(''); e.currentTarget.hidden = true; });
  // the drawn cover follows the title as it's typed
  const f = name => body.elements[name];
  const redraw = () => { const s = $('.lb-cover-drawn', pic); const [a, d] = paletteFor(f('title').value || '?'); $('b', s).textContent = f('title').value; $('small', s).textContent = f('authors').value.split(',')[0].trim(); $('.lb-cover', pic).style.setProperty('--c1', a); $('.lb-cover', pic).style.setProperty('--c2', d); };
  f('title').addEventListener('input', redraw); f('authors').addEventListener('input', redraw);
  // genre chips: tap to add or take off
  const typed = () => f('genres').value.split(',').map(s => s.trim()).filter(Boolean);
  const marks = () => $$('.lb-genre-pick', body).forEach(x => { const on = typed().some(g => norm(g) === norm(x.textContent)); x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
  $$('.lb-genre-pick', body).forEach(x => x.addEventListener('click', () => {
    const list = typed(), i = list.findIndex(g => norm(g) === norm(x.textContent));
    if (i >= 0) list.splice(i, 1); else list.push(x.textContent);
    f('genres').value = list.join(', ');
    marks();
  }));
  f('genres').addEventListener('input', marks);
  marks();

  // a genre typed in the current language is kept as Library's own name for it (so it reads right in both languages)
  const genreKey = g => GENRES.find(([en]) => norm(genreWord(en)) === norm(g) || norm(en) === norm(g))?.[0] || g;
  const r = await openDialog({
    title: isNew ? t('New book') : t('Edit book'), body, className: 'lb-edit-dialog',
    actions: [{ label: t('Cancel'), value: null }, { label: isNew ? t('Add to the shelf') : t('Save'), kind: 'primary', onClick: async ov => {
      const err = $('.lb-err', body);
      const title = f('title').value.trim();
      if (!title) { err.textContent = t('A book needs a title.'); f('title').focus(); return false; }
      const isbnRaw = f('isbn').value.trim();
      if (isbnRaw && !validIsbn(isbnRaw)) { err.textContent = t('That ISBN doesn’t look right. Check the numbers (10 or 13 digits).'); $('.lb-more-fields', body).open = true; f('isbn').focus(); return false; }
      const dupe = isbnRaw && state.books.find(x => x.id !== b.id && isbn13(x.isbn) === isbn13(isbnRaw));
      if (dupe) { err.textContent = t('“{}” already has this ISBN.', dupe.title); $('.lb-more-fields', body).open = true; return false; }
      $$('.lb-btn', ov).forEach(x => (x.disabled = true));
      let cover = dropCover ? null : b.cover;
      if (olP && !photo && !dropCover && !olCover) await Promise.race([olP, new Promise(r => setTimeout(r, 6000))]);
      if (photo) cover = await saveCover(photo);
      else if (olCover && !dropCover) cover = await saveCover(olCover);
      const saved = await saveBook({
        ...b, title, cover,
        authors: f('authors').value, subtitle: f('subtitle').value, isbn: isbnRaw ? isbn13(isbnRaw) : '', publisher: f('publisher').value,
        year: f('year').value, pages: f('pages').value, level: f('level').value, copies: f('copies').value === '' ? 1 : f('copies').value,
        genres: f('genres').value.split(',').map(s => s.trim()).filter(Boolean).map(genreKey), notes: f('notes').value, favorite: f('favorite').checked,
        addedAt: isNew ? Date.now() : b.addedAt,
      });
      toast(isNew ? t('“{}” is on the shelf', saved.title) : t('Saved'));
      await load();
    } }],
  });
  return r;
}

// Many ISBNs at once (typed, or pasted from a list)
function addMany() {
  const body = el('div', { class: 'lb-bulk-box' }, `
    <p>${esc(t('Paste or type ISBNs, one per line. Each book is looked up and put on the shelf; you can add levels afterwards.'))}</p>
    <label class="lb-field"><span>${esc(t('ISBNs'))}</span><textarea class="lb-bulk-text" rows="7" autofocus spellcheck="false"></textarea></label>
    <div class="lb-bulk-out" aria-live="polite"></div>`);
  let running = false;
  openDialog({
    title: t('Add a list of ISBNs'), body, className: 'lb-bulk-dialog',
    actions: [{ label: t('Close'), value: null }, { label: t('Add these'), kind: 'primary', onClick: async ov => {
      if (running) return false;
      const out = $('.lb-bulk-out', body);
      const lines = [...new Set($('.lb-bulk-text', body).value.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean))];
      if (!lines.length) { out.innerHTML = `<p class="lb-msg">${esc(t('Type at least one ISBN.'))}</p>`; return false; }
      running = true;
      $$('.lb-btn', ov).forEach(x => (x.disabled = true));
      const rows = [];
      const show = () => { out.innerHTML = `<ul class="lb-bulk-list">${rows.map(r => `<li class="${r.ok ? 'ok' : 'no'}"><b>${esc(r.isbn)}</b> ${esc(r.text)}</li>`).join('')}</ul>`; };
      let added = 0;
      for (const raw of lines.slice(0, 200)) {
        const row = { isbn: raw, ok: false, text: t('looking up…') };
        rows.push(row); show();
        if (!validIsbn(raw)) { row.text = t('isn’t a valid ISBN'); show(); continue; }
        const have = sameIsbn(raw);
        if (have) { have.copies += 1; await saveBook(have); row.ok = true; row.text = t('one more copy of “{}”', have.title); show(); continue; }
        try {
          const book = await findIsbn(raw);
          if (!book) { row.text = t('not found: add it by hand'); show(); continue; }
          const nb = fromLookup(book);
          const blob = book.coverId ? await fetchCover(book.coverId) : null;
          if (blob) nb.cover = await saveCover(blob);
          const saved = await saveBook({ ...nb, addedAt: Date.now() });
          state.books.push(saved);
          added++;
          row.ok = true; row.text = '“' + saved.title + '”';
        } catch { row.text = t('couldn’t reach the book lookup'); }
        show();
      }
      running = false;
      $$('.lb-btn', ov).forEach(x => (x.disabled = false));
      $('.lb-btn-primary', ov).hidden = true;
      $('.lb-bulk-text', body).closest('label').hidden = true;
      out.insertAdjacentHTML('afterbegin', `<p class="lb-msg"><b>${esc(tn(added, '{} book added.', '{} books added.'))}</b></p>`);
      await load();
      return false;
    } }],
  });
}

// ── backups ──
async function backup() {
  const blob = await backupBlob();
  const d = new Date();
  download(blob, `${t('Class library')} ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.cmlibrary`);
  toast(t('Backup downloaded. Keep it somewhere safe.'));
}
async function restoreBackup() {
  const f = await pickFile({ accept: '.cmlibrary,application/octet-stream' });
  if (!f) return;
  let data;
  try { data = await readBackup(f); } catch { toast(t('That file isn’t a ClassMap Library backup.')); return; }
  const have = new Set(state.books.map(b => b.id));
  const fresh = data.books.filter(b => !have.has(b.id)).length;
  const ok = await confirmBox(t('Restore from a backup'), t('This backup has {}. {} new to this device; books already here are kept, or updated if the backup’s copy is newer.', tn(data.books.length, '{} book', '{} books'), String(fresh)), { ok: t('Restore') });
  if (!ok) return;
  const r = await restore(data);
  toast(t('Restored: {} added, {} updated.', r.added, r.updated));
  load();
}

// ── start ──
persist();
load();
if ('serviceWorker' in navigator && !import.meta.env?.DEV) navigator.serviceWorker.register('/sw.js').catch(() => {});

// for the tests
window.__lib = { state, load, addBook };

// ═══════════════════════════════════════════════
//  ClassMap Library — the Books shelf: books you lend, a section of ClassMap Library
//  (classmap.dev/library/#/books). The Library app (src/collection) shows it with mountClassroom().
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
import './library.css';
import './embed.css';

import { t, tn, getLang } from './i18n.js';
import { $, $$, el, esc, ICONS, openDialog, confirmBox, toast, menu, pickFile, pickFiles, canPickFolder, download } from './ui.js';
import { listBooks, saveBook, deleteBook, saveLoan, audioSummary, listTracks, tracksHere, getListen, addTracks, deleteAudio, isAudioFile, saveCover, fixBook, backupBlob, readBackup, restore, persist, listLoans, listLogs } from './store.js';
import { loadClasses } from './classes.js';
import * as STORE from './store.js';
import { checkOut, giveBack, renderOut, dueText, isLate } from './loans.js';
import { renderReaders } from './readers.js';
import { sendLibrary, receiveLibrary } from './send.js';
import { shareCard } from './cards.js';
import { bookTalk } from './booktalk.js';
import { noteRecent, forgetRecent, sendTo, toParcel } from '../site/catalog.js';
import { listen, refresh as refreshPlayer, nowPlaying, chapterName, clock, hours, megabytes } from './player.js';
import { findIsbn, search, fetchCover, shrinkImage } from './lookup.js';
import { cleanIsbn, validIsbn, isbn13, looksLikeIsbn, genresFrom, GENRES } from './books.js';
import { canScan, scanIsbn } from './scan.js';
import { importFromAudiobookshelf } from './abs.js';
import { addAudioFiles } from './quickadd.js';
import { pickerReady, pickFiles as pickFromDrive } from './gdrive.js';
import { keepOn, setKeep, syncOn } from './filenotes.js';
import { state, hooks, titleKey, lastName, letterOf, cmp, byLine, norm, genreWord, paletteFor, coverHTML, paintCovers, openLoans, loansOf, available, studentName, leftClass } from './common.js';

let main = null;          // the Class shelf section's box, given by mountClassroom()
try { Object.assign(state.view, JSON.parse(localStorage.getItem('cm-lib-view') || '{}'), { q: '' }); } catch { /* defaults */ }
const saveView = () => { try { const { q, ...v } = state.view; localStorage.setItem('cm-lib-view', JSON.stringify(v)); } catch { /* private mode */ } };

// ── the library ──
async function load() {
  if (!main) return;
  [state.books, state.loans, state.logs, state.classes, state.audio] = await Promise.all([listBooks(), listLoans(), listLogs(), loadClasses(), audioSummary()]);
  render();
}
hooks.reload = load;
hooks.saveView = saveView;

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
  const extra = [state.audio?.has(b.id) ? `<span class="lb-has-audio" title="${esc(t('Audiobook'))}">${ICONS.headphones}</span>` : '', b.copies !== 1 ? `<span class="lb-copies" title="${esc(tn(b.copies, '{} copy', '{} copies'))}">×${b.copies}</span>` : '', b.favorite ? `<span class="lb-fav" title="${esc(t('Favourite'))}">${ICONS.star}</span>` : ''].join('');
  const gone = b.copies > 0 && available(b) === 0;
  return `<button type="button" class="lb-book${gone ? ' all-out' : ''}" data-id="${esc(b.id)}" aria-label="${esc(t('{} by {}', b.title, byLine(b)) + (gone ? ' · ' + t('All checked out') : ''))}">
    ${coverHTML(b)}${extra}${gone ? `<span class="lb-ribbon" aria-hidden="true">${esc(t('All out'))}</span>` : ''}
    <span class="lb-book-title">${esc(b.title)}</span><span class="lb-book-by">${esc(b.authors[0] || '')}</span></button>`;
}

function render() {
  const all = state.books;
  const copies = all.reduce((n, b) => n + b.copies, 0);
  const list = visible();
  const v = state.view;
  const out = openLoans(), late = out.filter(isLate).length;
  const tab = all.length ? v.tab : 'shelves';
  main.innerHTML = `
    <div class="lb-head">
      <div><h1>${esc(t('Books'))}</h1>
        <p class="lb-sub">${all.length ? esc([tn(all.length, '{} book', '{} books'), tn(copies, '{} copy', '{} copies'), out.length ? t('{} checked out', out.length) : ''].filter(Boolean).join(' · ')) : esc(t('Every book you lend, on one shelf. It stays on this device.'))}</p></div>
      <div class="lb-head-actions">
        <button type="button" class="lb-btn lb-btn-primary lb-add">${ICONS.plus}<span>${esc(t('Add a book'))}</span></button>
        <button type="button" class="lb-btn lb-btn-ghost lb-more" aria-label="${esc(t('More'))}" title="${esc(t('More'))}">${ICONS.more}</button>
      </div>
    </div>
    ${all.length ? `<div class="lb-tabs" role="tablist" aria-label="${esc(t('Library'))}">
      ${[['shelves', t('Shelves')], ['out', t('Checked out')], ['readers', t('Readers')]].map(([k, w]) => `<button type="button" role="tab" class="lb-tab" data-tab="${k}" aria-selected="${tab === k}" tabindex="${tab === k ? 0 : -1}">${esc(w)}${k === 'out' && out.length ? ` <small class="lb-tab-n${late ? ' late' : ''}" title="${esc(late ? tn(late, '{} late', '{} late') : '')}">${out.length}</small>` : ''}</button>`).join('')}
    </div>` : ''}
    ${all.length && tab === 'shelves' ? `<div class="lb-tools">
      <label class="lb-search">${ICONS.search}<input type="search" class="lb-q" placeholder="${esc(t('Search titles, authors, levels…'))}" aria-label="${esc(t('Search the library'))}" value="${esc(v.q)}"></label>
      <label class="lb-pick"><span>${esc(t('Shelves'))}</span><select class="lb-shelves">
        ${[['author', 'By author'], ['level', 'By level'], ['genre', 'By genre'], ['one', 'One shelf']].map(([k, w]) => `<option value="${k}"${v.shelves === k ? ' selected' : ''}>${esc(t(w))}</option>`).join('')}</select></label>
      <label class="lb-pick"><span>${esc(t('Sort'))}</span><select class="lb-sort">
        ${[['title', 'Title'], ['author', 'Author'], ['newest', 'Newest first']].map(([k, w]) => `<option value="${k}"${v.sort === k ? ' selected' : ''}>${esc(t(w))}</option>`).join('')}</select></label>
      <button type="button" class="lb-chip lb-fav-only${v.fav ? ' on' : ''}" aria-pressed="${v.fav}">${ICONS.star}<span>${esc(t('Favourites'))}</span></button>
    </div>` : ''}
    <div class="lb-shelf-area"></div>`;

  const area = $('.lb-shelf-area', main);
  wireHead(all);
  $$('.lb-tab', main).forEach(b => b.addEventListener('click', () => { state.view.tab = b.dataset.tab; saveView(); render(); $(`.lb-tab[data-tab="${b.dataset.tab}"]`, main).focus(); }));
  $('.lb-tabs', main)?.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const tabs = $$('.lb-tab', main), i = tabs.indexOf(document.activeElement);
    tabs.at((i + (e.key === 'ArrowRight' ? 1 : -1)) % tabs.length).click();
  });
  if (tab === 'out') { area.classList.add('lb-out'); renderOut(area); return; }
  if (tab === 'readers') { area.classList.add('lb-readers-area'); renderReaders(area); return; }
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
  $$('.lb-add', area).forEach(b => b.addEventListener('click', () => addBook()));
  $('.lb-restore', main)?.addEventListener('click', restoreBackup);
  const q = $('.lb-q', main);
  q?.addEventListener('input', () => { state.view.q = q.value; const at = q.selectionStart; render(); const n = $('.lb-q', main); n.focus(); n.setSelectionRange(at, at); });
  $('.lb-shelves', main)?.addEventListener('change', e => { state.view.shelves = e.target.value; saveView(); render(); });
  $('.lb-sort', main)?.addEventListener('change', e => { state.view.sort = e.target.value; saveView(); render(); });
  $('.lb-fav-only', main)?.addEventListener('click', () => { state.view.fav = !state.view.fav; saveView(); render(); $('.lb-fav-only', main).focus(); });
  area.addEventListener('click', e => { const b = e.target.closest('.lb-book'); if (b) openBook(b.dataset.id); });
}

// the title's buttons, on every tab
function wireHead(all) {
  $$('.lb-add', main).forEach(b => b.addEventListener('click', () => addBook()));
  $('.lb-more', main).addEventListener('click', async e => {
    const r = await menu(e.currentTarget, [
      { label: t('Add a list of ISBNs'), value: 'bulk' },
      { sep: true },
      { label: t('Send the library to another device'), value: 'send', hidden: !all.length },
      { label: t('Receive a library'), value: 'receive' },
      { sep: true },
      { label: t('Back up the library'), value: 'backup', hidden: !all.length },
      { label: t('Restore from a backup'), value: 'restore' },
    ]);
    if (r === 'bulk') addMany();
    if (r === 'send') sendLibrary();
    if (r === 'receive') receiveLibrary();
    if (r === 'backup') backup();
    if (r === 'restore') restoreBackup();
  });
}

// "/" jumps to the search box
addEventListener('keydown', e => {
  if (e.key === '/' && !e.target.closest('input, textarea, select, [contenteditable]') && !$('.lb-overlay')) { const q = $('.lb-q'); if (q) { e.preventDefault(); q.focus(); } }
});

// ── one book ──
async function openBook(id) {
  const b = state.books.find(x => x.id === id);
  if (!b) return;
  noteRecent({ app: 'library', kind: 'book', id: b.id, title: b.title });   // Recent, in the app bar
  const tracks = await tracksHere(b.id);
  const left = tracks.length ? await getListen(b.id) : null;
  // audio added on another device: got from Google Drive when it's there
  const away = tracks.filter(x => !x.here), canGet = away.length && away.every(x => x.drive);
  const keepable = syncOn() && tracks.length && !tracks.some(x => x.remote);
  const audioSize = tracks.reduce((n, x) => n + x.size, 0), audioTime = tracks.reduce((n, x) => n + (x.duration || 0), 0);
  const resumeAt = left && (left.track || left.time > 5) && tracks[left.track] ? t('Resume at {}, {}', chapterName(tracks[left.track], left.track, tracks), clock(left.time)) : '';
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
      <div class="lb-loans">
        <button type="button" class="lb-btn lb-btn-primary lb-lend"${available(b) < 1 ? ' disabled' : ''}>${ICONS.book}<span>${esc(t('Check out'))}</span></button>
        <span class="lb-avail">${esc(b.copies ? t('{} of {} on the shelf', available(b), b.copies) : t('No copies in the classroom'))}</span>
        ${loansOf(b.id).length ? `<ul class="lb-mini-list">${loansOf(b.id).sort((x, y) => x.due.localeCompare(y.due)).map(l => `<li data-id="${esc(l.id)}"><b>${esc(studentName(l))}</b>${leftClass(l) ? ` <em>(${esc(t('left the class'))})</em>` : ''}<span class="${isLate(l) ? 'late' : ''}">${esc(dueText(l))}</span><button type="button" class="lb-btn lb-btn-ghost lb-b-return">${esc(t('Return'))}</button></li>`).join('')}</ul>` : ''}
      </div>
      <div class="lb-audio-box">
        <span class="lb-mini-label">${ICONS.headphones}${esc(t('Audiobook'))}</span>
        ${tracks.length ? `<p class="lb-audio-sum">${esc([tn(tracks.length, '{} chapter', '{} chapters'), audioTime ? hours(audioTime) : '', tracks.some(x => x.remote) ? t('streams from Audiobookshelf') : megabytes(audioSize)].filter(Boolean).join(' · '))}</p>
          ${away.length ? `<p class="lb-audio-away">${esc(canGet ? t('The audio is in Google Drive, not on this device yet.') : t('The audio is on another device. Turn on Keep in Google Drive there to listen here.'))}</p>
          ${canGet ? `<div class="lb-audio-btns"><button type="button" class="lb-btn lb-btn-primary lb-audio-get">${ICONS.upload}<span>${esc(t('Get it from Google Drive'))}</span></button></div>` : ''}`
          : `<div class="lb-audio-btns"><button type="button" class="lb-btn lb-btn-primary lb-listen">${ICONS.headphones}<span>${esc(resumeAt ? t('Listen') : t('Listen from the start'))}</span></button>
          ${resumeAt ? `<span class="lb-audio-resume">${esc(resumeAt)}</span>` : ''}</div>`}
          ${keepable ? `<label class="lb-audio-keep"><input type="checkbox" role="switch"${keepOn(b.id) ? ' checked' : ''}> <span><b>${esc(t('Keep in Google Drive'))}</b> ${esc(t('A copy of the audio goes in your Drive, so your other devices can get it.'))}</span></label>` : ''}
          <p class="lb-audio-more">${tracks.some(x => x.remote) ? '' : `<button type="button" class="lb-link-btn lb-audio-add">${esc(t('Add more files'))}</button> · `}<button type="button" class="lb-link-btn lb-audio-del">${esc(tracks.some(x => x.remote) ? t('Remove the audio link') : t('Delete the audio'))}</button></p>`
        : `<p>${esc(t('Add the book’s audio files to play it here, even offline. They stay on this device.'))}</p>
          <div class="lb-audio-btns"><button type="button" class="lb-btn lb-btn-ghost lb-audio-add">${ICONS.upload}<span>${esc(t('Add audio files'))}</span></button>
          ${canPickFolder() ? `<button type="button" class="lb-btn lb-btn-ghost lb-audio-folder">${esc(t('Add a folder'))}</button>` : ''}
          ${pickerReady() ? `<button type="button" class="lb-btn lb-btn-ghost lb-audio-drive">${esc(t('From Google Drive'))}</button>` : ''}</div>`}
      </div>
      <div class="lb-sheet-extra">
        <button type="button" class="lb-btn lb-btn-ghost lb-card-btn">${esc(t('Book of the week card'))}</button>
        <button type="button" class="lb-btn lb-btn-ghost lb-talk-btn">${esc(t('Book talk slides'))}</button>
        <button type="button" class="lb-btn lb-btn-ghost lb-slides-btn">${esc(t('Send to Slides'))}</button>
        <button type="button" class="lb-btn lb-btn-ghost lb-notes-btn">${esc(t('Send to Notes'))}</button>
      </div>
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
  const shelfNow = () => { $('.lb-count', body).textContent = b.copies; $('.lb-avail', body).textContent = b.copies ? t('{} of {} on the shelf', available(b), b.copies) : t('No copies in the classroom'); $('.lb-lend', body).disabled = available(b) < 1; };
  $('.lb-less', body).addEventListener('click', async () => { if (b.copies > 0) { await change({ copies: b.copies - 1 }); shelfNow(); } });
  $('.lb-more-copies', body).addEventListener('click', async () => { if (b.copies < 999) { await change({ copies: b.copies + 1 }); shelfNow(); } });
  $('.lb-star', body).addEventListener('click', async e => {
    const s = e.currentTarget;
    await change({ favorite: !b.favorite });
    s.classList.toggle('on', b.favorite); s.setAttribute('aria-pressed', b.favorite);
    $('span', s).textContent = b.favorite ? t('A favourite') : t('Mark as a favourite');
  });
  let api = null;
  $('.lb-lend', body).addEventListener('click', () => { api.close('lend'); });
  $$('.lb-b-return', body).forEach(x => x.addEventListener('click', () => { api.close('return:' + x.closest('li').dataset.id); }));
  $('.lb-listen', body)?.addEventListener('click', () => api.close('listen'));
  $('.lb-card-btn', body).addEventListener('click', () => api.close('card'));
  $('.lb-talk-btn', body).addEventListener('click', () => api.close('talk'));
  // Send to Slides (src/site/catalog.js): one book slide; Slides opens in a new tab and asks which deck
  $('.lb-slides-btn', body).addEventListener('click', () => {
    sendTo('slides', () => toParcel({ kind: 'book', id: b.id }, 'book')).then(() => api.close(null)).catch(() => toast(t('The slides couldn’t be made. Please try again.')));
  });
  // Send to Notes: a new Notes page with the book's title, author, cover and facts
  $('.lb-notes-btn', body).addEventListener('click', () => {
    sendTo('notes', () => toParcel({ kind: 'book', id: b.id }, 'book')).then(() => api.close(null)).catch(() => toast(t('Couldn’t send it. Try again.')));
  });
  $('.lb-audio-add', body)?.addEventListener('click', () => api.close('audio-files'));
  $('.lb-audio-folder', body)?.addEventListener('click', () => api.close('audio-folder'));
  $('.lb-audio-drive', body)?.addEventListener('click', () => api.close('audio-drive'));
  $('.lb-audio-del', body)?.addEventListener('click', () => api.close('audio-delete'));
  $('.lb-audio-get', body)?.addEventListener('click', () => api.close('audio-get'));
  $('.lb-audio-keep input', body)?.addEventListener('change', e => {
    setKeep('audio', b.id, e.currentTarget.checked);
    if (e.currentTarget.checked) toast(t('The audio goes up to Google Drive at the next sync.'));
  });
  const r = await openDialog({
    title: b.title, body, className: 'lb-book-dialog', onOpen: (ov, a) => { api = a; },
    actions: [
      { label: t('Delete'), value: 'delete', className: 'lb-btn-del' },
      { label: t('Edit'), value: 'edit' },
      { label: t('Done'), kind: 'primary', value: null },
    ],
  });
  if (r === 'edit') editBook(b);
  if (r === 'lend') checkOut(b);
  if (r === 'listen') listen(b);
  if (r === 'card') shareCard(b);
  if (r === 'talk') {
    let id;
    try { id = await bookTalk(b); } catch { toast(t('The slides couldn’t be made. Please try again.')); return; }
    if (await confirmBox(t('Book talk slides are ready'), t('“{}” is in ClassMap Slides now: a title slide, the cover, questions with a timer, and a class vote.', t('Book talk: {}', b.title)), { ok: t('Open in Slides') })) location.href = '/slides/#/deck/' + id;
  }
  if (r === 'audio-get') {
    try {
      const { getFromDrive } = await import('../collection/lib/files/cloud.ts');
      const got = await getFromDrive(away.map(x => ({ kind: 'audio', id: x.id })), (n, all) => toast(t('Getting the audio: {} of {}…', n, all), 60000));
      if (got) toast(t('Got the audio from Google Drive'));
    } catch (e) { if (!/popup_closed|access_denied/.test(e.message)) toast(t('Couldn’t get it from Google Drive. Check the connection and try again.'), 5000); }
    await refreshPlayer(b.id);
    await load();
    openBook(b.id);
  }
  if (r === 'audio-files' || r === 'audio-folder' || r === 'audio-drive') { if (await importAudio(b, r === 'audio-folder' ? 'folder' : r === 'audio-drive' ? 'drive' : 'files')) openBook(b.id); }
  if (r === 'audio-delete' && await confirmBox(t('Delete the audio?'), t('The audio of “{}” comes off this device and frees {}. The book stays on the shelf.', b.title, megabytes(audioSize)), { ok: t('Delete the audio'), danger: true })) {
    const freed = await deleteAudio(b.id);
    await refreshPlayer(b.id);
    toast(t('Freed {}', megabytes(freed)));
    await load();
  }
  if (typeof r === 'string' && r.startsWith('return:')) giveBack(state.loans.find(l => l.id === r.slice(7)));
  if (r === 'delete' && await confirmBox(t('Delete this book?'), t('“{}” comes off the shelf on this device. This can’t be undone, unless you have a backup.', b.title) + (loansOf(b.id).length ? ' ' + t('Its checkouts are marked returned; reading logs keep its title.') : ''), { ok: t('Delete'), danger: true })) {
    for (const l of loansOf(b.id)) await saveLoan({ ...l, back: Date.now() });
    await deleteBook(b.id);
    toast(t('Deleted “{}”', b.title));
    load();
  }
}

// ── audiobooks ──
// how long a file plays (read from the file itself, on this device)
const AUDIO_MIMES = ['audio/mpeg', 'audio/mp4', 'audio/x-m4b', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/flac', 'application/octet-stream'];
// Audio files for a book: from this computer (files or a folder) or Google Drive
async function pickAudio(from) {
  if (from === 'drive') {
    try { return (await pickFromDrive({ title: t('Pick audio files from Google Drive'), mimeTypes: AUDIO_MIMES, onEach: (n, all) => toast(t('Downloading {} of {}…', n, all), 60000) })).filter(isAudioFile); }
    catch (e) { if (!/popup_closed|access_denied/.test(e.message)) toast(t('Couldn’t open Google Drive. Try again, or pick the files from this computer.'), 5000); return []; }
  }
  return (await pickFiles({ accept: 'audio/*,.m4b', folder: from === 'folder' })).filter(isAudioFile);
}
async function saveAudio(book, files) {
  if (!files.length) return false;
  try {
    await addAudioFiles(book.id, files, n => toast(t('Adding the audio: {} of {}…', n, files.length), 60000));
  } catch (e) {
    const size = files.reduce((n, f) => n + f.size, 0);
    toast(e.message === 'no-room' ? t('There isn’t room on this device for {} of audio.', megabytes(size)) : t('The audio couldn’t be saved. The device may be out of space.'), 5000);
    return false;
  }
  toast(tn(files.length, 'Added {} audio file', 'Added {} audio files'));
  await refreshPlayer(book.id);
  await load();
  return true;
}
async function importAudio(book, from) { return saveAudio(book, await pickAudio(from)); }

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
    <p class="lb-find-alt"><button type="button" class="lb-link-btn lb-by-hand">${esc(t('Type it in yourself'))}</button> · <button type="button" class="lb-link-btn lb-bulk">${esc(t('Add a list of ISBNs'))}</button> · <button type="button" class="lb-link-btn lb-abs">${esc(t('Audiobooks from Audiobookshelf'))}</button></p>`);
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
  $('.lb-abs', body).addEventListener('click', () => { api.close(null); importFromAudiobookshelf(load); });
  $('.lb-scan-btn', body)?.addEventListener('click', async () => {
    const code = await scanIsbn();
    if (code === 'no-camera') { say(t('The camera isn’t available. Type the ISBN instead.')); input.focus(); return; }
    if (code) { input.value = code; byIsbn(code); }
  });
  openDialog({ title: t('Add a book'), body, className: 'lb-add-dialog', actions: [], onOpen: (ov, a) => { api = a; if (start) go(); } });
}

const fromLookup = r => fixBook({ title: r.title, subtitle: r.subtitle, authors: r.authors, isbn: r.isbn, publisher: r.publisher, year: r.year, pages: r.pages, genres: genresFrom(r.subjects || []), copies: 1 });

// The form for a new or changed book. opts: { isNew, coverId } (a cover to download from Open Library)
// Small Pixel art made big enough for a cover, each pixel a sharp square
async function pixelsUp(blob, size = 600) {
  const bmp = await createImageBitmap(blob);
  const k = Math.max(1, Math.floor(size / Math.max(bmp.width, bmp.height)));
  const c = document.createElement('canvas');
  c.width = bmp.width * k; c.height = bmp.height * k;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('too-big'))), 'image/png'));
}
async function editBook(book, { isNew = false, coverId = null } = {}) {
  const b = fixBook(book);
  let photo = null, dropCover = false, photoP = null;
  const levels = [...new Set(state.books.map(x => x.level).filter(Boolean))].sort(cmp);
  const genres = [...new Set([...GENRES.map(([g]) => genreWord(g)), ...state.books.flatMap(x => x.genres.map(genreWord))])].sort(cmp);
  const body = el('form', { class: 'lb-edit', novalidate: true }, `
    <div class="lb-edit-cover">
      <div class="lb-edit-pic">${coverHTML(b, true)}</div>
      <button type="button" class="lb-btn lb-btn-ghost lb-photo">${ICONS.camera}<span>${esc(t('Photo of the cover'))}</span></button>
      <button type="button" class="lb-btn lb-btn-ghost lb-grab">${esc(t('From ClassMap…'))}</button>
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
      ${isNew ? `<div class="lb-attach" role="group" aria-label="${esc(t('Audiobook (optional)'))}"><span class="lb-mini-label">${ICONS.headphones}${esc(t('Audiobook (optional)'))}</span>
        <p class="lb-hint">${esc(t('Its audio files, if you have them. They stay on this device.'))}</p>
        <div class="lb-audio-btns"><button type="button" class="lb-btn lb-btn-ghost lb-att" data-from="files">${ICONS.upload}<span>${esc(t('This computer'))}</span></button>
        ${canPickFolder() ? `<button type="button" class="lb-btn lb-btn-ghost lb-att" data-from="folder">${esc(t('A folder'))}</button>` : ''}
        ${pickerReady() ? `<button type="button" class="lb-btn lb-btn-ghost lb-att" data-from="drive">${esc(t('Google Drive'))}</button>` : ''}</div>
        <p class="lb-att-sum" aria-live="polite"></p></div>` : ''}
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
  // From ClassMap (src/site/grab.js): Pixel art (made bigger, pixels kept sharp) or a seating chart as the cover
  $('.lb-grab', body).addEventListener('click', async () => {
    const { grabFrom } = await import('../site/grab.js');
    const r = await grabFrom({ apps: ['pixel', 'seating'], kinds: ['art', 'chart'] });
    if (!r) return;
    // Save waits for it, in case it's tapped while the picture is still being made
    photoP = (async () => {
      try { photo = await shrinkImage(r.parcel.pixel ? await pixelsUp(r.parcel.blob) : r.parcel.blob); dropCover = false; showPic(URL.createObjectURL(photo)); $('.lb-photo-off', body).hidden = false; }
      catch { toast(t('That picture couldn’t be opened.')); }
    })();
    await photoP;
    photoP = null;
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
  // audio picked for a new book waits here until it's added
  let audio = [];
  $$('.lb-att', body).forEach(x => x.addEventListener('click', async () => {
    audio = [...audio, ...await pickAudio(x.dataset.from)];
    $('.lb-att-sum', body).textContent = audio.length ? tn(audio.length, '{} audio file ready', '{} audio files ready') + ' · ' + megabytes(audio.reduce((n, a) => n + a.size, 0)) : '';
  }));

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
      if (photoP) await photoP;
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
      if (audio.length) await saveAudio(saved, audio);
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
  const audio = state.audio?.size;
  const d = new Date();
  download(blob, `${t('Books')} ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.cmlibrary`);
  toast(audio ? t('Backup downloaded. Audio files aren’t in it (they’re too big): keep your copies of them.') : t('Backup downloaded. Keep it somewhere safe.'), audio ? 5000 : 2800);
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
// Show the class shelf in `box`. ClassMap Library calls this each time the Class shelf opens,
// and receiveCode() for a Send & receive link (classmap.dev/library/#receive=…).
let shelfReady = null;
const shelfLoaded = new Promise(res => { shelfReady = res; });
export async function mountClassroom(box) {
  main = box;
  main.classList.add('lb-main');
  document.documentElement.lang = getLang();
  await load();
  shelfReady();
}
// a book from Recent in the app bar (classmap.dev/library/#book=…)
export async function showBook(id) {
  await shelfLoaded;
  if (state.books.some(b => b.id === id)) openBook(id);
  else { forgetRecent('library', id); toast(t('That book isn’t on this device anymore.')); }
}
export const receiveCode = code => receiveLibrary(code);
export function unmountClassroom(box) { if (main === box) main = null; }
// Google Drive sync brought changes from another device
addEventListener('cm-library-synced', () => { if (main) load(); });
persist();

// for the tests
window.__lib = { state, load, addBook, store: STORE };

// ═══════════════════════════════════════════════
//  ClassMap Library: the audiobook player.
//  • A bar at the bottom of the page while a book plays (on every tab); Read aloud opens a big
//    view for the projector.
//  • Smart rewind (Vetro's): after a pause of 30 s or more it goes back a little — 5 s after a
//    short pause, up to 30 s after a long one — never past the start of the chapter.
//  • Remembers where each book was left (chapter, time, speed), and bookmarks.
//  • Can stop at the end of the chapter (for reading aloud to a class).
//  • The lock screen and keyboard media keys work (Media Session).
//  The audio is read from this device's storage; nothing is streamed or sent.
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { $, $$, el, esc, ICONS, openDialog, toast } from './ui.js';
import { absStreamUrl } from './abs.js';
import { listTracks, getAudio, getListen, saveListen, listMarks, saveMark, deleteMark, coverURL } from './store.js';
import { coverHTML, paintCovers } from './common.js';

// ── Smart rewind ──
const MIN = 60000, HOUR = 60 * MIN;
export const SMART_REWIND_MIN_PAUSE = 30000;
const STEPS = [[2 * MIN, 5], [10 * MIN, 10], [HOUR, 15], [6 * HOUR, 20], [Infinity, 30]];
// seconds to go back after a pause of pausedMs
export function smartRewind(pausedMs) {
  if (!Number.isFinite(pausedMs) || pausedMs < SMART_REWIND_MIN_PAUSE) return 0;
  return STEPS.find(([limit]) => pausedMs < limit)[1];
}

// 75 → "1:15", 3725 → "1:02:05"
export function clock(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
}
// 16320 s → "4 h 32 min"
export function hours(sec) {
  const m = Math.round((sec || 0) / 60);
  return m >= 60 ? t('{} h {} min', Math.floor(m / 60), m % 60) : t('{} min', m);
}
export const megabytes = bytes => (bytes >= 1e9 ? t('{} GB', (bytes / 1e9).toFixed(1)) : t('{} MB', Math.max(1, Math.round(bytes / 1e6))));
const fileBase = tr => String(tr?.name || '').split('/').pop().replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_]+/g, ' ').trim();
// "The Wild Robot - Chapter 3" → "Chapter 3": words every file of the book starts with are left out
function sharedStart(tracks) {
  if (!tracks || tracks.length < 2) return '';
  const names = tracks.map(fileBase);
  let pre = names[0];
  for (const n of names) while (!n.startsWith(pre)) pre = pre.slice(0, -1);
  const cut = pre.match(/^.*[-–—:.]\s*/);   // up to the last separator ("The Wild Robot - "), never inside words
  return cut && names.every(n => n.length > cut[0].length) ? cut[0] : '';
}
export const chapterName = (tr, i, tracks = P.tracks) => {
  const pre = tracks?.includes?.(tr) ? sharedStart(tracks) : '';
  const base = fileBase(tr).slice(pre.length).replace(/^[\s\-–—:.,]+/, '').trim();
  return base || fileBase(tr) || t('Chapter {}', i + 1);
};

const RATES = [0.75, 1, 1.25, 1.5, 2];
const audio = new Audio();
audio.preload = 'auto';
const P = { book: null, tracks: [], index: 0, marks: [], url: '', rate: 1, pausedAt: 0, stopAtEnd: false, big: null, saveT: 0, onChange: () => {} };
if (typeof window !== 'undefined') window.__libPlayer = { P, audio, smartRewind, chapterName: (...a) => chapterName(...a) };   // for the tests

const save = () => P.book && saveListen({ bookId: P.book.id, track: P.index, time: audio.currentTime || 0, rate: P.rate, pausedAt: audio.paused ? (P.pausedAt || Date.now()) : 0 });

async function loadTrack(i, time = 0) {
  const tr = P.tracks[i];
  if (!tr) return false;
  P.index = i;
  if (P.url) { URL.revokeObjectURL(P.url); P.url = ''; }
  if (tr.remote) {
    // streams from the teacher's Audiobookshelf server
    const src = absStreamUrl(tr.remote);
    if (!src) { toast(t('Connect to Audiobookshelf again to play this book (Add a book → Audiobookshelf).'), 6000); return false; }
    audio.src = src;
  } else {
    const blob = await getAudio(tr.id);
    if (!blob) { toast(t('This chapter’s audio is missing on this device.')); return false; }
    P.url = URL.createObjectURL(blob);
    audio.src = P.url;
  }
  audio.playbackRate = P.rate;
  await new Promise(res => { const ok = () => { audio.removeEventListener('loadedmetadata', ok); res(); }; audio.addEventListener('loadedmetadata', ok); setTimeout(ok, 3000); });
  audio.currentTime = Math.min(time, Math.max(0, (audio.duration || tr.duration || 0) - 0.5));
  media();
  draw();
  return true;
}

// Start (or go back to) a book. at: { track, time } to start somewhere else than where it was left
export async function listen(book, at = null) {
  const tracks = await listTracks(book.id);
  if (!tracks.length) return;
  const same = P.book?.id === book.id;
  if (!same) {
    if (P.book) { audio.pause(); save(); }
    P.book = book; P.tracks = tracks; P.marks = await listMarks(book.id);
    const last = await getListen(book.id);
    P.rate = last?.rate || 1;
    P.pausedAt = last?.pausedAt || 0;
    P.stopAtEnd = false;
    const tr = at ? at.track : Math.min(last?.track || 0, tracks.length - 1);
    if (!(await loadTrack(tr, at ? at.time : last?.time || 0))) return;
  } else if (at) {
    await jump(at.track, at.time);
  }
  bar();
  await play();
}
export async function play() {
  if (!P.book) return;
  // smart rewind after a pause
  const back = P.pausedAt ? smartRewind(Date.now() - P.pausedAt) : 0;
  if (back && audio.currentTime > 0) {
    const was = audio.currentTime;
    audio.currentTime = Math.max(0, was - back);
    if (was - audio.currentTime >= 1) toast(t('Went back {} seconds', Math.round(was - audio.currentTime)));
  }
  P.pausedAt = 0;
  try { await audio.play(); } catch { /* the browser wants a tap first */ }
  draw();
}
export function pause() {
  if (!P.book || audio.paused) return;
  audio.pause();
  P.pausedAt = Date.now();
  save();
  draw();
}
export const toggle = () => (audio.paused ? play() : pause());
export function skip(sec) {
  if (!P.book) return;
  audio.currentTime = Math.max(0, Math.min((audio.duration || 0) - 0.1, audio.currentTime + sec));
  save(); draw();
}
export async function jump(track, time = 0) {
  const playing = !audio.paused;
  if (track !== P.index) { if (!(await loadTrack(track, time))) return; } else { audio.currentTime = time; draw(); }
  if (playing) try { await audio.play(); } catch { /* needs a tap */ }
  save(); draw();
}
export const nextChapter = () => P.index < P.tracks.length - 1 && jump(P.index + 1, 0);
export const prevChapter = () => (audio.currentTime > 5 || P.index === 0 ? jump(P.index, 0) : jump(P.index - 1, 0));
export function setRate(r) { P.rate = r; audio.playbackRate = r; save(); draw(); }
export function close() {
  if (!P.book) return;
  audio.pause(); save();
  P.book = null; P.tracks = [];
  if (P.url) { URL.revokeObjectURL(P.url); P.url = ''; }
  audio.removeAttribute('src'); audio.load();
  closeBig();
  $('.lb-player')?.remove();
  document.body.classList.remove('lb-has-player');
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
  P.onChange();
}
export const nowPlaying = () => P.book;
export const onChange = f => { P.onChange = f; };
// the book's audio changed (files added or deleted): read its chapters again
export async function refresh(bookId) {
  if (P.book?.id !== bookId) return;
  const tracks = await listTracks(bookId);
  if (!tracks.length) { close(); return; }
  const cur = P.tracks[P.index]?.id;
  P.tracks = tracks;
  P.index = Math.max(0, tracks.findIndex(x => x.id === cur));
  draw();
}

audio.addEventListener('timeupdate', () => {
  drawTime();
  const now = Date.now();
  if (now - P.saveT > 5000) { P.saveT = now; save(); }
});
audio.addEventListener('ended', async () => {
  if (P.index < P.tracks.length - 1) {
    await loadTrack(P.index + 1, 0);
    if (P.stopAtEnd) { P.stopAtEnd = false; P.pausedAt = 0; save(); toast(t('Stopped at the end of the chapter')); draw(); return; }
    try { await audio.play(); } catch { /* needs a tap */ }
  } else {
    P.pausedAt = 0;
    P.stopAtEnd = false;
    await saveListen({ bookId: P.book.id, track: 0, time: 0, rate: P.rate, pausedAt: 0 });
    toast(t('The end of “{}”', P.book.title));
  }
  draw();
});
audio.addEventListener('play', () => draw());
audio.addEventListener('pause', () => draw());
addEventListener('pagehide', save);
addEventListener('visibilitychange', () => { if (document.hidden) save(); });

// ── Lock screen and media keys ──
async function media() {
  if (!('mediaSession' in navigator) || !P.book) return;
  const art = P.book.cover ? await coverURL(P.book.cover) : '';
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: P.book.title, artist: P.book.authors.join(', '), album: chapterName(P.tracks[P.index], P.index), artwork: art ? [{ src: art, sizes: '600x600', type: 'image/jpeg' }] : [] });
    const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch { /* not supported */ } };
    set('play', () => play());
    set('pause', () => pause());
    set('seekbackward', () => skip(-15));
    set('seekforward', () => skip(30));
    set('previoustrack', () => prevChapter());
    set('nexttrack', () => nextChapter());
    set('seekto', d => { audio.currentTime = d.seekTime; save(); });
  } catch { /* fine without it */ }
}

// ── The bar ──
const PLAY = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 5l12 7-12 7z" fill="currentColor"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>';
const BACK = s => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v4h4"/><text x="12" y="15.5" font-size="7.5" font-weight="900" text-anchor="middle" fill="currentColor" stroke="none" font-family="Nunito, sans-serif">${s}</text></svg>`;
const FWD = s => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v4h-4"/><text x="12" y="15.5" font-size="7.5" font-weight="900" text-anchor="middle" fill="currentColor" stroke="none" font-family="Nunito, sans-serif">${s}</text></svg>`;
const PREV = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z" fill="currentColor"/></svg>';
const NEXT = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l11-7z" fill="currentColor"/></svg>';
const BIG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const MARK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 4h10v16l-5-4-5 4z"/></svg>';

function bar() {
  let b = $('.lb-player');
  if (!b) {
    b = el('section', { class: 'lb-player', 'aria-label': t('Audiobook player') });
    document.body.append(b);
    document.body.classList.add('lb-has-player');
  }
  b.innerHTML = `
    <span class="lb-pl-cover"></span>
    <span class="lb-pl-text"><b class="lb-pl-title"></b><span class="lb-pl-chapter"></span></span>
    <div class="lb-pl-btns">
      <button type="button" class="lb-pl-btn lb-pl-back" aria-label="${esc(t('Back 15 seconds'))}" title="${esc(t('Back 15 seconds'))}">${BACK(15)}</button>
      <button type="button" class="lb-pl-btn lb-pl-play"></button>
      <button type="button" class="lb-pl-btn lb-pl-fwd" aria-label="${esc(t('Forward 30 seconds'))}" title="${esc(t('Forward 30 seconds'))}">${FWD(30)}</button>
    </div>
    <div class="lb-pl-seek"><span class="lb-pl-now">0:00</span><input type="range" class="lb-pl-range" min="0" max="1" step="1" value="0" aria-label="${esc(t('Position in the chapter'))}"><span class="lb-pl-left">0:00</span></div>
    <button type="button" class="lb-pl-rate" aria-label="${esc(t('Speed'))}" title="${esc(t('Speed'))}"></button>
    <button type="button" class="lb-pl-btn lb-pl-big" aria-label="${esc(t('Read aloud (big view)'))}" title="${esc(t('Read aloud (big view)'))}">${BIG}</button>
    <button type="button" class="lb-pl-btn lb-pl-x" aria-label="${esc(t('Close the player'))}" title="${esc(t('Close the player'))}">${ICONS.close}</button>`;
  wire(b);
  draw();
  P.onChange();
}
function wire(root) {
  $('.lb-pl-back', root)?.addEventListener('click', () => skip(-15));
  $('.lb-pl-fwd', root)?.addEventListener('click', () => skip(30));
  $('.lb-pl-play', root)?.addEventListener('click', () => toggle());
  $('.lb-pl-prev', root)?.addEventListener('click', () => prevChapter());
  $('.lb-pl-next', root)?.addEventListener('click', () => nextChapter());
  $('.lb-pl-rate', root)?.addEventListener('click', () => setRate(RATES[(RATES.indexOf(P.rate) + 1) % RATES.length] || 1));
  $('.lb-pl-big', root)?.addEventListener('click', () => openBig());
  $('.lb-pl-x', root)?.addEventListener('click', () => close());
  $('.lb-pl-mark', root)?.addEventListener('click', () => addMark());
  const range = $('.lb-pl-range', root);
  range?.addEventListener('input', () => { audio.currentTime = +range.value; drawTime(); });
  range?.addEventListener('change', () => save());
}

function draw() {
  if (!P.book) return;
  const tr = P.tracks[P.index];
  for (const root of [$('.lb-player'), P.big].filter(Boolean)) {
    $('.lb-pl-title', root).textContent = P.book.title;
    $('.lb-pl-chapter', root).textContent = P.tracks.length > 1 ? t('{} · {} of {}', chapterName(tr, P.index), P.index + 1, P.tracks.length) : chapterName(tr, P.index);
    const pb = $('.lb-pl-play', root);
    pb.innerHTML = audio.paused ? PLAY : PAUSE;
    pb.setAttribute('aria-label', audio.paused ? t('Play') : t('Pause'));
    pb.title = pb.getAttribute('aria-label');
    $('.lb-pl-rate', root).textContent = String(P.rate).replace(/^0\./, '.') + '×';
    const c = $('.lb-pl-cover', root);
    if (c.dataset.book !== P.book.id) { c.dataset.book = P.book.id; c.innerHTML = coverHTML(P.book, root === P.big); paintCovers(c); }
    const stop = $('.lb-pl-stop', root);
    if (stop) { stop.checked = P.stopAtEnd; }
    const prev = $('.lb-pl-prev', root), next = $('.lb-pl-next', root);
    if (prev) prev.disabled = false;
    if (next) next.disabled = P.index >= P.tracks.length - 1;
  }
  drawMarks();
  drawTime();
}
function drawTime() {
  const d = Number.isFinite(audio.duration) ? audio.duration : (P.tracks[P.index]?.duration || 0);
  for (const root of [$('.lb-player'), P.big].filter(Boolean)) {
    const r = $('.lb-pl-range', root);
    if (!r) continue;
    r.max = String(Math.max(1, Math.floor(d)));
    if (document.activeElement !== r || !r.matches(':active')) r.value = String(Math.floor(audio.currentTime || 0));
    r.style.setProperty('--pct', (d ? (audio.currentTime / d) * 100 : 0) + '%');
    $('.lb-pl-now', root).textContent = clock(audio.currentTime);
    $('.lb-pl-left', root).textContent = '-' + clock(d - (audio.currentTime || 0));
  }
}

// ── Bookmarks ──
async function addMark() {
  if (!P.book) return;
  const m = await saveMark({ bookId: P.book.id, track: P.index, time: Math.floor(audio.currentTime || 0) });
  P.marks = await listMarks(P.book.id);
  toast(t('Bookmark at {} · {}', chapterName(P.tracks[P.index], P.index), clock(m.time)));
  drawMarks();
}
function drawMarks() {
  const list = P.big && $('.lb-pl-marks', P.big);
  if (!list) return;
  list.innerHTML = P.marks.length ? P.marks.map(m => `<li data-id="${esc(m.id)}"><button type="button" class="lb-pl-markgo">${esc(chapterName(P.tracks[m.track], m.track))} · ${esc(clock(m.time))}</button><button type="button" class="lb-icon-btn lb-pl-markdel" aria-label="${esc(t('Delete this bookmark'))}">${ICONS.trash}</button></li>`).join('')
    : `<li class="lb-pl-none">${esc(t('No bookmarks yet.'))}</li>`;
  $$('.lb-pl-markgo', list).forEach(b => b.addEventListener('click', () => { const m = P.marks.find(x => x.id === b.closest('li').dataset.id); jump(m.track, m.time); }));
  $$('.lb-pl-markdel', list).forEach(b => b.addEventListener('click', async () => { await deleteMark(b.closest('li').dataset.id); P.marks = await listMarks(P.book.id); drawMarks(); }));
}

// ── Read aloud: the big view, for the projector ──
export function openBig() {
  if (!P.book || P.big) return;
  const v = el('div', { class: 'lb-big', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('Read aloud') });
  v.innerHTML = `
    <button type="button" class="lb-icon-btn lb-big-x" aria-label="${esc(t('Close the big view'))}" title="${esc(t('Close the big view'))}">${ICONS.close}</button>
    <div class="lb-big-main">
      <span class="lb-pl-cover"></span>
      <div class="lb-big-side">
        <h2 class="lb-pl-title"></h2>
        <p class="lb-big-by">${esc(P.book.authors.join(', '))}</p>
        <p class="lb-pl-chapter"></p>
        <div class="lb-pl-seek"><span class="lb-pl-now">0:00</span><input type="range" class="lb-pl-range" min="0" max="1" step="1" value="0" aria-label="${esc(t('Position in the chapter'))}"><span class="lb-pl-left">0:00</span></div>
        <div class="lb-big-btns">
          <button type="button" class="lb-pl-btn lb-pl-prev" aria-label="${esc(t('Previous chapter'))}" title="${esc(t('Previous chapter'))}">${PREV}</button>
          <button type="button" class="lb-pl-btn lb-pl-back" aria-label="${esc(t('Back 15 seconds'))}" title="${esc(t('Back 15 seconds'))}">${BACK(15)}</button>
          <button type="button" class="lb-pl-btn lb-pl-play"></button>
          <button type="button" class="lb-pl-btn lb-pl-fwd" aria-label="${esc(t('Forward 30 seconds'))}" title="${esc(t('Forward 30 seconds'))}">${FWD(30)}</button>
          <button type="button" class="lb-pl-btn lb-pl-next" aria-label="${esc(t('Next chapter'))}" title="${esc(t('Next chapter'))}">${NEXT}</button>
        </div>
        <div class="lb-big-row">
          <button type="button" class="lb-pl-rate" aria-label="${esc(t('Speed'))}" title="${esc(t('Speed'))}"></button>
          <label class="lb-check"><input type="checkbox" class="lb-pl-stop"><span>${esc(t('Stop at the end of this chapter'))}</span></label>
          <button type="button" class="lb-btn lb-btn-ghost lb-pl-mark">${MARK}<span>${esc(t('Mark this spot'))}</span></button>
        </div>
        <details class="lb-big-more"><summary>${esc(t('Chapters and bookmarks'))}</summary>
          <ol class="lb-pl-chapters">${P.tracks.map((tr, i) => `<li><button type="button" data-i="${i}">${esc(chapterName(tr, i))}<small>${esc(tr.duration ? clock(tr.duration) : '')}</small></button></li>`).join('')}</ol>
          <h3>${esc(t('Bookmarks'))}</h3><ul class="lb-pl-marks"></ul>
        </details>
      </div>
    </div>`;
  P.big = v;
  document.body.append(v);
  document.body.classList.add('lb-big-open');
  wire(v);
  $('.lb-pl-stop', v).addEventListener('change', e => { P.stopAtEnd = e.target.checked; });
  $$('.lb-pl-chapters button', v).forEach(b => b.addEventListener('click', () => jump(+b.dataset.i, 0)));
  $('.lb-big-x', v).addEventListener('click', closeBig);
  addEventListener('keydown', bigKeys);
  draw();
  $('.lb-pl-play', v).focus();
}
function bigKeys(e) {
  if (!P.big || document.querySelector('.lb-overlay')) return;   // a dialog over it has the keys
  if (e.target.closest?.('input[type=range], summary, .lb-pl-chapters, .lb-pl-marks') && e.key !== 'Escape') return;
  if (e.key === 'Escape') { e.preventDefault(); closeBig(); }
  else if (e.key === ' ' && !e.target.closest('button, input')) { e.preventDefault(); toggle(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); skip(-15); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); skip(30); }
}
export function closeBig() {
  if (!P.big) return;
  P.big.remove(); P.big = null;
  removeEventListener('keydown', bigKeys);
  document.body.classList.remove('lb-big-open');
  $('.lb-player .lb-pl-big')?.focus();
}

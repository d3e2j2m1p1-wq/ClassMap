// ═══════════════════════════════════════════════
//  The new ClassMap Notes: the join page for live boards (/new-notes/join/, until /notes is the
//  new Notes in N8). A guest scans the QR code (the code comes after #, so it never reaches a
//  server) or types the code, gives a name, and waits to be let in: both screens show the same
//  two check words. Then the board, live. No app and no account.
//  The board is kept only in this page's memory. When the board ends it's gone, unless the host
//  let guests keep a copy and they chose to (then it goes into Notes on this device).
// ═══════════════════════════════════════════════
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import '@fontsource/caveat/latin-700.css';
import { bootDone } from '../site/orbit.js';
import '../styles/theme-switch.css';
import '../styles/themes.css';
import './notes.css';

import { t, getLang } from './i18n.js';
import { $, esc, ICONS, toast } from './ui.js';
import { initThemeSwitch } from '../ui/themeSwitch.js';
import { cleanCode, formatCode } from '../share/transfer.js';
import { GuestSession } from './live/session.js';
import { guestMay, guestTools, stamp, keptItems } from './live/rules.js';
import * as board from './boardview.js';
import * as B from './board.js';

document.body.classList.toggle('light', document.documentElement.classList.contains('pre-light'));
document.documentElement.classList.remove('pre-light');
document.documentElement.lang = getLang();
document.body.dataset.screen = 'join';
$('.nt-brand').setAttribute('aria-label', t('ClassMap home'));
$('.nt-brand em').textContent = t('Notes');
$('#themeBtn').title = t('Light / dark — tap, or drag the lens');
$('#themeBtn').setAttribute('aria-label', t('Dark mode'));
$('.nt-offline').innerHTML = `${ICONS.offline}<span>${t('Offline')}</span>`;
initThemeSwitch();
const online = () => { $('.nt-offline').hidden = navigator.onLine; };
addEventListener('online', online); addEventListener('offline', online); online();

const NAME_KEY = 'cm-notes-live-name';
const root = $('#join');
let sess = null, screen = '';
document.title = t('Join a live board — ClassMap');

function form(why = '') {
  screen = 'form';
  let name = '';
  try { name = localStorage.getItem(NAME_KEY) || ''; } catch { /* blocked */ }
  const code = cleanCode(decodeURIComponent(location.hash.slice(1)));
  root.innerHTML = `<div class="nt-wrap nt-join-card">
    <h1 class="nt-h1">${esc(t('Join a live board'))}</h1>
    ${why ? `<div class="nt-banner nt-banner-warn" role="alert"><p>${esc(why)}</p></div>` : ''}
    <form class="nt-join-form" novalidate>
      <label class="nt-field"><span>${esc(t('The code'))}</span><input class="nt-input nt-join-code" name="code" inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="7" placeholder="ABC-123" value="${esc(code ? formatCode(code) : '')}" data-no-i18n></label>
      <label class="nt-field"><span>${esc(t('Your name'))}</span><input class="nt-input nt-join-name" name="name" maxlength="40" autocomplete="given-name" value="${esc(name)}" data-no-i18n></label>
      <button type="submit" class="nt-btn nt-btn-primary nt-join-go">${esc(t('Join'))}</button>
    </form>
    <p class="nt-hint">${esc(t('Nothing to install and no account. The board is on this device only while you’re on it.'))}</p>
    <button type="button" class="nt-btn nt-btn-ghost nt-btn-small nt-join-lang">${getLang() === 'es' ? 'English' : 'Español'}</button>
  </div>`;
  const codeIn = root.querySelector('.nt-join-code'), nameIn = root.querySelector('.nt-join-name');
  codeIn.addEventListener('input', () => { const c = cleanCode(codeIn.value); codeIn.value = c.length > 3 ? formatCode(c) : c; });
  (code ? nameIn : codeIn).focus();
  root.querySelector('.nt-join-lang').addEventListener('click', () => { try { localStorage.setItem('cm-lang', getLang() === 'es' ? 'en' : 'es'); } catch { /* blocked */ } location.reload(); });
  root.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    const c = cleanCode(codeIn.value), n = nameIn.value.trim().slice(0, 40);
    if (c.length !== 6) { toast(t('The code has 6 letters and numbers.')); codeIn.focus(); return; }
    if (!n) { toast(t('Type your name, so the host knows who you are.')); nameIn.focus(); return; }
    try { localStorage.setItem(NAME_KEY, n); } catch { /* blocked */ }
    history.replaceState(null, '', '#' + c);
    join(c, n);
  });
}

function message(title, text, buttons = '') {
  root.innerHTML = `<div class="nt-wrap nt-join-card" role="status"><h1 class="nt-h1">${esc(title)}</h1>${text ? `<p>${esc(text)}</p>` : ''}${buttons}</div>`;
}

const WHY = {
  nocode: 'That code isn’t active. Check it, or ask for it again.',
  full: 'That board is full.',
  expired: 'That live board has ended.',
  refused: 'The host didn’t let you in.',
  app: 'That code is for something else in ClassMap, not a live board.',
  net: 'Couldn’t reach ClassMap’s sharing service. Check the internet connection and try again.',
};

async function join(code, name) {
  sess?.finish('left');
  const s = sess = new GuestSession(code, name);
  window.__join = s;     // for the tests
  message(t('Connecting…'), '');
  s.watch(what => {
    if (s !== sess) return;
    if (what === 'cursors') { board.api.redraw('cursors'); return; }
    if (what === 'files') { board.api.redraw('files'); return; }
    if (what === 'blocked') { toast(t('Only {} can change what was already there.', host())); return; }
    if (what?.view) { board.api.setView(what.view); return; }
    show();
  });
  try { await s.start(); } catch { form(t(WHY.net)); }
}
const host = () => sess?.set_.hostName || sess?.state.hostName || t('the host');

function show() {
  const st = sess.state;
  if (st.s === 'waiting') {
    screen = 'waiting';
    root.innerHTML = `<div class="nt-wrap nt-join-card" role="status">
      <h1 class="nt-h1">${esc(t('Waiting for {} to let you in', st.hostName || t('the host')))}</h1>
      <p>${esc(t('Your check words:'))}</p>
      <p class="nt-join-words" data-no-i18n>${esc(st.words)}</p>
      <p class="nt-hint">${esc(t('{}’s screen shows the same two words next to your name.', st.hostName || t('The host')))}</p>
      <button type="button" class="nt-btn nt-btn-ghost nt-join-cancel">${esc(t('Cancel'))}</button></div>`;
    root.querySelector('.nt-join-cancel').addEventListener('click', () => { sess.finish('left'); form(); });
    return;
  }
  if (st.s === 'error') { sess = null; form(t(WHY[st.why] || WHY.net)); return; }
  if (st.s === 'ended') { ended(st); return; }
  if (st.s !== 'live') return;
  if (screen !== 'live') {
    screen = 'live';
    board.showLive(root, hooks());
    return;
  }
  board.api.redraw('title');
  board.api.redraw('state');
}

const S = () => ({ me: sess.me?.id, name: sess.me?.name || sess.name, mode: sess.set_.mode || 'approve', locked: !!sess.set_.locked, offline: sess.offline });
function hooks() {
  const s = sess;
  return {
    doc: s.doc,
    files: { save: b => s.saveFile(b), url: f => s.fileURL(f) },
    title: () => s.set_.title || '',
    stamp: item => stamp(item, S()),
    may: item => guestMay(item, S()),
    tools: () => guestTools(S()),
    pointer: (x, y) => s.pointer(x, y),
    cursors: () => [...s.cursors].map(([id, c]) => { const p = s.people.find(x => x.id === id); return p ? { id, name: p.name, color: p.color, x: c.x, y: c.y, at: c.at } : null; }).filter(Boolean),
    blockedText: () => (S().locked ? t('{} locked the board.', host()) : t('You can add things. Only {} can change what was already there.', host())),
    banner: () => {
      const st = S();
      if (st.offline) return { text: t('You’re offline. You can keep adding things; they go to {} for approval when you’re back.', host()), kind: 'warn' };
      if (s.hostAway) return { text: t('{} lost the connection. Waiting for them to come back…', host()), kind: 'warn' };
      const follow = s.set_.follow ? (s.following ? { text: t('Following {}’s screen.', host()), buttons: [{ id: 'stop', label: t('Stop following') }] } : { text: '', buttons: [{ id: 'follow', label: t('Follow {}', host()) }] }) : null;
      const what = st.locked ? t('{} locked the board.', host()) : st.mode === 'stickies' ? t('Add sticky notes. They wait for {} to approve them.', host()) : st.mode === 'approve' ? t('What you add waits for {} to approve it.', host()) : '';
      if (!what && !follow) return null;
      return { text: [what, follow?.text].filter(Boolean).join(' '), buttons: follow?.buttons || [], kind: st.locked ? 'lock' : '' };
    },
    bannerClick: id => { s.following = id === 'follow'; board.api.redraw('state'); },
    head: () => {
      const label = S().offline ? t('Offline') : s.direct ? t('Direct') : t('Through ClassMap');
      return `<span class="nt-live-chip${S().offline ? ' nt-live-chip-off' : ''}" title="${esc(t('How this device is connected to {}', host()))}"><span class="nt-live-dot" aria-hidden="true"></span>${esc(label)}</span>
        <button type="button" class="nt-btn nt-btn-ghost nt-btn-small" data-g="leave">${esc(t('Leave'))}</button>`;
    },
    headClick: e => { if (e.target.closest('[data-g="leave"]')) leave(); },
    menu: () => [{ label: t('Leave the board'), icon: ICONS.back, run: leave }],
  };
}

async function leave() {
  if (!sess) return;
  await board.leave();
  await sess.leave();
}

async function ended(st) {
  if (screen === 'live') await board.leave();
  screen = 'ended';
  const s = sess;
  const title = st.why === 'removed' ? t('The host took you off the board') : st.why === 'left' ? t('You left the board') : st.why === 'expired' ? t('The live board has ended') : st.why === 'host' ? t('The host isn’t coming back') : t('The live board has ended');
  const kept = st.keep && s.items().some(i => !i.wait);
  message(title, kept ? t('You can keep a copy of the board in Notes on this device.') : t('The board isn’t on this device any more.'),
    `<div class="nt-join-btns">${kept ? `<button type="button" class="nt-btn nt-btn-primary nt-join-keep">${esc(t('Keep a copy'))}</button>` : ''}
     <button type="button" class="nt-btn nt-btn-ghost nt-join-again">${esc(t('Join a board'))}</button></div>`);
  root.querySelector('.nt-join-again').addEventListener('click', () => { history.replaceState(null, '', location.pathname); sess = null; form(); });
  root.querySelector('.nt-join-keep')?.addEventListener('click', async e => {
    e.currentTarget.disabled = true;
    try {
      const nid = await keepCopy(s);
      message(t('Kept'), t('The board is in Notes on this device.'), `<a class="nt-btn nt-btn-primary" href="/new-notes/#/board/${esc(nid)}">${esc(t('Open it in Notes'))}</a>`);
    } catch { toast(t('Couldn’t keep a copy: this browser is blocking storage')); e.currentTarget.disabled = false; }
  });
  if (!kept) s.doc.destroy();
}

// the board as it is now, into Notes on this device, with its pictures (and nothing still waiting)
async function keepCopy(s) {
  const store = await import('./store.js');
  await store.openDB();
  const items = keptItems(s.items());
  const n = await store.createNote({ kind: 'board', title: s.set_.title || '' });
  for (const i of items) if (i.type === 'image' && s.files.has(i.file)) await store.saveFile(n.id, s.files.get(i.file), i.file);
  const h = await store.openDoc(n.id);
  h.doc.transact(() => { for (const i of items) B.add(h.doc, i); });
  await store.updateNote(n.id, B.boardSummary(h.doc), { touch: false });
  await h.flush(); await h.close();
  s.doc.destroy();
  return n.id;
}

addEventListener('pagehide', () => { if (sess?.state.s === 'live') sess.leave(); });
// a link with another code opened in this tab: its code goes in the box
addEventListener('hashchange', () => {
  if (screen !== 'form') return;
  const c = cleanCode(decodeURIComponent(location.hash.slice(1)));
  const box = root.querySelector('.nt-join-code');
  if (c && box) { box.value = formatCode(c); root.querySelector('.nt-join-name')?.focus(); }
});
form();
bootDone();

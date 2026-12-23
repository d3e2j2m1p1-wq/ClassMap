// ═══════════════════════════════════════════════
//  The new ClassMap Notes, live boards: the host's side. The people button by a board's name.
//    Not live   Go live: who's joining (other people, up to 4, or a class, up to 39), your name,
//               what guests can do, and whether they can keep a copy.
//    Live       a panel beside the board: the code, the QR code and the join link; who's asking to
//               join (with the two check words both screens show) · Let in · No; who's on the board
//               (Direct or Through ClassMap); what's waiting for approval; what guests can do; for a
//               class, Lock the board and Follow me; End live board.
//  The board on screen is the session's copy of the board (session.js); the note keeps up with it.
// ═══════════════════════════════════════════════
import qrcode from 'qrcode-generator';
import { t, tn } from '../i18n.js';
import { esc, ICONS, toast, openDialog } from '../ui.js';
import { pref } from '../prefs.js';
import * as B from '../board.js';
import { HostSession } from './session.js';
import { joinLink } from './link.js';
import { formatCode } from '../../share/transfer.js';
import { waitingGroups } from './rules.js';

const NAME_KEY = 'cm-notes-live-name';
let session = null, api = null, panel = null, open = false, drawTimer = 0, offWatch = null;

export const isLive = () => !!session;
const savedName = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } };
const saveName = n => { try { localStorage.setItem(NAME_KEY, n); } catch { /* blocked */ } };

const MODES = {
  edit: ['Edit the board', 'Their changes go straight in.'],
  approve: ['Add things, with my approval', 'What they add waits in a frame with their name until you approve it.'],
  stickies: ['Sticky notes only, with my approval', 'They add sticky notes, which wait for your approval.'],
};
const modesFor = kind => (kind === 'class' ? ['stickies', 'approve', 'edit'] : ['approve', 'edit']);

// the button by the board's name (with how many are waiting: people asking, things to approve)
export function headHTML() {
  const n = session ? session.requests.length + waitingGroups(B.read(session.doc)).length : 0;
  const label = session ? t('Live board') : t('Go live');
  return `<button type="button" class="nt-icon-btn nt-board-live${session ? ' nt-is-live' : ''}" data-live="panel" aria-haspopup="dialog" aria-label="${esc(label)}" title="${esc(label)}">${ICONS.people}${session ? `<span class="nt-live-badge"${n ? '' : ' hidden'}>${n}</span>` : ''}</button>`;
}
export function click(e, boardApi) {
  if (!e.target.closest('[data-live]')) return;
  api = boardApi;
  if (session) { open = !open; draw(); return; }
  startDialog();
}
export function renamed(title) { if (session) { session.s.title = title; session.set({ title }); } }
// the board screen is closing: the live board ends with it
export async function leaving() { if (session) await end(); }
export async function endAsk() {
  const ok = await openDialog({ title: t('End the live board?'), body: `<p>${esc(session?.s.keep ? t('Guests can keep a copy, as you chose. Everything stays on your board.') : t('Guests’ copies are deleted. Everything stays on your board.'))}</p>`,
    actions: [{ label: t('Cancel'), value: false }, { label: t('End it'), kind: 'danger', value: true }] });
  if (ok) { await end(); toast(t('The live board ended.')); }
}

// ── going live ──
async function startDialog() {
  const st = { kind: 'people', mode: pref('liveEdit') === 'anyone' ? 'edit' : 'approve', keep: false, name: savedName() };
  const modeRows = () => modesFor(st.kind).map(m => `<label class="nt-radio"><input type="radio" name="ntLiveMode" value="${m}"${m === st.mode ? ' checked' : ''}><span><b>${esc(t(MODES[m][0]))}</b><small>${esc(t(MODES[m][1]))}</small></span></label>`).join('');
  const p = openDialog({ title: t('Go live'), body: `<div class="nt-live-start">
      <fieldset class="nt-fieldset"><legend>${esc(t('Who’s joining?'))}</legend>
        <label class="nt-radio"><input type="radio" name="ntLiveKind" value="people" checked><span><b>${esc(t('Other people'))}</b><small>${esc(t('Up to 4, from their phone or computer'))}</small></span></label>
        <label class="nt-radio"><input type="radio" name="ntLiveKind" value="class"><span><b>${esc(t('A class'))}</b><small>${esc(t('Up to 39 students, with the QR code'))}</small></span></label>
      </fieldset>
      <label class="nt-field"><span>${esc(t('Your name (guests see it)'))}</span><input type="text" class="nt-input nt-live-name" maxlength="40" autocomplete="off" value="${esc(st.name)}" placeholder="${esc(t('Ms. Ruiz'))}"></label>
      <fieldset class="nt-fieldset nt-live-modes"><legend>${esc(t('What guests can do'))}</legend>${modeRows()}</fieldset>
      <label class="nt-opt-check"><input type="checkbox" class="nt-live-keep"><span>${esc(t('Guests can keep a copy when it ends'))}</span></label>
      <p class="nt-hint">${esc(t('The board goes from this device straight to theirs. ClassMap passes it along locked and keeps nothing.'))}</p>
    </div>`, actions: [{ label: t('Cancel'), value: false }, { label: t('Go live'), kind: 'primary', value: true }] });
  const dlg = document.querySelector('.nt-dialog');
  dlg.addEventListener('change', e => {
    if (e.target.name === 'ntLiveKind') {
      st.kind = e.target.value;
      st.mode = st.kind === 'class' ? 'stickies' : pref('liveEdit') === 'anyone' ? 'edit' : 'approve';
      dlg.querySelector('.nt-live-modes').innerHTML = `<legend>${esc(t('What guests can do'))}</legend>${modeRows()}`;
    } else if (e.target.name === 'ntLiveMode') st.mode = e.target.value;
    else if (e.target.classList.contains('nt-live-keep')) st.keep = e.target.checked;
  });
  dlg.querySelector('.nt-live-name').addEventListener('input', e => { st.name = e.target.value; });
  if (!(await p)) return;
  st.name = st.name.trim().slice(0, 40);
  saveName(st.name);
  await start(st);
}

async function start(st) {
  const doc = api.storedDoc();
  if (!doc) return;
  if (!navigator.onLine) { toast(t('Going live needs the internet.')); return; }
  session = new HostSession({ doc, noteId: api.noteId(), title: api.title(), kind: st.kind, mode: st.mode, keep: st.keep, name: st.name || t('The host') });
  const s = session;
  offWatch = s.watch(what => {
    if (s !== session) return;
    if (what === 'cursors') { api.redraw('cursors'); return; }
    if (what === 'files') { api.redraw('files'); return; }
    if (what === 'request') {
      const r = s.requests[s.requests.length - 1];
      if (r && !open) toast(t('{} wants to join', r.name), { actions: [{ label: t('See'), run: () => { open = true; draw(); } }], ms: 8000 });
    }
    if (what === 'ended') return;
    if (what === 'board') { clearTimeout(drawTimer); drawTimer = setTimeout(() => { draw(); api.redraw('head'); }, 150); return; }
    draw(); api.redraw('state');
  });
  api.attach(s.doc);
  api.setLive({
    cursors: () => (pref('cursors') ? [...s.cursors].filter(([id]) => id !== 'h').map(([id, c]) => {
      const p = s.list().find(x => x.id === id);
      return p ? { id, name: p.name, color: p.color, x: c.x, y: c.y, at: c.at } : null;
    }).filter(Boolean) : []),
    pointer: (x, y) => s.pointer(x, y),
    view: v => s.view(v),
    banner: () => (s.s.error === 'expired' ? { text: t('Two hours is the longest a live board runs. End it and go live again to keep going.'), kind: 'warn' }
      : s.s.error === 'net' ? { text: t('Couldn’t reach ClassMap’s sharing service. Check the internet connection.'), kind: 'warn' }
      : s.s.code && !s.host.online ? { text: t('Reconnecting… Guests wait for you.'), kind: 'warn' } : null),
  });
  open = true;
  draw();
  try { await s.start(); } catch { toast(t('Couldn’t go live. Check the internet connection and try again.')); await end(); }
}

async function end() {
  const s = session;
  if (!s) return;
  session = null;
  offWatch?.(); offWatch = null;
  clearTimeout(drawTimer);
  await s.end();
  const stored = api?.storedDoc();
  if (stored) { api.attach(stored); }
  api?.setLive(null);
  open = false;
  document.body.classList.remove('nt-live-open');
  panel?.remove(); panel = null;
  document.querySelector('.nt-live-big')?.remove();
}

// ── the panel ──
function draw() {
  // on a wide screen the board makes room for the panel beside it
  document.body.classList.toggle('nt-live-open', !!(session && open));
  if (!session || !open) { if (panel) panel.hidden = true; return; }
  if (!panel) {
    panel = document.createElement('section');
    panel.className = 'nt-live-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', t('Live board'));
    panel.addEventListener('click', panelClick);
    panel.addEventListener('change', panelChange);
    document.body.append(panel);
  }
  panel.hidden = false;
  const s = session, st = s.s, keepScroll = panel.querySelector('.nt-live-body')?.scrollTop || 0;
  const people = s.list(), groups = waitingGroups(B.read(s.doc));
  const status = p => (p.away ? t('Away') : p.direct ? t('Direct') : t('Through ClassMap'));
  const code = st.code ? formatCode(st.code) : '';
  panel.innerHTML = `<div class="nt-live-phead"><h2><span class="nt-live-dot" aria-hidden="true"></span>${esc(t('Live board'))}</h2>
      <button type="button" class="nt-icon-btn" data-lp="close" aria-label="${esc(t('Close'))}" title="${esc(t('Close'))}">${ICONS.close}</button></div>
    <div class="nt-live-body">
      ${code ? `<div class="nt-live-code">
        <div class="nt-live-qr" data-no-i18n>${qrSVG(joinLink(st.code), 4)}</div>
        <div><p class="nt-live-hint">${esc(t('Scan the code, or go to'))}</p>
          <p class="nt-live-url" data-no-i18n>${esc(location.host)}/new-notes/join</p>
          <p class="nt-live-hint">${esc(t('and type'))}</p><p class="nt-live-big-code" data-no-i18n>${esc(code)}</p></div>
      </div>
      <div class="nt-live-row-btns"><button type="button" class="nt-btn nt-btn-ghost nt-btn-small" data-lp="copy">${esc(t('Copy the link'))}</button>
        <button type="button" class="nt-btn nt-btn-ghost nt-btn-small" data-lp="big">${esc(t('Show it big'))}</button></div>`
      : `<p class="nt-hint">${esc(st.error ? t('Couldn’t reach ClassMap’s sharing service. Check the internet connection.') : t('Starting…'))}</p>`}
      ${s.requests.length ? `<h3 class="nt-live-h3">${esc(t('Asking to join'))}</h3>
        <p class="nt-hint">${esc(t('Let someone in only when their screen shows the same two words.'))}</p>
        ${s.requests.map(r => `<div class="nt-live-person"><span class="nt-live-name" data-no-i18n>${esc(r.name)}</span><span class="nt-live-words" data-no-i18n>${esc(r.words)}</span>
          <button type="button" class="nt-btn nt-btn-primary nt-btn-small" data-lp="in" data-id="${esc(r.id)}">${esc(t('Let in'))}</button>
          <button type="button" class="nt-btn nt-btn-ghost nt-btn-small" data-lp="no" data-id="${esc(r.id)}">${esc(t('No'))}</button></div>`).join('')}
        ${s.requests.length > 1 ? `<button type="button" class="nt-btn nt-btn-ghost nt-btn-small" data-lp="allin">${esc(t('Let everyone in'))}</button>` : ''}` : ''}
      <h3 class="nt-live-h3">${esc(t('On the board ({})', people.length))}</h3>
      ${people.length ? people.map(p => `<div class="nt-live-person nt-live-guest"><span class="nt-live-swatch" style="background:${esc(p.color)}" aria-hidden="true"></span><span class="nt-live-name" data-no-i18n>${esc(p.name)}</span>
        <span class="nt-live-status">${esc(status(p))}</span>
        <button type="button" class="nt-icon-btn nt-icon-btn-small" data-lp="remove" data-id="${esc(p.id)}" aria-label="${esc(t('Take {} off the board', p.name))}" title="${esc(t('Take {} off the board', p.name))}">${ICONS.close}</button></div>`).join('')
        : `<p class="nt-hint">${esc(t('Nobody yet.'))}</p>`}
      ${groups.length ? `<h3 class="nt-live-h3">${esc(t('Waiting for approval'))}</h3>
        ${groups.map(g => `<div class="nt-live-person"><span class="nt-live-name"><b data-no-i18n>${esc(g.name)}</b> ${esc(tn(g.count, 'added {} thing', 'added {} things'))}${g.off ? ` <small>${esc(t('(offline)'))}</small>` : ''}</span>
          <button type="button" class="nt-btn nt-btn-primary nt-btn-small" data-lp="approve" data-id="${esc(g.by)}">${esc(t('Approve'))}</button>
          <button type="button" class="nt-btn nt-btn-ghost nt-btn-small" data-lp="reject" data-id="${esc(g.by)}">${esc(t('Reject'))}</button></div>`).join('')}
        ${groups.length > 1 ? `<div class="nt-live-row-btns"><button type="button" class="nt-btn nt-btn-ghost nt-btn-small" data-lp="approveall">${esc(t('Approve all'))}</button><button type="button" class="nt-btn nt-btn-ghost nt-btn-small" data-lp="rejectall">${esc(t('Reject all'))}</button></div>` : ''}` : ''}
      <h3 class="nt-live-h3">${esc(t('What guests can do'))}</h3>
      ${modesFor(st.kind).map(m => `<label class="nt-radio nt-radio-small"><input type="radio" name="ntLivePanelMode" value="${m}"${m === st.mode ? ' checked' : ''}><span><b>${esc(t(MODES[m][0]))}</b>${m === st.mode ? `<small>${esc(t(MODES[m][1]))}</small>` : ''}</span></label>`).join('')}
      ${st.kind === 'class' ? `<label class="nt-opt-check"><input type="checkbox" data-lp="lock"${st.locked ? ' checked' : ''}><span>${esc(t('Lock the board'))}</span></label>
        <label class="nt-opt-check"><input type="checkbox" data-lp="follow"${st.follow ? ' checked' : ''}><span>${esc(t('Follow me: their screens show what mine shows'))}</span></label>` : ''}
      <label class="nt-opt-check"><input type="checkbox" data-lp="keep"${st.keep ? ' checked' : ''}><span>${esc(t('Guests can keep a copy when it ends'))}</span></label>
      <button type="button" class="nt-btn nt-btn-danger nt-live-end" data-lp="end">${esc(t('End live board'))}</button>
    </div>`;
  panel.querySelector('.nt-live-body').scrollTop = keepScroll;
}

function qrSVG(text, cell) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: cell, margin: 2, scalable: true, alt: t('QR code to join') });
}

async function panelClick(e) {
  const b = e.target.closest('button[data-lp]');
  if (!b || !session) return;
  const s = session, id = b.dataset.id;
  switch (b.dataset.lp) {
    case 'close': open = false; draw(); api.toolbar()?.closest('.nt-board-screen')?.querySelector('.nt-board-live')?.focus(); break;
    case 'copy':
      try { await navigator.clipboard.writeText(joinLink(s.s.code)); toast(t('Link copied')); } catch { toast(joinLink(s.s.code)); }
      break;
    case 'big': showBig(); break;
    case 'in': s.letIn(id); break;
    case 'allin': s.letAllIn(); break;
    case 'no': s.refuse(id); break;
    case 'remove': s.remove(id); break;
    case 'approve': s.approve(id); break;
    case 'reject': s.reject(id); break;
    case 'approveall': s.approve(null); break;
    case 'rejectall': s.reject(null); break;
    case 'end': endAsk(); break;
  }
}
function panelChange(e) {
  if (!session) return;
  const el = e.target;
  if (el.name === 'ntLivePanelMode') session.set({ mode: el.value });
  else if (el.dataset.lp === 'lock') session.set({ locked: el.checked });
  else if (el.dataset.lp === 'follow') session.set({ follow: el.checked });
  else if (el.dataset.lp === 'keep') session.set({ keep: el.checked });
}

// the code and QR code, big, for a room to see (a projector, a TV)
function showBig() {
  if (!session?.s.code) return;
  document.querySelector('.nt-live-big')?.remove();
  const el = document.createElement('div');
  el.className = 'nt-live-big';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', t('Join the board'));
  el.innerHTML = `<div class="nt-live-big-card"><h2>${esc(t('Join the board'))}</h2>
    <div class="nt-live-big-qr" data-no-i18n>${qrSVG(joinLink(session.s.code), 10)}</div>
    <p>${esc(t('Scan the code, or go to'))} <b data-no-i18n>${esc(location.host)}/new-notes/join</b> ${esc(t('and type'))}</p>
    <p class="nt-live-big-code" data-no-i18n>${esc(formatCode(session.s.code))}</p>
    <button type="button" class="nt-btn nt-btn-primary">${esc(t('Close'))}</button></div>`;
  const close = () => { el.remove(); removeEventListener('keydown', key, true); };
  const key = ev => { if (ev.key === 'Escape') { ev.preventDefault(); close(); } };
  el.addEventListener('click', ev => { if (ev.target === el || ev.target.closest('button')) close(); });
  addEventListener('keydown', key, true);
  document.body.append(el);
  el.querySelector('button').focus();
}

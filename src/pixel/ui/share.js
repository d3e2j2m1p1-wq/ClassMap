// ═══════════════════════════════════════════════
//  SEND & RECEIVE for ClassMap Pixel: move artwork to another device or another person.
//  Same transfer as the seating charts (src/share/transfer.js): a 6-letter code or QR code,
//  matching check words on both screens, and locked on this device before it leaves.
//  ClassMap's server only passes the locked pieces along and keeps nothing.
//  Received artwork is added, or updated when it's newer; nothing on this device is deleted.
// ═══════════════════════════════════════════════
import qrcode from 'qrcode-generator';
import { CODE_LEN, cleanCode, deviceName, formatCode, receiveLink, sameApp, startReceiving, startSending, wrongAppMessage } from '../../share/transfer.js';
import { allProjectsJSON, listArtwork, saveArtwork } from '../storage/db.js';
import { spriteFromJSON } from '../core/format.js';
import { thumbnail } from './export.js';
import { esc, openDialog, toast } from './dialogs.js';

const APP = 'pixel';
const KIND = 'classmap-pixel-art';
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

let session = null, tick = null, overlay = null, current = null;
let afterReceive = () => {};

// main.js tells us how to show what arrived (open it, or refresh the gallery)
export function initShare({ onReceived } = {}) { if (onReceived) afterReceive = onReceived; }

function stop() {
  if (session) { session.cancel(); session = null; }
  clearInterval(tick);
}
// One dialog at a time; its body is swapped as the steps go by
function sheet(title, html) {
  overlay?.querySelector('.px-dialog-x')?.click();
  const body = document.createElement('div');
  body.className = 'px-share';
  body.innerHTML = html;
  const mine = {};
  current = mine;
  openDialog({ title, body, className: 'px-share-dlg', actions: [], onOpen: ov => { overlay = ov; } })
    .then(() => { if (current === mine) { current = null; overlay = null; stop(); } });   // closed by the person, not replaced by the next step
  return body;
}
const close = () => overlay?.querySelector('.px-dialog-x')?.click();
const buttons = (...b) => `<div class="px-share-actions">${b.join('')}</div>`;
const btn = (id, label, primary) => `<button type="button" class="px-btn ${primary ? 'px-btn-primary' : 'px-btn-ghost'}" data-b="${id}">${label}</button>`;
const on = (body, id, fn) => body.querySelector(`[data-b="${id}"]`)?.addEventListener('click', fn);

// ── Start: send or receive ──
export function openShare() {
  stop();
  const body = sheet('Send or receive artwork', `
    <p>Move artwork to another device or another person. No files and no accounts: both just need ClassMap Pixel open.</p>
    <div class="px-share-choices">
      <button type="button" class="px-share-choice" data-b="send"><b>Send</b><span>artwork from this device</span></button>
      <button type="button" class="px-share-choice" data-b="recv"><b>Receive</b><span>with a code from the other device</span></button>
    </div>
    <p class="px-hint">Locked on this device before it leaves, and only the other device can unlock it. ClassMap's server just passes it along and keeps nothing.</p>`);
  on(body, 'send', () => pickArtwork());
  on(body, 'recv', () => openReceive());
}

// ── Choose what to send (the open artwork is ticked) ──
export async function pickArtwork(preselect = []) {
  let items = [];
  try { items = await listArtwork(); } catch { /* storage blocked */ }
  if (!items.length) { toast('There is no artwork on this device yet'); return; }
  items.sort((a, b) => b.updatedAt - a.updatedAt);
  const ticked = new Set(preselect.length ? preselect : [items[0].id]);
  const body = sheet('What do you want to send?', `
    <label class="px-share-all"><input type="checkbox" data-all> All artwork (${items.length})</label>
    <div class="px-share-list">${items.map(m => `
      <label class="px-share-row"><input type="checkbox" value="${esc(m.id)}" ${ticked.has(m.id) ? 'checked' : ''}>
        <span class="px-thumb"><img src="${m.thumb || ''}" alt=""></span>
        <span><b>${esc(m.name)}</b><small>${m.width} × ${m.height}</small></span></label>`).join('')}</div>
    ${buttons(btn('back', 'Back'), btn('go', 'Get a code', true))}`);
  const boxes = [...body.querySelectorAll('.px-share-list input')];
  const all = body.querySelector('[data-all]');
  const sync = () => { all.checked = boxes.every(b => b.checked); body.querySelector('[data-b="go"]').disabled = !boxes.some(b => b.checked); };
  all.addEventListener('change', () => { boxes.forEach(b => { b.checked = all.checked; }); sync(); });
  boxes.forEach(b => b.addEventListener('change', sync));
  sync();
  on(body, 'back', openShare);
  on(body, 'go', async () => {
    const ids = new Set(boxes.filter(b => b.checked).map(b => b.value));
    const projects = (await allProjectsJSON()).filter(p => ids.has(p.id));
    sendProjects(projects);
  });
}

// ── Sending ──
// projects: the saved JSON form of each artwork (what backups hold)
export function sendProjects(projects) {
  if (!projects?.length) return;
  stop();
  const payload = { app: 'ClassMap Pixel', kind: KIND, v: 1, from: deviceName(), sentAt: Date.now(), projects };
  const what = projects.length === 1 ? `“${projects[0].name}”` : plural(projects.length, 'artwork', 'artworks');
  const body = sheet(`Send ${projects.length === 1 ? 'artwork' : what}`, '<p class="px-share-wait cm-wait" role="status"><span class="cm-orbit cm-orbit-sm" aria-hidden="true"></span><span>Getting a code…</span></p>');
  let expiresAt = 0;
  const showCode = (note = '') => {
    const link = receiveLink(session.code);
    const qr = qrcode(0, 'M');
    qr.addData(link);
    qr.make();
    body.innerHTML = `${note}
      <div class="px-share-codebox">
        <div class="px-share-qr" aria-hidden="true">${qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div>
        <div>
          <p>On the other device, open ClassMap Pixel, choose <b>Send or receive</b> → <b>Receive</b> and type:</p>
          <div class="px-share-code" aria-label="Code ${esc(session.code.split('').join(' '))}">${esc(formatCode(session.code))}</div>
          <p class="px-hint">Or scan the QR code with its camera. <button type="button" class="px-share-link" data-b="copy">Copy link</button></p>
          <p class="px-hint" data-timer></p>
        </div>
      </div>
      <p class="px-share-what">Sending ${esc(what)}</p>`;
    on(body, 'copy', async () => {
      try { await navigator.clipboard.writeText(link); toast('Link copied. It only works while this window stays open.'); } catch { toast(link, 8000); }
    });
    clearInterval(tick);
    const t = () => {
      const s = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
      const el = body.querySelector('[data-timer]');
      if (el) el.textContent = `The code works for ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}. Keep this window open.`;
    };
    t(); tick = setInterval(t, 1000);
  };
  const fail = msg => {
    clearInterval(tick); session = null;
    body.innerHTML = `<p class="px-share-err">${esc(msg)}</p>${buttons(btn('close', 'Close'), btn('again', 'Try again', true))}`;
    on(body, 'close', close);
    on(body, 'again', () => sendProjects(projects));
  };
  session = startSending(payload, {
    code: (code, at) => { expiresAt = at; showCode(); },
    peer: (name, words, theirApp) => {
      clearInterval(tick);
      if (!sameApp(APP, theirApp)) {
        body.innerHTML = `<p class="px-share-err">${esc(wrongAppMessage(theirApp, APP, true))}</p>${buttons(btn('close', 'Close'))}`;
        on(body, 'close', close);
        return;
      }
      body.innerHTML = `
        <p><b>${esc(name)}</b> connected.</p>
        <p>Check that <b>both screens</b> show the same words:</p>
        <div class="px-share-words">${esc(words)}</div>
        <p class="px-share-what">Sending ${esc(what)}</p>
        ${buttons(btn('no', 'Cancel'), btn('send', 'Send', true))}`;
      on(body, 'no', close);
      on(body, 'send', async () => {
        body.innerHTML = '<p>Sending… <span data-pct>0%</span></p><div class="px-progress"><i data-bar></i></div>';
        if (!await session.approve()) body.innerHTML = '<p class="px-share-err">The other device disconnected before it could be sent.</p>';
      });
    },
    progress: f => {
      const p = body.querySelector('[data-pct]'), b = body.querySelector('[data-bar]');
      if (p) p.textContent = Math.round(f * 100) + '%';
      if (b) b.style.width = Math.round(f * 100) + '%';
    },
    left: () => showCode('<p class="px-share-err">The other device left. Waiting for someone to use the code again…</p>'),
    declined: theirApp => {
      body.innerHTML = `<p class="px-share-err">${esc(theirApp ? wrongAppMessage(theirApp, APP, true) : 'They chose not to receive it.')}</p>${buttons(btn('close', 'Close'))}`;
      on(body, 'close', close);
    },
    sent: () => {
      session = null;
      body.innerHTML = `<p class="px-share-ok">✓ Sent. It's on the other device now.</p>${buttons(btn('done', 'Done', true))}`;
      on(body, 'done', close);
    },
    error: fail,
  }, APP);
}

// ── Receiving ──
export function openReceive(prefill = '') {
  stop();
  const body = sheet('Receive artwork', `
    <p>Type the code shown on the other device.</p>
    <form class="px-share-enter" autocomplete="off">
      <input class="px-share-input" inputmode="text" autocapitalize="characters" spellcheck="false" maxlength="7" placeholder="ABC-123" aria-label="Code from the other device" value="${esc(prefill ? formatCode(cleanCode(prefill)) : '')}">
      <button type="submit" class="px-btn px-btn-primary">Connect</button>
    </form>
    <div class="px-share-status" aria-live="polite"></div>`);
  const input = body.querySelector('input'), status = body.querySelector('.px-share-status');
  input.addEventListener('input', () => { const c = cleanCode(input.value); input.value = c.length > 3 ? formatCode(c) : c; });
  const go = () => {
    const code = cleanCode(input.value);
    if (code.length !== CODE_LEN) { status.innerHTML = `<p class="px-share-err">Codes have ${CODE_LEN} letters and numbers.</p>`; return; }
    status.innerHTML = '<p class="px-share-wait cm-wait" role="status"><span class="cm-orbit cm-orbit-sm" aria-hidden="true"></span><span>Connecting…</span></p>';
    session = startReceiving(code, {
      connected: (name, words) => {
        status.innerHTML = `<p>Connected to <b>${esc(name)}</b>.</p><p>Check that <b>both screens</b> show the same words:</p>
          <div class="px-share-words">${esc(words)}</div><p class="px-share-wait cm-wait" role="status"><span class="cm-orbit cm-orbit-sm" aria-hidden="true"></span><span>Waiting for them to tap Send…</span></p>`;
      },
      progress: f => { status.innerHTML = `<p>Receiving… ${Math.round(f * 100)}%</p><div class="px-progress"><i style="width:${Math.round(f * 100)}%"></i></div>`; },
      data: async payload => { session = null; close(); await addReceived(payload); },
      wrongApp: theirApp => { session = null; status.innerHTML = `<p class="px-share-err">${esc(wrongAppMessage(theirApp, APP, false))}</p>`; },
      error: msg => { session = null; status.innerHTML = `<p class="px-share-err">${esc(msg)}</p>`; },
    }, APP);
  };
  body.querySelector('form').addEventListener('submit', e => { e.preventDefault(); go(); });
  setTimeout(() => input.focus(), 0);
  if (prefill) go();
}

// Add what arrived: new artwork is added, artwork already here is updated only when the sent copy is newer
export async function addReceived(p) {
  if (!p || p.kind !== KIND || !Array.isArray(p.projects)) { toast('That wasn’t something ClassMap Pixel can open.', 5000); return false; }
  let sprites;
  try { sprites = p.projects.map(spriteFromJSON); } catch { toast('What was sent is damaged. Ask them to send it again.', 5000); return false; }
  const have = new Map((await listArtwork().catch(() => [])).map(m => [m.id, m]));
  const fresh = sprites.filter(s => !have.has(s.id));
  const newer = sprites.filter(s => have.has(s.id) && have.get(s.id).updatedAt < s.updatedAt);
  const same = sprites.length - fresh.length - newer.length;
  const parts = [fresh.length && `${plural(fresh.length, 'new artwork', 'new artworks')} will be added`, newer.length && `${plural(newer.length, 'artwork', 'artworks')} will be updated to the newer copy`].filter(Boolean);
  if (!parts.length) { toast(`You already have ${sprites.length === 1 ? 'this artwork' : 'all of this artwork'}, up to date.`, 4000); return false; }
  const ok = await openDialog({
    title: 'Add what was sent?',
    body: `<p><b>From ${esc(p.from || 'another device')}</b></p><p>${esc(parts.join('; '))}${same ? `; ${same} already up to date will be skipped` : ''}. Nothing on this device is deleted.</p>`,
    actions: [{ label: 'Cancel', value: false }, { label: 'Add', kind: 'primary', value: true }],
  });
  if (!ok) return false;
  try {
    for (const sp of [...fresh, ...newer]) await saveArtwork(sp, thumbnail(sp));
  } catch (err) { toast("Couldn't save here: " + err.message, 5000); return false; }
  const added = [...fresh, ...newer];
  toast(added.length === 1 ? `Added “${added[0].name}”` : `Added ${plural(added.length, 'artwork', 'artworks')}`);
  afterReceive(added.length === 1 ? added[0].id : null);
  return true;
}

// Opening "…/pixel/#receive=CODE" (the link or the QR code) goes straight to receiving
export function receiveFromLink() {
  const m = /^#receive=([A-Za-z0-9-]+)/.exec(location.hash || '');
  if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  openReceive(m[1]);
  return true;
}

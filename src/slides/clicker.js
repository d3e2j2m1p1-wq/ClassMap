// ═══════════════════════════════════════════════
//  ClassMap Slides: the phone clicker. A phone moves the slides on the computer that's presenting.
//  Both connect to a room on ClassMap's relay (/api/share/CODE?kind=clicker), agree on a key
//  between themselves (the relay never has it) and send only locked messages: the phone sends
//  "next", "back", "black"…; the computer sends which slide is showing and its speaker notes.
//  The computer has to allow a phone (both screens show the same two words). A room lasts a
//  class period, and the phone reconnects by itself after its screen sleeps.
// ═══════════════════════════════════════════════
import qrcode from 'qrcode-generator';
import { relayUrl, newCode, formatCode, cleanCode, deviceName, newKeyPair, sharedKey, checkWords, lock, unlock } from '../share/transfer.js';
import { t } from './i18n.js';
import { $, el, esc } from './ui.js';

const APP = 'slides-clicker';
export const clickerLink = code => `${location.origin}/slides/#clicker=${code}`;
export function qrSVG(text, size = 200) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: Math.max(2, Math.floor(size / (q.getModuleCount() + 8))), margin: 4, scalable: true });
}

// ── The computer (presenting) ──
// on: { code(code), phone(name, words), allowed(), left(), cmd(c, arg), error(msg) }
export function hostClicker(on = {}) {
  let ws = null, keys = null, code = newCode(), key = null, pub = null, allowedPub = null, closed = false, last = null, tries = 0;
  const emit = (e, ...a) => on[e]?.(...a);
  const sendBox = async obj => { if (ws?.readyState === 1 && key && allowedPub === pub) ws.send(JSON.stringify({ t: 'box', ...(await lock(key, obj)) })); };
  const connect = async () => {
    keys ||= await newKeyPair();
    ws = new WebSocket(relayUrl(code, 'send', 'clicker'));
    ws.onopen = () => { tries = 0; emit('code', code); };
    ws.onmessage = async ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'hello' && m.pub && m.app === APP) {
        pub = m.pub;
        key = await sharedKey(keys.kp, m.pub, code);
        ws.send(JSON.stringify({ t: 'hello', name: deviceName(), pub: keys.pub, app: APP, allowed: allowedPub === pub }));
        if (allowedPub === pub) { emit('allowed'); if (last) sendBox(last); }   // the same phone, back from sleep
        else emit('phone', String(m.name || t('A phone')).slice(0, 60), await checkWords(code, keys.pub, m.pub));
      } else if (m.t === 'left') emit('left');
      else if (m.t === 'box' && key && allowedPub === pub) {
        try { const c = await unlock(key, m); if (c?.t === 'cmd') emit('cmd', String(c.c), c.arg); } catch { /* not for us */ }
      }
    };
    ws.onclose = ev => {
      if (closed) return;
      if (ev.code === 4009) { code = newCode(); connect(); return; }
      if (ev.code === 4010) { emit('error', t('The phone clicker code has run out. Start it again.')); return; }
      // a dropped connection (Wi-Fi blip): try again with the same code, so the phone finds us
      if (tries++ < 20) setTimeout(() => { if (!closed) connect(); }, Math.min(10000, 500 * tries));
      else emit('error', t("Couldn't reach ClassMap's relay. Check the internet connection."));
    };
  };
  connect().catch(() => emit('error', t("Couldn't reach ClassMap's relay. Check the internet connection.")));
  return {
    get code() { return code; },
    allow() {
      allowedPub = pub;
      emit('allowed');
      if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'hello', name: deviceName(), pub: keys.pub, app: APP, allowed: true }));
      if (last) sendBox(last);
    },
    state(s) { last = { t: 'state', ...s }; sendBox(last); },
    stop() { closed = true; try { ws?.close(1000); } catch { /* closed */ } },
  };
}

// ── The phone ──
export function phoneClicker(root, codeIn) {
  const code = cleanCode(codeIn);
  let ws = null, keys = null, key = null, allowed = false, stopped = false, state = null, tries = 0, words = '';
  document.title = t('Phone clicker') + ' — ClassMap Slides';
  root.innerHTML = `<div class="sl-phone">
    <header><b>${esc(t('Phone clicker'))}</b><span class="sl-phone-status" aria-live="polite">${esc(t('Connecting…'))}</span></header>
    <p class="sl-phone-words" hidden></p>
    <div class="sl-phone-slide"><span class="sl-phone-count"></span><b class="sl-phone-title"></b><small class="sl-phone-next"></small></div>
    <div class="sl-phone-notes" aria-label="${esc(t('Speaker notes'))}"></div>
    <div class="sl-phone-btns">
      <button type="button" data-c="prev" aria-label="${esc(t('Previous slide'))}">‹ ${esc(t('Back'))}</button>
      <button type="button" data-c="next" class="big" aria-label="${esc(t('Next slide'))}">${esc(t('Next'))} ›</button>
    </div>
    <div class="sl-phone-more">
      <button type="button" data-c="black">${esc(t('Black screen'))}</button>
      <button type="button" data-c="white">${esc(t('White screen'))}</button>
      <button type="button" data-c="first">${esc(t('First slide'))}</button>
    </div>
  </div>`;
  const status = $('.sl-phone-status', root);
  const paint = () => {
    status.textContent = !allowed ? (key ? t('Waiting for the computer to allow this phone') : t('Connecting…')) : t('Connected');
    root.querySelector('.sl-phone').classList.toggle('ready', allowed);
    const w = $('.sl-phone-words', root);
    w.hidden = !key || allowed;
    w.textContent = t('Check the computer shows: {}', words);
    if (state) {
      $('.sl-phone-count', root).textContent = t('{} of {}', state.i + 1, state.n);
      $('.sl-phone-title', root).textContent = state.title || '';
      $('.sl-phone-next', root).textContent = state.next ? t('Next: {}', state.next) : t('Last slide');
      $('.sl-phone-notes', root).textContent = state.notes || '';
    }
  };
  const connect = async () => {
    keys ||= await newKeyPair();
    ws = new WebSocket(relayUrl(code, 'recv', 'clicker'));
    ws.onopen = () => { tries = 0; ws.send(JSON.stringify({ t: 'hello', name: deviceName(), pub: keys.pub, app: APP })); };
    ws.onmessage = async ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'hello' && m.pub) {
        key = await sharedKey(keys.kp, m.pub, code);
        words = await checkWords(code, keys.pub, m.pub);
        allowed = !!m.allowed;
        paint();
      } else if (m.t === 'box' && key) {
        try { const s = await unlock(key, m); if (s?.t === 'state') { state = s; allowed = true; paint(); } } catch { /* */ }
      }
    };
    ws.onclose = ev => {
      if (stopped) return;
      key = null; allowed = false;
      if (ev.code === 4004) { status.textContent = t("That code isn't active. Start the phone clicker again on the computer."); return; }
      if (ev.code === 4010) { status.textContent = t('The phone clicker code has run out. Start it again on the computer.'); return; }
      if (ev.code === 4011) return;     // this phone connected again from another tab
      paint();
      if (tries++ < 50) setTimeout(() => { if (!stopped && document.visibilityState !== 'hidden') connect(); }, Math.min(8000, 400 * tries));
    };
  };
  // after the phone sleeps, connect again straight away
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (!ws || ws.readyState > 1)) { tries = 0; connect(); } });
  root.addEventListener('click', async e => {
    const c = e.target.closest('[data-c]')?.dataset.c;
    if (!c || !key || !allowed || ws?.readyState !== 1) return;
    navigator.vibrate?.(15);
    ws.send(JSON.stringify({ t: 'box', ...(await lock(key, { t: 'cmd', c })) }));
  });
  paint();
  connect();
  return { stop() { stopped = true; try { ws?.close(1000); } catch { /* */ } } };
}

// The dialog on the computer: QR code, the code, and Allow
export function clickerDialog(host, onClose) {
  const box = el('div', { class: 'sl-clicker-box', role: 'dialog', 'aria-label': t('Phone clicker') });
  box.innerHTML = `<button type="button" class="sl-clicker-x" aria-label="${esc(t('Close'))}">×</button>
    <b>${esc(t('Phone clicker'))}</b>
    <div class="sl-clicker-qr"></div>
    <p class="sl-clicker-code"></p>
    <p class="sl-clicker-how">${esc(t('Scan with the phone’s camera, or open classmap.dev/slides on it and type the code. Locked on both devices; the relay keeps nothing.'))}</p>
    <p class="sl-clicker-phone" aria-live="polite"></p>
    <button type="button" class="sl-clicker-allow" hidden>${esc(t('Allow this phone'))}</button>`;
  const show = code => {
    $('.sl-clicker-qr', box).innerHTML = qrSVG(clickerLink(code), 180);
    $('.sl-clicker-code', box).textContent = formatCode(code);
  };
  if (host.code) show(host.code);
  box.querySelector('.sl-clicker-x').addEventListener('click', () => onClose?.());
  box.querySelector('.sl-clicker-allow').addEventListener('click', () => host.allow());
  return {
    el: box, show,
    phone(name, words) { $('.sl-clicker-phone', box).textContent = t('{} wants to connect. Both screens should show: {}', name, words); $('.sl-clicker-allow', box).hidden = false; },
    allowed() { $('.sl-clicker-phone', box).textContent = t('Phone connected. You can close this.'); $('.sl-clicker-allow', box).hidden = true; },
    left() { $('.sl-clicker-phone', box).textContent = t('The phone went to sleep. It reconnects when it wakes.'); },
    error(msg) { $('.sl-clicker-phone', box).textContent = msg; },
  };
}

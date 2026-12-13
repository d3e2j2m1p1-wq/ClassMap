// ═══════════════════════════════════════════════
//  ClassMap Library: Send & receive a whole library (books, covers, checkouts, reading logs,
//  bookmarks; not the audio) to another device or a co-teacher, through the same locked
//  transfer as the seating charts, Pixel, Notes and Slides: a short code (or its QR code), two
//  check words to compare, then the sender taps Send. The relay passes locked bytes and keeps
//  nothing. What arrives is added to the library there, like restoring a backup.
// ═══════════════════════════════════════════════
import qrcode from 'qrcode-generator';
import { t, tn } from './i18n.js';
import { $, el, esc, openDialog, confirmBox, toast } from './ui.js';
import { libraryObject, readLibraryObject, restore } from './store.js';
import { state, hooks } from './common.js';
import { CODE_LEN, CODE_MINUTES, cleanCode, formatCode, startReceiving, startSending, APPS } from '../share/transfer.js';

const APP = 'library';
const link = code => `${location.origin}/library/#receive=${code}`;
function qrSVG(text, size = 168) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: Math.max(2, Math.floor(size / (q.getModuleCount() + 8))), margin: 4, scalable: true });
}
function wrongApp(theirs, sending) {
  const them = APPS[theirs || 'seating'] || { name: 'another app', where: '' };
  return sending
    ? t('The other device is receiving in {}. Ask them to {}.', t(them.name), t(APPS.library.where))
    : t('This was sent from {}, so it has to be received there. On this device, {}.', t(them.name), t(them.where));
}
const spin = msg => `<p class="lb-send-busy"><span class="cm-orbit cm-orbit-sm" aria-hidden="true"></span>${esc(msg)}</p>`;

export function sendLibrary() {
  const body = el('div', { class: 'lb-send' }, spin(t('Getting a code…')));
  let session = null;
  const paint = html => { body.innerHTML = html; };
  const n = state.books.length;
  (async () => {
    const payload = await libraryObject();
    session = startSending(payload, {
      code: (code, at) => paint(`<p>${esc(t('On the other device, open classmap.dev/library and choose ⋯ → Receive a library, then type this code. Or scan it with a phone or iPad camera.'))}</p>
        <div class="lb-send-code"><div class="lb-send-qr">${qrSVG(link(code))}</div><div><b class="lb-send-num">${esc(formatCode(code))}</b>
        <small>${esc(t('Works for {} minutes, for one device.', CODE_MINUTES))}</small><small>${esc(t('Until {}', new Date(at).toLocaleTimeString(document.documentElement.lang || 'en', { hour: 'numeric', minute: '2-digit' })))}</small></div></div>
        ${state.audio?.size ? `<p class="lb-hint">${esc(t('Audiobook files stay here; add them on the other device too.'))}</p>` : ''}`),
      peer: (name, words) => {
        paint(`<p class="lb-send-peer"><b>${esc(name)}</b> ${esc(t('wants to receive your library ({}).', tn(n, '{} book', '{} books')))}</p>
          <p>${esc(t('Both screens should show:'))} <b class="lb-send-words">${esc(words)}</b></p>
          <p class="lb-hint">${esc(t("If they don't match, close this: someone else has the code."))}</p>
          <button type="button" class="lb-btn lb-btn-primary lb-send-go">${esc(t('Send'))}</button>`);
        $('.lb-send-go', body).addEventListener('click', async () => {
          paint(`<p>${esc(t('Sending…'))}</p><progress class="lb-send-bar" max="1" value="0"></progress>`);
          if (!await session.approve()) paint(`<p class="lb-err">${esc(t('The connection dropped. Try again.'))}</p>`);
        });
      },
      left: () => paint(`<p class="lb-err">${esc(t('The other device left. Close this and start again.'))}</p>`),
      progress: p => { const b = $('.lb-send-bar', body); if (b) b.value = p; },
      sent: () => paint(`<p class="lb-send-ok">${esc(t('Sent! The library is on the other device now.'))}</p>`),
      declined: theirApp => paint(`<p class="lb-err">${esc(theirApp ? wrongApp(theirApp, true) : t('They chose not to receive it.'))}</p>`),
      error: msg => paint(`<p class="lb-err">${esc(t(msg))}</p>`),
    }, APP);
  })().catch(() => paint(`<p class="lb-err">${esc(t('Something went wrong. Please try again.'))}</p>`));
  return openDialog({ title: t('Send the library to another device'), body, className: 'lb-send-dialog', actions: [{ label: t('Close'), value: null }] })
    .finally(() => session?.cancel());
}

// Receive: type a code (or arrive from the QR code's link)
export function receiveLibrary(code0 = '') {
  const body = el('div', { class: 'lb-send' }, `<p>${esc(t('On the other device, open ClassMap Library and choose ⋯ → Send the library to another device. Then type the code it shows.'))}</p>
    <form class="lb-recv-form"><label class="lb-field"><span>${esc(t('Code'))}</span><input class="lb-recv-code" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" placeholder="ABC-123" data-enter="1" value="${esc(code0 ? formatCode(cleanCode(code0)) : '')}" autofocus></label>
    <button type="submit" class="lb-btn lb-btn-primary">${esc(t('Connect'))}</button></form><div class="lb-recv-out" aria-live="polite"></div>`);
  let session = null, api = null;
  const out = $('.lb-recv-out', body);
  const go = code => {
    session?.cancel();
    out.innerHTML = spin(t('Connecting…'));
    session = startReceiving(code, {
      connected: (name, words) => { out.innerHTML = `<p>${esc(t('Connected to {}.', name))} ${esc(t('Both screens should show:'))} <b class="lb-send-words">${esc(words)}</b></p><p>${esc(t('Waiting for them to tap Send…'))}</p><progress class="lb-send-bar" max="1" value="0"></progress>`; },
      progress: p => { const b = $('.lb-send-bar', out); if (b) b.value = p; },
      data: async payload => {
        let data;
        try { data = readLibraryObject(payload); } catch { out.innerHTML = `<p class="lb-err">${esc(t('What was sent isn’t a ClassMap Library.'))}</p>`; return; }
        api?.close(null);
        const have = new Set(state.books.map(b => b.id));
        const fresh = data.books.filter(b => !have.has(b.id)).length;
        const ok = await confirmBox(t('A library arrived'), t('It has {}. {} new to this device; books already here are kept, or updated if the copy that arrived is newer.', tn(data.books.length, '{} book', '{} books'), String(fresh)), { ok: t('Add to my library') });
        if (!ok) return;
        const r = await restore(data);
        toast(t('Added {} books, updated {}.', r.added, r.updated));
        await hooks.reload();
      },
      wrongApp: theirApp => { session = null; out.innerHTML = `<p class="lb-err">${esc(wrongApp(theirApp, false))}</p>`; },
      error: msg => { out.innerHTML = `<p class="lb-err">${esc(t(msg))}</p>`; },
    }, APP);
  };
  const input = $('.lb-recv-code', body);
  input.addEventListener('input', () => { const c = cleanCode(input.value); input.value = c.length > 3 ? formatCode(c) : c; });
  $('.lb-recv-form', body).addEventListener('submit', e => {
    e.preventDefault();
    const c = cleanCode(input.value);
    if (c.length !== CODE_LEN) { out.innerHTML = `<p class="lb-err">${esc(t('Codes have {} letters and numbers.', CODE_LEN))}</p>`; return; }
    go(c);
  });
  if (cleanCode(code0).length === CODE_LEN) setTimeout(() => go(cleanCode(code0)), 0);
  return openDialog({ title: t('Receive a library'), body, className: 'lb-send-dialog', actions: [{ label: t('Close'), value: null }], onOpen: (ov, a) => { api = a; } })
    .finally(() => session?.cancel());
}

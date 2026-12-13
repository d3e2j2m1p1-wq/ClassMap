// ═══════════════════════════════════════════════
//  ClassMap Slides: Send & receive. A deck (with its pictures, notes, comments and reactions)
//  goes to another device through the same locked transfer as the seating charts, Pixel and
//  Notes: a short code, two check words to compare, then the sender taps Send. The relay
//  only passes locked bytes along and keeps nothing. A deck sent back (with comments added,
//  say) replaces the copy here, which first goes into Version history.
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { $, el, esc, openDialog, toast } from './ui.js';
import { bundleDecks, readBundle, putAssetsFromBackup, saveDeck, listDecks, loadDeck, snapshot } from './store.js';
import { uid } from './model.js';
import { qrSVG } from './clicker.js';
import { CODE_LEN, CODE_MINUTES, cleanCode, formatCode, startReceiving, startSending, APPS } from '../share/transfer.js';

const APP = 'slides';
const link = code => `${location.origin}/slides/#receive=${code}`;
// the transfer's own messages, in this page's language
const say = msg => t(msg);
// "use the right app", from pieces that can be translated
function wrongApp(theirs, sending) {
  const them = APPS[theirs || 'seating'] || { name: 'another app', where: '' };
  return sending
    ? t('The other device is receiving in {}. Ask them to {}.', t(them.name), t(APPS.slides.where))
    : t('This was sent from {}, so it has to be received there. On this device, {}.', t(them.name), t(them.where));
}

export function sendDeck(deck) {
  const body = el('div', { class: 'sl-send' });
  body.innerHTML = `<p class="sl-send-busy"><span class="cm-orbit cm-orbit-sm" aria-hidden="true"></span>${esc(t('Getting a code…'))}</p>`;
  let session = null, ov = null;
  const paint = html => { body.innerHTML = html; };
  (async () => {
    const payload = await bundleDecks([deck]);
    session = startSending(payload, {
      code: (code, at) => paint(`<p>${esc(t('On the other device, open classmap.dev/slides and choose Receive, then type this code. Or scan it with a phone or iPad camera.'))}</p>
        <div class="sl-send-code"><div class="sl-send-qr">${qrSVG(link(code), 168)}</div><div><b class="sl-send-num">${esc(formatCode(code))}</b>
        <small>${esc(t('Works for {} minutes, for one device.', CODE_MINUTES))}</small><small>${esc(t('Until {}', new Date(at).toLocaleTimeString(document.documentElement.lang || 'en', { hour: 'numeric', minute: '2-digit' })))}</small></div></div>`),
      peer: (name, words) => {
        paint(`<p class="sl-send-peer"><b>${esc(name)}</b> ${esc(t('wants to receive “{}”.', deck.title || t('Untitled deck')))}</p>
          <p>${esc(t('Both screens should show:'))} <b class="sl-send-words">${esc(words)}</b></p>
          <p class="sl-send-hint">${esc(t("If they don't match, close this: someone else has the code."))}</p>
          <button type="button" class="sl-btn sl-btn-primary sl-send-go">${esc(t('Send'))}</button>`);
        $('.sl-send-go', body).addEventListener('click', async () => {
          paint(`<p>${esc(t('Sending…'))}</p><progress class="sl-send-bar" max="1" value="0"></progress>`);
          if (!await session.approve()) paint(`<p class="sl-share-err">${esc(t('The connection dropped. Try again.'))}</p>`);
        });
      },
      left: () => paint(`<p class="sl-share-err">${esc(t('The other device left. Close this and start again.'))}</p>`),
      progress: p => { const b = $('.sl-send-bar', body); if (b) b.value = p; },
      sent: () => paint(`<p class="sl-send-ok">${esc(t('Sent! “{}” is on the other device now.', deck.title || t('Untitled deck')))}</p>`),
      declined: theirApp => paint(`<p class="sl-share-err">${esc(theirApp ? wrongApp(theirApp, true) : t('They chose not to receive it.'))}</p>`),
      error: msg => paint(`<p class="sl-share-err">${esc(say(msg))}</p>`),
    }, APP);
  })().catch(() => paint(`<p class="sl-share-err">${esc(t("Something went wrong. Please try again."))}</p>`));
  return openDialog({ title: t('Send to another device'), body, className: 'sl-send-dlg', actions: [{ label: t('Close'), value: null }], onOpen: o => { ov = o; } })
    .finally(() => { session?.cancel(); void ov; });
}

// Receive: type a code (or arrive from the QR code's link). onOpen(id) opens the deck that came in.
export function receiveDeck(onOpen, code0 = '') {
  const body = el('div', { class: 'sl-send' });
  body.innerHTML = `<p>${esc(t('On the other device, open the deck and choose Share → Send to another device. Then type the code it shows.'))}</p>
    <form class="sl-recv-form"><label class="sl-field"><span>${esc(t('Code'))}</span><input class="sl-recv-code" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" placeholder="ABC-123" value="${esc(code0 ? formatCode(cleanCode(code0)) : '')}" autofocus></label>
    <button type="submit" class="sl-btn sl-btn-primary">${esc(t('Connect'))}</button></form><div class="sl-recv-out" aria-live="polite"></div>`;
  let session = null, closeDlg = null;
  const out = $('.sl-recv-out', body);
  const go = code => {
    session?.cancel();
    out.innerHTML = `<p class="sl-send-busy"><span class="cm-orbit cm-orbit-sm" aria-hidden="true"></span>${esc(t('Connecting…'))}</p>`;
    session = startReceiving(code, {
      connected: (name, words) => { out.innerHTML = `<p>${esc(t('Connected to {}.', name))} ${esc(t('Both screens should show:'))} <b class="sl-send-words">${esc(words)}</b></p><p>${esc(t('Waiting for them to tap Send…'))}</p><progress class="sl-send-bar" max="1" value="0"></progress>`; },
      progress: p => { const b = $('.sl-send-bar', out); if (b) b.value = p; },
      data: async payload => {
        try {
          const ids = await takeDecks(payload);
          closeDlg?.();
          if (ids.length) onOpen?.(ids[0]);
        } catch { out.innerHTML = `<p class="sl-share-err">${esc(t("What was sent isn't a ClassMap Slides deck."))}</p>`; }
      },
      wrongApp: theirApp => { session = null; out.innerHTML = `<p class="sl-share-err">${esc(wrongApp(theirApp, false))}</p>`; },
      error: msg => { out.innerHTML = `<p class="sl-share-err">${esc(say(msg))}</p>`; },
    }, APP);
  };
  const input = $('.sl-recv-code', body);
  input.addEventListener('input', () => { const c = cleanCode(input.value); input.value = c.length > 3 ? formatCode(c) : c; });
  $('.sl-recv-form', body).addEventListener('submit', e => {
    e.preventDefault();
    const c = cleanCode(input.value);
    if (c.length !== CODE_LEN) { out.innerHTML = `<p class="sl-share-err">${esc(t('Codes have {} letters and numbers.', CODE_LEN))}</p>`; return; }
    go(c);
  });
  if (cleanCode(code0).length === CODE_LEN) setTimeout(() => go(cleanCode(code0)), 0);
  return openDialog({ title: t('Receive a deck'), body, className: 'sl-send-dlg', actions: [{ label: t('Close'), value: null }],
    onOpen: o => { closeDlg = () => o.querySelector('.sl-dialog-x')?.click(); } }).finally(() => session?.cancel());
}

// Decks that arrived: new ones are added; one we already have can replace ours (kept in history) or sit beside it
async function takeDecks(payload) {
  const { decks, assets } = readBundle(payload);
  await putAssetsFromBackup(assets);
  const have = new Set((await listDecks()).map(m => m.id));
  const opened = [];
  for (const d of decks) {
    if (have.has(d.id)) {
      const v = await openDialog({
        title: t('You already have this deck'),
        body: `<p>${esc(t('“{}” is already on this device. Replace it with the copy that just came in? Yours stays in Version history.', d.title || t('Untitled deck')))}</p>`,
        actions: [{ label: t('Keep both'), value: 'both' }, { label: t('Replace mine'), kind: 'primary', value: 'replace' }],
      });
      if (v === 'replace') {
        await snapshot(await loadDeck(d.id), { force: true, why: 'received' }).catch(() => {});
        d.updatedAt = Date.now();
      } else if (v === 'both') { d.id = uid(); d.title = t('{} (received)', d.title || t('Untitled deck')); d.createdAt = d.updatedAt = Date.now(); }
      else continue;
    }
    await saveDeck(d);
    opened.push(d.id);
  }
  if (opened.length) toast(tn(opened.length, 'Received {} deck', 'Received {} decks'));
  return opened;
}

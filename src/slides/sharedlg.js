// ═══════════════════════════════════════════════
//  ClassMap Slides: Share. One place for every way a deck leaves this device:
//    • Send to another device (Send & receive, locked end to end)
//    • Download: PowerPoint, PDF, pictures, a web page, or a ClassMap file (optionally locked
//      with a password) — all made right here, nothing uploaded
//    • Google Drive (when it's set up): save the deck, or save it as Google Slides
//    • Print
//  On phones and iPads the finished file can go straight to the share sheet (Messages, Mail,
//  Google Classroom, AirDrop…).
// ═══════════════════════════════════════════════
import JSZip from 'jszip';
import { t, tn } from './i18n.js';
import { $, el, esc, ICONS, openDialog, download, toast, passwordBox } from './ui.js';
import { FORMATS } from './model.js';
import { encodeDecks, lockBytes } from './store.js';

const kb = n => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const canShareFiles = files => { try { return !!navigator.canShare?.({ files }); } catch { return false; } };

// opts = { cur (current slide), flush(), send(), drive: { ready, save(deck), saveAsSlides(deck, blob) } }
export function shareDialog(deck, opts = {}) {
  const f = FORMATS[deck.format] || FORMATS.slides16;
  const many = deck.slides.length > 1;
  const tile = (k, icon, name, sub, extra = '') => `<div class="sl-share-tile" data-k="${k}"><button type="button" class="sl-share-go">${icon}<b>${esc(name)}</b><small>${esc(sub)}</small></button>${extra}</div>`;
  const body = el('div', { class: 'sl-share' });
  body.innerHTML = `
    ${opts.send ? `<button type="button" class="sl-share-send" data-k="send">${ICONS.send}<span><b>${esc(t('Send to another device'))}</b><small>${esc(t('To your other devices, or to a colleague or student. Locked end to end; nothing is kept online.'))}</small></span></button>` : ''}
    <h3>${esc(t('Download'))}</h3>
    <div class="sl-share-grid">
      ${tile('pptx', ICONS.file, t('PowerPoint'), t('Editable in PowerPoint, Keynote and Google Slides'))}
      ${tile('pdf', ICONS.file, t('PDF'), t('To print or post. Its words stay searchable.'), `<label class="sl-share-opt"><input type="checkbox" class="opt-notes"> ${esc(t('With speaker notes'))}</label>`)}
      ${tile('png', ICONS.picture, t('Pictures (PNG)'), f.fixed && ['square', 'story', 'graphic'].includes(deck.format) ? t('Ready for social media and newsletters') : t('Each slide as a picture'), many ? `<label class="sl-share-opt"><input type="checkbox" class="opt-all" checked> ${esc(t('All slides'))}</label>` : '')}
      ${tile('web', ICONS.web, t('Web page'), t('One file for Google Classroom, Canvas or Google Sites'))}
      ${tile('file', ICONS.lock, t('ClassMap Slides file'), t('Opens in ClassMap Slides on any device, comments and all'), `<label class="sl-share-opt"><input type="checkbox" class="opt-lock"> ${esc(t('Lock with a password'))}</label>`)}
      ${tile('print', ICONS.print, t('Print'), t('One slide per page'))}
    </div>
    ${opts.drive ? `<h3>${esc(t('Google Drive'))}</h3><div class="sl-share-grid">
      ${tile('drive', ICONS.drive, t('Save to Google Drive'), t('A copy of this deck in your own Drive, to open on any device'))}
      ${tile('gslides', ICONS.drive, t('Save as Google Slides'), t('Made into a Google Slides presentation in your Drive'))}
    </div>` : ''}
    <div class="sl-share-out" hidden aria-live="polite"></div>`;
  const out = $('.sl-share-out', body);
  let busy = false;

  const working = msg => { out.hidden = false; out.innerHTML = `<p class="sl-share-busy"><span class="sl-spin" aria-hidden="true"></span>${esc(msg)}</p>`; };
  // a finished file (or several): Download, and Share where the device can
  const finished = (files, { label, copy } = {}) => {
    out.hidden = false;
    const total = files.reduce((n, x) => n + x.blob.size, 0);
    const shareable = files.map(x => new File([x.blob], x.name, { type: x.blob.type || 'application/octet-stream' }));
    out.innerHTML = `<p class="sl-share-done"><b>${esc(label || (files.length === 1 ? files[0].name : tn(files.length, '{} file', '{} files')))}</b> <span>${kb(total)}</span></p>
      <div class="sl-share-acts">
        <button type="button" class="sl-btn sl-btn-primary" data-o="download">${ICONS.download}<span>${esc(files.length > 1 ? t('Download (.zip)') : t('Download'))}</span></button>
        ${canShareFiles(shareable) ? `<button type="button" class="sl-btn sl-btn-ghost" data-o="share">${ICONS.share}<span>${esc(t('Share…'))}</span></button>` : ''}
        ${copy ? `<button type="button" class="sl-btn sl-btn-ghost" data-o="copy">${esc(t('Copy embed code'))}</button>` : ''}
      </div>
      ${copy ? `<p class="sl-share-hint">${esc(t('Google Sites: Insert → Embed → Embed code, then paste. Google Classroom and Canvas: attach the downloaded file.'))}</p>` : ''}`;
    out.onclick = async e => {
      const b = e.target.closest('[data-o]');
      if (!b) return;
      if (b.dataset.o === 'download') {
        if (files.length === 1) download(files[0].blob, files[0].name);
        else {
          const z = new JSZip();
          files.forEach(x => z.file(x.name, x.blob));
          download(await z.generateAsync({ type: 'blob' }), safe(deck.title, 'zip'));
        }
      }
      if (b.dataset.o === 'share') { try { await navigator.share({ files: shareable, title: deck.title || '' }); } catch { /* closed */ } }
      if (b.dataset.o === 'copy') { try { await navigator.clipboard.writeText(copy); toast(t('Embed code copied')); } catch { toast(t("Couldn't copy. Download the page and open it instead.")); } }
    };
    out.querySelector('[data-o="download"]').focus();
  };
  const failed = () => { out.hidden = false; out.innerHTML = `<p class="sl-share-err">${esc(t("Something went wrong making the file. Please try again."))}</p>`; };
  let safe = (s, ext) => s + '.' + ext;

  body.addEventListener('click', async e => {
    const go = e.target.closest('.sl-share-go, .sl-share-send');
    if (!go || busy) return;
    const k = go.closest('[data-k]').dataset.k;
    const ex = await import('./export.js');
    safe = ex.safeName;
    const progress = label => (n, of) => working(`${label} ${t('{} of {}', n + 1, of)}`);
    busy = true;
    body.classList.add('busy');
    out.hidden = true; out.innerHTML = '';
    try {
      await opts.flush?.();
      if (k === 'send') { ov?.querySelector('.sl-dialog-x')?.click(); opts.send(); return; }
      if (k === 'print') { working(t('Getting the slides ready to print…')); await ex.printDeck(deck); out.hidden = true; return; }
      if (k === 'pptx') {
        const blob = await ex.deckPPTX(deck, { t, onProgress: progress(t('Making the PowerPoint…')) });
        finished([{ blob, name: safe(deck.title, 'pptx') }]);
      }
      if (k === 'pdf') {
        ex.setNotesLabel(t('Speaker notes'));
        const blob = await ex.deckPDF(deck, null, { notes: $('.opt-notes', body).checked, onProgress: progress(t('Making the PDF…')) });
        finished([{ blob, name: safe(deck.title, 'pdf') }]);
      }
      if (k === 'png') {
        const all = !many || $('.opt-all', body).checked;
        const list = await ex.slidePNGs(deck, all ? null : [opts.cur || 0], { onProgress: progress(t('Making the pictures…')) });
        const base = safe(deck.title, 'png').replace(/\.png$/, '');
        finished(list.map((x, i) => ({ blob: x.blob, name: list.length === 1 ? `${base}${all ? '' : '-' + (x.index + 1)}.png` : `${base}-${String(i + 1).padStart(2, '0')}.png` })));
      }
      if (k === 'web') {
        working(t('Making the web page…'));
        const { deckWebPage } = await import('./webpage.js');
        const html = await deckWebPage(deck, { t });
        finished([{ blob: new Blob([html], { type: 'text/html' }), name: safe(deck.title, 'html') }], { copy: html });
      }
      if (k === 'file') {
        let bytes = await encodeDecks([deck]);
        if ($('.opt-lock', body).checked) {
          const pw = await passwordBox(t('Lock with a password'), { confirm: true, ok: t('Lock'), message: t("Whoever opens the file will need this password. ClassMap can't recover it if it's forgotten.") });
          if (!pw) return;
          working(t('Locking…'));
          bytes = await lockBytes(bytes, pw);
        }
        finished([{ blob: new Blob([bytes], { type: 'application/octet-stream' }), name: safe(deck.title, 'cmslides') }]);
      }
      if (k === 'drive') { working(t('Saving to Google Drive…')); await opts.drive.save(deck); out.hidden = true; }
      if (k === 'gslides') {
        const blob = await ex.deckPPTX(deck, { t, onProgress: progress(t('Making the PowerPoint…')) });
        working(t('Saving to Google Drive…'));
        await opts.drive.saveAsSlides(deck, blob);
        out.hidden = true;
      }
    } catch (err) {
      if (err?.message === 'cancelled') out.hidden = true; else { console.error(err); failed(); }
    } finally { busy = false; body.classList.remove('busy'); }
  });
  let ov = null;
  return openDialog({ title: t('Share or download'), body, className: 'sl-share-dlg', actions: [], onOpen: o => { ov = o; } });
}

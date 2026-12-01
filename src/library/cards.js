// ═══════════════════════════════════════════════
//  ClassMap Library: things to share or print.
//  • "Book of the week": a picture (1080 × 1350, the shape social posts and class pages use)
//    with the cover, title, author and level, drawn here in ClassMap's look. Download or share.
//  • A reading certificate for a student, printed on one page.
//  Both are made on this device.
// ═══════════════════════════════════════════════
import { t, tn, getLang } from './i18n.js';
import { $, el, esc, openDialog, download, toast } from './ui.js';
import { coverURL } from './store.js';
import { paletteFor, genreWord, today, fmtDay } from './common.js';

export const CARD_W = 1080, CARD_H = 1350;
const INK = '#2B1D1A', CREAM = '#FFF8EC', PAPER = '#F7EFDF', TEAL = '#0E8A9E', CORAL = '#F25F6B', AQUA = '#3FE0D0';

function wrap(g, text, maxW, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean), lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width <= maxW || !line) line = test;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…'; }
  return lines;
}
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
async function image(url) {
  if (!url) return null;
  const img = new Image();
  img.src = url;
  try { await img.decode(); return img; } catch { return null; }
}

// The Book of the week picture → a PNG Blob
export async function bookCard(b, { note = '' } = {}) {
  await Promise.all(['900 72px Nunito', '800 40px Nunito', '700 96px Caveat'].map(f => document.fonts?.load(f).catch(() => {})));
  const c = document.createElement('canvas');
  c.width = CARD_W; c.height = CARD_H;
  const g = c.getContext('2d');
  // paper, an ink frame, the teal band
  g.fillStyle = PAPER; g.fillRect(0, 0, CARD_W, CARD_H);
  g.fillStyle = INK; rr(g, 52, 52, CARD_W - 92, CARD_H - 92, 40); g.fill();
  g.fillStyle = CREAM; rr(g, 40, 40, CARD_W - 92, CARD_H - 92, 40); g.fill();
  g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
  g.save(); rr(g, 40, 40, CARD_W - 92, 190, [40, 40, 0, 0]); g.clip();
  g.fillStyle = TEAL; g.fillRect(40, 40, CARD_W - 92, 190); g.restore();
  g.beginPath(); g.moveTo(40, 230); g.lineTo(CARD_W - 52, 230); g.stroke();
  g.fillStyle = CREAM; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 104px Caveat, cursive';
  g.fillText(t('Book of the week'), CARD_W / 2 - 6, 142);
  g.fillStyle = AQUA; rr(g, CARD_W / 2 - 70, 196, 140, 10, 5); g.fill();

  // the cover, standing a little turned like on the shelf
  const cw = 380, ch = 570, cx = 110, cy = 300;
  g.fillStyle = INK; rr(g, cx + 16, cy + 16, cw, ch, 12); g.fill();
  const pic = b.cover ? await image(await coverURL(b.cover)) : null;
  g.save(); rr(g, cx, cy, cw, ch, 12); g.clip();
  if (pic) {
    const s = Math.max(cw / pic.width, ch / pic.height);
    g.drawImage(pic, cx + (cw - pic.width * s) / 2, cy + (ch - pic.height * s) / 2, pic.width * s, pic.height * s);
  } else {
    const [a, d] = paletteFor(b.title || '?');
    const grd = g.createLinearGradient(cx, cy, cx + cw, cy + ch); grd.addColorStop(0, a); grd.addColorStop(1, d);
    g.fillStyle = grd; g.fillRect(cx, cy, cw, ch);
    g.fillStyle = AQUA; rr(g, cx + 46, cy + 40, 70, 10, 5); g.fill();
    g.fillStyle = CREAM; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = '900 46px Nunito, sans-serif';
    wrap(g, b.title, cw - 80, 6).forEach((l, i) => g.fillText(l, cx + 46, cy + 130 + i * 54));
    g.font = '700 28px Nunito, sans-serif'; g.globalAlpha = 0.85;
    g.fillText(b.authors[0] || '', cx + 46, cy + ch - 40, cw - 80); g.globalAlpha = 1;
  }
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(cx, cy, 18, ch);
  g.restore();
  g.lineWidth = 5; g.strokeStyle = INK; rr(g, cx, cy, cw, ch, 12); g.stroke();

  // title, author, level and genres beside it
  const tx = 540, tw = CARD_W - 52 - tx - 50;
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = INK;
  g.font = '900 64px Nunito, sans-serif';
  const tl = wrap(g, b.title, tw, 5);
  let y = 360;
  tl.forEach(l => { g.fillText(l, tx, y); y += 74; });
  if (b.authors.length) { g.font = '800 38px Nunito, sans-serif'; g.fillStyle = '#5A4740'; wrap(g, t('by {}', b.authors.join(', ')), tw, 2).forEach(l => { g.fillText(l, tx, y + 10); y += 48; }); y += 20; }
  const chips = [b.level ? t('Level {}', b.level) : '', ...b.genres.slice(0, 3).map(genreWord)].filter(Boolean);
  g.font = '800 30px Nunito, sans-serif';
  let chx = tx;
  chips.forEach((label, i) => {
    const w = g.measureText(label).width + 44;
    if (chx + w > tx + tw) { chx = tx; y += 64; }
    g.fillStyle = i === 0 && b.level ? '#FDE68A' : '#CDEFF3';
    rr(g, chx, y, w, 50, 25); g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    g.fillStyle = INK; g.fillText(label, chx + 22, y + 35);
    chx += w + 14;
  });

  // a line from the teacher, in handwriting
  const words = note.trim();
  if (words) {
    g.fillStyle = '#FDE68A'; g.save(); g.translate(CARD_W / 2, 1050); g.rotate(-0.02);
    rr(g, -400, -70, 800, 160, 18); g.fill(); g.lineWidth = 4; g.strokeStyle = INK; g.stroke();
    g.fillStyle = INK; g.textAlign = 'center'; g.font = '700 58px Caveat, cursive';
    const nl = wrap(g, words, 720, 2);
    nl.forEach((l, i) => g.fillText(l, 0, (nl.length === 1 ? 18 : -10) + i * 58));
    g.restore();
  }
  // the corner
  g.textAlign = 'center'; g.fillStyle = '#8A746A'; g.font = '800 28px Nunito, sans-serif';
  g.fillText(t('From our class library · ClassMap Library'), CARD_W / 2 - 6, CARD_H - 96);
  return new Promise(res => c.toBlob(res, 'image/png'));
}

const fileName = (b, what) => `${what} - ${b.title}`.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80) + '.png';

export async function shareCard(b) {
  const body = el('div', { class: 'lb-card-box' }, `
    <div class="lb-card-preview"><span class="lb-msg">${esc(t('Drawing the card…'))}</span></div>
    <label class="lb-field"><span>${esc(t('A line from you (optional)'))}</span><input class="lb-card-note" maxlength="60" data-enter="1" placeholder="${esc(t('Our favourite this month!'))}"></label>`);
  let blob = null, url = '';
  const draw = async () => {
    blob = await bookCard(b, { note: $('.lb-card-note', body).value });
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    $('.lb-card-preview', body).innerHTML = `<img class="lb-card-img" src="${url}" width="${CARD_W}" height="${CARD_H}" alt="${esc(t('Book of the week: {}', b.title))}">`;
  };
  let timer = 0;
  $('.lb-card-note', body).addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(draw, 350); });
  const canShare = f => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
  await openDialog({
    title: t('Book of the week'), body, className: 'lb-card-dialog',
    onOpen: () => draw(),
    actions: [
      { label: t('Close'), value: null },
      { label: t('Share'), className: 'lb-card-share', onClick: async () => {
        if (!blob) return false;
        const f = new File([blob], fileName(b, t('Book of the week')), { type: 'image/png' });
        if (canShare(f)) { try { await navigator.share({ files: [f], title: b.title }); } catch { /* closed */ } }
        else { download(blob, f.name); toast(t('Downloaded. You can post it from your files.')); }
        return false;
      } },
      { label: t('Download'), kind: 'primary', onClick: async () => { if (!blob) return false; download(blob, fileName(b, t('Book of the week'))); return false; } },
    ],
  });
  if (url) URL.revokeObjectURL(url);
}

// ── The reading certificate ──
export function certificateHTML({ name, className = '', titles = [], count = 0, date = today() }) {
  const shown = titles.slice(0, 12);
  return `<div class="lb-cert">
    <div class="lb-cert-in">
      <p class="lb-cert-eyebrow">${esc(t('Reading certificate'))}</p>
      <h2 class="lb-cert-title">${esc(t('Super reader!'))}</h2>
      <p class="lb-cert-for">${esc(t('This certificate goes to'))}</p>
      <p class="lb-cert-name">${esc(name)}</p>
      <p class="lb-cert-what">${esc(tn(count, 'for finishing {} book', 'for finishing {} books'))}${className ? ' · ' + esc(className) : ''}</p>
      ${shown.length ? `<ol class="lb-cert-list">${shown.map(x => `<li>${esc(x)}</li>`).join('')}</ol>${titles.length > shown.length ? `<p class="lb-cert-more">${esc(tn(titles.length - shown.length, 'and {} more', 'and {} more'))}</p>` : ''}` : ''}
      <div class="lb-cert-foot"><span><b>${esc(fmtDay(date))}</b><i>${esc(t('Date'))}</i></span><span><b></b><i>${esc(t('Teacher'))}</i></span></div>
    </div></div>`;
}
// Opens a preview; Print puts it alone on the page
export async function certificate(info) {
  const body = el('div', { class: 'lb-cert-box' }, `<div class="lb-cert-preview">${certificateHTML(info)}</div>`);
  await openDialog({
    title: t('Reading certificate'), body, className: 'lb-cert-dialog',
    actions: [{ label: t('Close'), value: null }, { label: t('Print'), kind: 'primary', onClick: () => { printCertificate(info); return false; } }],
  });
}
export function printCertificate(info) {
  document.querySelector('.lb-print-only')?.remove();
  const sheet = el('div', { class: 'lb-print-only', lang: getLang() }, certificateHTML(info));
  document.body.append(sheet);
  document.body.classList.add('lb-printing');
  const done = () => { document.body.classList.remove('lb-printing'); sheet.remove(); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done);
  print();
}

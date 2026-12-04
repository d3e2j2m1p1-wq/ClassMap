// ═══════════════════════════════════════════════
//  ClassMap Slides: any size, and Magic Resize (Slides 13).
//    SIZES: ready-made sizes for slides, print and screens; or your own width × height in inches,
//      centimetres, millimetres or pixels.
//    pickSize(): the size window. With { resize: true } it also asks: a resized copy or this deck,
//      and whether freeform slides keep their layout together (fit) or spread to fill the new shape.
//    resizeDeck(deck, target, mode): freeform blocks move and scale to the new size; text scales too.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { $, $$, el, esc, openDialog } from './ui.js';
import { FORMATS, UNITS, fixSize, fmtOf, physicalPx, uid, fixDeck } from './model.js';
import { backToGrid } from './freeform.js';

// [id, name, width, height, unit] (built-in formats use their own key as the id)
export const SIZES = [
  ['Slides', [['slides16', 'Slides 16:9', 13.333, 7.5, 'in'], ['slides4', 'Slides 4:3', 10.667, 8, 'in'], ['wide1610', 'Slides 16:10', 1280, 800, 'px']]],
  ['Print', [
    ['letter', 'Letter', 8.5, 11, 'in'], ['letter-l', 'Letter, landscape', 11, 8.5, 'in'], ['a4', 'A4', 210, 297, 'mm'], ['a4-l', 'A4, landscape', 297, 210, 'mm'],
    ['a5', 'A5', 148, 210, 'mm'], ['half', 'Half letter', 5.5, 8.5, 'in'], ['tabloid', 'Poster 11 × 17', 11, 17, 'in'], ['poster', 'Poster 18 × 24', 18, 24, 'in'],
    ['certificate', 'Certificate', 11, 8.5, 'in'], ['postcard', 'Postcard', 6, 4, 'in'], ['bookmark', 'Bookmark', 2, 6, 'in'], ['nametag', 'Name tag', 4, 3, 'in'],
    ['flashcard', 'Index card', 5, 3, 'in'], ['sign', 'Door sign', 8.5, 5.5, 'in'],
  ]],
  ['Screens and social', [['square', 'Square (social)', 1080, 1080, 'px'], ['graphic', 'Graphic', 1080, 1350, 'px'], ['story', 'Story (social)', 1080, 1920, 'px'],
    ['youtube', 'Video thumbnail', 1280, 720, 'px'], ['banner', 'Web banner', 1500, 500, 'px'], ['screen', 'Classroom screen', 1920, 1080, 'px']]],
];
const BUILT_IN = new Set(Object.keys(FORMATS));
const ALL = SIZES.flatMap(([, list]) => list);
const UNIT_NAMES = [['in', 'inches'], ['cm', 'cm'], ['mm', 'mm'], ['px', 'pixels']];

// A size → what a deck needs: { format } for a built-in one, { format: 'custom', size } otherwise
export function targetOf(id, custom) {
  if (BUILT_IN.has(id)) return { format: id };
  const p = ALL.find(x => x[0] === id);
  const z = p ? fixSize({ pw: p[2], ph: p[3], unit: p[4], name: p[1] }) : fixSize(custom);
  return z ? { format: 'custom', size: z } : null;
}
const nice = v => String(Math.round(v * 100) / 100);
export function sizeText(deck) {
  if (deck.format === 'custom' && deck.size) {
    const z = deck.size, u = z.unit === 'in' ? ' in' : z.unit === 'px' ? ' px' : ' ' + z.unit;
    return `${z.name ? t(z.name) + ' · ' : ''}${nice(z.pw)} × ${nice(z.ph)}${u}`;
  }
  const p = ALL.find(x => x[0] === deck.format);
  return p ? t(p[1]) : t('Slides 16:9');
}
// Just the name (Poster 18 × 24), or the measurements for your own size
export const sizeName = deck => (deck.format === 'custom' && deck.size?.name ? t(deck.size.name) : deck.format === 'custom' ? sizeText(deck) : sizeText(deck));
const sameSize = (a, b) => a.format === b.format && (a.format !== 'custom' || (a.size.pw === b.size.pw && a.size.ph === b.size.ph && a.size.unit === b.size.unit));

// ── Move a deck to a new size ──
// mode 'fit': freeform slides keep their layout together, scaled to fit and centred;
// 'fill': things spread out to the new edges (each keeps its own size, scaled to fit).
export function resizeDeck(deck, target, mode = 'fit') {
  const from = fmtOf(deck);
  const next = { ...deck, format: target.format, size: target.size };
  const to = fmtOf(next);
  for (const s of deck.slides) {
    if (!s.free) continue;
    if (!to.fixed) { backToGrid(s); continue; }
    const sx = to.w / from.w, sy = to.h / from.h, k = Math.min(sx, sy);
    const ox = mode === 'fit' ? (to.w - from.w * k) / 2 : 0, oy = mode === 'fit' ? (to.h - from.h * k) / 2 : 0;
    for (const b of s.blocks) {
      if (b.box) {
        const cx = b.box.x + b.box.w / 2;   // 'fill' keeps each block's middle at the same share of the width
        const x = mode === 'fit' ? b.box.x * k + ox : cx * sx - (b.box.w * k) / 2;
        b.box = { ...b.box, x: Math.round(x), y: Math.round(mode === 'fit' ? b.box.y * k + oy : b.box.y * sy), w: Math.max(40, Math.round(b.box.w * k)) };
      }
      // words get bigger or smaller with the rest (30 px × fs; body text starts at about 26 px)
      if (Math.abs(k - 1) > 0.02 && ['text', 'shape', 'card', 'toggle', 'tabs', 'sources'].includes(b.type)) {
        const base = b.fs || (26 / 30) * (b.style?.size || 1);
        b.fs = Math.round(base * k * 100) / 100;
        if (b.style?.size) { delete b.style.size; if (!Object.keys(b.style).length) delete b.style; }
      }
    }
  }
  deck.format = target.format;
  if (target.format === 'custom') deck.size = target.size; else delete deck.size;
  return deck;
}
export function resizedCopy(deck, target, mode) {
  const d = fixDeck(structuredClone(deck));
  d.id = uid();
  d.createdAt = d.updatedAt = Date.now();
  delete d.template;
  resizeDeck(d, target, mode);
  d.title = `${deck.title || t('Untitled deck')} (${sizeName(d)})`;
  return d;
}

// ── The size window ──
// opts.current: a deck (to mark its size). opts.resize: also ask copy / this deck and fit / fill.
export function pickSize({ current = null, resize = false, title = t('Any size') } = {}) {
  const body = el('div', { class: 'sl-sizes' });
  const cur = current ? { format: current.format, size: current.size } : null;
  const isCur = id => cur && (cur.format === id || (cur.format === 'custom' && cur.size?.name && ALL.find(x => x[0] === id)?.[1] === cur.size.name));
  const pic = (w, h) => { const k = 34 / Math.max(w, h); return `<span class="sl-size-pic" style="width:${Math.max(6, Math.round(w * k))}px;height:${Math.max(6, Math.round(h * k))}px"></span>`; };
  const px = ([, , w, h, u]) => [w * UNITS[u], h * UNITS[u]];
  const dims = ([, , w, h, u]) => `${nice(w)} × ${nice(h)} ${u === 'in' ? 'in' : u}`;
  const cz = cur?.format === 'custom' ? cur.size : null;
  body.innerHTML = `${SIZES.map(([g, list]) => `<h4>${esc(t(g))}</h4><div class="sl-size-grid" role="radiogroup" aria-label="${esc(t(g))}">${list.map(p => `<button type="button" role="radio" class="sl-size" data-size="${p[0]}" aria-checked="${!!isCur(p[0])}">${pic(...px(p))}<b>${esc(t(p[1]))}</b><small>${esc(dims(p))}</small></button>`).join('')}</div>`).join('')}
    <h4>${esc(t('Your own size'))}</h4>
    <div class="sl-size-own">
      <label><span>${esc(t('Width'))}</span><input type="number" class="sz-w" min="0.1" step="any" value="${cz ? cz.pw : 8.5}"></label>
      <button type="button" class="sl-icon-btn sz-swap" aria-label="${esc(t('Swap width and height'))}" title="${esc(t('Swap width and height'))}">⇄</button>
      <label><span>${esc(t('Height'))}</span><input type="number" class="sz-h" min="0.1" step="any" value="${cz ? cz.ph : 11}"></label>
      <label><span>${esc(t('Unit'))}</span><select class="sz-u">${UNIT_NAMES.map(([v, l]) => `<option value="${v}" ${(cz?.unit || 'in') === v ? 'selected' : ''}>${esc(t(l))}</option>`).join('')}</select></label>
      <button type="button" class="sl-btn sl-btn-ghost sz-own" role="radio" aria-checked="false">${esc(t('Use this size'))}</button>
    </div>
    <p class="sl-size-same" role="alert" hidden>${esc(t('That is the size this deck already has. Pick another one.'))}</p>
    <p class="sl-size-err" role="alert" hidden>${esc(t('Use a size from half an inch to 5 metres, no more than 5 times as long as it is wide.'))}</p>
    ${resize ? `<div class="sl-size-how">
      <fieldset><legend>${esc(t('Freeform slides'))}</legend>
        <label class="sl-check"><input type="radio" name="sz-mode" value="fit" checked> ${esc(t('Keep each slide together, scaled to fit'))}</label>
        <label class="sl-check"><input type="radio" name="sz-mode" value="fill"> ${esc(t('Spread things out to the new edges'))}</label></fieldset>
      <fieldset><legend>${esc(t('Where'))}</legend>
        <label class="sl-check"><input type="radio" name="sz-how" value="copy" checked> ${esc(t('Make a resized copy (this deck stays as it is)'))}</label>
        <label class="sl-check"><input type="radio" name="sz-how" value="this"> ${esc(t('Resize this deck'))}</label></fieldset>
      <p class="sl-st-note">${esc(t('Slides with a layout rearrange themselves. Freeform slides move and scale their blocks.'))}</p>
    </div>` : ''}`;
  let picked = null;
  const mark = b => { $$('[role="radio"]', body).forEach(x => x.setAttribute('aria-checked', String(x === b))); };
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-size]');
    if (b) { picked = targetOf(b.dataset.size); mark(b); $('.sl-size-err', body).hidden = true; $('.sl-size-same', body).hidden = true; return; }
    if (e.target.closest('.sz-swap')) { const w = $('.sz-w', body), h = $('.sz-h', body); [w.value, h.value] = [h.value, w.value]; return; }
    if (e.target.closest('.sz-own')) {
      picked = targetOf('', { pw: +$('.sz-w', body).value, ph: +$('.sz-h', body).value, unit: $('.sz-u', body).value, name: '' });
      $('.sl-size-err', body).hidden = !!picked;
      mark(picked ? e.target.closest('.sz-own') : null);
    }
  });
  let out = null;
  return openDialog({
    title, body, className: 'sl-wide-dialog sl-size-dialog',
    actions: [{ label: t('Cancel'), value: null }, { label: resize ? t('Resize') : t('Use this size'), kind: 'primary', onClick: () => {
      if (!picked) {   // nothing new picked: the typed size, if it was changed, else the current one
        const own = $('.sz-own', body);
        if (own.getAttribute('aria-checked') !== 'true' && cur) picked = { ...cur };
      }
      if (!picked) { $('.sl-size-err', body).hidden = false; return false; }
      if (resize && cur && sameSize(picked, cur)) { $('.sl-size-err', body).hidden = true; $('.sl-size-same', body).hidden = false; picked = null; return false; }
      out = { ...picked, mode: $('[name="sz-mode"]:checked', body)?.value || 'fit', how: $('[name="sz-how"]:checked', body)?.value || 'copy' };
    } }],
  }).then(() => out);
}
export { physicalPx };

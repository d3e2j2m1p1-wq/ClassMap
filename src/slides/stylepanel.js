// ═══════════════════════════════════════════════
//  ClassMap Slides: the Style panel (Slides 10), beside the slide like Animate.
//    Nothing picked: font pairings for the whole deck.
//    A block picked: text presets, font and size, text effects, text on an arc, fill (colour,
//    gradient, pattern, picture), border, corners, see-through, shadow, and "Reset the look".
//    A line or a connector: its ends, dashes, colour and thickness (and, for a connector, its route).
//    A picture (Slides 11): crop, shape, filters, adjust and the photo tools first (photopanel.js).
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { esc, $, $$ } from './ui.js';
import { getTheme, FONTS, FONT_GROUPS, PAIRINGS, fontCSS } from './themes.js';
import { TEXT_FX, SHADOWS, PATTERNS, NAMED, cssColor, LINE_ENDS, ROUTES } from './style.js';
import { photoSections, paintPhotoPreviews, wirePhoto } from './photopanel.js';

const TEXTY = new Set(['text', 'card', 'sticky', 'toggle', 'shape', 'tabs', 'button', 'sources']);
const FILLABLE = new Set(['text', 'card', 'toggle', 'tabs', 'shape', 'image', 'icon', 'chart', 'diagram', 'table', 'button', 'sources', 'timer', 'picker', 'tally', 'flashcards']);
const COLOR_LABEL = { accent: 'Accent', ink: 'Main text colour', teal: 'Accent 1', coral: 'Accent 2', amber: 'Accent 3', green: 'Accent 4', white: 'White', black: 'Black' };
export const PRESETS = [
  ['Big title', { font: 'Bebas Neue', size: 1.7 }],
  ['Headline', { font: 'Abril Fatface', size: 1.3 }],
  ['Handwritten', { font: 'Caveat', size: 1.35 }],
  ['Marker', { font: 'Permanent Marker', size: 1.15 }],
  ['Neon sign', { font: 'Lobster', size: 1.3, fx: { k: 'neon', c: 'coral', a: 60 } }],
  ['Sticker', { font: 'Fredoka', size: 1.3, fx: { k: 'outline', c: 'white', a: 70 }, sh: 'soft' }],
  ['Quote', { font: 'Playfair Display', size: 1.15 }],
  ['Chalk', { font: 'Amatic SC', size: 1.5, fx: { k: 'glow', c: 'white', a: 30 } }],
];

const swatches = (deck, attr, cur, { none = false } = {}) => {
  const th = getTheme(deck);
  const real = c => (c === 'accent' ? th.accent : c === 'white' ? '#FFFFFF' : c === 'black' ? '#111111' : th.palette?.[c] || th.fg);
  const custom = /^#/.test(cur || '') ? cur : '';
  return `<div class="sl-st-swatches" role="group">${none ? `<button type="button" class="sl-st-sw none" data-${attr}="" aria-pressed="${!cur}" aria-label="${esc(t('None'))}" title="${esc(t('None'))}"></button>` : ''}${
    NAMED.map(c => `<button type="button" class="sl-st-sw" style="--c:${real(c)}" data-${attr}="${c}" aria-pressed="${cur === c}" aria-label="${esc(t(COLOR_LABEL[c]))}" title="${esc(t(COLOR_LABEL[c]))}"></button>`).join('')}${(deck.brand?.colors || []).length ? `<span class="sl-st-brand" title="${esc(deck.brand.name || t('Brand kit'))}">${deck.brand.colors.map((c, i) => `<button type="button" class="sl-st-sw" style="--c:${c}" data-${attr}="${c}" aria-pressed="${String(cur).toUpperCase() === c.toUpperCase()}" aria-label="${esc(t('Brand colour {}', i + 1))}" title="${esc(t('Brand colour {}', i + 1))}"></button>`).join('')}</span>` : ''}
    <input type="color" class="sl-st-hex" data-hex="${attr}" value="${custom || '#0E8A9E'}" aria-label="${esc(t('Another colour'))}" title="${esc(t('Another colour'))}"></div>`;
};
const seg = (attr, list, cur) => `<div class="sl-st-seg" role="group">${list.map(([v, l]) => `<button type="button" data-${attr}="${esc(v)}" aria-pressed="${(cur || '') === v}">${esc(t(l))}</button>`).join('')}</div>`;
const opts = (list, v) => list.map(([k, l]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t(l))}</option>`).join('');
const range = (f, v, min, max, step, label) => `<label class="sl-st-row"><span>${esc(t(label))}</span><input type="range" data-r="${f}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${esc(t(label))}"></label>`;

export function paintStyle(box, deck, slide, sel) {
  const b = sel && slide.blocks.find(x => x.id === sel);
  if (!b) {
    const fp = deck.fonts || {};
    box.innerHTML = `<h3>${esc(t('Style'))}</h3>
      <p class="sl-st-note">${esc(t('Pick something on the slide to change how it looks: its font, colours, border, corners, shadow and text effects.'))}</p>
      <section class="sl-st-sec"><h4>${esc(t('Fonts for this deck'))}</h4>
        <div class="sl-st-pairs">${PAIRINGS.map(([n, h, bd]) => `<button type="button" data-pair="${esc(n)}" aria-pressed="${fp.h === h && fp.b === bd}"><b style="font-family:${fontCSS(h)}">${esc(t(n))}</b><small style="font-family:${fontCSS(bd)}">${esc(h === bd ? h : h + ' + ' + bd)}</small></button>`).join('')}</div>
        <button type="button" class="sl-link-btn" data-pair="" ${deck.fonts ? '' : 'hidden'}>${esc(t("Use the theme's fonts"))}</button>
      </section>`;
    return;
  }
  const s = b.style || {};
  const sh = [];
  sh.push(`<h3>${esc(t('Style'))}</h3>`);
  if (b.type === 'connector' || (b.type === 'shape' && b.shape === 'line')) {
    const cn = b.type === 'connector';
    sh.push(`<section class="sl-st-sec"><h4>${esc(cn ? t('Connector') : t('Line'))}</h4>
      ${cn ? `<div class="sl-st-row"><span>${esc(t('Route'))}</span>${seg('route', ROUTES, b.route || 'straight')}</div>` : ''}
      <label class="sl-field"><span>${esc(t('Start'))}</span><select data-end="tail">${opts(LINE_ENDS, b.tail || 'none')}</select></label>
      <label class="sl-field"><span>${esc(t('End'))}</span><select data-end="head">${opts(LINE_ENDS, b.head || (cn ? 'arrow' : 'none'))}</select></label>
      <div class="sl-st-row"><span>${esc(t('Line'))}</span>${seg('dash', [['', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']], b.dash || '')}</div>
      <div class="sl-st-row"><span>${esc(t('Colour'))}</span>${swatches(deck, 'linec', b.line || 'ink')}</div>
      ${range('lw', b.lw || 4, 1, 24, 1, 'Thickness')}
      ${range('op', Math.round((s.op || 1) * 100), 10, 100, 5, 'See-through')}
    </section>`);
    box.innerHTML = sh.join('');
    return;
  }
  if (TEXTY.has(b.type)) {
    sh.push(`<section class="sl-st-sec"><h4>${esc(t('Text presets'))}</h4><div class="sl-st-presets">${PRESETS.map(([n, p]) => `<button type="button" data-preset="${esc(n)}" class="${p.fx ? 'sl-fx sl-fx-' + p.fx.k : ''}" style="font-family:${fontCSS(p.font)};font-size:1.15rem;${p.fx ? `--fx-c:${cssColor(p.fx.c)};--fx-a:${p.fx.a / 100}` : ''}"><span class="fx">${esc(t(n))}</span></button>`).join('')}</div></section>`);
    sh.push(`<section class="sl-st-sec"><h4>${esc(t('Font'))}</h4>
      <div class="sl-st-fonts" role="listbox" aria-label="${esc(t('Font'))}"><button type="button" data-font="" aria-pressed="${!s.font}">${esc(t("Theme's font"))}</button>${FONT_GROUPS.map(([g, names]) => `<h5>${esc(t(g))}</h5>${names.map(n => `<button type="button" data-font="${esc(n)}" aria-pressed="${s.font === n}" style="font-family:${fontCSS(n)}">${esc(n)}</button>`).join('')}`).join('')}</div>
      ${range('size', Math.round((s.size || 1) * 100), 40, 400, 5, 'Size')}
    </section>`);
    sh.push(`<section class="sl-st-sec"><h4>${esc(t('Text effect'))}</h4>
      <div class="sl-st-fx">${TEXT_FX.map(([k, l]) => `<button type="button" data-fx="${k}" class="sl-fx-${k}" aria-pressed="${(s.fx?.k || 'none') === k}"><b class="fx">Aa</b><span>${esc(t(l))}</span></button>`).join('')}</div>
      ${s.fx ? `<div class="sl-st-row"><span>${esc(t('Colour'))}</span>${swatches(deck, 'fxc', s.fx.c)}</div>${range('fxa', s.fx.a ?? 50, 0, 100, 5, 'Strength')}` : ''}
      ${b.type === 'text' ? `${range('curve', s.curve || 0, -100, 100, 5, 'Curve')}<p class="sl-st-note">${esc(t('Curve bends the first line of the text into an arc. Tap the text to change the words.'))}</p>` : ''}
    </section>`);
  }
  if (b.type === 'image') sh.push(photoSections(b));
  if (FILLABLE.has(b.type) || b.type === 'video' || b.type === 'embed') {
    const f = s.fill;
    const kinds = [['', 'None'], ['color', 'Colour'], ['linear', 'Gradient'], ['radial', 'Glow'], ['pattern', 'Pattern'], ...(b.type === 'shape' || b.type === 'card' || b.type === 'text' ? [['image', 'Picture']] : [])];
    sh.push(`<section class="sl-st-sec"><h4>${esc(b.type === 'image' ? t('Picture frame') : t('Fill'))}</h4>
      ${b.type === 'image' ? '' : `<div class="sl-st-row">${seg('fillk', kinds, f?.k || '')}</div>
      ${f && f.k !== 'image' ? `<div class="sl-st-row"><span>${esc(f.k === 'color' ? t('Colour') : t('From'))}</span>${swatches(deck, 'f1', f.c)}</div>` : ''}
      ${f && ['linear', 'radial', 'pattern'].includes(f.k) ? `<div class="sl-st-row"><span>${esc(t('To'))}</span>${swatches(deck, 'f2', f.c2)}</div>` : ''}
      ${f?.k === 'linear' ? range('fa', f.a ?? 135, 0, 360, 15, 'Angle') : ''}
      ${f?.k === 'pattern' ? `<div class="sl-st-row">${seg('pat', PATTERNS, f.p)}</div>` : ''}
      ${f?.k === 'image' ? `<button type="button" class="sl-btn sl-btn-ghost" data-act="fill-pic">${esc(t('Choose a picture…'))}</button>` : ''}`}
      <div class="sl-st-row"><span>${esc(t('Border'))}</span>${swatches(deck, 'bdc', s.bd?.c, { none: true })}</div>
      ${s.bd ? `${range('bdw', s.bd.w, 1, 24, 1, 'Thickness')}<div class="sl-st-row"><span></span>${seg('bdd', [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']], s.bd.d)}</div>` : ''}
      ${b.type === 'shape' && !['rect', 'roundRect'].includes(b.shape || 'rect') ? '' : range('r', b.type === 'shape' ? (s.r || 0) : (s.r || 0), 0, b.type === 'shape' ? 100 : 120, 2, 'Corners')}
      ${range('op', Math.round((s.op || 1) * 100), 10, 100, 5, 'See-through')}
      <div class="sl-st-row"><span>${esc(t('Shadow'))}</span>${seg('sh', SHADOWS, s.sh || '')}</div>
    </section>`);
  }
  if (b.style) sh.push(`<button type="button" class="sl-link-btn" data-act="reset">${esc(t('Reset the look'))}</button>`);
  box.innerHTML = sh.join('');
  if (b.type === 'image') paintPhotoPreviews(box);
}

// change(fn, live): fn(block or deck) as an Undo step (live: while a slider moves, one step for the whole drag)
export function wireStyle(box, { getDeck, getSlide, getSel, change, changeDeck, pickPicture, photoTool }) {
  const blk = () => getSlide().blocks.find(x => x.id === getSel());
  const st = b => (b.style ||= {});
  const tidy = b => { if (b.style && !Object.keys(b.style).length) delete b.style; };
  const set = (fn, live = false) => change(b => { fn(b); tidy(b); }, live);
  wirePhoto(box, { blk, set: (fn, live = false) => change(fn, live), tool: k => photoTool?.(k) });
  box.addEventListener('input', e => {
    const r = e.target.dataset.r;
    const v = +e.target.value;
    if (r) {
      const b = blk(); if (!b) return;
      const conn = b.type === 'connector' || (b.type === 'shape' && b.shape === 'line');
      set(x => {
        const s = st(x);
        if (r === 'size') { if (v === 100) delete s.size; else s.size = v / 100; }
        if (r === 'fxa' && s.fx) s.fx.a = v;
        if (r === 'curve') { if (v) s.curve = v; else delete s.curve; }
        if (r === 'fa' && s.fill) s.fill.a = v;
        if (r === 'bdw' && s.bd) s.bd.w = v;
        if (r === 'r') { if (v) s.r = v; else delete s.r; }
        if (r === 'op') { if (v >= 100) delete s.op; else s.op = v / 100; }
        if (r === 'lw' && conn) x.lw = v;
      }, true);
      return;
    }
    const hx = e.target.dataset.hex;
    if (hx) pick(hx, e.target.value.toUpperCase());
  });
  box.addEventListener('change', e => {
    const end = e.target.dataset.end;
    if (end) set(x => { x[end] = e.target.value; });
    if (e.target.dataset.r || e.target.dataset.hex || e.target.dataset.pr || e.target.dataset.pa) change(() => {}, false, true);   // the drag is over: one Undo step, and the panel redraws
  });
  function pick(attr, c) {
    set(x => {
      const s = st(x);
      if (attr === 'f1' && s.fill) s.fill.c = c;
      if (attr === 'f2' && s.fill) s.fill.c2 = c;
      if (attr === 'fxc' && s.fx) s.fx.c = c;
      if (attr === 'bdc') { if (!c) delete s.bd; else s.bd = { w: 4, d: 'solid', ...s.bd, c }; }
      if (attr === 'linec') x.line = c || 'ink';
    }, true);
  }
  box.addEventListener('click', async e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const d = btn.dataset;
    if (d.pair !== undefined) {
      const p = PAIRINGS.find(([n]) => n === d.pair);
      return changeDeck(dk => { if (p) dk.fonts = { h: p[1], b: p[2] }; else delete dk.fonts; }, p ? t('Fonts: {}', t(p[0])) : '');
    }
    for (const a of ['f1', 'f2', 'fxc', 'bdc', 'linec']) if (d[a] !== undefined) { pick(a, d[a]); change(() => {}, false, true); return; }
    if (d.preset) {
      const p = PRESETS.find(([n]) => n === d.preset)?.[1];
      return set(x => { const s = st(x); s.font = p.font; if (x.fs) x.fs *= p.size / (s.size || 1); else s.size = p.size; if (p.fx) s.fx = { ...p.fx }; else delete s.fx; if (p.sh) s.sh = p.sh; });
    }
    if (d.font !== undefined) return set(x => { const s = st(x); if (d.font) s.font = d.font; else delete s.font; });
    if (d.fx) return set(x => { const s = st(x); if (d.fx === 'none') delete s.fx; else s.fx = { c: 'accent', a: 50, ...s.fx, k: d.fx }; });
    if (d.fillk !== undefined) {
      if (d.fillk === 'image') {
        const asset = await pickPicture();
        if (!asset) return;
        return set(x => { st(x).fill = { k: 'image', asset }; });
      }
      return set(x => { const s = st(x); if (!d.fillk) delete s.fill; else s.fill = { c: s.fill?.c || 'accent', c2: s.fill?.c2 || 'white', a: s.fill?.a ?? 135, p: s.fill?.p || 'dots', ...(s.fill?.asset ? {} : {}), k: d.fillk }; if (s.fill && s.fill.k === 'color') { delete s.fill.c2; delete s.fill.a; delete s.fill.p; } });
    }
    if (d.act === 'fill-pic') { const asset = await pickPicture(); if (asset) set(x => { st(x).fill = { k: 'image', asset }; }); return; }
    if (d.pat) return set(x => { if (x.style?.fill) x.style.fill.p = d.pat; });
    if (d.bdd) return set(x => { if (x.style?.bd) x.style.bd.d = d.bdd; });
    if (d.sh !== undefined) return set(x => { const s = st(x); if (d.sh) s.sh = d.sh; else delete s.sh; });
    if (d.route) return set(x => { x.route = d.route; });
    if (d.dash !== undefined) return set(x => { if (d.dash) x.dash = d.dash; else delete x.dash; });
    if (d.act === 'reset') return set(x => { delete x.style; });
  });
  void $; void $$; void getDeck; void FONTS;
}

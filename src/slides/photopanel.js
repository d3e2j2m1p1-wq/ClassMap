// ═══════════════════════════════════════════════
//  ClassMap Slides: the photo part of the Style panel (Slides 11), when a picture is picked.
//    Crop (shape of the crop, zoom, where it sits, flip), Shape (circle, heart, star…),
//    Filters (12, each shown on the picture itself), Adjust (7 sliders), and the tools:
//    Remove background and Make bigger (on this device), Put the original back, Replace.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { esc } from './ui.js';
import { assetURL } from './store.js';
import { ASPECTS, MASKS, FILTERS, ADJUST, photoLook } from './photo.js';

// Shapes that look right only when the crop is square (picked for you when it isn't cropped yet)
const ROUND = new Set(['circle', 'squircle', 'blob', 'heart', 'star', 'burst', 'hexagon', 'diamond']);
const LICENSE = { cc0: 'CC0 (no rights reserved)', pdm: 'Public domain' };

const rng = (attr, k, v, min, max, label) => `<label class="sl-st-row"><span>${esc(t(label))}</span><input type="range" data-${attr}="${k}" min="${min}" max="${max}" step="1" value="${v}" aria-label="${esc(t(label))}"></label>`;
const preview = (b, look) => `<span class="sl-ph-pv"><img data-pv-asset="${esc(b.asset || '')}" alt="" style="${look.filter ? `filter:${look.filter}` : ''}">${look.tint ? `<i style="background:${look.tint};mix-blend-mode:soft-light"></i>` : ''}${look.over ? `<i style="background:${look.over}"></i>` : ''}</span>`;

export const photoState = { busy: '' };   // a tool that's working ('bg' or 'big')
export function photoSections(b) {
  const busy = photoState.busy;
  const p = b.photo || {}, adj = p.adj || {};
  const out = [];
  out.push(`<section class="sl-st-sec sl-ph"><h4>${esc(t('Crop'))}</h4>
    <div class="sl-st-row">${`<div class="sl-st-seg" role="group" aria-label="${esc(t('Crop'))}">${ASPECTS.map(([v, l]) => `<button type="button" data-ar="${v}" aria-pressed="${(p.ar || '') === v}">${esc(t(l))}</button>`).join('')}</div>`}</div>
    ${rng('pr', 'z', Math.round((p.z || 1) * 100), 100, 300, 'Zoom')}
    ${p.ar || p.z > 1 ? rng('pr', 'x', p.x ?? 50, 0, 100, 'Left and right') + rng('pr', 'y', p.y ?? 50, 0, 100, 'Up and down') : ''}
    <div class="sl-st-row"><span>${esc(t('Flip'))}</span><div class="sl-st-seg" role="group" aria-label="${esc(t('Flip'))}">
      <button type="button" data-flip="h" aria-pressed="${!!p.flip?.includes('h')}">${esc(t('Left to right'))}</button>
      <button type="button" data-flip="v" aria-pressed="${!!p.flip?.includes('v')}">${esc(t('Upside down'))}</button></div></div>
  </section>`);
  out.push(`<section class="sl-st-sec sl-ph"><h4>${esc(t('Shape'))}</h4>
    <div class="sl-ph-masks" role="group" aria-label="${esc(t('Shape'))}">${MASKS.map(([id, l, d]) => `<button type="button" data-mask="${id}" aria-pressed="${(p.mask || '') === id}" title="${esc(t(l))}" aria-label="${esc(t(l))}">${d ? `<svg viewBox="-4 -4 108 108" aria-hidden="true"><path d="${d}"/></svg>` : `<svg viewBox="-4 -4 108 108" aria-hidden="true"><rect x="4" y="12" width="92" height="76" rx="6"/></svg>`}</button>`).join('')}</div>
  </section>`);
  out.push(`<section class="sl-st-sec sl-ph"><h4>${esc(t('Filters'))}</h4>
    <div class="sl-ph-filters" role="group" aria-label="${esc(t('Filters'))}">${FILTERS.map(([id, l, a]) => `<button type="button" data-filter="${id}" aria-pressed="${(p.f || '') === id && (id || !p.adj)}">${preview(b, photoLook(a))}<span>${esc(t(l))}</span></button>`).join('')}</div>
    <details class="sl-ph-adjust" ${p.adj && !p.f ? 'open' : ''}><summary>${esc(t('Adjust'))}</summary>
      ${ADJUST.map(([k, l, lo, hi]) => rng('pa', k, adj[k] || 0, lo, hi, l)).join('')}
    </details>
  </section>`);
  out.push(`<section class="sl-st-sec sl-ph"><h4>${esc(t('Photo tools'))}</h4>
    <div class="sl-ph-tools">
      <button type="button" class="sl-btn sl-btn-ghost" data-ptool="bg" ${busy ? 'disabled' : ''}>${esc(busy === 'bg' ? t('Removing the background…') : t('Remove background'))}</button>
      <button type="button" class="sl-btn sl-btn-ghost" data-ptool="big" ${busy ? 'disabled' : ''}>${esc(busy === 'big' ? t('Making it bigger…') : t('Make bigger and sharper'))}</button>
      ${b.orig ? `<button type="button" class="sl-btn sl-btn-ghost" data-ptool="orig" ${busy ? 'disabled' : ''}>${esc(t('Put the original back'))}</button>` : ''}
      <button type="button" class="sl-btn sl-btn-ghost" data-ptool="replace" ${busy ? 'disabled' : ''}>${esc(t('Replace from your pictures or free photos'))}</button>
    </div>
    <p class="sl-st-note">${esc(t('These work on this device: your picture is never uploaded.'))}</p>
    ${b.credit ? `<p class="sl-st-note sl-ph-credit">${esc(t('Free photo'))}: ${b.credit.page ? `<a href="${esc(b.credit.page)}" target="_blank" rel="noopener">${esc(b.credit.title || t('Untitled'))}</a>` : esc(b.credit.title || t('Untitled'))}${b.credit.creator ? ` · ${esc(b.credit.creator)}` : ''} · ${esc(t(LICENSE[b.credit.license] || LICENSE.cc0))}</p>` : ''}
    ${b.photo ? `<button type="button" class="sl-link-btn" data-ptool="reset">${esc(t('Reset crop, shape and filters'))}</button>` : ''}
  </section>`);
  return out.join('');
}

// The filter previews show the picture itself
export function paintPhotoPreviews(box) {
  box.querySelectorAll('img[data-pv-asset]').forEach(async img => {
    const u = img.dataset.pvAsset && await assetURL(img.dataset.pvAsset);
    if (u) img.src = u;
  });
}

// set(fn, live): change the picked block. tool(kind): the photo tools (in the editor).
export function wirePhoto(box, { blk, set, tool }) {
  const ph = b => (b.photo ||= {});
  const tidy = b => { if (b.photo?.adj && !Object.keys(b.photo.adj).length) delete b.photo.adj; if (b.photo && !Object.keys(b.photo).length) delete b.photo; };
  const put = (fn, live) => set(b => { fn(b); tidy(b); }, live);
  box.addEventListener('input', e => {
    const { pr, pa } = e.target.dataset;
    if (!pr && !pa) return;
    const v = +e.target.value;
    if (!blk()) return;
    put(b => {
      const p = ph(b);
      if (pr === 'z') { if (v > 100) p.z = v / 100; else delete p.z; }
      if (pr === 'x' || pr === 'y') { if (v === 50) delete p[pr]; else p[pr] = v; }
      if (pa) { p.adj ||= {}; if (v) p.adj[pa] = v; else delete p.adj[pa]; delete p.f; }
    }, true);
  });
  box.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn || !box.contains(btn)) return;
    const d = btn.dataset;
    if (d.ar !== undefined) return put(b => { const p = ph(b); if (d.ar) p.ar = d.ar; else delete p.ar; if (!p.ar && !(p.z > 1)) { delete p.x; delete p.y; } });
    if (d.flip) return put(b => { const p = ph(b); const f = new Set((p.flip || '').split('').filter(Boolean)); if (f.has(d.flip)) f.delete(d.flip); else f.add(d.flip); const s = ['h', 'v'].filter(x => f.has(x)).join(''); if (s) p.flip = s; else delete p.flip; });
    if (d.mask !== undefined) return put(b => { const p = ph(b); if (d.mask) { p.mask = d.mask; if (!p.ar && ROUND.has(d.mask)) p.ar = '1:1'; } else delete p.mask; });
    if (d.filter !== undefined) return put(b => { const p = ph(b); const a = FILTERS.find(f => f[0] === d.filter)?.[2] || {}; if (d.filter) p.f = d.filter; else delete p.f; if (Object.keys(a).length) p.adj = { ...a }; else delete p.adj; });
    if (d.ptool === 'reset') return put(b => { delete b.photo; });
    if (d.ptool) return tool(d.ptool);
  });
}

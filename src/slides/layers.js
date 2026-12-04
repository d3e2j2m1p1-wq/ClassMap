// ═══════════════════════════════════════════════
//  ClassMap Slides: the Layers panel (Slides 12), beside the slide like Style and Animate.
//    Every block on the slide, front at the top. Pick one to select it; drag a row (or Alt + ↑ ↓)
//    to change the order; rename (double-click or F2); hide; lock.
//    Tick two or more to group them, line them up or spread them out (freeform slides).
//    Arrange: position, width and turn of the picked block, and lining it up on the slide.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { esc } from './ui.js';
import { blockLabel } from './motionpanel.js';
import { groupNumbers, members } from './arrange.js';

const EYE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.1 3.9M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const UNLOCK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>';
const ALIGN = [['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']];

export const layerState = { checked: new Set(), renaming: '' };
export const nameOf = (b, gn) => b.name || blockLabel(b);

export function paintLayers(box, slide, { selectedId = '', free = false } = {}) {
  const st = layerState;
  for (const id of [...st.checked]) if (!slide.blocks.some(b => b.id === id)) st.checked.delete(id);
  const gn = groupNumbers(slide);
  const rows = [];
  let open = '';
  const front = [...slide.blocks].reverse();
  for (const b of front) {
    if (b.group !== open) {
      if (open) rows.push('</ul></li>');
      open = b.group || '';
      if (open) {
        const ids = slide.blocks.filter(x => x.group === open).map(x => x.id);
        const all = ids.every(id => st.checked.has(id));
        rows.push(`<li class="sl-ly-grp" data-group="${esc(open)}"><div class="sl-ly-row grp"><input type="checkbox" data-gcheck="${esc(open)}" ${all ? 'checked' : ''} aria-label="${esc(t('Choose {}', t('Group {}', gn.get(open))))}"><button type="button" class="sl-ly-name" data-gpick="${esc(open)}">${esc(t('Group {}', gn.get(open)))}</button><button type="button" class="sl-ly-ic sl-ly-ungroup" data-ungroup="${esc(open)}" title="${esc(t('Ungroup'))}" aria-label="${esc(t('Ungroup'))}">${esc(t('Ungroup'))}</button></div><ul>`);
      }
    }
    const name = nameOf(b);
    rows.push(`<li class="sl-ly-item${b.id === selectedId ? ' sel' : ''}${b.hide ? ' hid' : ''}${b.lock ? ' locked' : ''}" data-id="${esc(b.id)}" draggable="true">
      <div class="sl-ly-row"><input type="checkbox" data-check="${esc(b.id)}" ${st.checked.has(b.id) ? 'checked' : ''} aria-label="${esc(t('Choose {}', name))}">
      ${st.renaming === b.id ? `<input type="text" class="sl-ly-rename" maxlength="60" value="${esc(b.name || '')}" placeholder="${esc(blockLabel({ ...b, name: '' }))}" aria-label="${esc(t('Name'))}">`
        : `<button type="button" class="sl-ly-name" data-pick="${esc(b.id)}" aria-pressed="${b.id === selectedId}" title="${esc(t('Double-click or F2 to rename. Alt + ↑ ↓ to move.'))}">${esc(name)}</button>`}
      <button type="button" class="sl-ly-ic" data-hide="${esc(b.id)}" aria-pressed="${!!b.hide}" aria-label="${esc((b.hide ? t('Show {}') : t('Hide {}')).replace('{}', name))}" title="${esc(b.hide ? t('Hidden: not shown when presenting') : t('Hide'))}">${b.hide ? EYE_OFF : EYE}</button>
      <button type="button" class="sl-ly-ic" data-lock="${esc(b.id)}" aria-pressed="${!!b.lock}" aria-label="${esc((b.lock ? t('Unlock {}') : t('Lock {}')).replace('{}', name))}" title="${esc(b.lock ? t('Locked: it stays where it is') : t('Lock'))}">${b.lock ? LOCK : UNLOCK}</button></div></li>`);
  }
  if (open) rows.push('</ul></li>');

  const checked = slide.blocks.filter(b => st.checked.has(b.id));
  const sel = slide.blocks.find(b => b.id === selectedId);
  const out = [`<h3>${esc(t('Layers'))}</h3>`];
  if (!slide.blocks.length) {
    out.push(`<p class="sl-st-note">${esc(t('Nothing on this slide yet.'))}</p>`);
    box.innerHTML = out.join('');
    return;
  }
  out.push(`<p class="sl-st-note">${esc(free ? t('Front at the top. Drag a row to change the order.') : t('In reading order. Drag a row to change the order.'))}</p>`);
  out.push(`<ul class="sl-ly-list" role="list">${rows.join('')}</ul>`);
  // with ticks: group, line up, spread out
  if (checked.length) {
    const grouped = checked.length >= 2 && new Set(checked.map(b => b.group)).size === 1 && checked[0].group && members(slide, checked[0]).length === checked.length;
    out.push(`<section class="sl-st-sec sl-ly-many"><h4>${esc(t('{} chosen', checked.length))}</h4>
      ${free ? `<div class="sl-ly-btns">
        ${grouped ? `<button type="button" class="sl-btn sl-btn-ghost" data-act="ungroup">${esc(t('Ungroup'))}</button>` : `<button type="button" class="sl-btn sl-btn-ghost" data-act="group" ${checked.length < 2 ? 'disabled' : ''}>${esc(t('Group'))}</button>`}
        <button type="button" class="sl-btn sl-btn-ghost" data-act="hide-many">${esc(t('Hide'))}</button>
        <button type="button" class="sl-btn sl-btn-ghost" data-act="lock-many">${esc(t('Lock'))}</button>
        <button type="button" class="sl-link-btn" data-act="clear">${esc(t('Clear'))}</button></div>
      ${checked.length >= 2 ? `<div class="sl-st-row"><span>${esc(t('Line up'))}</span><div class="sl-st-seg" role="group" aria-label="${esc(t('Line up'))}">${ALIGN.map(([v, l]) => `<button type="button" data-many="${v}">${esc(t(l))}</button>`).join('')}</div></div>` : ''}
      ${checked.length >= 3 ? `<div class="sl-st-row"><span>${esc(t('Spread out'))}</span><div class="sl-st-seg" role="group" aria-label="${esc(t('Spread out'))}"><button type="button" data-spread="h">${esc(t('Across'))}</button><button type="button" data-spread="v">${esc(t('Down'))}</button></div></div>` : ''}`
      : `<p class="sl-st-note">${esc(t('Grouping and lining up work on freeform slides. Press Freeform in the toolbar first.'))}</p><div class="sl-ly-btns"><button type="button" class="sl-btn sl-btn-ghost" data-act="hide-many">${esc(t('Hide'))}</button><button type="button" class="sl-link-btn" data-act="clear">${esc(t('Clear'))}</button></div>`}
    </section>`);
  }
  // the picked block: where it is
  if (sel && free && sel.box && sel.type !== 'connector') {
    const b = sel.box, g = members(slide, sel).length > 1;
    out.push(`<section class="sl-st-sec sl-ly-arrange"><h4>${esc(t('Arrange'))}: ${esc(nameOf(sel))}</h4>
      ${sel.lock ? `<p class="sl-st-note">${esc(t('Locked: unlock it to move it.'))}</p>` : `<div class="sl-ly-pos">
        <label><span>X</span><input type="number" data-pos="x" value="${Math.round(b.x)}" step="1"></label>
        <label><span>Y</span><input type="number" data-pos="y" value="${Math.round(b.y)}" step="1"></label>
        <label><span>${esc(t('Width'))}</span><input type="number" data-pos="w" value="${Math.round(b.w)}" min="40" step="1"></label>
        <label><span>${esc(t('Turn'))}</span><input type="number" data-pos="r" value="${Math.round(b.r || 0)}" min="-180" max="180" step="1"></label></div>
      <div class="sl-st-row"><span>${esc(g ? t('Group on the slide') : t('On the slide'))}</span><div class="sl-st-seg" role="group" aria-label="${esc(t('On the slide'))}">${ALIGN.map(([v, l]) => `<button type="button" data-slide-align="${v}">${esc(t(l))}</button>`).join('')}</div></div>`}
      <div class="sl-ly-btns"><button type="button" class="sl-btn sl-btn-ghost" data-order="front">${esc(t('Bring to front'))}</button><button type="button" class="sl-btn sl-btn-ghost" data-order="back">${esc(t('Send to back'))}</button></div>
    </section>`);
  }
  box.innerHTML = out.join('');
  box.querySelector('.sl-ly-rename')?.focus();
  box.querySelector('.sl-ly-rename')?.select();
}

// api: { getSlide, pick(id), act(name, payload) }. act does the change (with Undo) and repaints.
export function wireLayers(box, api) {
  const st = layerState;
  const lastPick = { id: '', at: 0 };
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || !box.contains(b) || b.disabled) return;
    const d = b.dataset;
    if (d.pick) {
      // a second click on the same name (a double-click, even after the list redraws) renames it
      const now = Date.now();
      if (lastPick.id === d.pick && now - lastPick.at < 450) { lastPick.id = ''; st.renaming = d.pick; return api.repaint(); }
      lastPick.id = d.pick; lastPick.at = now;
      return api.pick(d.pick);
    }
    if (d.gpick) { const ids = api.getSlide().blocks.filter(x => x.group === d.gpick).map(x => x.id); api.pick(ids.at(-1)); return; }
    if (d.hide) return api.act('hide', [d.hide]);
    if (d.lock) return api.act('lock', [d.lock]);
    if (d.ungroup) return api.act('ungroup', d.ungroup);
    if (d.act === 'group') return api.act('group', [...st.checked]);
    if (d.act === 'ungroup') { const g = api.getSlide().blocks.find(x => st.checked.has(x.id))?.group; if (g) api.act('ungroup', g); return; }
    if (d.act === 'hide-many') return api.act('hide', [...st.checked]);
    if (d.act === 'lock-many') return api.act('lock', [...st.checked]);
    if (d.act === 'clear') { st.checked.clear(); return api.repaint(); }
    if (d.many) return api.act('align', { ids: [...st.checked], how: d.many });
    if (d.spread) return api.act('spread', { ids: [...st.checked], dir: d.spread });
    if (d.slideAlign) return api.act('slide-align', d.slideAlign);
    if (d.order) return api.act('order', d.order);
  });
  box.addEventListener('dblclick', e => { const n = e.target.closest('[data-pick]'); if (n) { st.renaming = n.dataset.pick; api.repaint(); } });
  box.addEventListener('change', e => {
    const c = e.target;
    if (c.dataset.check) { if (c.checked) st.checked.add(c.dataset.check); else st.checked.delete(c.dataset.check); return api.repaint(); }
    if (c.dataset.gcheck) { for (const b of api.getSlide().blocks) if (b.group === c.dataset.gcheck) { if (c.checked) st.checked.add(b.id); else st.checked.delete(b.id); } return api.repaint(); }
    if (c.dataset.pos) { const v = +c.value; if (Number.isFinite(v)) api.act('pos', { k: c.dataset.pos, v }); }
  });
  const finishRename = (save, input) => {
    const id = st.renaming; st.renaming = '';
    if (save) api.act('rename', { id, name: input.value });
    else api.repaint();
  };
  box.addEventListener('keydown', e => {
    if (e.target.classList.contains('sl-ly-rename')) {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); finishRename(true, e.target); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finishRename(false, e.target); }
      return;
    }
    const n = e.target.closest('[data-pick]');
    if (!n) return;
    if (e.key === 'F2') { e.preventDefault(); st.renaming = n.dataset.pick; api.repaint(); }
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      api.pick(n.dataset.pick, { quiet: true });
      api.act('order', e.key === 'ArrowUp' ? 'forward' : 'backward', { focus: n.dataset.pick });
    }
  });
  box.addEventListener('focusout', e => { if (e.target.classList.contains('sl-ly-rename') && st.renaming) finishRename(true, e.target); });
  // drag a row to a new place (rows are front-to-back, the slide's list is back-to-front)
  let dragId = '';
  box.addEventListener('dragstart', e => {
    const li = e.target.closest('.sl-ly-item');
    if (!li) return;
    dragId = li.dataset.id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
    li.classList.add('dragging');
  });
  box.addEventListener('dragover', e => {
    const li = e.target.closest('.sl-ly-item');
    if (!dragId || !li) return;
    e.preventDefault();
    box.querySelectorAll('.drop-above, .drop-below').forEach(x => x.classList.remove('drop-above', 'drop-below'));
    const r = li.getBoundingClientRect();
    li.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-above' : 'drop-below');
  });
  box.addEventListener('dragend', () => { dragId = ''; box.querySelectorAll('.dragging, .drop-above, .drop-below').forEach(x => x.classList.remove('dragging', 'drop-above', 'drop-below')); });
  box.addEventListener('drop', e => {
    const li = e.target.closest('.sl-ly-item');
    if (!dragId || !li) return;
    e.preventDefault();
    const above = li.classList.contains('drop-above');
    const id = dragId; dragId = '';
    if (li.dataset.id !== id) api.act('drop', { id, target: li.dataset.id, above });
    box.querySelectorAll('.dragging, .drop-above, .drop-below').forEach(x => x.classList.remove('dragging', 'drop-above', 'drop-below'));
  });
}

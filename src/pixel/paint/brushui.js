// ═══════════════════════════════════════════════
//  ClassMap Pixel · Paint mode — the brush library, the brush editor and the pop-up palette.
//  Pictures of strokes (thumbnails and the editor's preview) are drawn on the CPU with the same
//  engine as the real brush, so they look like what the brush paints.
// ═══════════════════════════════════════════════
import {
  SENSORS, SENSOR_LENGTH, OPTIONS, LINEAR, curveFn, allPresets, getPreset, effective, strokeEngine, TAGS,
  isFav, toggleFav, favs, recent, saveAsNew, resetPreset, deletePreset, builtIn, isLocked, setLock, LOCKABLE,
} from './brush.js';
import { allTips, tipCanvas, tipIndex, importTip, deleteTip, tipName } from './tips.js';
import { BLEND_IDS } from './gl.js';
import { ICONS } from '../ui/icons.js';
import { openDialog, promptBox, confirmBox, toast, esc, popover, closePopover } from '../ui/dialogs.js';

export const BLEND_NAMES = { normal: 'Normal', erase: 'Erase', multiply: 'Multiply', screen: 'Screen', overlay: 'Overlay', darken: 'Darken', lighten: 'Lighten',
  'color-dodge': 'Colour dodge', 'color-burn': 'Colour burn', 'hard-light': 'Hard light', 'soft-light': 'Soft light', difference: 'Difference',
  exclusion: 'Exclusion', hue: 'Hue', saturation: 'Saturation', color: 'Colour', luminosity: 'Luminosity', addition: 'Add', subtract: 'Subtract', divide: 'Divide' };

// ═══════════════ stroke pictures ═══════════════
const maskCache = new Map();
function autoMask(hard, square) {
  const k = (square ? 's' : 'r') + Math.round(hard * 20);
  if (maskCache.has(k)) return maskCache.get(k);
  const N = 64, c = document.createElement('canvas'); c.width = c.height = N;
  const img = new ImageData(N, N), R = N / 2 - 1, edge = Math.max(R * (1 - hard), 1);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - N / 2, dy = y + 0.5 - N / 2, d = square ? Math.max(Math.abs(dx), Math.abs(dy)) : Math.hypot(dx, dy);
    let a = Math.max(0, Math.min(1, (R - d) / edge)); a = a * a * (3 - 2 * a);
    img.data[(y * N + x) * 4 + 3] = a * 255;
  }
  c.getContext('2d').putImageData(img, 0, 0);
  maskCache.set(k, c);
  return c;
}
const tipMask = new Map();
const imageMask = id => { if (!tipMask.has(id)) tipMask.set(id, tipCanvas(id, 128)); return tipMask.get(id); };

// Draw a preset's stroke along an S curve, pressure rising then falling
export function strokePicture(preset, w, h, { color = '#2b1d1a', maxSize } = {}) {
  const p = effective(preset), out = document.createElement('canvas');
  out.width = w; out.height = h;
  const scale = Math.min(1, (maxSize || h * 0.62) / Math.max(1, p.size));
  p.size *= scale;
  const eng = strokeEngine(p, { tipIndex: () => 0 });
  const buf = document.createElement('canvas'); buf.width = w; buf.height = h;
  const g = buf.getContext('2d');
  const wash = p.mode !== 'buildup', steps = 60, pad = Math.min(w * 0.12, p.size / 2 + 4);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, x = pad + (w - 2 * pad) * t, y = h / 2 + Math.sin(t * Math.PI * 2) * (h / 2 - Math.min(h / 2 - 2, p.size / 2 + 3)) * 0.8;
    for (const d of eng.add({ x, y, p: Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05)) * 0.9 + 0.1, t: i * 12 })) {
      const m = p.tip.kind === 'image' ? imageMask(p.tip.image) : autoMask(d.hard, p.tip.kind === 'square');
      g.save();
      g.translate(d.x, d.y); g.rotate(d.angle); g.scale(1, d.ratio);
      g.globalAlpha = wash ? d.flow * Math.max(0.05, d.opacity) : d.opacity * d.flow;
      g.drawImage(m, -d.r, -d.r, d.r * 2, d.r * 2);
      g.restore();
    }
  }
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = p.blend === 'erase' ? '#9a8c84' : color;
  g.fillRect(0, 0, w, h);
  const o = out.getContext('2d');
  o.globalAlpha = wash ? p.opacity : 1;
  o.drawImage(buf, 0, 0);
  return out;
}
const thumbs = new Map();
export function thumbURL(preset, w = 132, h = 44) {
  const key = JSON.stringify([preset.size, preset.opacity, preset.flow, preset.spacing, preset.scatter, preset.mode, preset.blend, preset.tip, preset.dyn, preset.engine, w, h]);
  if (!thumbs.has(key)) thumbs.set(key, strokePicture(preset, w * 2, h * 2, { maxSize: h * 1.2 }).toDataURL());
  return thumbs.get(key);
}

// ═══════════════ the library (a pop-over from the brush panel) ═══════════════
// ctx: { current(), select(id), edit(), newBrush() }
let libTag = 'All', libQuery = '';
export function openLibrary(anchor, ctx) {
  const el = document.createElement('div');
  el.className = 'pt-lib';
  const own = [...new Set(allPresets().flatMap(p => p.tags || []))].filter(t => !TAGS.includes(t));
  const chips = ['All', 'Favourites', 'Recent', ...TAGS, ...own];
  el.innerHTML = `
    <div class="pt-lib-chips">${chips.map(t => `<button type="button" data-t="${esc(t)}">${t === 'Favourites' ? '★ ' : ''}${esc(t)}</button>`).join('')}</div>
    <input type="search" class="pt-lib-q" placeholder="Search brushes" aria-label="Search brushes" value="${esc(libQuery)}">
    <div class="pt-lib-grid" role="listbox" aria-label="Brushes"></div>
    <div class="pt-lib-foot"><button type="button" class="px-btn px-btn-ghost pt-lib-new">${ICONS.plus}<span>New brush</span></button>
      <button type="button" class="px-btn px-btn-ghost pt-lib-edit">${ICONS.sliders}<span>Edit this brush</span></button></div>`;
  const grid = el.querySelector('.pt-lib-grid');
  const render = () => {
    el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === libTag)));
    let list = allPresets();
    if (libTag === 'Favourites') { const f = favs(); list = f.map(id => list.find(p => p.id === id)).filter(Boolean); }
    else if (libTag === 'Recent') { const r = recent(); list = r.map(id => list.find(p => p.id === id)).filter(Boolean); }
    else if (libTag !== 'All') list = list.filter(p => (p.tags || []).includes(libTag));
    const q = libQuery.trim().toLowerCase();
    if (q) list = list.filter(p => p.name.toLowerCase().includes(q) || (p.tags || []).some(t => t.toLowerCase().includes(q)));
    const cur = ctx.current().id;
    grid.innerHTML = list.length ? list.map(p => `
      <div class="pt-preset${p.id === cur ? ' on' : ''}" role="option" aria-selected="${p.id === cur}" data-id="${p.id}" title="${esc(p.name)}">
        <img src="${thumbURL(p)}" alt=""><span>${esc(p.name)}${p.changed ? ' <em title="Changed on this device">•</em>' : ''}</span>
        <button type="button" class="pt-star${isFav(p.id) ? ' on' : ''}" aria-label="${isFav(p.id) ? 'Remove from' : 'Add to'} favourites">★</button>
      </div>`).join('') : '<p class="px-hint">No brushes here yet.</p>';
  };
  el.querySelector('.pt-lib-chips').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { libTag = b.dataset.t; render(); } });
  el.querySelector('.pt-lib-q').addEventListener('input', e => { libQuery = e.target.value; render(); });
  grid.addEventListener('click', e => {
    const item = e.target.closest('.pt-preset'); if (!item) return;
    if (e.target.closest('.pt-star')) { toggleFav(item.dataset.id); render(); return; }
    ctx.select(item.dataset.id); pop.close();
  });
  el.querySelector('.pt-lib-new').addEventListener('click', () => { pop.close(); ctx.newBrush(); });
  el.querySelector('.pt-lib-edit').addEventListener('click', () => { pop.close(); ctx.edit(); });
  render();
  const pop = popover(anchor, el, { side: 'right', className: 'pt-lib-pop' });
  setTimeout(() => el.querySelector('.pt-lib-q').focus({ preventScroll: true }), 0);
  return pop;
}

// ═══════════════ the curve editor ═══════════════
const CURVE_PRESETS = { Linear: LINEAR, Soft: [[0, 0], [0.5, 0.25], [1, 1]], Firm: [[0, 0.15], [0.4, 0.7], [1, 1]], Reverse: [[0, 1], [1, 0]], Steady: [[0, 1], [1, 1]] };
export function curveEditor(points, onChange) {
  const wrap = document.createElement('div');
  wrap.className = 'pt-curve';
  wrap.innerHTML = `<canvas width="360" height="360" aria-label="Curve: drag the points, tap to add one, double-tap to remove"></canvas>
    <div class="pt-curve-presets">${Object.keys(CURVE_PRESETS).map(k => `<button type="button" data-c="${k}">${k}</button>`).join('')}</div>`;
  const cv = wrap.querySelector('canvas'), g = cv.getContext('2d');
  let pts = points.map(p => [...p]), drag = -1;
  const S = 360, M = 16, toPx = ([x, y]) => [M + x * (S - 2 * M), S - M - y * (S - 2 * M)];
  const toPt = e => { const b = cv.getBoundingClientRect(); return [Math.max(0, Math.min(1, ((e.clientX - b.left) / b.width * S - M) / (S - 2 * M))), Math.max(0, Math.min(1, (S - M - (e.clientY - b.top) / b.height * S) / (S - 2 * M)))]; };
  const draw = () => {
    const css = getComputedStyle(wrap), ink = css.getPropertyValue('--text').trim() || '#2b1d1a', line = css.getPropertyValue('--border').trim() || '#ccc', blue = css.getPropertyValue('--blue').trim() || '#0b7d90';
    g.clearRect(0, 0, S, S);
    g.strokeStyle = line; g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { const v = M + i * (S - 2 * M) / 4; g.beginPath(); g.moveTo(v, M); g.lineTo(v, S - M); g.moveTo(M, v); g.lineTo(S - M, v); g.stroke(); }
    const f = curveFn(pts);
    g.strokeStyle = blue; g.lineWidth = 5; g.beginPath();
    for (let i = 0; i <= 100; i++) { const [x, y] = toPx([i / 100, f(i / 100)]); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
    for (const p of pts) { const [x, y] = toPx(p); g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 4; g.strokeStyle = ink; g.stroke(); }
  };
  const near = e => { const b = cv.getBoundingClientRect(), k = S / b.width; let best = -1, bd = 18; pts.forEach((p, i) => { const [x, y] = toPx(p), d = Math.hypot((e.clientX - b.left) * k - x, (e.clientY - b.top) * k - y); if (d < bd) { bd = d; best = i; } }); return best; };
  const commit = () => { pts.sort((a, b) => a[0] - b[0]); onChange(pts.map(p => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000])); draw(); };
  cv.addEventListener('pointerdown', e => {
    try { cv.setPointerCapture(e.pointerId); } catch { /* */ }
    drag = near(e);
    if (drag < 0) { const p = toPt(e); pts.push(p); pts.sort((a, b) => a[0] - b[0]); drag = pts.indexOf(p); commit(); }
  });
  cv.addEventListener('pointermove', e => {
    if (drag < 0) return;
    const p = toPt(e), ends = drag === 0 || drag === pts.length - 1;
    pts[drag] = [ends ? pts[drag][0] : Math.max(pts[drag - 1][0] + 0.01, Math.min(pts[drag + 1][0] - 0.01, p[0])), p[1]];
    commit();
  });
  cv.addEventListener('pointerup', () => { drag = -1; });
  cv.addEventListener('dblclick', e => { const i = near(e); if (i > 0 && i < pts.length - 1) { pts.splice(i, 1); commit(); } });
  wrap.querySelector('.pt-curve-presets').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; pts = CURVE_PRESETS[b.dataset.c].map(p => [...p]); commit(); });
  requestAnimationFrame(draw);
  return wrap;
}

// ═══════════════ the brush editor ═══════════════
// ctx: { current(), changed(preset), select(id) }
let edOption = 'size', edSensor = 'pressure';
const LABELS = { hard: 'Hardness', ratio: 'Roundness', angle: 'Angle', spacing: 'Spacing', scatter: 'Scatter', smooth: 'Smoothing' };
export function openEditor(ctx) {
  let p = ctx.current();
  const body = document.createElement('div');
  body.className = 'pt-bed';
  const set = (fn, redraw = false) => { fn(p); ctx.changed(p); preview(); if (redraw) render(); };
  const num = (k, v, min, max, step = 1, unit = '') => `<label class="pt-bnum"><span>${LABELS[k] || k}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}"><output>${v}${unit}</output></label>`;
  const preview = () => {
    const c = body.querySelector('.pt-bed-preview'); if (!c) return;
    const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    g.drawImage(strokePicture(p, c.width, c.height, { maxSize: c.height * 0.8 }), 0, 0);
  };
  function render() {
    p = ctx.current();
    const quick = p.engine === 'quick', d = p.dyn || {};
    const lockBtn = k => `<button type="button" class="pt-lockset${isLocked(k) ? ' on' : ''}" data-lock="${k}" aria-pressed="${isLocked(k)}" title="Keep this value when you switch brushes">${isLocked(k) ? ICONS.lock : ICONS.unlock}</button>`;
    body.innerHTML = `
      <div class="pt-bed-main">
        <div class="pt-bed-row">
          <label class="px-field"><span>Name</span><input type="text" class="pt-bed-name" maxlength="40" value="${esc(p.name)}"></label>
          <label class="px-field"><span>Tags</span><input type="text" class="pt-bed-tags" maxlength="80" value="${esc((p.tags || []).join(', '))}" placeholder="Sketch, Ink…"></label>
        </div>
        <div class="px-mini-label">Engine</div>
        <div class="px-seg" data-g="engine"><button type="button" data-v="pixel" aria-checked="${!quick}">Pixel brush (every option)</button><button type="button" data-v="quick" aria-checked="${quick}">Quick brush (fast, simple)</button></div>
        <section><h3>Tip</h3>
          <div class="px-seg" data-g="tipkind">${[['round', 'Round'], ['square', 'Square'], ...(quick ? [] : [['image', 'Picture']])].map(([v, l]) => `<button type="button" data-v="${v}" aria-checked="${p.tip.kind === v}">${l}</button>`).join('')}</div>
          ${p.tip.kind === 'image' && !quick ? `<div class="pt-tips">${allTips().map(t => `<button type="button" class="pt-tipb${t.id === p.tip.image ? ' on' : ''}" data-tip="${t.id}" title="${esc(t.name)}" aria-label="${esc(t.name)}"></button>`).join('')}
            <label class="pt-tipb pt-tip-add" title="Make a tip from a picture">${ICONS.plus}<input type="file" accept="image/*" hidden></label></div>
            ${allTips().find(t => t.id === p.tip.image)?.own ? `<button type="button" class="px-btn px-btn-ghost pt-tip-del">${ICONS.trash}<span>Delete the tip "${esc(tipName(p.tip.image))}"</span></button>` : ''}` : ''}
          <div class="pt-bed-grid">
            ${p.tip.kind !== 'image' ? num('hard', Math.round(p.tip.hard * 100), 0, 100, 1, '%') : ''}
            ${quick ? '' : num('ratio', Math.round((p.tip.ratio ?? 1) * 100), 2, 100, 1, '%')}
            ${quick ? '' : num('angle', Math.round(p.tip.angle || 0), 0, 180, 1, '°')}
          </div>
        </section>
        <section><h3>Stroke</h3>
          <div class="pt-bed-grid">
            <label class="pt-bnum"><span>Size ${lockBtn('size')}</span><input type="range" data-k="size" min="1" max="1000" value="${p.size}"><output>${p.size} px</output></label>
            <label class="pt-bnum"><span>Opacity ${lockBtn('opacity')}</span><input type="range" data-k="opacity" min="1" max="100" value="${Math.round(p.opacity * 100)}"><output>${Math.round(p.opacity * 100)}%</output></label>
            ${quick ? '' : `<label class="pt-bnum"><span>Flow ${lockBtn('flow')}</span><input type="range" data-k="flow" min="1" max="100" value="${Math.round(p.flow * 100)}"><output>${Math.round(p.flow * 100)}%</output></label>`}
            ${num('spacing', Math.round(p.spacing * 100), 2, 300, 1, '%')}
            ${quick ? '' : num('scatter', Math.round(p.scatter * 100), 0, 500, 1, '%')}
            ${num('smooth', p.smooth ?? 0, 0, 10, 1, '')}
          </div>
          ${quick ? '' : `<div class="px-mini-label">Painting mode</div>
          <div class="px-seg" data-g="mode"><button type="button" data-v="wash" aria-checked="${p.mode !== 'buildup'}" title="A stroke never goes past its opacity">Wash</button><button type="button" data-v="buildup" aria-checked="${p.mode === 'buildup'}" title="Every dab adds on top">Build-up</button></div>`}
          <label class="px-field pt-bed-blend"><span>Blending</span><select data-k="blend">${['normal', 'erase', ...BLEND_IDS.filter(b => b !== 'normal')].map(b => `<option value="${b}"${b === p.blend ? ' selected' : ''}>${BLEND_NAMES[b]}</option>`).join('')}</select></label>
          ${p.mode === 'buildup' && !['normal', 'erase'].includes(p.blend) ? '<p class="px-hint">Blend modes paint in Wash mode.</p>' : ''}
        </section>
        <section><h3>Pen and dynamics</h3>
          <div class="pt-dyn">
            <div class="pt-dyn-opts">${Object.entries(OPTIONS).filter(([k]) => !quick || k === 'size' || k === 'opacity').map(([k, l]) => `<button type="button" data-o="${k}" aria-pressed="${k === edOption}"><b>${l}</b><span>${(d[k] || []).map(s => SENSORS[s.src]).join(' × ') || 'Off'}</span></button>`).join('')}</div>
            <div class="pt-dyn-panel">
              <div class="pt-sensors">${Object.entries(SENSORS).map(([s, l]) => { const on = (d[edOption] || []).some(x => x.src === s); return `<div class="pt-sensor${s === edSensor ? ' cur' : ''}"><input type="checkbox" data-s="${s}" ${on ? 'checked' : ''} aria-label="${l} changes ${OPTIONS[edOption]}"><button type="button" data-cs="${s}">${l}</button></div>`; }).join('')}</div>
              <div class="pt-curve-box"></div>
            </div>
          </div>
        </section>
      </div>
      <aside class="pt-bed-side">
        <canvas class="pt-bed-preview" width="560" height="220" aria-label="Preview"></canvas>
        <button type="button" class="px-btn px-btn-ghost pt-bed-saveas">${ICONS.copy}<span>Save as a new brush…</span></button>
        ${p.builtIn ? `<button type="button" class="px-btn px-btn-ghost pt-bed-reset" ${p.changed ? '' : 'disabled'}>${ICONS.undo}<span>Reset to ClassMap's version</span></button>`
        : `<button type="button" class="px-btn px-btn-ghost pt-bed-del">${ICONS.trash}<span>Delete this brush</span></button>`}
        <p class="px-hint">Changes are kept as you make them. ${p.builtIn ? 'Reset brings back the brush as it came.' : ''}</p>
      </aside>`;
    // tip pictures
    body.querySelectorAll('[data-tip]').forEach(b => b.append(tipCanvas(b.dataset.tip, 40)));
    // the curve for the chosen option and sensor
    const box = body.querySelector('.pt-curve-box');
    const entry = (d[edOption] || []).find(s => s.src === edSensor);
    if (entry) {
      box.append(curveEditor(entry.curve || LINEAR, c => set(q => { q.dyn[edOption].find(s => s.src === edSensor).curve = c; }, false)));
      if (SENSOR_LENGTH[edSensor]) {
        const [def, unit] = SENSOR_LENGTH[edSensor];
        const l = document.createElement('label'); l.className = 'pt-bnum';
        l.innerHTML = `<span>Length (${unit})</span><input type="number" min="1" max="100000" value="${entry.length || def}">`;
        l.querySelector('input').addEventListener('change', e => set(q => { q.dyn[edOption].find(s => s.src === edSensor).length = Math.max(1, Number(e.target.value) || def); }));
        box.append(l);
      }
      const hint = document.createElement('p'); hint.className = 'px-hint';
      hint.textContent = `Left to right: ${SENSORS[edSensor].toLowerCase()} from low to high. Up: more ${OPTIONS[edOption].toLowerCase()}.`;
      box.append(hint);
    } else box.innerHTML = `<p class="px-hint">Tick a sensor to let it change ${OPTIONS[edOption].toLowerCase()}, then shape its curve here.</p>`;
    preview();
  }
  // ── events ──
  body.addEventListener('input', e => {
    const k = e.target.dataset.k; if (!k || e.target.tagName === 'SELECT') return;
    const v = Number(e.target.value), out = e.target.nextElementSibling;
    set(q => {
      if (k === 'size') q.size = v; else if (k === 'opacity') q.opacity = v / 100; else if (k === 'flow') q.flow = v / 100;
      else if (k === 'spacing') q.spacing = v / 100; else if (k === 'scatter') q.scatter = v / 100; else if (k === 'smooth') q.smooth = v;
      else if (k === 'hard') q.tip.hard = v / 100; else if (k === 'ratio') q.tip.ratio = v / 100; else if (k === 'angle') q.tip.angle = v;
    });
    if (out?.tagName === 'OUTPUT') out.textContent = v + ({ size: ' px', angle: '°', smooth: '' }[k] ?? '%');
  });
  body.addEventListener('change', e => {
    if (e.target.matches('[data-k="blend"]')) set(q => { q.blend = e.target.value; }, true);
    if (e.target.matches('.pt-bed-name')) set(q => { q.name = e.target.value.trim() || q.name; });
    if (e.target.matches('.pt-bed-tags')) set(q => { q.tags = e.target.value.split(',').map(t => t.trim()).filter(Boolean).slice(0, 8); });
    if (e.target.matches('[data-s]')) {
      const s = e.target.dataset.s, on = e.target.checked;
      edSensor = s;
      set(q => {
        q.dyn ||= {};
        const list = (q.dyn[edOption] ||= []);
        if (on && !list.some(x => x.src === s)) list.push({ src: s, curve: [...LINEAR.map(x => [...x])] });
        if (!on) q.dyn[edOption] = list.filter(x => x.src !== s);
        if (!q.dyn[edOption].length) delete q.dyn[edOption];
      }, true);
    }
    if (e.target.matches('.pt-tip-add input') && e.target.files[0]) {
      importTip(e.target.files[0]).then(t => { ctx.tipsChanged(); set(q => { q.tip.image = t.id; }, true); toast(`Tip "${t.name}" added`); })
        .catch(err => toast(err.message || "Couldn't use that picture", 5000));
    }
  });
  body.addEventListener('click', async e => {
    const seg = e.target.closest('.px-seg[data-g] [data-v]');
    if (seg) {
      const g = seg.parentElement.dataset.g, v = seg.dataset.v;
      set(q => {
        if (g === 'engine') q.engine = v;
        if (g === 'tipkind') { q.tip.kind = v; if (v === 'image' && !q.tip.image) q.tip.image = 'chalk'; }
        if (g === 'mode') q.mode = v;
      }, true);
      return;
    }
    const tb = e.target.closest('[data-tip]'); if (tb) { set(q => { q.tip.image = tb.dataset.tip; }, true); return; }
    const ob = e.target.closest('[data-o]'); if (ob) { edOption = ob.dataset.o; const first = (p.dyn?.[edOption] || [])[0]; if (first) edSensor = first.src; render(); return; }
    const cs = e.target.closest('[data-cs]'); if (cs) { edSensor = cs.dataset.cs; render(); return; }
    const lk = e.target.closest('[data-lock]');
    if (lk) { e.preventDefault(); const k = lk.dataset.lock; setLock(k, !isLocked(k), p[k]); render(); return; }
    if (e.target.closest('.pt-tip-del')) {
      if (!await confirmBox('Delete tip?', `"${tipName(p.tip.image)}" will be deleted from this device. Brushes that use it paint round instead.`, { ok: 'Delete', danger: true })) return;
      deleteTip(p.tip.image); ctx.tipsChanged(); set(q => { q.tip.image = 'chalk'; }, true); return;
    }
    if (e.target.closest('.pt-bed-saveas')) {
      const name = await promptBox('Save as a new brush', p.name + ' copy', { label: 'Name', ok: 'Save' });
      if (name) { const n = saveAsNew(p, name.slice(0, 40)); ctx.select(n.id); render(); toast(`Saved "${n.name}"`); }
      return;
    }
    if (e.target.closest('.pt-bed-reset')) { resetPreset(p.id); ctx.select(p.id); render(); toast('Back to ClassMap\'s version'); return; }
    if (e.target.closest('.pt-bed-del')) {
      if (!await confirmBox('Delete brush?', `"${p.name}" will be deleted from this device.`, { ok: 'Delete', danger: true })) return;
      deletePreset(p.id); closeIt(); ctx.select(builtIn('soft-round').id); return;
    }
  });
  let closeIt = () => {};
  render();
  return openDialog({ title: 'Brush editor', body, className: 'pt-bed-dlg', onOpen: ov => { closeIt = () => ov.querySelector('.px-dialog-x').click(); setTimeout(() => { ov.querySelector('.px-dialog-body').scrollTop = 0; ov.querySelector('.px-dialog').scrollTop = 0; }, 0); }, actions: [{ label: 'Done', kind: 'primary' }] });
}

// ═══════════════ the pop-up palette (right-click on the canvas) ═══════════════
// ctx: { current(), select(id), size(v?), colors(), pickColor(rgba) }
let palEl = null;
export function closePalette() { palEl?.remove(); palEl = null; removeEventListener('pointerdown', outside, true); removeEventListener('keydown', esc_, true); }
const outside = e => { if (palEl && !palEl.contains(e.target)) closePalette(); };
const esc_ = e => { if (e.key === 'Escape') { e.stopPropagation(); closePalette(); } };
export function openPalette(x, y, ctx) {
  closePalette(); closePopover();
  const list = [...new Set([...favs(), ...recent()])].slice(0, 10).map(getPreset);
  const el = palEl = document.createElement('div');
  el.className = 'pt-pal paper';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Brushes and colours');
  const R = 92;
  el.innerHTML = `
    <div class="pt-pal-ring">${list.map((p, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / Math.max(1, list.length); return `<button type="button" class="pt-pal-b${p.id === ctx.current().id ? ' on' : ''}" data-id="${p.id}" title="${esc(p.name)}" aria-label="${esc(p.name)}" style="left:${Math.round(R + Math.cos(a) * 74)}px;top:${Math.round(R + Math.sin(a) * 74)}px"><img src="${thumbURL(p, 64, 64)}" alt=""></button>`; }).join('')}
      <div class="pt-pal-mid">${ctx.colors().slice(0, 6).map(c => `<button type="button" data-c="${c.join(',')}" style="background:rgb(${c.slice(0, 3).join(',')})" aria-label="Colour"></button>`).join('')}</div></div>
    <label class="px-range pt-pal-size"><span>Size</span><input type="range" min="1" max="1000" value="${ctx.size()}"><output>${ctx.size()} px</output></label>`;
  document.body.append(el);
  const w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + 'px';
  el.style.top = Math.max(8, Math.min(innerHeight - h - 8, y - R - 12)) + 'px';
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-id]'); if (b) { ctx.select(b.dataset.id); closePalette(); return; }
    const c = e.target.closest('[data-c]'); if (c) { ctx.pickColor(c.dataset.c.split(',').map(Number)); closePalette(); }
  });
  const sl = el.querySelector('input');
  sl.addEventListener('input', () => { ctx.size(Number(sl.value)); sl.nextElementSibling.textContent = sl.value + ' px'; });
  setTimeout(() => { addEventListener('pointerdown', outside, true); addEventListener('keydown', esc_, true); }, 0);
}
export { LOCKABLE, tipIndex };

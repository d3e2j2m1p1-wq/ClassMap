// ═══════════════════════════════════════════════
//  ClassMap Pixel · Paint mode — the editor.
//  Loaded only when a Paint picture is opened (main.js imports it on demand), so pixel art
//  never pays for it. Full mode is for artists at a desk (pen tablet, keyboard shortcuts);
//  Simple mode keeps the few things a young student needs, with bigger buttons.
//
//  Shortcuts (Krita's where it has one): B brush · E eraser · I or hold Alt colour picker ·
//  H or hold Space hand · Shift+Space drag rotate · [ ] size · 4 / 6 rotate · 5 reset rotation ·
//  M mirror view · 0 fit · 1 100 % · + / − zoom · Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo, redo ·
//  Ctrl+Shift+N new layer · Delete clear layer · Ctrl+S save now · Tab hide the panels.
// ═══════════════════════════════════════════════
import './paint.css';
import {
  TILE, TILE_BYTES, keyXY, tileKey, isGroup, find, walk, paintLayers, rows, shown, tileEmpty, docBytes, markTile,
  newPaintLayer, newGroup, inflateAll, compressDirty, paintToJSON,
} from './doc.js';
import { Renderer, BLEND_IDS, gpuInfo, hex } from './gl.js';
import { Camera } from './camera.js';
import { state, on, setColor, store } from '../editor/state.js';
import { openPicker } from '../ui/picker.js';
import { ICONS } from '../ui/icons.js';
import { openDialog, promptBox, toast, esc, seg, range, bindControls, closePopover } from '../ui/dialogs.js';
import { download, safeName } from '../ui/export.js';
import { saveArtwork, saveVersion, listVersions } from '../storage/db.js';
import { encodeBackup } from '../core/format.js';
import { BUILT_IN } from '../core/palettes.js';
import { getPreset, savePreset, used, recent, effective, strokeEngine, SIMPLE_SET, lockedValue, lockValue, LOCKABLE, flushLib, outline } from './brush.js';
import { tipIndex, uploadTips } from './tips.js';
import { openLibrary, openEditor, openPalette, closePalette, thumbURL } from './brushui.js';
import { uid } from '../core/sprite.js';

const KEY = 'pixel:paint';
const P = (() => {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* */ }
  return {
    simple: !!s.simple, tool: s.tool === 'eraser' ? 'eraser' : 'brush',
    preset: s.preset || 'soft-round', eraserPreset: s.eraserPreset || 'eraser-soft',
    sampler: { layer: false, area: 1, blend: 100, ...(s.sampler || {}) },      // the colour picker's options
  };
})();
let saveSetT = 0;
const saveSettings = () => { clearTimeout(saveSetT); saveSetT = setTimeout(() => { saveSetT = 0; try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { /* */ } }, 250); };
// Leaving the page: settings waiting for their quarter second are written now (else a brush chosen
// just before a reload or closing the tab comes back as the one before)
const flushSettings = () => { if (!saveSetT) return; clearTimeout(saveSetT); saveSetT = 0; try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { /* */ } };

const BLEND_NAMES = { normal: 'Normal', multiply: 'Multiply', screen: 'Screen', overlay: 'Overlay', darken: 'Darken', lighten: 'Lighten',
  'color-dodge': 'Colour dodge', 'color-burn': 'Colour burn', 'hard-light': 'Hard light', 'soft-light': 'Soft light', difference: 'Difference',
  exclusion: 'Exclusion', hue: 'Hue', saturation: 'Saturation', color: 'Colour', luminosity: 'Luminosity', addition: 'Add', subtract: 'Subtract', divide: 'Divide' };
let cur = getPreset(P.preset), curEr = getPreset(P.eraserPreset);     // the brush and the eraser in use
const SWATCHES = BUILT_IN[0].colors;
const MB = 1048576;
// Memory a picture may use here (layers + undo) before Paint starts dropping old undo steps
const BUDGET = (navigator.deviceMemory || 4) >= 8 ? 2048 * MB : 768 * MB;

let root, stage, canvas, cursorEl, ov, r = null, cam = new Camera(), doc = null, onBack = null;
let activeId = null, tool = P.tool, temp = null;          // temp: a tool held down with a key (hand, picker, rotate)
let undoStack = [], redoStack = [], histBytes = 0;
let dirty = false, saveT = 0, saving = null, again = false, lastVersion = 0;
let raf = 0, ovT = 0, stroke = null, pendingSnap = null;
const dpr = () => Math.min(3, window.devicePixelRatio || 1);

// ═══════════════ opening and closing ═══════════════
export const currentId = () => doc?.id || null;

export async function openPaint(sp, opts = {}) {
  if (!gpuInfo()) throw new Error('Paint needs a browser that supports WebGL2 (any recent Chrome, Edge, Firefox or Safari).');
  mount();
  onBack = opts.onBack;
  // a snapshot before this session's changes (cheap now: the tiles are still packed)
  try {
    lastVersion = (await listVersions(sp.id))[0]?.at || 0;
    if (Date.now() - lastVersion > 10 * 60000 && paintLayers(sp).some(l => l.tiles.size)) { await saveVersion(sp, sp.thumb, 5); lastVersion = Date.now(); }
  } catch { /* best effort */ }
  await inflateAll(sp);
  walk(sp.layers, n => { if (!isGroup(n)) n.tiles.gen = 0; });
  activeId = paintLayers(sp).at(-1)?.id || sp.layers.at(-1)?.id;
  undoStack = []; redoStack = []; histBytes = 0; dirty = false; stroke = null;
  // a fresh canvas each time: a closed picture gives its graphics memory back
  canvas?.remove();
  canvas = document.createElement('canvas');
  canvas.className = 'pt-canvas';
  stage.prepend(canvas);
  bindCanvas();
  r = new Renderer(canvas);
  uploadTips(r);
  doc = sp;                     // only now: everything that reads doc can draw
  r.onRestore = () => { walk(doc.layers, n => { if (!isGroup(n)) n.tiles.gen++; }); frame(); };
  root.hidden = false;
  document.body.classList.add('px-painting');
  root.querySelector('.pt-name').value = doc.name;
  setSaved('');
  r.setDoc(doc);
  resize(true);
  renderAll();
  frame();
  if (import.meta.env.DEV) window.__paint = api;
}

export async function closePaint() {
  if (!doc) return;
  if (stroke) endStroke();
  closePopover();
  await saveNow();
  r?.destroy(); r = null;
  flushLib(); closePalette();
  doc = null; undoStack = []; redoStack = []; histBytes = 0;
  root.hidden = true;
  document.body.classList.remove('px-painting');
}

// From the gallery: export a Paint picture without opening it
export async function exportPaint(sp) {
  if (!gpuInfo()) { toast('Exporting a Paint picture needs WebGL2'); return; }
  await inflateAll(sp);
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const rr = new Renderer(c);
  try { rr.setDoc(sp); await exportDialog(sp, rr); } finally { rr.destroy(); }
}

// ═══════════════ the page ═══════════════
function mount() {
  if (root) return;
  root = document.createElement('main');
  root.className = 'pt-root';
  root.hidden = true;
  root.innerHTML = `
    <header class="pt-top">
      <button type="button" class="px-top-btn pt-back" aria-label="Back to your artwork" title="Back to your artwork">${ICONS.back}</button>
      <input type="text" class="px-name pt-name" aria-label="Picture name" maxlength="80" spellcheck="false">
      <span class="pt-beta" title="Paint mode is new: it keeps growing, and what it saves stays readable">Beta</span>
      <span class="px-saved pt-saved" aria-live="polite"></span>
      <div class="px-top-spacer"></div>
      <button type="button" class="px-top-btn pt-undo" aria-label="Undo" title="Undo (Ctrl+Z)">${ICONS.undo}</button>
      <button type="button" class="px-top-btn pt-redo" aria-label="Redo" title="Redo (Ctrl+Shift+Z)">${ICONS.redo}</button>
      <div class="pt-modes" role="radiogroup" aria-label="Paint mode">
        <button type="button" role="radio" data-mode="simple">Simple</button><button type="button" role="radio" data-mode="full">Full</button>
      </div>
      <button type="button" class="px-top-btn pt-ui" aria-label="Hide the panels" title="Hide the panels (Tab)">${ICONS.eye}</button>
      <button type="button" class="px-btn px-btn-primary pt-export"><span class="px-ex-ico">${ICONS.download}</span><span class="px-ex-label">Export</span></button>
    </header>
    <div class="pt-stage"><div class="pt-cursor" hidden></div></div>
    <nav class="pt-tools paper" aria-label="Tools">
      <button type="button" class="pt-tool" data-tool="brush" title="Brush (B)" aria-label="Brush">${ICONS.brush}</button>
      <button type="button" class="pt-tool" data-tool="eraser" title="Eraser (E)" aria-label="Eraser">${ICONS.eraser}</button>
      <button type="button" class="pt-tool" data-tool="picker" title="Colour picker (I, or hold Alt)" aria-label="Colour picker">${ICONS.dropper}</button>
      <button type="button" class="pt-tool" data-tool="hand" title="Hand (H, or hold Space)" aria-label="Hand">${ICONS.move}</button>
      <button type="button" class="pt-color" aria-label="Colour" title="Colour"><span></span></button>
    </nav>
    <div class="pt-left">
      <section class="pt-brush paper" aria-label="Brush settings"></section>
      <div class="pt-swatches paper" aria-label="Colours">${SWATCHES.map(c => `<button type="button" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
    </div>
    <aside class="pt-side paper" aria-label="Layers">
      <div class="pt-overview pt-full" title="Overview: tap or drag to move around"><canvas></canvas><svg class="pt-ov-frame"><polygon/></svg></div>
      <div class="pt-lhead"><b>Layers</b><span class="pt-mem pt-full" title=""><span class="pt-bar"><i></i></span><span class="pt-mb"></span></span></div>
      <div class="pt-layers" role="listbox" aria-label="Layers"></div>
      <div class="pt-lprops"></div>
      <div class="pt-lbtns">
        <button type="button" class="px-icon-btn" data-l="add" title="New layer (Ctrl+Shift+N)" aria-label="New layer">${ICONS.layerAdd}</button>
        <button type="button" class="px-icon-btn pt-full" data-l="group" title="New group" aria-label="New group">${ICONS.folder}</button>
        <button type="button" class="px-icon-btn" data-l="dup" title="Duplicate" aria-label="Duplicate layer">${ICONS.copy}</button>
        <button type="button" class="px-icon-btn pt-up" data-l="up" title="Move up" aria-label="Move layer up">${ICONS.chevron}</button>
        <button type="button" class="px-icon-btn pt-down" data-l="down" title="Move down" aria-label="Move layer down">${ICONS.chevron}</button>
        <button type="button" class="px-icon-btn" data-l="clear" title="Clear layer (Delete)" aria-label="Clear layer">${ICONS.eraser}</button>
        <button type="button" class="px-icon-btn" data-l="del" title="Delete layer" aria-label="Delete layer">${ICONS.trash}</button>
      </div>
    </aside>
    <footer class="pt-status paper">
      <button type="button" class="px-icon-btn" data-v="out" aria-label="Zoom out" title="Zoom out (−)">−</button>
      <button type="button" class="pt-zoom" data-v="100" title="Zoom to 100 % (1)">100%</button>
      <button type="button" class="px-icon-btn" data-v="in" aria-label="Zoom in" title="Zoom in (+)">+</button>
      <button type="button" class="pt-txt" data-v="fit" title="Fit the picture (0)">Fit</button>
      <span class="pt-sep pt-full"></span>
      <button type="button" class="px-icon-btn pt-full" data-v="rl" aria-label="Rotate view left" title="Rotate view left (4)">${ICONS.rotL}</button>
      <button type="button" class="pt-txt pt-full pt-deg" data-v="r0" title="Reset rotation (5)">0°</button>
      <button type="button" class="px-icon-btn pt-full" data-v="rr" aria-label="Rotate view right" title="Rotate view right (6)">${ICONS.rotR}</button>
      <button type="button" class="px-icon-btn pt-full pt-mirror" data-v="mirror" aria-label="Mirror view" aria-pressed="false" title="Mirror the view (M)">${ICONS.flipH}</button>
    </footer>`;
  document.body.append(root);
  stage = root.querySelector('.pt-stage');
  cursorEl = root.querySelector('.pt-cursor');
  ov = root.querySelector('.pt-overview');

  root.querySelector('.pt-back').addEventListener('click', () => onBack?.());
  const name = root.querySelector('.pt-name');
  name.addEventListener('input', () => { if (doc) { doc.name = name.value.trim() || 'Untitled'; markDirty(); } });
  name.addEventListener('keydown', e => { if (e.key === 'Enter') name.blur(); });
  root.querySelector('.pt-undo').addEventListener('click', undo);
  root.querySelector('.pt-redo').addEventListener('click', redo);
  root.querySelector('.pt-modes').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) setSimple(b.dataset.mode === 'simple'); });
  root.querySelector('.pt-ui').addEventListener('click', () => root.classList.toggle('pt-noui'));
  root.querySelector('.pt-export').addEventListener('click', () => exportDialog(doc, r));
  root.querySelector('.pt-tools').addEventListener('click', e => {
    const t = e.target.closest('[data-tool]'); if (t) { setTool(t.dataset.tool); return; }
    const c = e.target.closest('.pt-color');
    if (c) { document.body.classList.add('pt-picking'); openPicker(c, 'right', { which: 'primary' }); }
  });
  on('picker-closed', () => document.body.classList.remove('pt-picking'));
  on('color', () => { if (root && !root.hidden) renderColor(); });
  root.querySelector('.pt-swatches').addEventListener('click', e => {
    const b = e.target.closest('[data-c]'); if (!b) return;
    const [rr, g, bb] = hex(b.dataset.c).map(v => Math.round(v * 255));
    setColor('primary', [rr, g, bb, 255]);
    if (tool !== 'brush') setTool('brush');
  });
  root.querySelector('.pt-status').addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    viewAction(b.dataset.v);
  });
  initLayersPanel();
  initOverview();
  new ResizeObserver(() => { if (doc) resize(); }).observe(stage);
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', () => { if (temp) { temp = null; renderTool(); } });
  const flush = () => { flushSettings(); flushLib(); if (doc && (dirty || saveT)) saveNow(); };
  addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  addEventListener('pagehide', flush);
}

function renderAll() { renderMode(); renderTool(); renderBrush(); renderColor(); renderLayers(); renderStatus(); renderHistory(); renderMemory(); scheduleOverview(0); }

function setSimple(on) {
  P.simple = on; saveSettings();
  renderMode(); renderBrush(); renderLayers(); resize();
  if (on && cam.rot) { cam.setRotation(0); cam.setMirror(false); frame(); renderStatus(); }
}
function renderMode() {
  root.classList.toggle('pt-simple', P.simple);
  root.querySelectorAll('.pt-modes [data-mode]').forEach(b => b.setAttribute('aria-checked', String((b.dataset.mode === 'simple') === P.simple)));
}

// ═══════════════ tools and brushes ═══════════════
const curTool = () => temp || tool;
function setTool(t) {
  if (t === 'brush' || t === 'eraser') { P.tool = t; saveSettings(); }
  tool = t; temp = null;
  renderTool(); renderBrush();
}
function renderTool() {
  if (!root) return;
  const t = curTool();
  root.querySelectorAll('.pt-tool').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === (t === 'rotate' ? 'hand' : t))));
  if (canvas) canvas.style.cursor = t === 'hand' ? 'grab' : t === 'rotate' ? 'alias' : t === 'picker' ? 'copy' : 'crosshair';
  cursorEl.hidden = !(t === 'brush' || t === 'eraser');
}
// The preset the current tool paints with
const brushOf = () => (tool === 'eraser' ? curEr : cur);
const maxSize = () => (P.simple ? 200 : 1000);
function selectPreset(id) {
  const p = getPreset(id);
  for (const k of LOCKABLE) { const v = lockValue(k); if (v != null) p[k] = v; }   // locked settings come along
  if (tool === 'eraser') { curEr = p; P.eraserPreset = id; } else { cur = p; P.preset = id; }
  used(id); saveSettings(); renderBrush(); updateCursor();
}
// A preset changed (panel, editor, keys): keep it, and keep locked values in step
let presetT = 0;
function presetChanged(p, { panel = true } = {}) {
  clearTimeout(presetT); presetT = setTimeout(() => savePreset(p), 150);
  for (const k of ['size', 'opacity', 'flow']) lockedValue(k, p[k]);
  if (panel) renderBrush();
  updateCursor();
}
const brushCtx = {
  current: () => brushOf(), select: selectPreset,
  changed: p => presetChanged(p),
  edit: () => openEditor(brushCtx),
  newBrush: async () => {
    const { saveAsNew, blank } = await import('./brush.js');
    const n = saveAsNew(blank(), 'New brush ' + new Date().toLocaleDateString());
    selectPreset(n.id); openEditor(brushCtx);
  },
  tipsChanged: () => { if (r) uploadTips(r); },
  size: v => { if (v == null) return brushOf().size; brushOf().size = Math.min(maxSize(), v); presetChanged(brushOf()); },
  colors: () => { let list = []; try { list = JSON.parse(localStorage.getItem('pixel:recent')) || []; } catch { /* */ } return [...list.map(h => hexRGBA(h)), ...SWATCHES.slice(0, 6).map(hexRGBA)].slice(0, 6); },
  pickColor: c => setColor('primary', [c[0], c[1], c[2], 255]),
};
const hexRGBA = h => { const [r1, g, b] = hex(h).map(v => Math.round(v * 255)); return [r1, g, b, 255]; };

function renderBrush() {
  const box = root.querySelector('.pt-brush');
  if (curTool() === 'picker' || tool === 'picker') return renderSampler(box);
  const B = brushOf(), max = maxSize(), size = Math.min(B.size, max), rec = (P.simple ? [] : recent()).filter(id => id !== B.id).slice(0, 6);
  box.innerHTML = `
    ${P.simple ? `<div class="pt-simple-set" role="listbox" aria-label="Brushes">${SIMPLE_SET.map(getPreset).map(p => `<button type="button" class="pt-sp${p.id === B.id ? ' on' : ''}" data-id="${p.id}" role="option" aria-selected="${p.id === B.id}" title="${esc(p.name)}"><img src="${thumbURL(p, 96, 40)}" alt=""><span>${esc(p.name)}</span></button>`).join('')}</div>`
    : `<button type="button" class="pt-cur" title="Brushes (all presets)" aria-label="Brush: ${esc(B.name)}. Choose another"><img src="${thumbURL(B)}" alt=""><span><b>${esc(B.name)}</b><small>${tool === 'eraser' ? 'Eraser' : 'Brush'}${B.engine === 'quick' ? ' · Quick' : ''}</small></span>${ICONS.chevron}</button>
      ${rec.length ? `<div class="pt-recent" aria-label="Recently used brushes">${rec.map(getPreset).map(p => `<button type="button" data-id="${p.id}" title="${esc(p.name)}" aria-label="${esc(p.name)}"><img src="${thumbURL(p, 64, 30)}" alt=""></button>`).join('')}</div>` : ''}`}
    <div class="pt-size"><label for="pt-size-n">Size</label><span><input type="number" id="pt-size-n" data-name="size" min="1" max="${max}" value="${size}"> px</span>
      <input type="range" class="pt-size-r" min="0" max="1000" value="${toPos(size, max)}" aria-label="Size"></div>
    ${range('opacity', Math.round(B.opacity * 100), 1, 100, 'Opacity', '%')}
    ${B.engine === 'quick' ? '' : `<div class="pt-full">${range('flow', Math.round(B.flow * 100), 1, 100, 'Flow', '%')}</div>`}
    <div class="pt-full">${range('smooth', B.smooth ?? 0, 0, 10, 'Smoothing', '')}</div>
    <button type="button" class="px-btn px-btn-ghost pt-edit pt-full">${ICONS.sliders}<span>Edit brush…</span></button>`;
  bindControls(box, (k, v) => {
    if (k === 'opacity') B.opacity = v / 100; if (k === 'flow') B.flow = v / 100; if (k === 'smooth') B.smooth = v;
    presetChanged(B, { panel: false });
  });
  box.querySelector('.pt-cur')?.addEventListener('click', e => openLibrary(e.currentTarget, brushCtx));
  box.querySelector('.pt-edit')?.addEventListener('click', () => openEditor(brushCtx));
  box.querySelectorAll('.pt-recent [data-id], .pt-simple-set [data-id]').forEach(b => b.addEventListener('click', () => selectPreset(b.dataset.id)));
  // size: a slider that gives small sizes room (like Krita's), plus a box for exact numbers
  const num = box.querySelector('[data-name="size"]'), sl = box.querySelector('.pt-size-r');
  num.addEventListener('input', () => {
    const v = Math.round(Number(num.value)); if (!(v >= 1)) return;
    B.size = Math.min(max, v); sl.value = toPos(B.size, max); presetChanged(B, { panel: false });
  });
  num.addEventListener('change', () => { num.value = Math.min(B.size, max); });
  num.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') num.blur(); });
  sl.addEventListener('input', () => { B.size = fromPos(Number(sl.value), max); num.value = B.size; presetChanged(B, { panel: false }); });
}
// The colour picker's options: what it looks at, how big an area, how much of the new colour to take
function renderSampler(box) {
  const S = P.sampler;
  box.innerHTML = `
    <div class="pt-bhead">Colour picker</div>
    <div class="px-mini-label">Pick from</div>
    ${seg('layer', S.layer ? 'layer' : 'all', [['all', 'The picture'], ['layer', 'This layer']])}
    <div class="px-mini-label">Area</div>
    ${seg('area', String(S.area), [['1', '1 px'], ['3', '3'], ['5', '5'], ['9', '9'], ['15', '15']])}
    ${range('blend', S.blend, 1, 100, 'Take this much of the new colour', '%')}
    <p class="px-hint">Hold Alt with the brush to pick without changing tools.</p>`;
  bindControls(box, (k, v) => {
    if (k === 'layer') S.layer = v === 'layer';
    if (k === 'area') S.area = Number(v);
    if (k === 'blend') S.blend = v;
    saveSettings();
  });
}
const toPos = (size, max) => Math.round(1000 * Math.log(size) / Math.log(max));
const fromPos = (pos, max) => Math.max(1, Math.round(Math.exp(pos / 1000 * Math.log(max))));
function nudgeSize(dir) {
  const B = brushOf(), max = maxSize(), s0 = Math.min(B.size, max);
  B.size = Math.max(1, Math.min(max, Math.round(dir > 0 ? Math.max(s0 + 1, s0 * 1.15) : Math.min(s0 - 1, s0 / 1.15))));
  presetChanged(B);
}
const primary = () => state.settings.primary;
function renderColor() {
  const c = primary();
  root.querySelector('.pt-color span').style.background = `rgb(${c[0]},${c[1]},${c[2]})`;
}

// ═══════════════ the view ═══════════════
function resize(fit) {
  const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight), d = dpr();
  const [cx, cy] = [cam.cx, cam.cy];
  canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  const z = cam.zoom / (cam.dpr || 1);
  cam.W = canvas.width; cam.H = canvas.height; cam.dpr = d;
  if (fit) fitView(); else { cam.zoom = z * d; cam.cx = cx; cam.cy = cy; }
  frame(); renderStatus();
}
// Fit the picture into the part of the screen the panels leave clear
function fitView() {
  const st = stage.getBoundingClientRect(), d = cam.dpr, vis = el => el && el.offsetParent !== null ? el.getBoundingClientRect() : null;
  const left = vis(root.querySelector('.pt-left')) || vis(root.querySelector('.pt-tools')), side = vis(root.querySelector('.pt-side')), bar = vis(root.querySelector('.pt-status'));
  const inset = { l: left ? (left.right - st.left) * d : 0, t: 0, r: side ? (st.right - side.left) * d : 0, b: bar ? (st.bottom - bar.top) * d : 0 };
  cam.fit(doc.width, doc.height, 20, inset);
}
function viewAction(v) {
  const mid = [cam.W / 2, cam.H / 2];
  if (v === 'in') cam.setZoom(cam.zoom * 1.25, ...mid);
  if (v === 'out') cam.setZoom(cam.zoom / 1.25, ...mid);
  if (v === '100') cam.setZoom(cam.dpr, ...mid);
  if (v === 'fit') fitView();
  if (v === 'rl') cam.setRotation(cam.rot - Math.PI / 12);
  if (v === 'rr') cam.setRotation(cam.rot + Math.PI / 12);
  if (v === 'r0') cam.setRotation(0);
  if (v === 'mirror') cam.setMirror(!cam.mirror);
  frame(); renderStatus(); updateCursor();
}
function renderStatus() {
  if (!root) return;
  const pct = cam.percent;
  root.querySelector('.pt-zoom').textContent = (pct < 10 ? pct.toFixed(1) : Math.round(pct)) + '%';
  root.querySelector('.pt-deg').textContent = cam.degrees + '°';
  root.querySelector('.pt-mirror').setAttribute('aria-pressed', String(cam.mirror));
}
const cssVar = (name, fb) => { const v = getComputedStyle(document.body).getPropertyValue(name).trim(); return /^#[\da-f]{6}/i.test(v) ? hex(v) : fb; };
function frame() {
  if (raf || !r) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    if (!r || !doc) return;
    r.show(cam, { bg: cssVar('--bg', [0.02, 0.16, 0.19]), checkA: [0.91, 0.91, 0.91], checkB: [1, 1, 1] });
    drawOverviewFrame();
  });
}

// ═══════════════ the overview (Full mode) ═══════════════
function initOverview() {
  const go = e => {
    if (!doc) return;
    const c = ov.querySelector('canvas'), b = c.getBoundingClientRect();
    cam.cx = (e.clientX - b.left) / b.width * doc.width;
    cam.cy = (e.clientY - b.top) / b.height * doc.height;
    frame();
  };
  ov.addEventListener('pointerdown', e => { try { ov.setPointerCapture(e.pointerId); } catch { /* */ } go(e); });
  ov.addEventListener('pointermove', e => { if (e.buttons) go(e); });
}
function scheduleOverview(ms = 350) {
  clearTimeout(ovT);
  ovT = setTimeout(() => {
    if (!doc || !r || P.simple || root.classList.contains('pt-noui')) return;
    const c = ov.querySelector('canvas'), k = Math.min(1, 220 / Math.max(doc.width, doc.height));
    const w = Math.max(1, Math.round(doc.width * k)), h = Math.max(1, Math.round(doc.height * k));
    c.width = w; c.height = h;
    c.getContext('2d').putImageData(r.small(w, h), 0, 0);
    drawOverviewFrame();
  }, ms);
}
function drawOverviewFrame() {
  if (!doc || P.simple) return;
  const c = ov.querySelector('canvas'), svg = ov.querySelector('svg');
  svg.setAttribute('viewBox', `0 0 ${doc.width} ${doc.height}`);
  svg.querySelector('polygon').setAttribute('points', cam.corners().map(p => p.map(Math.round).join(',')).join(' '));
  svg.style.width = c.clientWidth + 'px'; svg.style.height = c.clientHeight + 'px';
}

// ═══════════════ layers ═══════════════
const active = () => find(doc, activeId)?.node || null;
const activePaint = () => { const n = active(); return n && !isGroup(n) ? n : null; };
function setTile(layer, key, arr) {
  if (arr) layer.tiles.set(key, arr); else layer.tiles.delete(key);
  markTile(layer, key);
  layer.tiles.gen = (layer.tiles.gen || 0) + 1;
}
const snapTree = list => list.map(n => (isGroup(n) ? { ...n, children: snapTree(n.children) } : { ...n }));
// A change to the layer tree, undoable as a whole
function struct(fn) {
  const snap = snapTree(doc.layers), was = activeId;
  if (fn() === false) return;
  pushHistory({ kind: 'struct', snap, active: was });
  afterStruct();
}
function afterStruct() {
  r.dirtyAll(); frame(); renderLayers(); markDirty(); scheduleOverview(); renderMemory();
}
function gcTiles() {
  const keep = new Set(); walk(doc.layers, n => { if (!isGroup(n)) for (const t of n.tiles.values()) keep.add(t); });
  r.gc(keep);
}

function initLayersPanel() {
  const list = root.querySelector('.pt-layers');
  list.addEventListener('click', e => {
    const row = e.target.closest('.pt-row'); if (!row) return;
    const n = find(doc, row.dataset.id)?.node; if (!n) return;
    if (e.target.closest('.pt-eye')) { n.visible = !n.visible; r.dirtyAll(); frame(); renderLayers(); markDirty(); scheduleOverview(); return; }
    if (e.target.closest('.pt-lock')) { n.locked = !n.locked; renderLayers(); markDirty(); return; }
    if (e.target.closest('.pt-caret')) { n.expanded = n.expanded === false; renderLayers(); markDirty(); return; }
    if (n.id !== activeId) setActive(n.id);
  });
  list.addEventListener('dblclick', async e => {
    const row = e.target.closest('.pt-row'); if (!row) return;
    const n = find(doc, row.dataset.id)?.node; if (!n) return;
    const name = await promptBox('Rename layer', n.name);
    if (name && name !== n.name) struct(() => { find(doc, n.id).node.name = name.slice(0, 60); });
  });
  root.querySelector('.pt-lbtns').addEventListener('click', e => {
    const a = e.target.closest('[data-l]')?.dataset.l; if (a) layerAction(a);
  });
  const props = root.querySelector('.pt-lprops');
  props.addEventListener('input', e => {
    const n = active(); if (!n) return;
    if (!pendingSnap) pendingSnap = { snap: snapTree(doc.layers), active: activeId };
    if (e.target.matches('[data-p="opacity"]')) { n.opacity = Number(e.target.value) / 100; e.target.nextElementSibling.textContent = e.target.value + '%'; }
    if (e.target.matches('[data-p="blend"]')) n.blend = e.target.value;
    r.dirtyAll(); frame();
  });
  props.addEventListener('change', () => {
    if (!pendingSnap) return;
    pushHistory({ kind: 'struct', ...pendingSnap }); pendingSnap = null;
    markDirty(); scheduleOverview(); renderLayers();
  });
}

// Choosing a layer only restyles the rows (re-drawing them would swallow a double-click)
function setActive(id) {
  activeId = id;
  root.querySelectorAll('.pt-row').forEach(r => { const on = r.dataset.id === id; r.classList.toggle('on', on); r.setAttribute('aria-selected', String(on)); });
  renderProps();
}
function renderLayers() {
  if (!doc) return;
  const list = root.querySelector('.pt-layers');
  list.innerHTML = rows(doc).map(({ node: n, depth }) => {
    const g = isGroup(n);
    return `<div class="pt-row${n.id === activeId ? ' on' : ''}${g ? ' pt-grp' : ''}${shown(doc, n.id) ? '' : ' pt-off'}" role="option" aria-selected="${n.id === activeId}" data-id="${n.id}" style="--d:${depth}">
      <button type="button" class="pt-eye" aria-label="${n.visible ? 'Hide' : 'Show'} ${esc(n.name)}">${n.visible ? ICONS.eye : ICONS.eyeOff}</button>
      ${g ? `<button type="button" class="pt-caret" aria-label="${n.expanded === false ? 'Open' : 'Close'} group" aria-expanded="${n.expanded !== false}">${ICONS.chevron}</button>` : ''}
      <span class="pt-lname">${g ? ICONS.folder : ''}${esc(n.name)}</span>
      ${n.opacity < 1 ? `<span class="pt-lop">${Math.round(n.opacity * 100)}%</span>` : ''}
      <button type="button" class="pt-lock${n.locked ? ' on' : ''}" aria-label="${n.locked ? 'Unlock' : 'Lock'} ${esc(n.name)}">${n.locked ? ICONS.lock : ICONS.unlock}</button>
    </div>`;
  }).join('');
  renderProps();
}
function renderProps() {
  const n = active();
  root.querySelector('.pt-lprops').innerHTML = n ? `
    <label class="px-range pt-op"><span>Opacity</span><input type="range" data-p="opacity" min="0" max="100" value="${Math.round(n.opacity * 100)}"><output>${Math.round(n.opacity * 100)}%</output></label>
    <label class="px-field pt-full pt-blend"><span>Blending</span><select data-p="blend">${BLEND_IDS.map(b => `<option value="${b}"${b === n.blend ? ' selected' : ''}>${BLEND_NAMES[b]}</option>`).join('')}</select></label>` : '';
}

function layerAction(a) {
  const f = find(doc, activeId);
  if (a === 'add') return addLayer();
  if (a === 'group') {
    return struct(() => {
      const g = newGroup('Group ' + (countGroups() + 1));
      if (f) f.list.splice(f.index + 1, 0, g); else doc.layers.push(g);
      activeId = g.id;
    });
  }
  if (!f) return;
  if (a === 'dup') {
    return struct(() => {
      const copy = n => (isGroup(n)
        ? { ...n, id: uid(), children: n.children.map(copy) }
        : { ...n, id: uid(), z: new Map(), tiles: Object.assign(new Map([...n.tiles].map(([k, t]) => [k, t.slice()])), { gen: 0 }) });
      const c = copy(f.node); c.name = f.node.name + ' copy';
      f.list.splice(f.index + 1, 0, c); activeId = c.id;
    });
  }
  if (a === 'up' || a === 'down') return moveLayer(a === 'up' ? 1 : -1);
  if (a === 'clear') return clearLayer();
  if (a === 'del') {
    if (!isGroup(f.node) && paintLayers(doc).length <= 1) { toast('A picture needs at least one layer'); return; }
    if (isGroup(f.node) && paintLayers(doc).length <= paintLayersIn(f.node)) { toast('A picture needs at least one layer'); return; }
    struct(() => {
      f.list.splice(f.index, 1);
      activeId = (f.list[Math.min(f.index, f.list.length - 1)] || f.parent || paintLayers(doc).at(-1))?.id;
    });
    gcTiles();
  }
}
const countGroups = () => { let k = 0; walk(doc.layers, n => { if (isGroup(n)) k++; }); return k; };
const paintLayersIn = g => { let k = 0; walk(g.children, n => { if (!isGroup(n)) k++; }); return k; };
function addLayer() {
  struct(() => {
    const L = newPaintLayer('Layer ' + (paintLayers(doc).length + 1));
    L.tiles.gen = 0;
    const f = find(doc, activeId);
    if (f && isGroup(f.node) && f.node.expanded !== false) f.node.children.push(L);
    else if (f) f.list.splice(f.index + 1, 0, L); else doc.layers.push(L);
    activeId = L.id;
  });
}
function moveLayer(dir) {
  struct(() => {
    const f = find(doc, activeId); if (!f) return false;
    const { list, index: i, node } = f, j = i + dir;
    if (j >= 0 && j < list.length) {
      const other = list[j];
      list.splice(i, 1);
      if (isGroup(other) && other.expanded !== false) { if (dir > 0) other.children.unshift(node); else other.children.push(node); }
      else list.splice(j, 0, node);
    } else if (f.parent) {
      const pf = find(doc, f.parent.id);
      list.splice(i, 1);
      pf.list.splice(dir > 0 ? pf.index + 1 : pf.index, 0, node);
    } else return false;
  });
}
function clearLayer() {
  const L = activePaint(); if (!L || !L.tiles.size) return;
  if (L.locked) { toast('This layer is locked'); return; }
  const before = new Map();
  for (const [k, t] of [...L.tiles]) { before.set(k, t); r.forget(t); setTile(L, k, null); }
  pushHistory({ kind: 'tiles', layerId: L.id, tiles: before });
  afterStruct();
}

// ═══════════════ undo ═══════════════
const entryBytes = e => { if (e.kind !== 'tiles') return 0; let b = 0; for (const v of e.tiles.values()) if (v) b += TILE_BYTES; return b; };
function pushHistory(e) {
  e.bytes = entryBytes(e);
  undoStack.push(e); histBytes += e.bytes;
  for (const x of redoStack) histBytes -= x.bytes;
  redoStack = [];
  // keep the picture plus its history inside this device's budget
  while (undoStack.length > 1 && (histBytes > BUDGET * 0.4 || docBytes(doc) + histBytes > BUDGET)) histBytes -= undoStack.shift().bytes;
  renderHistory(); renderMemory();
}
function apply(e) {
  if (e.kind === 'struct') {
    const now = snapTree(doc.layers), was = activeId;
    doc.layers = snapTree(e.snap); e.snap = now;
    activeId = find(doc, e.active) ? e.active : paintLayers(doc).at(-1)?.id;
    e.active = was;
    r.dirtyAll();
    return;
  }
  const L = find(doc, e.layerId)?.node; if (!L) return;
  for (const [k, val] of e.tiles) {
    const cur = L.tiles.get(k) || null;
    if (val) { if (cur) r.swap(cur, val); else r.place(val); } else if (cur) r.forget(cur);
    setTile(L, k, val); e.tiles.set(k, cur);
    const [tx, ty] = keyXY(k); r.dirty(tx * TILE, ty * TILE, TILE, TILE);
  }
  histBytes -= e.bytes; e.bytes = entryBytes(e); histBytes += e.bytes;
}
function undo() { if (stroke || !undoStack.length) return; const e = undoStack.pop(); apply(e); redoStack.push(e); after(); }
function redo() { if (stroke || !redoStack.length) return; const e = redoStack.pop(); apply(e); undoStack.push(e); after(); }
function after() { frame(); renderLayers(); renderHistory(); renderMemory(); markDirty(); scheduleOverview(); }
function renderHistory() {
  if (!root) return;
  root.querySelector('.pt-undo').disabled = !undoStack.length;
  root.querySelector('.pt-redo').disabled = !redoStack.length;
}
function renderMemory() {
  if (!doc) return;
  const used = docBytes(doc) + histBytes, k = Math.min(1, used / BUDGET), el = root.querySelector('.pt-mem');
  el.querySelector('i').style.width = Math.round(k * 100) + '%';
  el.querySelector('.pt-mb').textContent = Math.round(used / MB) + ' MB';
  el.classList.toggle('pt-hot', k > 0.75);
  el.title = `Memory this picture uses on this device: layers ${Math.round(docBytes(doc) / MB)} MB + undo ${Math.round(histBytes / MB)} MB, of about ${Math.round(BUDGET / MB)} MB. Old undo steps are dropped to stay under it.`;
}

// ═══════════════ painting ═══════════════
// Wash: dabs go into a stroke buffer shown on top of the layer, merged once when the pen lifts.
// Build-up: dabs go straight onto the layer's tiles (their CPU copies are untouched until the end,
// so they still hold the "before" pixels for undo).
function beginStroke(pt, penEraser = false) {
  const L = activePaint();
  if (!L) { toast('Pick a layer to paint on (groups hold layers)'); return false; }
  if (!shown(doc, L.id)) { toast('This layer is hidden. Show it to paint on it.'); return false; }
  if (L.locked) { toast('This layer is locked'); return false; }
  const B = effective(penEraser ? curEr : brushOf());
  B.size = Math.min(B.size, maxSize());
  const erase = B.blend === 'erase', direct = B.mode === 'buildup' && (B.blend === 'normal' || erase), c = primary();
  const tiles = new Map(); tiles.pool = 'stroke';
  stroke = {
    L, B, erase, direct, tiles, touched: new Map(), raw: [], box: null, pending: new Map(),
    color: [c[0] / 255, c[1] / 255, c[2] / 255], engine: strokeEngine(B, { tipIndex, zoom: cam.zoom }),
  };
  if (!direct) r.stroke = { layer: L, tiles, opacity: 1, color: stroke.color, erase, blend: B.blend };
  addPoint(pt);
  flushDabs();
  return true;
}
function addPoint(p) {
  const s = stroke; s.raw.push(p);
  const n = 1 + Math.round((s.B.smooth ?? 0) * 2.5), win = s.raw.slice(-n);
  if (s.raw.length > 64) s.raw.splice(0, s.raw.length - 64);
  const q = { x: 0, y: 0, p: 0, tiltX: 0, tiltY: 0, twist: p.twist, t: p.t };
  for (const w of win) { q.x += w.x; q.y += w.y; q.p += w.p; q.tiltX += w.tiltX; q.tiltY += w.tiltY; }
  for (const k of ['x', 'y', 'p', 'tiltX', 'tiltY']) q[k] /= win.length;
  for (const d of s.engine.add(q)) dab(d);
}
function dab(d) {
  const s = stroke, e = d.r * (d.tip === -2 ? 1.42 : 1) + 2;
  const tx0 = Math.max(0, Math.floor((d.x - e) / TILE)), ty0 = Math.max(0, Math.floor((d.y - e) / TILE));
  const tx1 = Math.min(Math.ceil(doc.width / TILE) - 1, Math.floor((d.x + e) / TILE)), ty1 = Math.min(Math.ceil(doc.height / TILE) - 1, Math.floor((d.y + e) / TILE));
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const k = tileKey(tx, ty);
    let target;
    if (s.direct) {
      target = s.L.tiles.get(k);
      if (!s.touched.has(k)) {
        if (!target && s.erase) continue;                      // nothing there to erase
        s.touched.set(k, target ? target.slice() : null);
        if (!target) { target = new Uint8Array(TILE_BYTES); setTile(s.L, k, target); }
      }
    } else {
      target = s.tiles.get(k);
      if (!target) { target = new Uint8Array(TILE_BYTES); s.tiles.set(k, target); }
    }
    let pb = s.pending.get(k);
    if (!pb) s.pending.set(k, pb = { tile: target, arr: new Float32Array(72), n: 0 });
    if ((pb.n + 1) * 9 > pb.arr.length) { const a = new Float32Array(pb.arr.length * 2); a.set(pb.arr); pb.arr = a; }
    pb.arr.set([d.x - tx * TILE, d.y - ty * TILE, d.r, d.opacity, d.angle, d.ratio, d.flow, d.hard, d.tip], pb.n * 9); pb.n++;
  }
  const x0 = d.x - e, y0 = d.y - e, x1 = d.x + e, y1 = d.y + e;
  const grow = b => (b ? [Math.min(b[0], x0), Math.min(b[1], y0), Math.max(b[2], x1), Math.max(b[3], y1)] : [x0, y0, x1, y1]);
  s.box = grow(s.box); s.batch = grow(s.batch);
}
function flushDabs() {
  const s = stroke; if (!s) return;
  const where = !s.direct ? 'wash' : s.erase ? 'erase' : 'paint';
  for (const pb of s.pending.values()) r.dabs(pb.tile, pb.arr, pb.n, { where, color: s.color });
  s.pending.clear();
  if (s.batch) { r.dirty(s.batch[0], s.batch[1], s.batch[2] - s.batch[0], s.batch[3] - s.batch[1]); s.batch = null; }
  frame();
}
function endStroke() {
  const s = stroke; if (!s) return;
  // smoothing trails behind the pen: let the stroke catch up with where it lifted
  const last = s.raw.at(-1), n = Math.round((s.B.smooth ?? 0) * 2.5);
  if (last) for (let i = 0; i < n; i++) addPoint({ ...last });
  flushDabs();
  const before = new Map();
  if (s.direct) {
    for (const [k, was] of s.touched) {
      const t = s.L.tiles.get(k);
      before.set(k, was);
      r.readBack(t);
      if (tileEmpty(t)) { r.forget(t); setTile(s.L, k, null); if (!was) before.delete(k); } else markTile(s.L, k);
    }
  } else {
    for (const [k, st] of s.tiles) {
      const cur0 = s.L.tiles.get(k) || null;
      if (s.erase && !cur0) { r.forget(st); continue; }
      before.set(k, cur0 ? cur0.slice() : null);
      const target = cur0 || new Uint8Array(TILE_BYTES);
      r.merge(target, st, { color: s.color, opacity: 1, erase: s.erase, blend: s.B.blend });
      r.forget(st);
      if (tileEmpty(target)) { r.forget(target); if (cur0) setTile(s.L, k, null); else before.delete(k); }
      else if (!cur0) setTile(s.L, k, target);
      else markTile(s.L, k);
    }
  }
  stroke = null; r.stroke = null;
  if (s.box) r.dirty(s.box[0], s.box[1], s.box[2] - s.box[0], s.box[3] - s.box[1]);
  frame();
  if (before.size) { pushHistory({ kind: 'tiles', layerId: s.L.id, tiles: before }); markDirty(); scheduleOverview(); }
}
// A stroke that turned out to be the start of a two-finger gesture leaves no trace
function abortStroke() {
  const s = stroke; if (!s) return;
  for (const st of s.tiles.values()) r.forget(st);
  for (const [k, was] of s.touched) {
    const t = s.L.tiles.get(k);
    if (was) r.upload(t);                                    // its CPU copy still holds the old pixels
    else { r.forget(t); setTile(s.L, k, null); }
  }
  stroke = null; r.stroke = null;
  if (s.box) r.dirty(s.box[0], s.box[1], s.box[2] - s.box[0], s.box[3] - s.box[1]);
  frame();
}

// The colour picker: the picture or the layer, one pixel or an area, taking all or part of the colour
function pick(x, y) {
  if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return;
  const S = P.sampler, h = Math.floor(S.area / 2);
  const x0 = Math.max(0, Math.floor(x) - h), y0 = Math.max(0, Math.floor(y) - h);
  const w = Math.min(doc.width, Math.floor(x) + h + 1) - x0, hh = Math.min(doc.height, Math.floor(y) + h + 1) - y0;
  let px;
  if (S.layer) {
    const L = activePaint(); if (!L) return;
    px = new Uint8ClampedArray(w * hh * 4);
    for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) {
      const X = x0 + i, Y = y0 + j, t = L.tiles.get(tileKey(Math.floor(X / TILE), Math.floor(Y / TILE)));
      if (!(t instanceof Uint8Array)) continue;
      const o = ((Y % TILE) * TILE + (X % TILE)) * 4, a = t[o + 3], q = (j * w + i) * 4;
      if (a) { px[q] = t[o] * 255 / a; px[q + 1] = t[o + 1] * 255 / a; px[q + 2] = t[o + 2] * 255 / a; px[q + 3] = a; }
    }
  } else px = r.read(x0, y0, w, hh);
  let R = 0, G = 0, Bl = 0, A = 0;
  for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; R += px[i] * a; G += px[i + 1] * a; Bl += px[i + 2] * a; A += a; }
  if (!A) { toast('Nothing to pick there'); return; }
  const k = S.blend / 100, c0 = primary(), mix = (old, v) => Math.round(old * (1 - k) + v * k);
  setColor('primary', [mix(c0[0], R / A), mix(c0[1], G / A), mix(c0[2], Bl / A), 255]);
}

// ═══════════════ input ═══════════════
const touches = new Map();
let mode = null, panLast = null, gesture = null, spaceDown = false;
const devPt = e => { const b = canvas.getBoundingClientRect(), d = cam.dpr; return [(e.clientX - b.left) * d, (e.clientY - b.top) * d]; };
const docPt = e => { const [sx, sy] = devPt(e), [x, y] = cam.toDoc(sx, sy); return { x, y, p: e.pointerType === 'pen' ? e.pressure : 1, tiltX: e.tiltX || 0, tiltY: e.tiltY || 0, twist: e.twist || 0, t: e.timeStamp }; };
let resize0 = null;

function bindCanvas() {
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { cursorEl.hidden = true; });
  canvas.addEventListener('pointerenter', () => renderTool());
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (!doc || stroke || P.simple) return;
    openPalette(e.clientX, e.clientY, brushCtx);           // the pop-up palette: favourite brushes, colours, size
  });
  for (const ev of ['gesturestart', 'gesturechange']) canvas.addEventListener(ev, e => e.preventDefault());   // Safari's own pinch
}
function down(e) {
  if (!doc) return;
  if (e.pointerType === 'pen' && !state.sawPen) { state.sawPen = true; store('pixel:sawPen', true); }
  try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer the browser doesn't know (synthetic) */ }
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, devPt(e));
    if (touches.size === 2) {
      if (mode === 'paint') abortStroke();
      const [a, b] = [...touches.values()];
      gesture = { a, b, at: performance.now(), moved: 0 }; mode = 'gesture';
      return;
    }
    if (touches.size > 2) return;
    if (state.sawPen) { mode = 'pan'; panLast = devPt(e); return; }
  }
  const t = curTool();
  if (e.button === 1 || t === 'hand') { mode = 'pan'; panLast = devPt(e); canvas.style.cursor = 'grabbing'; return; }
  if (t === 'rotate') { mode = 'rotate'; panLast = devPt(e); return; }
  const penEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32));   // the pen's eraser end
  if (e.button !== 0 && !penEraser) return;
  // Shift + drag: change the brush size on the canvas (as in Krita)
  if (e.shiftKey && (t === 'brush' || t === 'eraser')) { resize0 = { x: devPt(e)[0], size: Math.min(brushOf().size, maxSize()) }; mode = 'resize'; return; }
  if (t === 'picker') { const q = docPt(e); pick(q.x, q.y); mode = 'pick'; return; }
  if (beginStroke(docPt(e), penEraser)) mode = 'paint';
}
function move(e) {
  if (!doc) return;
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) touches.set(e.pointerId, devPt(e));
  if (mode !== 'gesture' && mode !== 'resize') updateCursor(e);
  if (mode === 'paint' && stroke) {
    const list = e.getCoalescedEvents?.() || [];
    for (const ev of (list.length ? list : [e])) addPoint(docPt(ev));
    flushDabs();
  } else if (mode === 'resize') {
    const B = brushOf();
    B.size = Math.max(1, Math.min(maxSize(), Math.round(resize0.size * 2 ** ((devPt(e)[0] - resize0.x) / (120 * cam.dpr)))));
    presetChanged(B, { panel: false }); updateCursor(); renderSizeOnly();
  } else if (mode === 'pan') {
    const p = devPt(e); cam.pan(p[0] - panLast[0], p[1] - panLast[1]); panLast = p; frame();
  } else if (mode === 'rotate') {
    const p = devPt(e), m = [cam.W / 2, cam.H / 2];
    const da = Math.atan2(p[1] - m[1], p[0] - m[0]) - Math.atan2(panLast[1] - m[1], panLast[0] - m[0]);
    cam.setRotation(cam.rot + da); panLast = p; frame(); renderStatus();
  } else if (mode === 'pick' && e.buttons) {
    const q = docPt(e); pick(q.x, q.y);
  } else if (mode === 'gesture' && touches.size >= 2) {
    const [a, b] = [...touches.values()], g = gesture;
    const m0 = [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2], m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const d0 = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]), d1 = Math.hypot(b[0] - a[0], b[1] - a[1]);
    cam.pan(m1[0] - m0[0], m1[1] - m0[1]);
    if (d0 > 4) cam.setZoom(cam.zoom * d1 / d0, ...m1);
    if (!P.simple) cam.setRotation(cam.rot + Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.atan2(g.b[1] - g.a[1], g.b[0] - g.a[0]), ...m1);
    g.moved += Math.hypot(m1[0] - m0[0], m1[1] - m0[1]) + Math.abs(d1 - d0);
    g.a = a; g.b = b;
    frame(); renderStatus();
  }
}
function up(e) {
  if (e.pointerType === 'touch') {
    touches.delete(e.pointerId);
    if (mode === 'gesture') {
      if (!touches.size) {
        // a quick two-finger tap undoes
        if (gesture && performance.now() - gesture.at < 300 && gesture.moved < 12 * cam.dpr) undo();
        mode = null; gesture = null;
      }
      return;
    }
  }
  if (mode === 'paint') {
    if (e.type === 'pointerup' && e.pointerType === 'pen' && stroke) addPoint(docPt(e));
    endStroke();
  }
  if (mode === 'pan') renderTool();
  if (mode === 'resize') renderBrush();
  mode = null;
}
function wheel(e) {
  e.preventDefault();
  if (!doc) return;
  const [sx, sy] = devPt(e);
  const mouseNotch = e.deltaMode === 1 || (Math.abs(e.deltaY) >= 50 && !e.deltaX && Number.isInteger(e.deltaY));
  if (e.ctrlKey || e.metaKey) cam.setZoom(cam.zoom * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.01)), sx, sy);
  else if (e.shiftKey && !P.simple && mouseNotch) cam.setRotation(cam.rot + Math.sign(e.deltaY) * Math.PI / 24);
  else if (mouseNotch) cam.setZoom(cam.zoom * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.06 : 0.0018)), sx, sy);
  else cam.pan(-e.deltaX * cam.dpr, -e.deltaY * cam.dpr);
  frame(); renderStatus(); updateCursor(e);
}
let lastPointer = null;
function updateCursor(e) {
  if (e) lastPointer = e;
  e = lastPointer;
  const t = curTool();
  if (!e || !(t === 'brush' || t === 'eraser') || !canvas) { cursorEl.hidden = true; return; }
  // the brush's outline: its size, roundness and angle, turned with the view
  const b = canvas.getBoundingClientRect(), o = outline(effective(brushOf())), k = cam.zoom / cam.dpr;
  const w = Math.max(4, Math.min(o.w, maxSize()) * k), h = Math.max(4, Math.min(o.w, maxSize()) * (o.h / o.w) * k);
  const ang = (cam.mirror ? -1 : 1) * o.angle + cam.rot * 180 / Math.PI;
  cursorEl.hidden = false;
  cursorEl.classList.toggle('sq', o.square);
  cursorEl.style.width = w + 'px'; cursorEl.style.height = h + 'px';
  cursorEl.style.transform = `translate(${e.clientX - b.left - w / 2}px, ${e.clientY - b.top - h / 2}px) rotate(${ang}deg)`;
}
function renderSizeOnly() {
  const num = root.querySelector('.pt-brush [data-name="size"]'), sl = root.querySelector('.pt-brush .pt-size-r');
  if (num) num.value = Math.min(brushOf().size, maxSize());
  if (sl) sl.value = toPos(Math.min(brushOf().size, maxSize()), maxSize());
}

const typing = e => e.target.closest?.('input:not([type=range]):not([type=checkbox]), textarea, select, [contenteditable]') || document.querySelector('.px-overlay');
function onKey(e) {
  if (!doc || root.hidden || typing(e)) return;
  const k = e.key, mod = e.ctrlKey || e.metaKey;
  if (mod && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if (mod && (k === 'y' || k === 'Y')) { e.preventDefault(); redo(); return; }
  if (mod && (k === 's' || k === 'S')) { e.preventDefault(); saveNow(); return; }
  if (mod && e.shiftKey && (k === 'n' || k === 'N')) { e.preventDefault(); addLayer(); return; }
  if (mod && k === '0') { e.preventDefault(); viewAction('fit'); return; }
  if (mod) return;
  if (k === ' ') { e.preventDefault(); if (!spaceDown) { spaceDown = true; temp = e.shiftKey && !P.simple ? 'rotate' : 'hand'; renderTool(); } return; }
  if (k === 'Alt') { e.preventDefault(); if (!temp) { temp = 'picker'; renderTool(); } return; }
  if (k === 'Shift') { if (spaceDown && !P.simple) { temp = 'rotate'; renderTool(); } return; }
  if (k === 'Tab') { e.preventDefault(); root.classList.toggle('pt-noui'); scheduleOverview(0); return; }
  const lower = k.toLowerCase();
  if (k === 'Escape') closePalette();
  const act = {
    b: () => setTool('brush'), e: () => setTool('eraser'), i: () => setTool('picker'), h: () => setTool('hand'),
    '[': () => nudgeSize(-1), ']': () => nudgeSize(1), 0: () => viewAction('fit'), 1: () => viewAction('100'),
    '+': () => viewAction('in'), '=': () => viewAction('in'), '-': () => viewAction('out'),
    4: () => !P.simple && viewAction('rl'), 6: () => !P.simple && viewAction('rr'), 5: () => viewAction('r0'),
    m: () => !P.simple && viewAction('mirror'), delete: () => clearLayer(), backspace: () => clearLayer(), insert: () => addLayer(),
  }[lower];
  if (act) { e.preventDefault(); act(); }
}
function onKeyUp(e) {
  if (e.key === ' ') { spaceDown = false; if (temp === 'hand' || temp === 'rotate') { temp = null; renderTool(); } }
  if (e.key === 'Alt' && temp === 'picker') { temp = null; renderTool(); }
  if (e.key === 'Shift') { if (temp === 'rotate') { temp = spaceDown ? 'hand' : null; renderTool(); } }
}

// ═══════════════ saving ═══════════════
function setSaved(t) { const el = root.querySelector('.pt-saved'); el.textContent = t; }
function markDirty() {
  if (!doc) return;
  dirty = true; setSaved('Unsaved');
  clearTimeout(saveT);
  saveT = setTimeout(() => { saveT = 0; if (stroke) markDirty(); else saveNow(); }, 1500);
}
function docThumb(rr, d) {
  const k = 160 / Math.max(d.width, d.height), w = Math.max(1, Math.round(d.width * k)), h = Math.max(1, Math.round(d.height * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').putImageData(rr.small(w, h), 0, 0);
  return c.toDataURL('image/png');
}
export async function saveNow() {
  if (!doc) return;
  clearTimeout(saveT); saveT = 0;
  if (saving) { again = true; return saving; }
  if (!dirty) return;
  const d = doc, rr = r;
  setSaved('Saving…');
  saving = (async () => {
    try {
      dirty = false;
      d.thumb = docThumb(rr, d);
      d.updatedAt = Date.now();
      await compressDirty(d);
      await saveArtwork(d, d.thumb);
      if (doc === d) setSaved(dirty ? 'Unsaved' : 'Saved');
      if (Date.now() - lastVersion > 10 * 60000) { lastVersion = Date.now(); saveVersion(d, d.thumb, 5).catch(() => {}); }
    } catch (err) {
      dirty = true;
      const full = /quota/i.test(err?.name + err?.message);
      toast(full ? "Couldn't save: this device's storage is full. Export a backup and delete old artwork." : "Couldn't save: " + (err?.message || 'storage error'), 6000);
      if (doc === d) setSaved('Not saved');
    }
  })();
  await saving;
  saving = null;
  if (again) { again = false; return saveNow(); }
}

// ═══════════════ export ═══════════════
async function exportDialog(d, rr) {
  if (!d || !rr) return;
  let fmt = 'png', scale = 1;
  const body = document.createElement('div');
  body.className = 'px-col-dialog pt-export-dlg';
  const sizes = [1, 0.5, 0.25].map(k => [String(k), `${Math.round(k * 100)} % · ${Math.max(1, Math.round(d.width * k))} × ${Math.max(1, Math.round(d.height * k))}`]);
  body.innerHTML = `
    <label class="px-field"><span>File name</span><input type="text" class="pt-ex-name" maxlength="60" value="${esc(safeName(d.name))}"></label>
    <div class="px-mini-label">Format</div>${seg('fmt', 'png', [['png', 'PNG'], ['jpeg', 'JPEG']])}
    <div class="px-mini-label">Size</div>${seg('scale', '1', sizes)}
    <p class="px-hint">PNG keeps transparency. JPEG files are smaller; see-through parts become white.</p>
    <button type="button" class="px-btn px-btn-ghost pt-ex-project">${ICONS.folder}<span>Download the project file (layers kept)</span></button>`;
  bindControls(body, (k, v) => { if (k === 'fmt') fmt = v; if (k === 'scale') scale = Number(v); });
  body.querySelector('.pt-ex-project').addEventListener('click', async () => {
    try {
      await compressDirty(d);
      const bytes = await encodeBackup([paintToJSON(d)]);
      download(new Blob([bytes], { type: 'application/octet-stream' }), safeName(body.querySelector('.pt-ex-name').value) + '.cmpixel');
      toast('Project saved. Open it again with Restore in the gallery.');
    } catch (err) { toast("Couldn't save the project: " + err.message); }
  });
  return openDialog({
    title: 'Export picture', body, className: 'px-col-dlg',
    actions: [{ label: 'Cancel', value: null }, {
      label: 'Download', kind: 'primary', onClick: async () => {
        try {
          const blob = await renderImage(d, rr, { scale, type: 'image/' + fmt });
          download(blob, safeName(body.querySelector('.pt-ex-name').value) + (fmt === 'png' ? '.png' : '.jpg'));
        } catch (err) { toast("Couldn't export: " + (err?.message || 'not enough memory'), 5000); return false; }
      },
    }],
  });
}
// The picture as an image file, built from 1024-pixel pieces so big pictures fit
export async function renderImage(d, rr, { scale = 1, type = 'image/png' } = {}) {
  const full = document.createElement('canvas'); full.width = d.width; full.height = d.height;
  const g = full.getContext('2d');
  rr.read(0, 0, d.width, d.height, (x, y, w, h, px) => g.putImageData(new ImageData(px, w, h), x, y));
  let out = full;
  if (scale !== 1 || type === 'image/jpeg') {
    out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(d.width * scale)); out.height = Math.max(1, Math.round(d.height * scale));
    const o = out.getContext('2d');
    if (type === 'image/jpeg') { o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height); }
    o.imageSmoothingQuality = 'high';
    o.drawImage(full, 0, 0, out.width, out.height);
    full.width = full.height = 0;
  }
  const blob = await new Promise(res => out.toBlob(res, type, 0.92));
  if (!blob) throw new Error('the picture is too big for this browser');
  return blob;
}

// ═══════════════ for tests (development builds only) ═══════════════
const api = {
  get doc() { return doc; }, get cam() { return cam; }, get activeId() { return activeId; }, set activeId(v) { activeId = v; renderLayers(); },
  get undo() { return undoStack.length; }, get redo() { return redoStack.length; }, get histBytes() { return histBytes; },
  get simple() { return P.simple; }, get tool() { return curTool(); }, brush: () => brushOf(),
  pixel: (x, y) => [...r.read(x, y, 1, 1)],
  region: (x, y, w, h) => [...r.read(x, y, w, h)],
  toDoc: (cx, cy) => { const b = canvas.getBoundingClientRect(); return cam.toDoc((cx - b.left) * cam.dpr, (cy - b.top) * cam.dpr); },
  toScreen: (x, y) => { const [sx, sy] = cam.toScreen(x, y), b = canvas.getBoundingClientRect(); return [b.left + sx / cam.dpr, b.top + sy / cam.dpr]; },
  select: selectPreset, preset: () => brushOf(), changed: p => presetChanged(p), sampler: P.sampler,
  saveNow, setTool, viewAction, gpuBytes: () => r.gpuBytes(), memory: () => docBytes(doc) + histBytes, budget: BUDGET,
};

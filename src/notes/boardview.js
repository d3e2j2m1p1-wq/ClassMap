// ═══════════════════════════════════════════════
//  The new ClassMap Notes: a board (#/board/<id>). One page, 2560 × 1440, kept in the note's Yjs
//  document (board.js), so live boards in N5 need no change of format.
//    Tools    Select · Pen · Highlighter · Eraser · Sticky note · Text · Shape (box, circle, line,
//             arrow) · Picture · Undo · Redo · zoom. The pen is Slides' pen (ink.js): pressure from
//             an Apple Pencil, and once a pen has touched the board, fingers don't draw (palm rejection).
//    Select   tap an item to choose it, drag to move it, drag the corner to resize it, tap a chosen
//             note or text again to type in it. Delete removes it; the arrow keys nudge it.
//             The bar above the board changes with what's chosen: colours, Bring to front, Delete.
//    Fingers  with Select, a finger on the empty board scrolls it when it's zoomed in.
//    ⋯        Print (the board on one landscape sheet), Flip to a page, Pin, Move to the trash.
//  A board opened and left with no name and nothing on it is deleted on the way out.
// ═══════════════════════════════════════════════
import * as Y from 'yjs';
import { t } from './i18n.js';
import { esc, ICONS, toast, openMenu, openDialog } from './ui.js';
import { getNote, updateNote, openDoc, trashNote, restoreNote, deleteForever, saveFile, fileURL } from './store.js';
import { noteName } from './names.js';
import * as B from './board.js';
import { strokePath, strokeWidth, touches } from './ink.js';
import { FIELD as PAGE } from './page.js';
import { fillPage } from './editor.js';

const LOCAL = Symbol('board-local');
const COLOR = { ink: 'var(--b-ink)', teal: 'var(--teal)', coral: 'var(--coral)', amber: '#F5A524', green: '#3BA55C', white: '#FFFFFF' };
const WIDTHS = [[5, 'Thin'], [10, 'Medium'], [20, 'Thick']];
const ZOOMS = [1, 1.5, 2, 3];

let root = null, id = null, note = null, h = null, doc = null, undo = null;
let tool = 'select', ink = 'ink', width = 10, stickyColor = 'yellow', shapeKind = 'rect', zoom = 0, k = 1;
let selected = null, editing = null, penSeen = false, drag = null, summaryTimer = 0, ro = null, leaving = false;

export async function show(el, noteId, { fresh = false } = {}) {
  root = el; id = noteId; leaving = false; selected = null; editing = null; tool = 'select'; zoom = 0; drag = null;
  note = await getNote(id).catch(() => null);
  if (!note || note.trashedAt || note.kind !== 'board') { gone(); return; }
  try { h = await openDoc(id); } catch { gone(); return; }
  if (root !== el || id !== noteId) { h.close(); return; }
  doc = h.doc;
  undo = new Y.UndoManager(B.itemsOf(doc), { trackedOrigins: new Set([LOCAL]), captureTimeout: 400 });
  undo.on('stack-item-added', bar); undo.on('stack-item-popped', bar);
  B.itemsOf(doc).observeDeep(onChange);
  updateNote(id, { openedAt: Date.now() }, { touch: false }).catch(() => {});
  document.title = noteName(note) + ' — ' + t('ClassMap Notes');
  shell();
  render();
  fit();
  if (fresh) root.querySelector('.nt-title').focus();
}

export function refresh() {
  if (!root || !id) return;
  getNote(id).then(n => {
    if (!root || !n) return;
    if (n.trashedAt) { if (!leaving) location.hash = '#/'; return; }
    if (n.kind !== 'board' && !leaving) { location.hash = `#/${n.kind}/${n.id}`; return; }
    const was = note; note = n;
    const title = root.querySelector('.nt-title');
    if (title && document.activeElement !== title && was.title !== n.title) { title.value = n.title; root.querySelector('.nt-print-title').textContent = noteName(n); }
  }).catch(() => {});
}

export async function leave() {
  if (editing) finishEdit();
  ro?.disconnect(); ro = null;
  removeEventListener('keydown', onKey, true);
  const wasId = id, wasDoc = doc, handle = h, wasNote = note;
  root = null; id = null; h = null; doc = null;
  if (!handle) return;
  wasDoc.getMap(B.FIELD).unobserveDeep(onChange);
  undo?.destroy(); undo = null;
  if (summaryTimer) { clearTimeout(summaryTimer); summaryTimer = 0; }
  await saveSummary(wasId, wasDoc);
  const empty = B.boardIsEmpty(wasDoc);
  await handle.close();
  if (empty && !(wasNote?.title || '').trim() && !leaving) {
    const n = await getNote(wasId).catch(() => null);
    if (n && !n.title && !n.trashedAt && n.kind === 'board') { await trashNote(wasId); await deleteForever(wasId); }
  }
}
const saveSummary = (nid, d) => updateNote(nid, B.boardSummary(d), { touch: false }).catch(() => {});

function gone() {
  root.innerHTML = `<div class="nt-wrap"><div class="nt-empty nt-empty-small">
    <p>${esc(t('This board isn’t on this device any more.'))}</p>
    <a class="nt-btn nt-btn-ghost" href="#/">${ICONS.back}<span>${esc(t('Back to Notes'))}</span></a></div></div>`;
  id = null;
}

// ── the screen ──
const TOOLS = [
  ['select', 'Select', ICONS.cursor], ['pen', 'Pen', ICONS.pen], ['hl', 'Highlighter', ICONS.marker], ['erase', 'Eraser', ICONS.eraser],
  ['sticky', 'Sticky note', ICONS.sticky], ['text', 'Text', ICONS.blk_text], ['shape', 'Shape', ICONS.shape],
];
function shell() {
  root.innerHTML = `<div class="nt-board-screen">
    <div class="nt-wrap nt-board-top">
      <div class="nt-list-head nt-page-head">
        <a class="nt-icon-btn nt-back" href="#/" aria-label="${esc(t('Back to Notes'))}" title="${esc(t('Back to Notes'))}">${ICONS.back}</a>
        <input class="nt-title" type="text" maxlength="120" enterkeyhint="done" value="${esc(note.title)}" placeholder="${esc(t('Untitled board'))}" aria-label="${esc(t('Board name'))}" data-no-i18n>
        <button type="button" class="nt-icon-btn nt-board-more" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t('Board options'))}" title="${esc(t('Board options'))}">${ICONS.more}</button>
      </div>
      <h1 class="nt-print-title" data-no-i18n>${esc(noteName(note))}</h1>
    </div>
    <div class="nt-board-bars">
      <div class="nt-toolbar nt-board-tools" role="toolbar" aria-label="${esc(t('Board tools'))}">
        ${TOOLS.map(([v, l, ic]) => `<button type="button" class="nt-tool" data-btool="${v}" aria-pressed="${v === tool}" aria-label="${esc(t(l))}" title="${esc(t(l))}"${v === 'shape' ? ' aria-haspopup="menu"' : ''}>${ic}</button>`).join('')}
        <button type="button" class="nt-tool" data-bact="picture" aria-label="${esc(t('Picture'))}" title="${esc(t('Picture'))}">${ICONS.blk_picture}</button>
        <span class="nt-tool-sep" aria-hidden="true"></span>
        <button type="button" class="nt-tool" data-bact="undo" aria-label="${esc(t('Undo'))}" title="${esc(t('Undo'))}">${ICONS.undo}</button>
        <button type="button" class="nt-tool" data-bact="redo" aria-label="${esc(t('Redo'))}" title="${esc(t('Redo'))}">${ICONS.redo}</button>
        <button type="button" class="nt-tool" data-bact="zoom" aria-label="${esc(t('Zoom'))}" title="${esc(t('Zoom'))}"><span class="nt-zoom-label">100%</span></button>
      </div>
      <div class="nt-board-opts" role="toolbar" aria-label="${esc(t('Options'))}"></div>
    </div>
    <div class="nt-board-scroll" tabindex="-1">
      <div class="nt-board-sizer"><div class="nt-stage" role="application" aria-roledescription="${esc(t('board'))}" aria-label="${esc(noteName(note))}">
        <svg class="nt-layer nt-layer-shapes" viewBox="0 0 ${B.W} ${B.H}" aria-hidden="true"><defs><marker id="nt-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs><g class="nt-shapes"></g></svg>
        <div class="nt-layer nt-layer-items"></div>
        <svg class="nt-layer nt-layer-ink" viewBox="0 0 ${B.W} ${B.H}" aria-hidden="true"><g class="nt-strokes"></g><path class="nt-live" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect class="nt-live-box" fill="none" stroke-dasharray="12 10" stroke-width="4" visibility="hidden"/></svg>
        <div class="nt-sel" hidden><span class="nt-sel-handle" aria-hidden="true"></span></div>
      </div></div>
    </div>
    <input type="file" class="nt-file" accept="image/*" hidden>
  </div>`;
  const title = root.querySelector('.nt-title');
  title.addEventListener('change', () => rename(title.value));
  title.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); title.blur(); } });
  root.querySelector('.nt-board-more').addEventListener('click', e => menu(e.currentTarget));
  root.querySelector('.nt-board-tools').addEventListener('click', toolClick);
  root.querySelector('.nt-board-opts').addEventListener('click', optClick);
  root.querySelector('.nt-file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) addPicture(f); });
  const stage = root.querySelector('.nt-stage');
  stage.addEventListener('pointerdown', down);
  stage.addEventListener('pointermove', moveEv);
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  stage.addEventListener('dragstart', e => e.preventDefault());
  stage.addEventListener('focusin', e => { const it = e.target.closest('.nt-bitem[data-id]'); if (it && !editing && tool === 'select' && selected !== it.dataset.id) { selected = it.dataset.id; drawSel(); opts(); } });
  addEventListener('keydown', onKey, true);
  ro = new ResizeObserver(() => fit());
  ro.observe(root.querySelector('.nt-board-scroll'));
  bar(); opts();
}

function fit() {
  if (!root) return;
  const sc = root.querySelector('.nt-board-scroll');
  // the board takes the rest of the screen, at 16:9 when there's room
  const vh = window.visualViewport?.height || innerHeight, top = sc.getBoundingClientRect().top + scrollY;
  const avail = Math.max(180, Math.round(vh - top - 18));
  const wide = sc.parentElement.clientWidth;
  const h = Math.min(avail, Math.round(wide * 9 / 16) + 6);
  if (Math.abs(sc.offsetHeight - h) > 1) sc.style.height = h + 'px';
  sc.style.width = Math.min(wide, Math.round((h - 6) * 16 / 9) + 6) + 'px';
  const base = Math.min((sc.clientWidth - 2) / B.W, (sc.clientHeight - 2) / B.H);
  k = Math.max(0.05, base * ZOOMS[zoom]);
  const sizer = root.querySelector('.nt-board-sizer'), stage = root.querySelector('.nt-stage');
  sizer.style.width = B.W * k + 'px'; sizer.style.height = B.H * k + 'px';
  stage.style.transform = `scale(${k})`;
  root.querySelector('.nt-zoom-label').textContent = Math.round(ZOOMS[zoom] * 100) + '%';
  drawSel();
}

function onChange() {
  if (!root) return;
  if (!editing) render();
  clearTimeout(summaryTimer);
  const d = doc, nid = id;
  summaryTimer = setTimeout(() => { summaryTimer = 0; saveSummary(nid, d); }, 400);
}

// ── drawing the board ──
function render() {
  if (!root || !doc) return;
  const items = B.read(doc);
  if (selected && !items.some(i => i.id === selected)) selected = null;
  const shapes = [], html = [], strokes = [];
  for (const i of items) {
    if (i.type === 'shape') shapes.push(shapeSVG(i));
    else if (i.type === 'stroke') strokes.push(`<path class="nt-ink" data-id="${esc(i.id)}" d="${strokePath(i.pts)}" fill="none" stroke="${COLOR[i.c] || COLOR.ink}" stroke-width="${strokeWidth(i).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${i.hl ? ' stroke-opacity="0.38"' : ''}/>`);
    else html.push(itemHTML(i));
  }
  root.querySelector('.nt-shapes').innerHTML = shapes.join('');
  root.querySelector('.nt-strokes').innerHTML = strokes.join('');
  const layer = root.querySelector('.nt-layer-items'), focusId = document.activeElement?.closest?.('.nt-bitem')?.dataset.id;
  layer.innerHTML = html.join('');
  for (const img of layer.querySelectorAll('img[data-file]')) fileURL(img.dataset.file).then(u => { if (u) img.src = u; });
  if (focusId) layer.querySelector(`[data-id="${focusId}"]`)?.focus({ preventScroll: true });
  root.querySelector('.nt-stage').classList.toggle('nt-empty-board', !items.length);
  drawSel(); bar();
}

function shapeSVG(i) {
  const c = COLOR[i.color] || COLOR.ink, sw = i.s || 6;
  const common = `class="nt-shape" data-id="${esc(i.id)}" stroke="${c}" stroke-width="${sw}"${i.dash ? ' stroke-dasharray="28 18"' : ''}`;
  const fill = i.fill ? `fill="${c}" fill-opacity="${i.op ?? 1}"` : 'fill="none"';
  if (i.shape === 'ellipse') return `<ellipse ${common} ${fill} cx="${i.x + i.w / 2}" cy="${i.y + i.h / 2}" rx="${Math.abs(i.w / 2)}" ry="${Math.abs(i.h / 2)}"${i.fill ? ' stroke-opacity="0"' : ''}/>`;
  if (i.shape === 'line' || i.shape === 'arrow') return `<g data-id="${esc(i.id)}" class="nt-shape"><line x1="${i.x}" y1="${i.y}" x2="${i.x + i.w}" y2="${i.y + i.h}" stroke="transparent" stroke-width="${Math.max(40, sw * 4)}"/><line x1="${i.x}" y1="${i.y}" x2="${i.x + i.w}" y2="${i.y + i.h}" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"${i.dash ? ' stroke-dasharray="28 18"' : ''}${i.shape === 'arrow' ? ' marker-end="url(#nt-arrow)"' : ''}/></g>`;
  return `<rect ${common} ${fill} x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="${i.round ? 40 : 6}"${i.fill ? ' stroke-opacity="0"' : ''}/>`;
}

function itemHTML(i) {
  const style = `left:${i.x}px;top:${i.y}px;width:${i.w}px;${i.h && i.type !== 'text' ? `height:${i.h}px;` : ''}`;
  const words = esc(i.text || '');
  if (i.type === 'sticky') return `<div class="nt-bitem nt-sticky c-${esc(i.color || 'yellow')}" data-id="${esc(i.id)}" style="${style}" tabindex="0" role="note" aria-label="${esc(t('Sticky note: {}', i.text || t('empty')))}"><div class="nt-bitem-text" data-no-i18n>${words}</div></div>`;
  if (i.type === 'text') return `<div class="nt-bitem nt-btext s-${esc(i.size || 'p')} a-${esc(i.align || 'left')}" data-id="${esc(i.id)}" style="${style}${i.color ? `color:${COLOR[i.color]};` : ''}" tabindex="0" role="note" aria-label="${esc(t('Text: {}', i.text || t('empty')))}"><div class="nt-bitem-text" data-no-i18n>${words}</div></div>`;
  if (i.type === 'image') return `<div class="nt-bitem nt-bimg" data-id="${esc(i.id)}" style="${style}" tabindex="0" role="img" aria-label="${esc(t('Picture'))}"><img data-file="${esc(i.file)}" alt="" draggable="false"></div>`;
  return '';
}

// the outline around what's chosen, with its corner handle
function drawSel() {
  if (!root) return;
  const sel = root.querySelector('.nt-sel'), it = selected && doc ? B.read(doc).find(i => i.id === selected) : null;
  sel.style.transform = '';
  if (!it) { sel.hidden = true; return; }
  const b = B.boxOf(it), el = root.querySelector(`.nt-bitem[data-id="${selected}"]`);
  const bh = el && (it.type === 'text' || it.type === 'sticky') ? el.offsetHeight : b.h;
  sel.hidden = false;
  Object.assign(sel.style, { left: b.x - 8 + 'px', top: b.y - 8 + 'px', width: b.w + 16 + 'px', height: bh + 16 + 'px', borderWidth: Math.max(3, 3 / k) + 'px' });
  const hd = sel.querySelector('.nt-sel-handle'), size = Math.max(28, 22 / k);
  Object.assign(hd.style, { width: size + 'px', height: size + 'px', right: -size / 2 + 'px', bottom: -size / 2 + 'px' });
  hd.hidden = it.type === 'stroke';
}

// ── the toolbars ──
function bar() {
  if (!root) return;
  for (const b of root.querySelectorAll('[data-btool]')) b.setAttribute('aria-pressed', String(b.dataset.btool === tool));
  const u = root.querySelector('[data-bact="undo"]'), r = root.querySelector('[data-bact="redo"]');
  if (u) u.disabled = !undo?.canUndo();
  if (r) r.disabled = !undo?.canRedo();
  const stage = root.querySelector('.nt-stage');
  stage.dataset.tool = tool;
}

// the second bar: what the tool or the chosen item can do
function opts() {
  if (!root) return;
  const box = root.querySelector('.nt-board-opts');
  const it = selected && doc ? B.read(doc).find(i => i.id === selected) : null;
  let html = '';
  const swatches = (list, on, attr, sticky) => list.map(c => `<button type="button" class="nt-swatch${sticky ? ' nt-sticky-swatch c-' + c : ''}" ${attr}="${c}" aria-pressed="${c === on}" aria-label="${esc(t(cap(c)))}" title="${esc(t(cap(c)))}"${sticky ? '' : ` style="--sw:${COLOR[c]}"`}></button>`).join('');
  if (tool === 'pen' || tool === 'hl') {
    html = swatches(B.INK_COLORS, ink, 'data-ink') + '<span class="nt-tool-sep" aria-hidden="true"></span>'
      + WIDTHS.map(([v, l]) => `<button type="button" class="nt-tool nt-width" data-width="${v}" aria-pressed="${v === width}" aria-label="${esc(t(l))}" title="${esc(t(l))}"><span style="--w:${Math.max(3, v / 2)}px"></span></button>`).join('');
  } else if (tool === 'sticky') {
    html = swatches(B.STICKY_COLORS, stickyColor, 'data-sticky', true) + `<span class="nt-opts-hint">${esc(t('Tap the board to add a note'))}</span>`;
  } else if (tool === 'text') {
    html = `<span class="nt-opts-hint">${esc(t('Tap the board to add text'))}</span>`;
  } else if (tool === 'shape') {
    html = swatches(B.INK_COLORS.filter(c => c !== 'white'), ink, 'data-ink') + `<span class="nt-opts-hint">${esc(t('Drag on the board to draw it'))}</span>`;
  } else if (tool === 'erase') {
    html = `<span class="nt-opts-hint">${esc(t('Rub out pen and highlighter'))}</span>`;
  } else if (it) {
    if (it.type === 'sticky') html += swatches(B.STICKY_COLORS, it.color, 'data-set-sticky', true);
    if (it.type === 'shape' || it.type === 'stroke' || it.type === 'text') html += swatches(B.INK_COLORS, it.type === 'stroke' ? it.c : it.color || 'ink', 'data-set-ink');
    if (it.type === 'text') html += `<span class="nt-tool-sep" aria-hidden="true"></span>${['h1', 'h2', 'p'].map(s => `<button type="button" class="nt-tool nt-tool-text" data-set-size="${s}" aria-pressed="${(it.size || 'p') === s}">${esc(t({ h1: 'Big', h2: 'Medium', p: 'Small' }[s]))}</button>`).join('')}`;
    if (it.type === 'sticky' || it.type === 'text') html += `<button type="button" class="nt-tool nt-tool-text" data-sel="edit">${ICONS.edit}<span>${esc(t('Type'))}</span></button>`;
    html += `<button type="button" class="nt-tool nt-tool-text" data-sel="front">${esc(t('Bring to front'))}</button>
      <button type="button" class="nt-tool nt-tool-text nt-tool-danger" data-sel="delete">${ICONS.trash}<span>${esc(t('Delete'))}</span></button>`;
  } else {
    html = `<span class="nt-opts-hint">${esc(t('Tap something to move it, or pick a tool'))}</span>`;
  }
  box.innerHTML = html;
}
const cap = c => c[0].toUpperCase() + c.slice(1);

function setTool(v) {
  if (editing) finishEdit();
  undo?.stopCapturing();
  tool = v;
  if (v !== 'select') { selected = null; drawSel(); }
  bar(); opts();
}

function toolClick(e) {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.btool === 'shape') {
    const kinds = [['rect', 'Box'], ['ellipse', 'Circle'], ['line', 'Line'], ['arrow', 'Arrow']];
    openMenu(b, kinds.map(([v, l]) => ({ label: t(l), checked: tool === 'shape' && shapeKind === v, run: () => { shapeKind = v; setTool('shape'); } })), { label: t('Shape') });
    return;
  }
  if (b.dataset.btool) { setTool(b.dataset.btool); return; }
  const a = b.dataset.bact;
  if (a === 'undo') { undo.undo(); selected = null; render(); opts(); }
  else if (a === 'redo') { undo.redo(); render(); opts(); }
  else if (a === 'picture') root.querySelector('.nt-file').click();
  else if (a === 'zoom') { zoom = (zoom + 1) % ZOOMS.length; fit(); }
}

function optClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.ink) { ink = b.dataset.ink; if (tool === 'erase') tool = 'pen'; bar(); opts(); return; }
  if (b.dataset.width) { width = +b.dataset.width; opts(); return; }
  if (b.dataset.sticky) { stickyColor = b.dataset.sticky; opts(); return; }
  if (!selected) return;
  const it = B.read(doc).find(i => i.id === selected);
  if (!it) return;
  if (b.dataset.setSticky) B.update(doc, selected, { color: b.dataset.setSticky }, LOCAL);
  else if (b.dataset.setInk) B.update(doc, selected, it.type === 'stroke' ? { c: b.dataset.setInk } : { color: b.dataset.setInk }, LOCAL);
  else if (b.dataset.setSize) B.update(doc, selected, { size: b.dataset.setSize }, LOCAL);
  else if (b.dataset.sel === 'front') B.toFront(doc, selected, LOCAL);
  else if (b.dataset.sel === 'edit') startEdit(selected);
  else if (b.dataset.sel === 'delete') deleteSelected();
  opts();
}

function deleteSelected() {
  if (!selected) return;
  B.remove(doc, selected, LOCAL);
  selected = null;
  render(); opts();
  toast(t('Deleted'), { ms: 4000, actions: [{ label: t('Undo'), run: () => { undo?.undo(); render(); } }] });
}

// ── pointers ──
const at = e => { const r = root.querySelector('.nt-stage').getBoundingClientRect(); return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
const pressure = e => Math.round((e.pointerType === 'mouse' ? 0.5 : e.pressure || 0.5) * 100);

function down(e) {
  if (editing && e.target.closest('.nt-editing')) return;           // typing in a note: the caret moves
  if (editing) finishEdit();
  if (e.pointerType === 'pen') penSeen = true;
  const drawing = tool === 'pen' || tool === 'hl' || tool === 'erase';
  if (drawing && e.pointerType === 'touch' && penSeen) return;    // a resting palm
  if (e.button > 0 && e.pointerType === 'mouse') return;
  const stage = root.querySelector('.nt-stage');
  const [x, y] = at(e);
  if (tool === 'select') {
    const handle = e.target.closest('.nt-sel-handle');
    const hit = handle ? root.querySelector(`[data-id="${selected}"]`) : e.target.closest('[data-id]');
    if (!hit) { selected = null; drawSel(); opts(); return; }          // the empty board: let a finger scroll it
    e.preventDefault();
    const hid = hit.dataset.id, was = selected;
    selected = hid;
    const it = B.read(doc).find(i => i.id === hid);
    drag = { kind: handle ? 'resize' : 'move', id: hid, x0: x, y0: y, it, moved: false, wasSelected: was === hid, pid: e.pointerId };
    stage.setPointerCapture(e.pointerId);
    drawSel(); opts();
    return;
  }
  e.preventDefault();
  stage.setPointerCapture(e.pointerId);
  if (tool === 'erase') { drag = { kind: 'erase', pid: e.pointerId }; eraseAt(x, y); return; }
  if (tool === 'pen' || tool === 'hl') {
    drag = { kind: 'ink', pid: e.pointerId, s: { c: ink, s: tool === 'hl' ? width * 2.4 : width, hl: tool === 'hl', pts: [Math.round(x), Math.round(y), pressure(e)] } };
    liveInk();
    return;
  }
  drag = { kind: tool, pid: e.pointerId, x0: x, y0: y, x1: x, y1: y };
}

function moveEv(e) {
  if (!drag || e.pointerId !== drag.pid) return;
  const evs = e.getCoalescedEvents?.() || [e];
  if (drag.kind === 'ink') {
    for (const ev of evs) {
      const [x, y] = at(ev), p = drag.s.pts, n = p.length;
      if (Math.hypot(x - p[n - 3], y - p[n - 2]) >= 1.5) p.push(Math.round(x), Math.round(y), pressure(ev));
    }
    liveInk();
    return;
  }
  if (drag.kind === 'erase') { for (const ev of evs) eraseAt(...at(ev)); return; }
  const [x, y] = at(e);
  if (drag.kind === 'move' || drag.kind === 'resize') {
    const dx = x - drag.x0, dy = y - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) * k < 4) return;
    drag.moved = true; drag.dx = dx; drag.dy = dy;
    preview();
    return;
  }
  drag.x1 = x; drag.y1 = y;
  if (drag.kind === 'shape') liveBox();
}

function up(e) {
  if (!drag || e.pointerId !== drag.pid) return;
  const d = drag;
  drag = null;
  queueMicrotask(() => undo?.stopCapturing());     // each stroke, move or rub-out is its own step for Undo
  root.querySelector('.nt-live').setAttribute('d', '');
  root.querySelector('.nt-live-box').setAttribute('visibility', 'hidden');
  if (d.kind === 'ink') { if (d.s.pts.length >= 3) B.add(doc, { type: 'stroke', ...d.s }, LOCAL); return; }
  if (d.kind === 'erase') return;
  if (d.kind === 'move') {
    if (d.moved) B.move(doc, [d.id], d.dx, d.dy, LOCAL);
    else if (d.wasSelected && (d.it.type === 'sticky' || d.it.type === 'text')) startEdit(d.id);   // a second tap: type
    else render();
    return;
  }
  if (d.kind === 'resize') { if (d.moved) commitResize(d); return; }
  const [x, y] = [d.x1, d.y1];
  if (d.kind === 'sticky') {
    const nid = B.add(doc, { type: 'sticky', color: stickyColor, x: x - B.STICKY / 2, y: y - B.STICKY / 2, w: B.STICKY, h: B.STICKY, text: '' }, LOCAL);
    setTool('select'); selected = nid; render(); startEdit(nid);
  } else if (d.kind === 'text') {
    const nid = B.add(doc, { type: 'text', x: x - 20, y: y - 30, w: 700, size: 'h2', align: 'left', text: '' }, LOCAL);
    setTool('select'); selected = nid; render(); startEdit(nid);
  } else if (d.kind === 'shape') {
    let { x0, y0, x1, y1 } = d;
    const line = shapeKind === 'line' || shapeKind === 'arrow';
    if (Math.hypot(x1 - x0, y1 - y0) < 30) { x0 -= 150; y0 -= 100; x1 = x0 + 300; y1 = line ? y0 : y0 + 200; }
    const nid = B.add(doc, line ? { type: 'shape', shape: shapeKind, color: ink, x: x0, y: y0, w: x1 - x0, h: y1 - y0, fill: false, s: 8 }
      : { type: 'shape', shape: shapeKind, color: ink, x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), fill: false, s: 8 }, LOCAL);
    setTool('select'); selected = nid; render(); opts();
  }
}

// while dragging: move the drawing, not the document (one change when the finger lifts)
function preview() {
  const d = drag, el = root.querySelector(`[data-id="${d.id}"]`);
  if (!el) return;
  if (d.kind === 'move') {
    if (el instanceof SVGElement) el.setAttribute('transform', `translate(${d.dx} ${d.dy})`);
    else el.style.transform = `translate(${d.dx}px, ${d.dy}px)`;
    const sel = root.querySelector('.nt-sel');
    sel.style.transform = `translate(${d.dx}px, ${d.dy}px)`;
  } else {
    const it = resized(d);
    if (it.type === 'sticky' || it.type === 'image' || it.type === 'text') { el.style.width = it.w + 'px'; if (it.type !== 'text') el.style.height = it.h + 'px'; }
    else el.outerHTML = shapeSVG(it);
    const b = B.boxOf(it), sel = root.querySelector('.nt-sel');
    Object.assign(sel.style, { width: b.w + 16 + 'px', height: (it.type === 'text' ? root.querySelector(`[data-id="${d.id}"]`)?.offsetHeight || b.h : b.h) + 16 + 'px' });
  }
}
function resized(d) {
  const it = { ...d.it };
  if (it.type === 'shape' && (it.shape === 'line' || it.shape === 'arrow')) { it.w = Math.round(it.w + d.dx); it.h = Math.round(it.h + d.dy); return it; }
  const minW = it.type === 'text' ? 120 : 60;
  it.w = Math.max(minW, Math.round(it.w + d.dx));
  if (it.type === 'image') it.h = Math.round(it.w * (d.it.h / d.it.w));
  else if (it.type !== 'text') it.h = Math.max(60, Math.round((it.h || 0) + d.dy));
  return it;
}
function commitResize(d) {
  const it = resized(d);
  B.update(doc, d.id, it.type === 'text' ? { w: it.w } : { w: it.w, h: it.h }, LOCAL);
  root.querySelector('.nt-sel').style.transform = '';
}

function liveInk() {
  const s = drag.s, p = root.querySelector('.nt-live');
  p.setAttribute('d', strokePath(s.pts));
  p.setAttribute('stroke', COLOR[s.c] || COLOR.ink);
  p.setAttribute('stroke-width', strokeWidth(s).toFixed(1));
  p.setAttribute('stroke-opacity', s.hl ? '0.38' : '1');
}
function liveBox() {
  const d = drag, r = root.querySelector('.nt-live-box');
  r.setAttribute('x', Math.min(d.x0, d.x1)); r.setAttribute('y', Math.min(d.y0, d.y1));
  r.setAttribute('width', Math.abs(d.x1 - d.x0)); r.setAttribute('height', Math.abs(d.y1 - d.y0));
  r.setAttribute('stroke', COLOR[ink] || COLOR.ink);
  r.setAttribute('rx', shapeKind === 'ellipse' ? Math.min(Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0)) / 2 : 6);
  r.setAttribute('visibility', 'visible');
}
function eraseAt(x, y) {
  const reach = 14 / k + 6;
  const gone = B.read(doc).filter(i => i.type === 'stroke' && touches(i, x, y, reach)).map(i => i.id);
  if (gone.length) B.remove(doc, gone, LOCAL);
}

// ── typing in a note or text ──
function startEdit(itemId) {
  const el = root?.querySelector(`.nt-bitem[data-id="${itemId}"]`);
  if (!el) return;
  editing = itemId; selected = itemId;
  const tx = el.querySelector('.nt-bitem-text');
  el.classList.add('nt-editing');
  try { tx.contentEditable = 'plaintext-only'; } catch { tx.contentEditable = 'true'; }
  if (tx.contentEditable !== 'plaintext-only') tx.contentEditable = 'true';
  tx.focus();
  const r = document.createRange(); r.selectNodeContents(tx); r.collapse(false);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  tx.addEventListener('blur', finishEdit, { once: true });
  tx.addEventListener('input', drawSel);
  drawSel(); opts();
}
function finishEdit() {
  if (!editing || !root) { editing = null; return; }
  const itemId = editing;
  editing = null;
  const el = root.querySelector(`.nt-bitem[data-id="${itemId}"]`), tx = el?.querySelector('.nt-bitem-text');
  if (tx) {
    const text = tx.innerText.replace(/\n$/, '');
    tx.contentEditable = 'false';
    el.classList.remove('nt-editing');
    const it = B.read(doc).find(i => i.id === itemId);
    if (it && it.text !== text) {
      if (!text.trim() && it.type === 'text') B.remove(doc, itemId, LOCAL);     // an empty text box goes
      else B.update(doc, itemId, { text }, LOCAL);
    }
  }
  render(); opts();
}

// ── keys ──
function onKey(e) {
  if (!root) return;
  const inStage = root.querySelector('.nt-board-screen')?.contains(document.activeElement) || document.activeElement === document.body;
  if (!inStage || document.activeElement?.matches?.('input, textarea')) return;
  if (document.querySelector('.nt-overlay, .nt-menu')) return;
  if (editing) {
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); const was = editing; finishEdit(); root.querySelector(`.nt-bitem[data-id="${was}"]`)?.focus(); }
    return;
  }
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? undo.redo() : undo.undo(); render(); opts(); return; }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); undo.redo(); render(); opts(); return; }
  if (!selected) { if (e.key === 'Escape' && tool !== 'select') setTool('select'); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
  else if (e.key === 'Escape') { selected = null; drawSel(); opts(); }
  else if (e.key === 'Enter') { const it = B.read(doc).find(i => i.id === selected); if (it && (it.type === 'sticky' || it.type === 'text')) { e.preventDefault(); startEdit(selected); } }
  else if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    const step = e.shiftKey ? 50 : 10;
    B.move(doc, [selected], e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0, LOCAL);
  }
}

// ── pictures ──
async function addPicture(file) {
  const nid = id;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.85)) || await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    if (!doc || id !== nid) return;
    const fid = await saveFile(nid, blob);
    const w = Math.min(900, c.width), hh = Math.round(w * c.height / c.width);
    const sc = root.querySelector('.nt-board-scroll');
    const cx = (sc.scrollLeft + sc.clientWidth / 2) / k, cy = (sc.scrollTop + sc.clientHeight / 2) / k;
    selected = B.add(doc, { type: 'image', file: fid, x: Math.min(B.W - w, Math.max(0, cx - w / 2)), y: Math.min(B.H - hh, Math.max(0, cy - hh / 2)), w, h: hh }, LOCAL);
    setTool('select'); render(); opts();
  } catch { toast(t('That picture couldn’t be added.')); }
}

async function rename(value) {
  note = await updateNote(id, { title: value.trim() }, { touch: false }) || note;
  document.title = noteName(note) + ' — ' + t('ClassMap Notes');
  root.querySelector('.nt-print-title').textContent = noteName(note);
}

// ── ⋯ ──
function menu(anchor) {
  openMenu(anchor, [
    { label: t('Print'), icon: ICONS.print, run: () => { selected = null; drawSel(); setTimeout(() => window.print(), 60); } },
    { label: t('Flip to a page'), icon: ICONS.page, run: flipToPage },
    { label: note.pinned ? t('Unpin') : t('Pin to the top'), icon: ICONS.pin, run: async () => { note = await updateNote(id, { pinned: !note.pinned }, { touch: false }) || note; } },
    { sep: true },
    { label: t('Clear the board'), icon: ICONS.close, run: async () => {
      if (B.boardIsEmpty(doc)) return;
      const ok = await openDialog({ title: t('Clear the board?'), body: `<p>${esc(t('Everything on it goes. Undo brings it back.'))}</p>`, actions: [{ label: t('Cancel'), value: false }, { label: t('Clear it'), kind: 'danger', value: true }] });
      if (ok) { B.remove(doc, [...B.itemsOf(doc).keys()], LOCAL); selected = null; render(); opts(); }
    } },
    { label: t('Move to the trash'), icon: ICONS.trash, kind: 'danger', run: async () => {
      const nid = id, name = noteName(note);
      leaving = true;
      await trashNote(nid);
      location.hash = '#/';
      toast(t('“{}” is in the trash', name), { actions: [{ label: t('Undo'), run: async () => { await restoreNote(nid); location.hash = '#/board/' + nid; } }] });
    } },
  ], { label: t('Board options') });
}

// a board and a page share one document: flipping shows the other side. The first time, the side
// that's empty is filled from the other (notes become a bulleted list).
async function flipToPage() {
  const nid = id, d = doc;
  if (d.getXmlFragment(PAGE).length === 0 && !B.boardIsEmpty(d)) {
    fillPage(d, B.pageFromBoard(B.read(d)));
  }
  leaving = true;
  await updateNote(nid, { kind: 'page' }, { touch: false });
  location.hash = '#/page/' + nid;
  toast(t('Flipped to a page. The board is still there: ⋯ → Flip to a board.'));
}

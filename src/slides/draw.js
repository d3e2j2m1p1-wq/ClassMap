// ═══════════════════════════════════════════════
//  ClassMap Slides: the drawing block's editor. Made for the Apple Pencil (pressure, palm
//  rejection: once a pen is used, fingers don't draw) and works with a mouse or a finger too.
//  Strokes are kept as points, so a drawing stays sharp at any size and can be edited again.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { $, $$, el, esc, openDialog } from './ui.js';
import { strokePath, strokeWidth } from './blocks.js';

const PENS = [['pen', 'Pen'], ['hl', 'Highlighter'], ['erase', 'Eraser']];
const COLORS = ['ink', 'teal', 'coral', 'amber', 'green', 'white'];
const WIDTHS = [[4, 'Thin'], [9, 'Medium'], [18, 'Thick']];

// resolve(name) → a real colour for the canvas (the theme's shade)
export function editDrawing(block, resolve) {
  let strokes = structuredClone(block.strokes || []);
  const W = block.w || 1200, H = block.h || 675;
  const undo = [], redo = [];
  let tool = 'pen', color = 'ink', width = 9, penSeen = false;
  const body = el('div', { class: 'sl-draw' });
  body.innerHTML = `
    <div class="sl-draw-bar" role="toolbar" aria-label="${esc(t('Drawing tools'))}">
      <div class="sl-seg">${PENS.map(([v, l]) => `<button type="button" data-tool="${v}" aria-pressed="${v === tool}">${esc(t(l))}</button>`).join('')}</div>
      <span class="sl-draw-colors">${COLORS.map(c => `<button type="button" class="sl-color" data-c="${c}" style="background:${resolve(c)}" aria-label="${esc(t(c === 'white' ? 'White' : c === 'ink' ? 'Main text colour' : 'Accent {}', COLORS.indexOf(c)))}" aria-pressed="${c === color}"></button>`).join('')}</span>
      <div class="sl-seg">${WIDTHS.map(([v, l]) => `<button type="button" data-w="${v}" aria-pressed="${v === width}">${esc(t(l))}</button>`).join('')}</div>
      <button type="button" class="sl-btn sl-btn-ghost" data-act="undo">${esc(t('Undo'))}</button>
      <button type="button" class="sl-btn sl-btn-ghost" data-act="redo">${esc(t('Redo'))}</button>
      <button type="button" class="sl-btn sl-btn-ghost" data-act="clear">${esc(t('Clear'))}</button>
    </div>
    <div class="sl-draw-area"><canvas class="sl-draw-canvas" aria-label="${esc(t('Drawing area'))}"></canvas></div>`;
  const cv = $('canvas', body), area = $('.sl-draw-area', body);
  let k = 1, dpr = 1;
  const fit = () => {
    const aw = area.clientWidth - 8, ah = area.clientHeight - 8;
    if (aw <= 0 || ah <= 0) return;
    k = Math.min(aw / W, ah / H);
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.style.width = W * k + 'px'; cv.style.height = H * k + 'px';
    cv.width = Math.round(W * k * dpr); cv.height = Math.round(H * k * dpr);
    paint();
  };
  const g = cv.getContext('2d');
  cv.style.background = resolve('bg');
  const drawStroke = s => {
    g.strokeStyle = resolve(s.c);
    g.globalAlpha = s.hl ? 0.38 : 1;
    g.lineWidth = strokeWidth(s);
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.stroke(new Path2D(strokePath(s.pts)));
    g.globalAlpha = 1;
  };
  function paint(live) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    g.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
    strokes.forEach(drawStroke);
    if (live) drawStroke(live);
  }
  const snapshot = () => { undo.push(JSON.stringify(strokes)); if (undo.length > 80) undo.shift(); redo.length = 0; };
  const at = e => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / k), Math.round((e.clientY - r.top) / k), Math.round((e.pointerType === 'mouse' ? 0.5 : e.pressure || 0.5) * 100)]; };
  let cur = null, erasing = false;
  const eraseAt = ([x, y]) => {
    const r = 14 / k + 6;
    const before = strokes.length;
    strokes = strokes.filter(s => { for (let i = 0; i < s.pts.length; i += 3) if (Math.hypot(s.pts[i] - x, s.pts[i + 1] - y) < r + strokeWidth(s) / 2) return false; return true; });
    if (strokes.length !== before) paint();
  };
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'pen') penSeen = true;
    else if (e.pointerType === 'touch' && penSeen) return;          // a resting palm
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    snapshot();
    if (tool === 'erase' || e.button === 5) { erasing = true; eraseAt(at(e)); return; }
    cur = { c: color, s: tool === 'hl' ? width * 2.4 : width, hl: tool === 'hl', pts: at(e), id: e.pointerId };
    paint(cur);
  });
  cv.addEventListener('pointermove', e => {
    if (erasing) { (e.getCoalescedEvents?.() || [e]).forEach(x => eraseAt(at(x))); return; }
    if (!cur || e.pointerId !== cur.id) return;
    for (const x of e.getCoalescedEvents?.() || [e]) {
      const p = at(x), n = cur.pts.length;
      if (Math.hypot(p[0] - cur.pts[n - 3], p[1] - cur.pts[n - 2]) >= 1.5) cur.pts.push(...p);
    }
    paint(cur);
  });
  const end = e => {
    if (erasing) { erasing = false; if (undo.at(-1) === JSON.stringify(strokes)) undo.pop(); return; }
    if (!cur || e.pointerId !== cur.id) return;
    const { id, ...s } = cur; void id;
    strokes.push(s);
    cur = null;
    paint();
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  body.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tool) { tool = b.dataset.tool; $$('[data-tool]', body).forEach(x => x.setAttribute('aria-pressed', String(x === b))); }
    if (b.dataset.c) { color = b.dataset.c; if (tool === 'erase') { tool = 'pen'; $$('[data-tool]', body).forEach(x => x.setAttribute('aria-pressed', String(x.dataset.tool === 'pen'))); } $$('[data-c]', body).forEach(x => x.setAttribute('aria-pressed', String(x === b))); }
    if (b.dataset.w) { width = +b.dataset.w; $$('[data-w]', body).forEach(x => x.setAttribute('aria-pressed', String(x === b))); }
    const a = b.dataset.act;
    if (a === 'undo' && undo.length) { redo.push(JSON.stringify(strokes)); strokes = JSON.parse(undo.pop()); paint(); }
    if (a === 'redo' && redo.length) { undo.push(JSON.stringify(strokes)); strokes = JSON.parse(redo.pop()); paint(); }
    if (a === 'clear' && strokes.length) { snapshot(); strokes = []; paint(); }
  });
  const ro = new ResizeObserver(fit);
  let out = null;
  return openDialog({
    title: t('Drawing'), body, className: 'sl-draw-dialog',
    actions: [{ label: t('Cancel'), value: null }, { label: t('Done'), kind: 'primary', onClick: () => { out = strokes; } }],
    onOpen: () => { ro.observe(area); requestAnimationFrame(fit); },
  }).then(() => { ro.disconnect(); return out; });
}

// ═══════════════════════════════════════════════
//  ClassMap Slides: freeform. On a freeform slide each block has a box { x, y, w, r } in design
//  pixels (text grows downward by itself; pictures keep their shape). The frame, handles and
//  guides are drawn over the slide in screen pixels so they stay the same size at any zoom and
//  are big enough for a finger or an Apple Pencil.
//  "Back to grid" puts the blocks back into the slide's layout in reading order (top to bottom,
//  left to right). No block is ever dropped.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { ICONS, esc } from './ui.js';
import { applyLayout } from './layouts.js';

// Start freeform from what's on screen: each block keeps the place and width it has now
export function enterFree(slide, shell) {
  const k = shell.getBoundingClientRect().width / shell.offsetWidth || 1;
  const sr = shell.getBoundingClientRect();
  slide.blocks.forEach((b, i) => {
    const e = shell.querySelector(`[data-id="${b.id}"]`);
    if (!e) { b.box = { x: 80 + i * 24, y: 80 + i * 24, w: 520, r: 0 }; return; }
    const r = e.getBoundingClientRect();
    b.box = { x: Math.round((r.left - sr.left) / k), y: Math.round((r.top - sr.top) / k), w: Math.max(60, Math.round(r.width / k)), r: 0 };
  });
  slide.free = true;
}
// Back to the layout: reading order decides which block goes first
export function backToGrid(slide) {
  const pos = b => b.box || { x: 0, y: 0 };
  slide.blocks.sort((a, b) => {
    const dy = pos(a).y - pos(b).y;
    return Math.abs(dy) > 24 ? dy : pos(a).x - pos(b).x;
  });
  slide.blocks.forEach(b => { delete b.box; });
  delete slide.free;
  applyLayout(slide, slide.layout || 'stack');
}
// Where a new block goes on a freeform slide
export const newBox = (slide, image) => {
  const n = slide.blocks.length;
  return { x: 140 + (n % 6) * 30, y: 120 + (n % 6) * 30, w: image ? 420 : 640, r: 0 };
};

// The frame around the chosen block, with handles. ctx = { layer, shell, k, block, others, onBegin, onLive, onEnd }
// onBegin(): before the first change (one Undo step); onLive(box): while dragging; onEnd(): when let go.
export function drawFrame(ctx) {
  const { layer, shell, k, block } = ctx;
  layer.innerHTML = '';
  const e = shell.querySelector(`.sl-free[data-id="${block.id}"]`);
  if (!e || !block.box) return;
  const frame = document.createElement('div');
  frame.className = 'sl-frame';
  const place = () => {
    const b = block.box;
    frame.style.left = b.x * k + 'px'; frame.style.top = b.y * k + 'px';
    frame.style.width = b.w * k + 'px'; frame.style.height = e.offsetHeight * k + 'px';
    frame.style.transform = b.r ? `rotate(${b.r}deg)` : '';
  };
  place();
  frame.innerHTML = `
    <button type="button" class="sl-grip" data-h="move" aria-label="${esc(t('Move (arrow keys nudge)'))}">${ICONS.move}<span>${esc(t('Move'))}</span></button>
    <button type="button" class="sl-h sl-h-r" data-h="rotate" aria-label="${esc(t('Rotate'))}">${ICONS.rotate}</button>
    <button type="button" class="sl-h sl-h-w" data-h="w" aria-label="${esc(t('Make narrower or wider'))}"></button>
    <button type="button" class="sl-h sl-h-e" data-h="e" aria-label="${esc(t('Make narrower or wider'))}"></button>
    <button type="button" class="sl-h sl-h-sw" data-h="w" tabindex="-1" aria-hidden="true"></button>
    <button type="button" class="sl-h sl-h-se" data-h="e" tabindex="-1" aria-hidden="true"></button>`;
  layer.append(frame);
  frame.addEventListener('mousedown', ev => ev.preventDefault());   // keep the text cursor
  frame.addEventListener('pointerdown', ev => {
    const h = ev.target.closest('[data-h]')?.dataset.h;
    if (h) drag(ev, h);
  });
  // arrow keys on the Move button nudge the block (Shift = 10 px)
  frame.querySelector('.sl-grip').addEventListener('keydown', ev => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (!d) return;
    ev.preventDefault();
    const n = ev.shiftKey ? 10 : 1;
    ctx.onBegin();
    block.box = { ...block.box, x: block.box.x + d[0] * n, y: block.box.y + d[1] * n };
    for (const f of ctx.followers || []) { f.block.box = { ...f.block.box, x: f.block.box.x + d[0] * n, y: f.block.box.y + d[1] * n }; place1(f); }
    apply(); ctx.onEnd();
  });
  const apply = () => {
    const b = block.box;
    e.style.left = b.x + 'px'; e.style.top = b.y + 'px'; e.style.width = b.w + 'px';
    e.style.transform = b.r ? `rotate(${b.r}deg)` : '';
    place();
    ctx.onLive?.(b);
  };
  ctx.redraw = place;
  // Slides 12: the rest of a group moves with it
  const place1 = f => { f.el.style.left = f.block.box.x + 'px'; f.el.style.top = f.block.box.y + 'px'; };

  // one drag: move, resize from the left or right, or rotate
  const drag = (ev, h) => {
    ev.preventDefault();
    ev.stopPropagation();
    const target = ev.target.closest('[data-h]') || ev.target;
    try { target.setPointerCapture(ev.pointerId); } catch { /* */ }
    const start = { ...block.box }, px = ev.clientX, py = ev.clientY;
    const fstart = (ctx.followers || []).map(f => ({ ...f.block.box }));
    const W = shell.offsetWidth, H = shell.offsetHeight;
    const bh = e.offsetHeight;
    const snap = 8 / k;
    const others = ctx.others.map(o => ({ x: [o.box.x, o.box.x + o.box.w / 2, o.box.x + o.box.w], y: [o.box.y, o.box.y + o.h / 2, o.box.y + o.h] }));
    const xs = [0, W / 2, W, ...others.flatMap(o => o.x)], ys = [0, H / 2, H, ...others.flatMap(o => o.y)];
    let began = false, angle = null;
    const fr = frame.getBoundingClientRect();
    const cx = fr.left + fr.width / 2, cy = fr.top + fr.height / 2;
    const move = m => {
      const dx = (m.clientX - px) / k, dy = (m.clientY - py) / k;
      if (!began) { if (Math.hypot(dx * k, dy * k) < 3) return; began = true; ctx.onBegin(); }
      const b = { ...start };
      const guides = [];
      if (h === 'move') {
        b.x = start.x + dx; b.y = start.y + dy;
        if (!m.altKey && !b.r) {
          const sx = best([b.x, b.x + b.w / 2, b.x + b.w], xs, snap), sy = best([b.y, b.y + bh / 2, b.y + bh], ys, snap);
          if (sx) { b.x += sx.d; guides.push(['v', sx.at]); }
          if (sy) { b.y += sy.d; guides.push(['h', sy.at]); }
        }
        b.x = Math.round(b.x); b.y = Math.round(b.y);
        (ctx.followers || []).forEach((f, i) => { f.block.box = { ...fstart[i], x: fstart[i].x + b.x - start.x, y: fstart[i].y + b.y - start.y }; place1(f); });
      } else if (h === 'e' || h === 'w') {
        const rad = (start.r || 0) * Math.PI / 180;
        const along = dx * Math.cos(rad) + dy * Math.sin(rad);
        if (h === 'e') b.w = Math.max(60, Math.round(start.w + along));
        else { b.w = Math.max(60, Math.round(start.w - along)); b.x = Math.round(start.x + start.w - b.w); }
      } else if (h === 'rotate') {
        let a = Math.atan2(m.clientY - cy, m.clientX - cx) * 180 / Math.PI + 90;
        if (!m.shiftKey) a = Math.round(a / 15) * 15;
        a = ((Math.round(a) % 360) + 540) % 360 - 180;
        b.r = a === -180 ? 180 : a;
        angle = b.r;
      }
      block.box = b;
      apply();
      showGuides(guides, angle);
    };
    const showGuides = (gs, a) => {
      layer.querySelectorAll('.sl-guide, .sl-angle').forEach(x => x.remove());
      for (const [d, at] of gs) {
        const g = document.createElement('div');
        g.className = 'sl-guide ' + d;
        g.style[d === 'v' ? 'left' : 'top'] = at * k + 'px';
        layer.append(g);
      }
      if (a != null) {
        const l = document.createElement('div');
        l.className = 'sl-angle';
        l.textContent = a + '°';
        l.style.left = (block.box.x + block.box.w / 2) * k + 'px';
        l.style.top = block.box.y * k - 40 + 'px';
        layer.append(l);
      }
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      showGuides([], null);
      if (began) ctx.onEnd();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  };
  ctx.drag = drag;
  return ctx;
}
// The nearest line within reach: { d: how far to shift, at: where the guide goes }
function best(edges, lines, reach) {
  let out = null;
  for (const e of edges) for (const l of lines) {
    const d = l - e;
    if (Math.abs(d) <= reach && (!out || Math.abs(d) < Math.abs(out.d))) out = { d, at: l };
  }
  return out;
}

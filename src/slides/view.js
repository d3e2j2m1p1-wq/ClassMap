// ═══════════════════════════════════════════════
//  ClassMap Slides: zoom, rulers and the minimap (Slides 12).
//    Zoom: the slide fits the window at 1; up to 4 × that. Ctrl/⌘ + wheel, Ctrl/⌘ + = − 0.
//    Rulers: along the top and left of the slide, in slide pixels (a 16:9 slide is 1280 × 720),
//      with the picked block marked on them.
//    Minimap: when zoomed in, a small picture of the slide with the part you see; drag to look around.
// ═══════════════════════════════════════════════
import { thumb } from './render.js';

export const ZOOMS = [1, 1.25, 1.5, 2, 3, 4];
export const zoomStep = (z, dir) => (dir > 0 ? ZOOMS.find(v => v > z + 0.001) ?? ZOOMS.at(-1) : [...ZOOMS].reverse().find(v => v < z - 0.001) ?? 1);

const RULER = 20;
// one ruler: a canvas along `len` screen pixels, k screen pixels per slide pixel, starting at `from`
function drawRuler(cv, { len, k, from, mark, vertical, dark }) {
  const dpr = devicePixelRatio || 1;
  const W = vertical ? RULER : len, H = vertical ? len : RULER;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  g.fillStyle = dark ? '#262a30' : '#fbf6ea'; g.fillRect(0, 0, W, H);
  if (mark) { g.fillStyle = 'rgba(14,138,158,.28)'; const a = from + mark[0] * k, b = from + mark[1] * k; if (vertical) g.fillRect(0, a, RULER, b - a); else g.fillRect(a, 0, b - a, RULER); }
  // a tick every 10, 50 or 100 slide pixels, whatever stays readable; numbers every 100 or 200
  const minor = k > 0.9 ? 10 : k > 0.35 ? 20 : 50;
  const label = k > 0.45 ? 100 : 200;
  g.strokeStyle = dark ? '#8a8f98' : '#9a8f7c'; g.fillStyle = dark ? '#c9ccd2' : '#5d5446';
  g.font = '600 9px system-ui, sans-serif'; g.lineWidth = 1;
  const start = Math.floor(-from / k / minor) * minor, end = (len - from) / k;
  g.beginPath();
  for (let v = start; v <= end; v += minor) {
    const p = Math.round(from + v * k) + 0.5;
    const t = v % label === 0 ? RULER - 2 : v % (minor * 5) === 0 ? 8 : 4;
    if (vertical) { g.moveTo(RULER - t, p); g.lineTo(RULER, p); } else { g.moveTo(p, RULER - t); g.lineTo(p, RULER); }
    if (v % label === 0 && v >= 0) {
      if (vertical) { g.save(); g.translate(9, p + 3); g.rotate(-Math.PI / 2); g.fillText(String(v), 0, 0); g.restore(); }
      else g.fillText(String(v), p + 3, 10);
    }
  }
  g.stroke();
  g.strokeStyle = dark ? '#444' : '#d9cfbd';
  g.beginPath();
  if (vertical) { g.moveTo(RULER - 0.5, 0); g.lineTo(RULER - 0.5, H); } else { g.moveTo(0, RULER - 0.5); g.lineTo(W, RULER - 0.5); }
  g.stroke();
}

// box: the stage's wrapper; inner: the scaled slide. mark: { x, w, y, h } of the picked block
export function paintRulers(box, inner, { k, mark, dark = false }) {
  let top = box.querySelector('.sl-ruler-top'), left = box.querySelector('.sl-ruler-left');
  if (!top) {
    top = Object.assign(document.createElement('canvas'), { className: 'sl-ruler sl-ruler-top' });
    left = Object.assign(document.createElement('canvas'), { className: 'sl-ruler sl-ruler-left' });
    const corner = Object.assign(document.createElement('div'), { className: 'sl-ruler-corner' });
    [top, left, corner].forEach(e => e.setAttribute('aria-hidden', 'true'));
    box.append(top, left, corner);
  }
  const br = box.getBoundingClientRect(), ir = inner.getBoundingClientRect();
  drawRuler(top, { len: br.width - RULER, k, from: ir.left - br.left - RULER, mark: mark && [mark.x, mark.x + mark.w], dark });
  drawRuler(left, { len: br.height - RULER, k, from: ir.top - br.top - RULER, mark: mark && [mark.y, mark.y + mark.h], vertical: true, dark });
}
export function removeRulers(box) { box.querySelectorAll('.sl-ruler, .sl-ruler-corner').forEach(e => e.remove()); }

// The minimap: a small slide, and a frame for the part of it you can see
const MINI = 180;
export function paintMinimap(box, stage, inner, deck, slide, { fresh = false } = {}) {
  let m = box.querySelector('.sl-minimap');
  const zoomed = inner.offsetWidth > stage.clientWidth + 2 || inner.offsetHeight > stage.clientHeight + 2;
  if (!zoomed) { m?.remove(); return; }
  if (!m) {
    m = Object.assign(document.createElement('div'), { className: 'sl-minimap' });
    m.setAttribute('role', 'img');
    m.innerHTML = '<div class="sl-mini-pic"></div><div class="sl-mini-view"></div>';
    box.append(m);
    const pan = e => {
      const r = m.getBoundingClientRect(), v = m.querySelector('.sl-mini-view');
      const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      stage.scrollLeft = fx * inner.offsetWidth - stage.clientWidth / 2 + (inner.offsetLeft || 0);
      stage.scrollTop = fy * inner.offsetHeight - stage.clientHeight / 2 + (inner.offsetTop || 0);
      void v;
    };
    m.addEventListener('pointerdown', e => {
      e.preventDefault(); pan(e);
      try { m.setPointerCapture(e.pointerId); } catch { /* */ }
      const mv = ev => pan(ev);
      const up = () => { m.removeEventListener('pointermove', mv); m.removeEventListener('pointerup', up); m.removeEventListener('pointercancel', up); };
      m.addEventListener('pointermove', mv); m.addEventListener('pointerup', up); m.addEventListener('pointercancel', up);
    });
    fresh = true;
  }
  if (fresh) { const pic = m.querySelector('.sl-mini-pic'); pic.innerHTML = ''; pic.append(thumb(deck, slide, MINI)); }
  // the part you see, as a share of the slide
  const ir = inner.getBoundingClientRect(), sr = stage.getBoundingClientRect();
  const x0 = Math.max(0, (sr.left - ir.left) / ir.width), y0 = Math.max(0, (sr.top - ir.top) / ir.height);
  const x1 = Math.min(1, (sr.right - ir.left) / ir.width), y1 = Math.min(1, (sr.bottom - ir.top) / ir.height);
  const v = m.querySelector('.sl-mini-view'), h = m.querySelector('.sl-thumb')?.offsetHeight || MINI * 9 / 16;
  Object.assign(v.style, { left: x0 * MINI + 'px', top: y0 * h + 'px', width: Math.max(4, (x1 - x0) * MINI) + 'px', height: Math.max(4, (y1 - y0) * h) + 'px' });
}
export function removeMinimap(box) { box.querySelector('.sl-minimap')?.remove(); }

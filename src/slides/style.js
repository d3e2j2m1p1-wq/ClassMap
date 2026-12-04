// ═══════════════════════════════════════════════
//  ClassMap Slides: how a block looks, beyond the theme (Slides 10).
//    block.style = {
//      fill:  { k: 'color'|'linear'|'radial'|'pattern'|'image', c, c2, a (angle), p (pattern), asset }
//      bd:    { c, w, d: 'solid'|'dashed'|'dotted' }        border (shapes: their outline)
//      r:     corner radius (px)        op: see-through (0.1–1)     sh: 'soft'|'lift'|'hard'|'float'
//      fx:    { k: text effect, c, a (0–100) }               curve: −100…100 (text on an arc)
//      font:  a font from the catalogue    size: text size (× the theme's)
//    }
//  Colours are a theme colour's name (accent, ink, teal, coral, amber, green, white, black) or #hex,
//  so a theme change still changes them. Everything is plain CSS / SVG, so the slide looks the same
//  in the editor, when presenting, in pictures, PDFs and the web page. PowerPoint gets a picture of
//  a block whose look it can't draw itself (styled()).
//  layoutSlide(shell) runs once a slide is on the page: text on an arc and connectors need sizes.
// ═══════════════════════════════════════════════
import { fontCSS } from './themes.js';

export const TEXT_FX = [['none', 'None'], ['shadow', 'Shadow'], ['lift', 'Lift'], ['hollow', 'Hollow'], ['outline', 'Outline'], ['glow', 'Glow'], ['neon', 'Neon'], ['echo', 'Echo'], ['splice', 'Splice'], ['blur', 'Blur']];
export const SHADOWS = [['', 'None'], ['soft', 'Soft'], ['lift', 'Lift'], ['hard', 'Hard'], ['float', 'Float']];
export const PATTERNS = [['dots', 'Dots'], ['stripes', 'Stripes'], ['grid', 'Grid'], ['checks', 'Checks'], ['waves', 'Waves']];
export const NAMED = ['accent', 'ink', 'teal', 'coral', 'amber', 'green', 'white', 'black'];
const isHex = c => /^#[0-9a-f]{6}$/i.test(c || '');
const okColor = c => (isHex(c) || NAMED.includes(c) ? c : '');
export const cssColor = c => (isHex(c) ? c : c === 'accent' ? 'var(--s-accent)' : c === 'white' ? '#FFFFFF' : c === 'black' ? '#111111' : NAMED.includes(c) ? `var(--s-c-${c})` : '');
const num = (x, lo, hi, d) => (Number.isFinite(+x) ? Math.min(hi, Math.max(lo, +x)) : d);

// ── Tidy (fixDeck) ──
export function fixStyle(b) {
  const s = b.style;
  if (!s || typeof s !== 'object') { delete b.style; return b; }
  const o = {};
  const f = s.fill;
  if (f && typeof f === 'object' && ['color', 'linear', 'radial', 'pattern', 'image'].includes(f.k)) {
    const c = okColor(f.c) || 'accent';
    if (f.k === 'color') o.fill = { k: 'color', c };
    else if (f.k === 'image' && f.asset) o.fill = { k: 'image', asset: String(f.asset).slice(0, 80) };
    else if (f.k === 'pattern') o.fill = { k: 'pattern', c, c2: okColor(f.c2) || 'white', p: PATTERNS.some(([p]) => p === f.p) ? f.p : 'dots' };
    else if (f.k !== 'image') o.fill = { k: f.k, c, c2: okColor(f.c2) || 'white', a: num(f.a, 0, 360, 135) };
  }
  if (s.bd && okColor(s.bd.c) && +s.bd.w > 0) o.bd = { c: s.bd.c, w: num(s.bd.w, 1, 40, 3), d: ['dashed', 'dotted'].includes(s.bd.d) ? s.bd.d : 'solid' };
  if (+s.r > 0) o.r = num(s.r, 0, 400, 0);
  if (+s.op > 0 && +s.op < 1) o.op = num(s.op, 0.1, 1, 1);
  if (SHADOWS.some(([k]) => k && k === s.sh)) o.sh = s.sh;
  if (s.fx && TEXT_FX.some(([k]) => k !== 'none' && k === s.fx.k)) o.fx = { k: s.fx.k, c: okColor(s.fx.c) || 'accent', a: num(s.fx.a, 0, 100, 50) };
  if (+s.curve) o.curve = num(s.curve, -100, 100, 0);
  if (fontCSS(s.font)) o.font = s.font;
  if (+s.size > 0 && +s.size !== 1) o.size = num(s.size, 0.4, 5, 1);
  if (okColor(s.tc)) o.tc = s.tc;       // Slides 21: one text colour for the whole block (the contrast fix)
  if (Object.keys(o).length) b.style = o; else delete b.style;
  return b;
}

// Can PowerPoint draw this block's look itself? If not, it gets a picture of it.
export const styled = b => !!(b.style && (b.style.fill && b.style.fill.k !== 'color' || b.style.fx || b.style.curve || b.style.op || b.style.sh || b.style.bd?.d && b.style.bd.d !== 'solid'));

// ── Fills as CSS (boxes, pictures, text boxes) and as SVG paint (shapes) ──
const PAT = {
  dots: (a, b) => `radial-gradient(${a} 22%, transparent 24%) 0 0 / 22px 22px, ${b}`,
  stripes: (a, b) => `repeating-linear-gradient(45deg, ${a} 0 10px, ${b} 10px 22px)`,
  grid: (a, b) => `linear-gradient(${a} 2px, transparent 2px) 0 0 / 26px 26px, linear-gradient(90deg, ${a} 2px, ${b} 2px) 0 0 / 26px 26px`,
  checks: (a, b) => `repeating-conic-gradient(${a} 0 25%, ${b} 0 50%) 0 0 / 36px 36px`,
  waves: (a, b) => `radial-gradient(circle at 50% 100%, transparent 38%, ${a} 40% 50%, transparent 52%) 0 0 / 40px 20px, ${b}`,
};
export function fillCSS(f) {
  if (!f) return '';
  const a = cssColor(f.c), b = cssColor(f.c2);
  if (f.k === 'color') return a;
  if (f.k === 'linear') return `linear-gradient(${f.a ?? 135}deg, ${a}, ${b})`;
  if (f.k === 'radial') return `radial-gradient(circle at 50% 40%, ${a}, ${b})`;
  if (f.k === 'pattern') return (PAT[f.p] || PAT.dots)(a, b);
  return '';
}
// SVG: <defs> for a gradient, pattern or picture fill, and the paint to use
export function svgFill(f, id) {
  if (!f) return null;
  const a = cssColor(f.c), b = cssColor(f.c2);
  if (f.k === 'color') return { defs: '', paint: a };
  const gid = 'sf-' + String(id).replace(/[^\w-]/g, '');
  if (f.k === 'linear') {
    const r = ((f.a ?? 135) - 90) * Math.PI / 180, x = Math.cos(r) / 2, y = Math.sin(r) / 2;
    return { defs: `<linearGradient id="${gid}" x1="${0.5 - x}" y1="${0.5 - y}" x2="${0.5 + x}" y2="${0.5 + y}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`, paint: `url(#${gid})` };
  }
  if (f.k === 'radial') return { defs: `<radialGradient id="${gid}" cx="0.5" cy="0.4" r="0.7"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`, paint: `url(#${gid})` };
  if (f.k === 'pattern') {
    const P = {
      dots: `<rect width="10" height="10" fill="${b}"/><circle cx="5" cy="5" r="2.4" fill="${a}"/>`,
      stripes: `<rect width="10" height="10" fill="${b}"/><path d="M-2 12 L12 -2 M3 17 L17 3 M-7 7 L7 -7" stroke="${a}" stroke-width="3.6"/>`,
      grid: `<rect width="10" height="10" fill="${b}"/><path d="M0 0 H10 M0 0 V10" stroke="${a}" stroke-width="1.4"/>`,
      checks: `<rect width="10" height="10" fill="${b}"/><rect width="5" height="5" fill="${a}"/><rect x="5" y="5" width="5" height="5" fill="${a}"/>`,
      waves: `<rect width="10" height="10" fill="${b}"/><path d="M0 6 Q2.5 3 5 6 T10 6" fill="none" stroke="${a}" stroke-width="1.4"/>`,
    };
    return { defs: `<pattern id="${gid}" width="10" height="10" patternUnits="userSpaceOnUse">${P[f.p] || P.dots}</pattern>`, paint: `url(#${gid})` };
  }
  if (f.k === 'image') return { defs: `<pattern id="${gid}" width="1" height="1" patternContentUnits="objectBoundingBox"><image data-asset="${f.asset}" width="1" height="1" preserveAspectRatio="xMidYMid slice"/></pattern>`, paint: `url(#${gid})` };
  return null;
}

// ── Putting a block's look on its element (the static slide and the editor alike) ──
export function applyStyle(e, b) {
  const s = b.style;
  if (!s) return e;
  const st = e.style;
  const shape = b.type === 'shape';
  if (s.font) { st.fontFamily = fontCSS(s.font); e.classList.add('sl-own-font'); }
  if (s.size && !b.fs) st.fontSize = s.size + 'em';
  if (s.op) st.opacity = String(s.op);
  if (s.sh) e.classList.add('sl-sh-' + s.sh);
  if (s.fx) {
    e.classList.add('sl-fx', 'sl-fx-' + s.fx.k);
    st.setProperty('--fx-c', cssColor(s.fx.c) || 'var(--s-accent)');
    st.setProperty('--fx-a', String((s.fx.a ?? 50) / 100));
  }
  if (!shape) {
    const bg = s.fill?.k === 'image' ? '' : fillCSS(s.fill);
    if (bg || s.bd || s.r) e.classList.add('sl-boxed');
    if (bg) st.background = bg;
    if (s.fill?.k === 'image') { e.classList.add('sl-img-fill'); e.dataset.fillAsset = s.fill.asset; }
    if (s.bd) st.border = `${s.bd.w}px ${s.bd.d} ${cssColor(s.bd.c)}`;
    if (s.r) {
      st.borderRadius = s.r + 'px';
      if (b.type === 'image') e.querySelectorAll(':scope > img, :scope > .sl-photo:not(.masked)').forEach(i => { i.style.borderRadius = s.r + 'px'; });
    }
    // a picture's border goes on the picture itself (or its crop), not around the figure
    if (b.type === 'image' && s.bd) { st.border = ''; e.querySelectorAll(':scope > img, :scope > .sl-photo:not(.masked)').forEach(i => { i.style.border = `${s.bd.w}px ${s.bd.d} ${cssColor(s.bd.c)}`; }); }
  }
  if (s.curve && b.type === 'text') { e.classList.add('sl-curved'); e.dataset.curve = String(s.curve); }
  if (s.tc) { e.classList.add('sl-tc'); st.setProperty('--tc', cssColor(s.tc)); }
  return e;
}

// ── Once the slide is on the page ──
const curveFont = el => { const cs = getComputedStyle(el); return { size: parseFloat(cs.fontSize) || 40, family: cs.fontFamily, weight: cs.fontWeight, color: cs.color, style: cs.fontStyle }; };
// Text on an arc: the block's first line, drawn along a curve that bends by `curve` (−100…100)
function curveText(el, curve) {
  const host = el.querySelector(':scope > .ProseMirror') || el.querySelector(':scope > .sl-text') || el;
  const src = [...host.children].find(c => !c.matches('svg.sl-curve'));
  if (!src) return;
  const text = (src.textContent || '').trim();
  let svg = el.querySelector(':scope > svg.sl-curve');
  if (!text) { svg?.remove(); return; }
  const w = el.offsetWidth || 600;
  const f = curveFont(src);
  const th = Math.max(0.0001, Math.abs(curve) / 100 * Math.PI * 1.1);   // the arc's angle: up to about 200°
  const R = w / 2 / Math.sin(th / 2);
  const sag = R * (1 - Math.cos(th / 2));
  const up = curve > 0;                                     // up: a rainbow; down: a smile
  const h = Math.ceil(sag + f.size * 1.45);
  const y0 = up ? sag + f.size * 1.1 : f.size * 1.1;
  const d = `M0,${y0.toFixed(1)} A${R.toFixed(1)},${R.toFixed(1)} 0 ${th > Math.PI ? 1 : 0} ${up ? 1 : 0} ${w},${y0.toFixed(1)}`;
  if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'sl-curve'); svg.setAttribute('aria-hidden', 'true'); el.prepend(svg); }
  const id = 'cv-' + (el.dataset.id || Math.random().toString(36).slice(2));
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('width', w); svg.setAttribute('height', h);
  svg.innerHTML = `<path id="${id}" d="${d}" fill="none"/><text text-anchor="middle" style="font-family:${f.family.replace(/"/g, "'")};font-size:${f.size}px;font-weight:${f.weight};font-style:${f.style}" fill="${f.color}"><textPath href="#${id}" startOffset="50%">${text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</textPath></text>`;
  el.setAttribute('aria-label', text);
}
// Connectors: a line from one block to another, routed between their nearest sides
const HEADS = {
  arrow: (id, c) => `<marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M1 1 L9 5 L1 9" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></marker>`,
  triangle: (id, c) => `<marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="${c}"/></marker>`,
  dot: (id, c) => `<marker id="${id}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4"><circle cx="5" cy="5" r="4" fill="${c}"/></marker>`,
  bar: (id, c) => `<marker id="${id}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M5 0 V10" stroke="${c}" stroke-width="2.4"/></marker>`,
};
export const LINE_ENDS = [['none', 'None'], ['arrow', 'Arrow'], ['triangle', 'Triangle'], ['dot', 'Dot'], ['bar', 'Bar']];
export const ROUTES = [['straight', 'Straight'], ['elbow', 'Elbow'], ['curve', 'Curve']];
export function markers(b, id, color) {
  const out = [];
  const m = {};
  for (const [end, k] of [['tail', b.tail], ['head', b.head]]) {
    if (!HEADS[k]) continue;
    const mid = `${id}-${end}`;
    out.push(HEADS[k](mid, color));
    m[end] = `url(#${mid})`;
  }
  return { defs: out.join(''), start: m.tail ? ` marker-start="${m.tail}"` : '', end: m.head ? ` marker-end="${m.head}"` : '' };
}
export const DASH = { dashed: w => `${w * 3} ${w * 2}`, dotted: w => `0.1 ${w * 2}` };
function connect(shell, el, k) {
  const from = shell.querySelector(`[data-id="${CSS.escape(el.dataset.from || '')}"]`), to = shell.querySelector(`[data-id="${CSS.escape(el.dataset.to || '')}"]`);
  const svg = el.querySelector('svg');
  if (!svg) return;
  if (!from || !to) { svg.innerHTML = ''; return; }
  const base = shell.getBoundingClientRect();
  const box = n => { const r = n.getBoundingClientRect(); return { x: (r.left - base.left) / k, y: (r.top - base.top) / k, w: r.width / k, h: r.height / k }; };
  const A = box(from), B = box(to);
  const ca = [A.x + A.w / 2, A.y + A.h / 2], cb = [B.x + B.w / 2, B.y + B.h / 2];
  const dx = cb[0] - ca[0], dy = cb[1] - ca[1];
  const side = (R, sx, sy) => (Math.abs(sx) * R.h > Math.abs(sy) * R.w ? [sx > 0 ? R.x + R.w : R.x, R.y + R.h / 2, 'h'] : [R.x + R.w / 2, sy > 0 ? R.y + R.h : R.y, 'v']);
  const [x1, y1, o1] = side(A, dx, dy), [x2, y2] = side(B, -dx, -dy);
  const gap = 8, ux = x2 - x1, uy = y2 - y1, L = Math.hypot(ux, uy) || 1;
  const p1 = [x1 + ux / L * gap, y1 + uy / L * gap], p2 = [x2 - ux / L * gap, y2 - uy / L * gap];
  const route = el.dataset.route;
  let d;
  if (route === 'elbow') d = o1 === 'h' ? `M${p1[0]},${p1[1]} H${(p1[0] + p2[0]) / 2} V${p2[1]} H${p2[0]}` : `M${p1[0]},${p1[1]} V${(p1[1] + p2[1]) / 2} H${p2[0]} V${p2[1]}`;
  else if (route === 'curve') d = o1 === 'h' ? `M${p1[0]},${p1[1]} C${(p1[0] + p2[0]) / 2},${p1[1]} ${(p1[0] + p2[0]) / 2},${p2[1]} ${p2[0]},${p2[1]}` : `M${p1[0]},${p1[1]} C${p1[0]},${(p1[1] + p2[1]) / 2} ${p2[0]},${(p1[1] + p2[1]) / 2} ${p2[0]},${p2[1]}`;
  else d = `M${p1[0]},${p1[1]} L${p2[0]},${p2[1]}`;
  const c = el.dataset.color || 'currentColor', w = +el.dataset.lw || 4;
  const mk = markers({ head: el.dataset.head, tail: el.dataset.tail }, 'cn-' + el.dataset.id, c);
  const dash = DASH[el.dataset.dash] ? ` stroke-dasharray="${DASH[el.dataset.dash](w)}"` : '';
  svg.setAttribute('viewBox', `0 0 ${shell.offsetWidth} ${shell.offsetHeight}`);
  svg.innerHTML = `<defs>${mk.defs}</defs><path class="sl-cn-hit" d="${d}" fill="none" stroke="transparent" stroke-width="${Math.max(24, w * 4)}"/><path class="sl-cn-line" d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${dash}${mk.start}${mk.end}/>`;
}
export function layoutSlide(shell) {
  if (!shell?.isConnected) return;
  const k = shell.getBoundingClientRect().width / (shell.offsetWidth || 1) || 1;
  shell.querySelectorAll('.sl-curved').forEach(el => { const c = +el.dataset.curve; if (c) curveText(el, c); });
  shell.querySelectorAll('.sl-connector').forEach(el => connect(shell, el, k));
}

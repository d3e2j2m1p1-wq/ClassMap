// ═══════════════════════════════════════════════
//  ClassMap Pixel · Paint mode — brushes.
//  A brush preset says what each dab looks like (its tip), how dabs follow each other along a
//  stroke (spacing, scatter), and how the pen changes them (sensors with curves). Two engines:
//    'pixel' — the full engine (like Krita's Pixel brush): every option and sensor
//    'quick' — round dabs, only size and opacity, nothing to slow it down (like Krita's Quick brush)
//  Painting modes: 'wash' (the stroke never goes past its opacity, flow builds up inside it) and
//  'buildup' (every dab adds on top of the layer).
//  The presets are ClassMap's own; none come from Krita.
// ═══════════════════════════════════════════════

// ── sensors: what the pen is doing, each as a number from 0 to 1 ──
export const SENSORS = {
  pressure: 'Pressure', tilt: 'Tilt (how upright)', tiltdir: 'Tilt direction', rotation: 'Pen rotation',
  speed: 'Speed', distance: 'Distance', fade: 'Fade', time: 'Time', angle: 'Drawing angle', random: 'Random',
};
// sensors that need a length (pixels, dabs or milliseconds)
export const SENSOR_LENGTH = { distance: [500, 'px'], fade: [100, 'dabs'], time: [1000, 'ms'] };
// options the sensors can change
export const OPTIONS = { size: 'Size', opacity: 'Opacity', flow: 'Flow', angle: 'Angle', ratio: 'Roundness', scatter: 'Scatter', hard: 'Hardness' };

export const LINEAR = [[0, 0], [1, 1]];

// A smooth curve through the points that never overshoots (monotone cubic, Fritsch–Carlson)
export function curveFn(points = LINEAR) {
  const p = [...points].sort((a, b) => a[0] - b[0]);
  if (p.length < 2) return () => (p[0] ? p[0][1] : 0);
  const n = p.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / Math.max(1e-6, p[i + 1][0] - p[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return x => {
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    const y = (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
    return Math.max(0, Math.min(1, y));
  };
}

// ── presets ──
// tip: { kind: 'round' | 'square' | 'image', hard 0..1, ratio 0..1, angle (degrees), image: tip id }
// dyn: { option: [{ src, curve, length? }] } — the option is multiplied by every sensor's curve
const base = {
  engine: 'pixel', tags: [], size: 12, opacity: 1, flow: 1, spacing: 0.1, scatter: 0, mode: 'wash', blend: 'normal', smooth: 2,
  tip: { kind: 'round', hard: 0.5, ratio: 1, angle: 0, image: null }, dyn: {},
};
const P = (id, name, tags, o) => ({ ...base, ...o, id, name, tags, builtIn: true, tip: { ...base.tip, ...(o.tip || {}) }, dyn: o.dyn || {} });
const pr = (curve = LINEAR) => [{ src: 'pressure', curve }];
const soft = [[0, 0], [0.5, 0.25], [1, 1]];      // a gentle start
const firm = [[0, 0.15], [0.4, 0.7], [1, 1]];    // reaches full width early

export const BUILT_IN = [
  // sketching
  P('pencil-hb', 'Pencil HB', ['Sketch'], { size: 4, opacity: 0.85, spacing: 0.08, smooth: 1, tip: { kind: 'image', image: 'grain' }, dyn: { size: pr(firm), opacity: pr() } }),
  P('pencil-4b', 'Pencil 4B', ['Sketch'], { size: 9, opacity: 0.9, spacing: 0.06, smooth: 1, tip: { kind: 'image', image: 'graphite' }, dyn: { size: pr(firm), opacity: pr(soft) } }),
  P('charcoal', 'Charcoal', ['Sketch', 'Texture'], { size: 28, opacity: 0.9, flow: 0.6, spacing: 0.07, mode: 'buildup', tip: { kind: 'image', image: 'charcoal' }, dyn: { opacity: pr(), angle: [{ src: 'random', curve: LINEAR }] } }),
  P('chalk', 'Chalk', ['Sketch', 'Texture'], { size: 26, opacity: 1, spacing: 0.12, scatter: 0.1, tip: { kind: 'image', image: 'chalk' }, dyn: { size: pr(firm), angle: [{ src: 'random', curve: LINEAR }] } }),
  P('sketch-pen', 'Sketch pen', ['Sketch', 'Ink'], { size: 3, opacity: 1, smooth: 2, tip: { hard: 0.9 }, dyn: { size: pr(soft) } }),
  // inking
  P('ink-pen', 'Ink pen', ['Ink'], { size: 6, opacity: 1, smooth: 4, spacing: 0.05, tip: { hard: 0.95 }, dyn: { size: pr(soft) } }),
  P('fine-liner', 'Fine liner', ['Ink'], { size: 3, opacity: 1, smooth: 3, spacing: 0.05, tip: { hard: 1 } }),
  P('brush-pen', 'Brush pen', ['Ink'], { size: 14, opacity: 1, smooth: 4, spacing: 0.04, tip: { hard: 0.9, ratio: 0.55, angle: 40 }, dyn: { size: pr([[0, 0], [0.6, 0.45], [1, 1]]) } }),
  P('marker', 'Marker', ['Ink', 'Paint'], { size: 22, opacity: 0.75, spacing: 0.05, tip: { kind: 'square', hard: 0.85, ratio: 0.45, angle: 45 } }),
  P('calligraphy', 'Calligraphy', ['Ink'], { size: 20, opacity: 1, smooth: 3, spacing: 0.03, tip: { hard: 0.95, ratio: 0.18, angle: 35 }, dyn: { size: pr(firm) } }),
  // painting
  P('soft-round', 'Soft round', ['Paint', 'Airbrush'], { size: 40, opacity: 1, tip: { hard: 0.2 }, dyn: { size: pr() } }),
  P('hard-round', 'Hard round', ['Paint'], { size: 24, opacity: 1, tip: { hard: 0.85 }, dyn: { size: pr(firm) } }),
  P('round-paint', 'Round paint', ['Paint'], { size: 30, opacity: 1, flow: 0.35, spacing: 0.08, tip: { hard: 0.7 }, dyn: { size: pr(firm), flow: pr() } }),
  P('flat-brush', 'Flat brush', ['Paint'], { size: 36, opacity: 0.95, flow: 0.5, spacing: 0.05, tip: { kind: 'square', hard: 0.75, ratio: 0.3 }, dyn: { opacity: pr(soft), angle: [{ src: 'angle', curve: LINEAR }] } }),
  P('bristle', 'Bristle brush', ['Paint', 'Texture'], { size: 40, opacity: 1, flow: 0.5, spacing: 0.04, tip: { kind: 'image', image: 'bristles' }, dyn: { size: pr(firm), angle: [{ src: 'angle', curve: LINEAR }] } }),
  P('watercolour', 'Watercolour wash', ['Paint'], { size: 70, opacity: 0.45, flow: 0.15, spacing: 0.08, tip: { hard: 0.05 }, dyn: { flow: pr() } }),
  P('gouache', 'Gouache', ['Paint'], { size: 34, opacity: 1, flow: 0.8, spacing: 0.06, tip: { kind: 'image', image: 'sponge' }, dyn: { opacity: pr(firm), size: pr(firm) } }),
  // airbrush
  P('airbrush', 'Airbrush soft', ['Airbrush'], { size: 120, opacity: 1, flow: 0.04, spacing: 0.05, mode: 'buildup', tip: { hard: 0 }, dyn: { flow: pr() } }),
  P('airbrush-hard', 'Airbrush firm', ['Airbrush'], { size: 50, opacity: 1, flow: 0.12, spacing: 0.05, mode: 'buildup', tip: { hard: 0.6 }, dyn: { flow: pr() } }),
  // texture and effects
  P('splatter', 'Splatter', ['Texture'], { size: 50, opacity: 1, spacing: 0.6, scatter: 1.2, tip: { kind: 'image', image: 'splatter' }, dyn: { size: [{ src: 'random', curve: [[0, 0.3], [1, 1]] }], angle: [{ src: 'random', curve: LINEAR }] } }),
  P('sponge', 'Sponge', ['Texture'], { size: 60, opacity: 0.9, flow: 0.5, spacing: 0.25, mode: 'buildup', tip: { kind: 'image', image: 'sponge' }, dyn: { angle: [{ src: 'random', curve: LINEAR }] } }),
  P('clouds', 'Clouds', ['Texture', 'Airbrush'], { size: 140, opacity: 0.8, flow: 0.25, spacing: 0.2, scatter: 0.3, tip: { kind: 'image', image: 'cloud' }, dyn: { angle: [{ src: 'random', curve: LINEAR }], size: [{ src: 'random', curve: [[0, 0.6], [1, 1]] }] } }),
  P('grass', 'Grass', ['Texture'], { size: 60, opacity: 1, spacing: 0.15, tip: { kind: 'image', image: 'grass' }, dyn: { size: pr(firm), angle: [{ src: 'random', curve: [[0, 0.47], [1, 0.53]] }] } }),
  P('stars', 'Stars', ['Texture'], { size: 26, opacity: 1, spacing: 1.2, scatter: 2, tip: { kind: 'image', image: 'star' }, dyn: { size: [{ src: 'random', curve: [[0, 0.25], [1, 1]] }], angle: [{ src: 'random', curve: LINEAR }] } }),
  P('glow', 'Glow', ['Effects'], { size: 80, opacity: 0.7, flow: 0.3, blend: 'screen', tip: { hard: 0 }, dyn: { flow: pr() } }),
  P('shadow', 'Shadow', ['Effects'], { size: 60, opacity: 0.5, flow: 0.4, blend: 'multiply', tip: { hard: 0.1 }, dyn: { flow: pr() } }),
  P('highlighter', 'Highlighter', ['Effects', 'Ink'], { size: 26, opacity: 0.6, spacing: 0.05, blend: 'multiply', tip: { kind: 'square', hard: 0.9, ratio: 0.5 } }),
  // erasers
  P('eraser-soft', 'Eraser soft', ['Erasers'], { size: 50, opacity: 1, blend: 'erase', smooth: 0, tip: { hard: 0.3 }, dyn: { size: pr(firm) } }),
  P('eraser-hard', 'Eraser hard', ['Erasers'], { size: 16, opacity: 1, blend: 'erase', smooth: 0, tip: { hard: 0.95 } }),
  P('eraser-chalk', 'Eraser chalk', ['Erasers', 'Texture'], { size: 30, opacity: 1, blend: 'erase', smooth: 0, tip: { kind: 'image', image: 'chalk' }, dyn: { angle: [{ src: 'random', curve: LINEAR }] } }),
  // the quick engine
  P('quick-round', 'Quick round', ['Paint', 'Sketch'], { engine: 'quick', size: 10, opacity: 1, spacing: 0.1, smooth: 1, tip: { hard: 0.9 }, dyn: { size: pr() } }),
];
export const SIMPLE_SET = ['pencil-hb', 'ink-pen', 'marker', 'soft-round', 'round-paint', 'airbrush', 'chalk', 'eraser-soft'];
export const TAGS = ['Sketch', 'Ink', 'Paint', 'Airbrush', 'Texture', 'Effects', 'Erasers'];

// ── the library on this device: changed presets, your own presets, favourites, recent ──
const KEY = 'pixel:paintBrushes';
let lib = null;
function loadLib() {
  if (lib) return lib;
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* */ }
  lib = { changed: s.changed || {}, own: Array.isArray(s.own) ? s.own : [], favs: s.favs || ['pencil-hb', 'ink-pen', 'soft-round', 'airbrush', 'eraser-soft'], recent: s.recent || [], locks: s.locks || {}, locked: s.locked || {} };
  return lib;
}
let saveT = 0;
function saveLib() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(lib)); } catch { /* full */ } }, 200); }
export const flushLib = () => { clearTimeout(saveT); try { localStorage.setItem(KEY, JSON.stringify(loadLib())); } catch { /* */ } };

const clone = o => JSON.parse(JSON.stringify(o));
export const builtIn = id => BUILT_IN.find(b => b.id === id);
// Every preset, built-in ones with this device's changes applied
export function allPresets() {
  const L = loadLib();
  return [...BUILT_IN.map(b => (L.changed[b.id] ? { ...clone(L.changed[b.id]), id: b.id, builtIn: true, changed: true } : clone(b))), ...L.own.map(clone)];
}
export const getPreset = id => allPresets().find(p => p.id === id) || clone(BUILT_IN[0]);
// Changes stick to the preset straight away (Krita's "save tweaks"); Reset brings back the original
export function savePreset(p) {
  const L = loadLib(), c = clone(p);
  if (p.builtIn) { delete c.changed; L.changed[p.id] = c; } else { const i = L.own.findIndex(o => o.id === p.id); if (i >= 0) L.own[i] = c; else L.own.push(c); }
  saveLib();
}
export function resetPreset(id) { const L = loadLib(); delete L.changed[id]; saveLib(); return getPreset(id); }
export function saveAsNew(p, name) {
  const L = loadLib(), c = { ...clone(p), id: 'own-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, builtIn: false };
  delete c.changed;
  L.own.push(c); saveLib();
  return c;
}
export function deletePreset(id) { const L = loadLib(); L.own = L.own.filter(o => o.id !== id); L.favs = L.favs.filter(f => f !== id); L.recent = L.recent.filter(f => f !== id); saveLib(); }
export const isFav = id => loadLib().favs.includes(id);
export function toggleFav(id) { const L = loadLib(); L.favs = L.favs.includes(id) ? L.favs.filter(f => f !== id) : [...L.favs, id]; saveLib(); }
export const favs = () => loadLib().favs.filter(id => allPresets().some(p => p.id === id));
export const recent = () => loadLib().recent.filter(id => allPresets().some(p => p.id === id));
export function used(id) { const L = loadLib(); L.recent = [id, ...L.recent.filter(r => r !== id)].slice(0, 10); saveLib(); }
// Locked settings keep their value when you switch presets (size, opacity, flow)
export const LOCKABLE = ['size', 'opacity', 'flow'];
export const isLocked = k => !!loadLib().locks[k];
export function setLock(k, on, value) { const L = loadLib(); L.locks[k] = on; if (on) L.locked[k] = value; saveLib(); }
export const lockValue = k => (loadLib().locks[k] ? loadLib().locked[k] : undefined);
export function lockedValue(k, v) { const L = loadLib(); if (L.locks[k]) L.locked[k] = v; saveLib(); }
// A preset as it paints right now: locked values applied
export function effective(p) {
  const L = loadLib(), e = clone(p);
  for (const k of LOCKABLE) if (L.locks[k] && L.locked[k] != null) e[k] = L.locked[k];
  if (e.engine === 'quick') { e.tip = { ...base.tip, hard: e.tip.hard }; e.scatter = 0; e.mode = 'wash'; e.flow = 1; e.dyn = { size: e.dyn.size, opacity: e.dyn.opacity }; }
  return e;
}
export const blank = () => ({ ...clone(base), id: '', name: 'New brush', builtIn: false });

// ── the engine: input samples → dabs ──
// sample: { x, y, p, tiltX, tiltY, twist, t (ms) }   (picture pixels)
// dab:    { x, y, r, opacity, flow, angle (rad), ratio, hard, tip }
export function strokeEngine(preset, { tipIndex = () => -1, zoom = 1 } = {}) {
  const b = preset, curves = {};
  for (const [k, list] of Object.entries(b.dyn || {})) curves[k] = (list || []).filter(s => SENSORS[s.src]).map(s => ({ ...s, f: curveFn(s.curve) }));
  const tip = b.tip.kind === 'image' ? tipIndex(b.tip.image) : b.tip.kind === 'square' ? -2 : -1;
  const st = { dist: 0, n: 0, t0: null, last: null, carry: 0, lastR: null, dir: 0 };
  const sensor = (s, ctx) => {
    const len = s.length || SENSOR_LENGTH[s.src]?.[0] || 1;
    switch (s.src) {
      case 'pressure': return ctx.p;
      case 'tilt': { const tx = (ctx.tiltX || 0) * Math.PI / 180, ty = (ctx.tiltY || 0) * Math.PI / 180; return 1 - Math.min(1, Math.hypot(Math.tan(tx), Math.tan(ty)) > 0 ? Math.atan(Math.hypot(Math.tan(tx), Math.tan(ty))) / (Math.PI / 2) : 0); }
      case 'tiltdir': return ((Math.atan2(ctx.tiltY || 0, ctx.tiltX || 0) / (2 * Math.PI)) + 1) % 1;
      case 'rotation': return (((ctx.twist || 0) % 360) + 360) % 360 / 360;
      case 'speed': return Math.min(1, ctx.speed / 3);
      case 'distance': return (st.dist % len) / len;
      case 'fade': return Math.min(1, st.n / len);
      case 'time': return Math.min(1, ctx.time / len);
      case 'angle': return st.dir / (2 * Math.PI);
      case 'random': return Math.random();
      default: return 1;
    }
  };
  const val = (k, ctx) => { let v = 1; for (const s of curves[k] || []) v *= s.f(sensor(s, ctx)); return v; };
  const has = k => (curves[k] || []).length > 0;
  function dabAt(ctx) {
    const size = Math.max(1, b.size * (has('size') ? val('size', ctx) : 1));
    const r = Math.max(0.5, size / 2);
    let x = ctx.x, y = ctx.y;
    const sc = b.scatter * (has('scatter') ? val('scatter', ctx) : 1);
    if (sc > 0) { x += (Math.random() * 2 - 1) * sc * size; y += (Math.random() * 2 - 1) * sc * size; }
    const ang = (b.tip.angle || 0) * Math.PI / 180 + (has('angle') ? val('angle', ctx) * 2 * Math.PI : 0);
    return {
      x, y, r,
      opacity: Math.max(0, Math.min(1, b.opacity * (has('opacity') ? val('opacity', ctx) : 1))),
      flow: Math.max(0, Math.min(1, b.flow * (has('flow') ? val('flow', ctx) : 1))),
      angle: ang, ratio: Math.max(0.02, Math.min(1, (b.tip.ratio ?? 1) * (has('ratio') ? val('ratio', ctx) : 1))),
      hard: Math.max(0, Math.min(1, (b.tip.hard ?? 0.5) * (has('hard') ? val('hard', ctx) : 1))), tip,
    };
  }
  const out = [];
  const emit = ctx => { const d = dabAt(ctx); out.push(d); st.n++; st.lastR = d.r; };
  return {
    // add one smoothed input point; returns the dabs it made
    add(s) {
      out.length = 0;
      if (st.t0 == null) st.t0 = s.t ?? 0;
      const time = (s.t ?? 0) - st.t0;
      if (!st.last) {
        st.last = { ...s, speed: 0, time };
        emit({ ...st.last });
        return out.slice();
      }
      const a = st.last, dx = s.x - a.x, dy = s.y - a.y, dist = Math.hypot(dx, dy);
      if (dist < 1e-6) return [];
      st.dir = (Math.atan2(dy, dx) + 2 * Math.PI) % (2 * Math.PI);
      const speed = dist * zoom / Math.max(1, (s.t ?? 0) - (a.t ?? 0));
      const stepFor = r => Math.max(0.5, b.spacing * 2 * r);
      let pos = stepFor(st.lastR ?? b.size / 2) - st.carry;
      while (pos <= dist) {
        const t = pos / dist, lerp = (p, q) => p + (q - p) * t;
        emit({ x: a.x + dx * t, y: a.y + dy * t, p: lerp(a.p, s.p), tiltX: lerp(a.tiltX || 0, s.tiltX || 0), tiltY: lerp(a.tiltY || 0, s.tiltY || 0), twist: lerp(a.twist || 0, s.twist || 0), speed, time: lerp(a.time, time) });
        st.dist += stepFor(st.lastR);
        pos += stepFor(st.lastR);
      }
      st.carry = dist - (pos - stepFor(st.lastR));
      st.last = { ...s, speed, time };
      return out.slice();
    },
  };
}

// The tip's size on screen (for the brush outline): width and height of the base tip
export const outline = p => ({ w: p.size, h: p.size * (p.tip.ratio ?? 1), angle: p.tip.angle || 0, square: p.tip.kind === 'square' });

// ═══════════════════════════════════════════════
//  ClassMap Pixel · Paint mode — brush tip pictures.
//  Each tip is a 128 × 128 mask (white = paint). ClassMap's own tips are drawn here from code with
//  a fixed random seed, so they are the same on every device and nothing is downloaded. People can
//  add their own from any picture (dark or opaque parts paint), kept on this device.
// ═══════════════════════════════════════════════
import { TIP } from './gl.js';

const N = TIP;
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function noise(seed, cells) {
  const r = rng(seed), g = Float32Array.from({ length: (cells + 1) * (cells + 1) }, r);
  const at = (x, y) => g[y * (cells + 1) + x];
  return (u, v) => {
    const x = u * cells, y = v * cells, xi = Math.min(cells - 1, Math.floor(x)), yi = Math.min(cells - 1, Math.floor(y));
    const fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * sx, b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * sx;
    return a + (b - a) * sy;
  };
}
const fbm = (seed, oct = 4, base = 4) => { const ns = Array.from({ length: oct }, (_, i) => noise(seed + i * 101, base << i)); return (u, v) => { let s = 0, w = 0, k = 1; for (const f of ns) { s += f(u, v) * k; w += k; k /= 2; } return s / w; }; };
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const disc = (u, v, r = 0.46, soft = 0.04) => 1 - smooth(r - soft, r, Math.hypot(u - 0.5, v - 0.5));

function make(fn) {
  const px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N, v = (y + 0.5) / N, m = Math.max(0, Math.min(1, fn(u, v)));
    const i = (y * N + x) * 4, b = Math.round(m * 255);
    px[i] = px[i + 1] = px[i + 2] = b; px[i + 3] = 255;
  }
  // keep a clear border so neighbouring tips never bleed in
  for (let k = 0; k < N; k++) for (const [x, y] of [[k, 0], [k, N - 1], [0, k], [N - 1, k]]) { const i = (y * N + x) * 4; px[i] = px[i + 1] = px[i + 2] = 0; }
  return px;
}
function blobs(seed, count, rmin, rmax, spread, shape = (u, v, cx, cy, r) => 1 - smooth(r * 0.8, r, Math.hypot(u - cx, v - cy))) {
  const r = rng(seed), list = Array.from({ length: count }, () => {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * spread;
    return [0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d, rmin + r() * (rmax - rmin)];
  });
  return (u, v) => { let m = 0; for (const [cx, cy, rr] of list) m = Math.max(m, shape(u, v, cx, cy, rr)); return m; };
}

const BUILT = {
  grain: { name: 'Pencil grain', fn: () => { const f = noise(11, 48); return (u, v) => disc(u, v, 0.46, 0.08) * smooth(0.25, 0.6, f(u, v)); } },
  graphite: { name: 'Graphite', fn: () => { const f = fbm(21, 3, 16); return (u, v) => disc(u, v, 0.46, 0.2) * smooth(0.3, 0.7, f(u, v)); } },
  charcoal: { name: 'Charcoal', fn: () => { const f = fbm(31, 4, 8), g = noise(37, 40); return (u, v) => disc(u, v, 0.47, 0.25) * smooth(0.35, 0.65, f(u, v)) * (0.5 + 0.5 * g(u, v)); } },
  chalk: { name: 'Chalk', fn: () => { const f = fbm(41, 4, 6), g = noise(43, 60); return (u, v) => disc(u, v, 0.45, 0.06 + 0.08 * f(u, v)) * smooth(0.2, 0.45, g(u, v) * f(u, v) * 1.6); } },
  bristles: { name: 'Bristles', fn: () => blobs(51, 38, 0.02, 0.05, 0.42) },
  splatter: { name: 'Splatter', fn: () => { const main = blobs(61, 6, 0.06, 0.16, 0.18), drops = blobs(67, 26, 0.008, 0.03, 0.44); return (u, v) => Math.max(main(u, v), drops(u, v)); } },
  sponge: { name: 'Sponge', fn: () => { const f = fbm(71, 3, 10); return (u, v) => disc(u, v, 0.46, 0.12) * smooth(0.45, 0.55, f(u, v)); } },
  cloud: { name: 'Cloud', fn: () => { const f = fbm(81, 5, 3); return (u, v) => disc(u, v, 0.48, 0.35) * smooth(0.3, 0.75, f(u, v)); } },
  grass: { name: 'Grass', fn: () => {
    const r = rng(91), blades = Array.from({ length: 9 }, () => [0.2 + r() * 0.6, 0.25 + r() * 0.6, (r() - 0.5) * 0.25, 0.012 + r() * 0.012]);
    return (u, v) => { let m = 0; for (const [x0, top, lean, w] of blades) { if (v < top || v > 0.95) continue; const k = (v - top) / (0.95 - top), cx = x0 + lean * (1 - k) * (1 - k); m = Math.max(m, 1 - smooth(w * k * 0.9, w * k + 0.004, Math.abs(u - cx))); } return m; };
  } },
  star: { name: 'Star', fn: () => (u, v) => { const x = u - 0.5, y = v - 0.5, a = Math.atan2(y, x), r = Math.hypot(x, y), k = 0.46 * (0.55 + 0.45 * Math.pow(Math.abs(Math.cos(2.5 * a)), 3)); return 1 - smooth(k - 0.02, k, r); } },
};
export const BUILT_TIPS = Object.keys(BUILT);
const cache = new Map();
export const tipName = id => BUILT[id]?.name || ownTips().find(t => t.id === id)?.name || 'Tip';

// The mask of a tip (built-in or one of yours), RGBA TIP × TIP
export function tipPixels(id) {
  if (cache.has(id)) return cache.get(id);
  let px = null;
  if (BUILT[id]) px = make(BUILT[id].fn());
  else { const t = ownTips().find(o => o.id === id); if (t) px = fromMask(unb64(t.mask)); }
  if (px) cache.set(id, px);
  return px;
}
// Where each tip sits in the renderer's atlas
export const tipIndex = id => {
  const b = BUILT_TIPS.indexOf(id); if (b >= 0) return b;
  const o = ownTips().findIndex(t => t.id === id); return o >= 0 ? 16 + o : -1;
};
export function allTips() { return [...BUILT_TIPS.map(id => ({ id, name: BUILT[id].name, own: false })), ...ownTips().map(t => ({ id: t.id, name: t.name, own: true }))]; }
export function uploadTips(renderer) {
  for (const t of allTips()) { const px = tipPixels(t.id), i = tipIndex(t.id); if (px && i >= 0) renderer.tipData.set(i, px); }
  for (const [i, px] of renderer.tipData) renderer.uploadTip(i, px);
  renderer.genTipMips();
}

// A small picture of the tip (for the editor and the library)
export function tipCanvas(id, size = 40) {
  const px = tipPixels(id), c = document.createElement('canvas'); c.width = c.height = N;
  if (px) {
    const img = new ImageData(N, N);
    for (let i = 0; i < px.length; i += 4) { img.data[i] = img.data[i + 1] = img.data[i + 2] = 0; img.data[i + 3] = px[i]; }
    c.getContext('2d').putImageData(img, 0, 0);
  }
  const o = document.createElement('canvas'); o.width = o.height = size;
  o.getContext('2d').drawImage(c, 0, 0, size, size);
  return o;
}

// ── your own tips ──
const KEY = 'pixel:paintTips';
export const MAX_OWN = 24;
export function ownTips() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }
const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { const t = atob(s), o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return o; };
function fromMask(m) { return make((u, v) => m[Math.min(N - 1, Math.floor(v * N)) * N + Math.min(N - 1, Math.floor(u * N))] / 255); }

// Any picture → a tip: fitted into the square; transparent pictures use their opacity, others their darkness
export async function importTip(file) {
  const own = ownTips();
  if (own.length >= MAX_OWN) throw new Error(`You can keep up to ${MAX_OWN} tips of your own. Delete one first.`);
  const bmp = await createImageBitmap(file);
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), k = (N - 8) / Math.max(bmp.width, bmp.height);
  const w = bmp.width * k, h = bmp.height * k;
  g.drawImage(bmp, (N - w) / 2, (N - h) / 2, w, h);
  const d = g.getImageData(0, 0, N, N).data;
  let see = false; for (let i = 3; i < d.length; i += 4) if (d[i] < 250 && d[i] > 0) { see = true; break; }
  const m = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) {
    const a = d[i * 4 + 3] / 255, l = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255;
    m[i] = Math.round(255 * (see ? a * (1 - l * 0.0) : a * (1 - l)));
  }
  const tip = { id: 'tip-' + Date.now().toString(36), name: (file.name || 'My tip').replace(/\.[^.]+$/, '').slice(0, 40), mask: b64(m) };
  try { localStorage.setItem(KEY, JSON.stringify([...own, tip])); } catch { throw new Error("This device's storage is full"); }
  cache.delete(tip.id);
  return tip;
}
export function deleteTip(id) { try { localStorage.setItem(KEY, JSON.stringify(ownTips().filter(t => t.id !== id))); } catch { /* */ } cache.delete(id); }

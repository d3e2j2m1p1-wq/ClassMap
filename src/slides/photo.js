// ═══════════════════════════════════════════════
//  ClassMap Slides: photo tools (Slides 11). How a picture is cropped, shaped and coloured.
//    block.photo = { ar, z, x, y, flip, mask, f, adj: { b, c, s, w, fade, blur, vig } }
//      ar: '' (as it is) | '1:1' | '4:3' | '3:2' | '16:9' | '3:4'   the crop's shape
//      z: zoom 1–3, x / y: 0–100 where the crop sits (like object-position)
//      flip: '' | 'h' | 'v' | 'hv'
//      mask: '' or a shape from MASKS (circle, heart, star…)
//      f: the filter picked last (a name from FILTERS; the sliders in adj are what count)
//      adj: brightness, contrast, saturation, warmth, fade, blur, vignette (each -100…100 or 0…100)
//    block.orig: the picture before "Remove background" or "Make bigger" (to put it back)
//    block.credit: where a free photo came from { title, creator, license, page }
//  Everything is plain CSS on the slide (so Present, the web page and PDF match), and PowerPoint
//  gets a picture of it.
// ═══════════════════════════════════════════════

export const ASPECTS = [['', 'As it is'], ['1:1', 'Square'], ['4:3', '4:3'], ['3:2', '3:2'], ['16:9', 'Wide'], ['3:4', 'Tall']];

const star = (n, r1, r2) => {
  const p = [];
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? r2 : r1;
    p.push(`${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`);
  }
  return 'M' + p.join('L') + 'Z';
};
// Shapes in a 100 × 100 box (stretched to the picture, so pick Square for a true circle)
export const MASKS = [
  ['', 'None', ''],
  ['circle', 'Circle', 'M0 50a50 50 0 1 0 100 0a50 50 0 1 0-100 0Z'],
  ['rounded', 'Rounded', 'M16 0H84Q100 0 100 16V84Q100 100 84 100H16Q0 100 0 84V16Q0 0 16 0Z'],
  ['squircle', 'Soft square', 'M50 0C90 0 100 10 100 50S90 100 50 100 0 90 0 50 10 0 50 0Z'],
  ['arch', 'Arch', 'M0 100V50A50 50 0 0 1 100 50V100Z'],
  ['blob', 'Blob', 'M52 2C74 0 96 14 99 38C102 60 90 84 66 95C44 104 16 96 6 74C-3 54 4 28 22 13C31 6 41 3 52 2Z'],
  ['heart', 'Heart', 'M50 96C22 76 0 58 0 32C0 14 13 0 29 0C39 0 46 5 50 13C54 5 61 0 71 0C87 0 100 14 100 32C100 58 78 76 50 96Z'],
  ['star', 'Star', star(5, 50, 21)],
  ['burst', 'Burst', star(12, 50, 40)],
  ['hexagon', 'Hexagon', 'M25 0H75L100 50L75 100H25L0 50Z'],
  ['diamond', 'Diamond', 'M50 0L100 50L50 100L0 50Z'],
  ['triangle', 'Triangle', 'M50 0L100 100H0Z'],
  ['speech', 'Speech bubble', 'M12 0H88Q100 0 100 12V64Q100 76 88 76H42L20 100L24 76H12Q0 76 0 64V12Q0 0 12 0Z'],
];
const MASK_IDS = new Set(MASKS.map(m => m[0]).filter(Boolean));

export const FILTERS = [
  ['', 'Original', {}],
  ['bright', 'Bright', { b: 22, c: 6 }],
  ['vivid', 'Vivid', { s: 45, c: 15 }],
  ['warm', 'Warm', { w: 45, s: 10 }],
  ['cool', 'Cool', { w: -45 }],
  ['vintage', 'Vintage', { s: -35, w: 35, fade: 30, vig: 35, c: -10 }],
  ['bw', 'Black and white', { s: -100, c: 10 }],
  ['noir', 'Noir', { s: -100, c: 45, b: -10, vig: 45 }],
  ['sepia', 'Sepia', { s: -100, w: 70 }],
  ['faded', 'Faded', { fade: 40, c: -15, s: -15 }],
  ['dramatic', 'Dramatic', { c: 40, s: -15, vig: 50, b: -5 }],
  ['dreamy', 'Dreamy', { b: 10, blur: 15, fade: 20, s: 10 }],
];
// [key, label, min, max]
export const ADJUST = [['b', 'Brightness', -100, 100], ['c', 'Contrast', -100, 100], ['s', 'Saturation', -100, 100], ['w', 'Warmth', -100, 100], ['fade', 'Fade', 0, 100], ['blur', 'Blur', 0, 100], ['vig', 'Vignette', 0, 100]];

const clamp = (v, a, b) => Math.min(b, Math.max(a, Math.round(+v || 0)));
// Keep only what we know, in range (decks from files or other devices)
export function fixPhoto(p) {
  if (!p || typeof p !== 'object') return undefined;
  const o = {};
  if (ASPECTS.some(a => a[0] && a[0] === p.ar)) o.ar = p.ar;
  const z = Math.min(3, Math.max(1, +p.z || 1));
  if (z > 1) o.z = Math.round(z * 100) / 100;
  for (const k of ['x', 'y']) if (p[k] != null && +p[k] !== 50) o[k] = clamp(p[k], 0, 100);
  if (['h', 'v', 'hv'].includes(p.flip)) o.flip = p.flip;
  if (MASK_IDS.has(p.mask)) o.mask = p.mask;
  if (FILTERS.some(f => f[0] && f[0] === p.f)) o.f = p.f;
  if (p.adj && typeof p.adj === 'object') {
    const a = {};
    for (const [k, , lo, hi] of ADJUST) if (p.adj[k]) a[k] = clamp(p.adj[k], lo, hi);
    if (Object.keys(a).length) o.adj = a;
  }
  return Object.keys(o).length ? o : undefined;
}
export const fixCredit = c => c && typeof c === 'object' ? {
  title: String(c.title || '').slice(0, 200), creator: String(c.creator || '').slice(0, 120),
  license: ['cc0', 'pdm'].includes(c.license) ? c.license : 'cc0', page: /^https:\/\//.test(c.page || '') ? String(c.page).slice(0, 500) : '',
} : undefined;

export const hasPhoto = p => !!(p && Object.keys(p).length);
export const croppedPhoto = p => !!(p && (p.ar || p.z > 1 || p.flip || p.mask || p.x != null || p.y != null));

// The look as CSS: a filter for the picture, a tint layer (soft-light), and a fade + vignette layer
export function photoLook(adj = {}) {
  const { b = 0, c = 0, s = 0, w = 0, fade = 0, blur = 0, vig = 0 } = adj;
  const f = [];
  if (b) f.push(`brightness(${(1 + b / 200).toFixed(3)})`);
  const con = (1 + c / 200) * (1 - fade / 400);
  if (Math.abs(con - 1) > 0.001) f.push(`contrast(${con.toFixed(3)})`);
  if (s) f.push(`saturate(${(s < 0 ? 1 + s / 100 : 1 + s / 80).toFixed(3)})`);
  if (blur) f.push(`blur(${(blur / 100 * 4).toFixed(2)}px)`);
  const tint = w > 0 ? `rgba(255,140,30,${(w / 100 * 0.75).toFixed(3)})` : w < 0 ? `rgba(30,120,255,${(-w / 100 * 0.6).toFixed(3)})` : '';
  const layers = [];
  if (vig) layers.push(`radial-gradient(ellipse at center, transparent 42%, rgba(0,0,0,${(vig / 100 * 0.75).toFixed(3)}) 100%)`);
  if (fade) layers.push(`linear-gradient(rgba(255,250,240,${(fade / 100 * 0.38).toFixed(3)}), rgba(255,250,240,${(fade / 100 * 0.38).toFixed(3)}))`);
  return { filter: f.join(' '), tint, over: layers.join(', ') };
}
export const maskURL = id => {
  const d = MASKS.find(m => m[0] === id)?.[2];
  return d ? `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><path d='${d}'/></svg>`)}")` : '';
};

// The picture's figure, with the crop, shape and look. img is the <img> already made.
// Plain pictures (no photo settings) keep the simple <figure><img></figure>.
export function applyPhoto(fig, img, p) {
  if (!hasPhoto(p)) return;
  fig.classList.add('sl-photo-fig');
  const box = document.createElement('span');
  box.className = 'sl-photo' + (p.ar ? ' ar' : '') + (p.mask ? ' masked' : '');
  const flip = document.createElement('span');
  flip.className = 'sl-photo-flip';
  if (p.ar) { const [w, h] = p.ar.split(':'); box.style.aspectRatio = `${w} / ${h}`; box.style.setProperty('--ph-ar', String(w / h)); }
  if (p.mask) { const m = maskURL(p.mask); box.style.maskImage = m; box.style.webkitMaskImage = m; }
  if (p.flip) flip.style.transform = `scale(${p.flip.includes('h') ? -1 : 1}, ${p.flip.includes('v') ? -1 : 1})`;
  // x / y are where the crop sits as you see it (so a flipped picture still moves the way the slider does)
  const x = p.flip?.includes('h') ? 100 - (p.x ?? 50) : p.x ?? 50, y = p.flip?.includes('v') ? 100 - (p.y ?? 50) : p.y ?? 50;
  img.style.objectPosition = `${x}% ${y}%`;
  if (p.z > 1) { img.style.transform = `scale(${p.z})`; img.style.transformOrigin = `${x}% ${y}%`; }
  const look = photoLook(p.adj);
  if (look.filter) img.style.filter = look.filter;
  img.replaceWith(box);
  flip.append(img);
  box.append(flip);
  if (look.tint) box.append(Object.assign(document.createElement('span'), { className: 'sl-photo-tint', style: `background:${look.tint}` }));
  if (look.over) box.append(Object.assign(document.createElement('span'), { className: 'sl-photo-over', style: `background:${look.over}` }));
}

// ── Make bigger: 2× (or up to a size), smooth, then sharpened a little (all on this device) ──
const MAX_SIDE = 4096;
export async function enlarge(blob, { pixel = false, k = 2 } = {}) {
  const bmp = await createImageBitmap(blob);
  const s = Math.min(k, MAX_SIDE / Math.max(bmp.width, bmp.height));
  if (s <= 1.01) { bmp.close?.(); return null; }   // already as big as it goes
  const W = Math.round(bmp.width * s), H = Math.round(bmp.height * s);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: !pixel });
  g.imageSmoothingEnabled = !pixel;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, W, H);
  bmp.close?.();
  if (!pixel) sharpen(g, W, H, 0.55);
  const type = blob.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  return new Promise(r => c.toBlob(r, type, 0.92));
}
// Unsharp mask (3 × 3 blur, then push each pixel away from it)
function sharpen(g, W, H, amount) {
  const im = g.getImageData(0, 0, W, H), d = im.data, src = new Uint8ClampedArray(d);
  const row = W * 4;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * row + x * 4;
      for (let ch = 0; ch < 3; ch++) {
        const j = i + ch;
        const blur = (src[j - row - 4] + 2 * src[j - row] + src[j - row + 4] + 2 * src[j - 4] + 4 * src[j] + 2 * src[j + 4] + src[j + row - 4] + 2 * src[j + row] + src[j + row + 4]) / 16;
        d[j] = src[j] + amount * (src[j] - blur);
      }
    }
  }
  g.putImageData(im, 0, 0);
}

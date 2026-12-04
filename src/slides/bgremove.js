// ═══════════════════════════════════════════════
//  ClassMap Slides: Remove background (Slides 11). Everything happens in this browser:
//  the picture is made 320 × 320 for the model (bgworker.js), the model says how sure it is that
//  each spot is the subject, and that becomes the see-through part of a PNG at full size.
//  The model (4.6 MB) and the engine (about 12 MB) load the first time only, from classmap.dev.
// ═══════════════════════════════════════════════
const SIZE = 320;
const MODEL = '/ml/u2netp.onnx';
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
const MAX_SIDE = 4096;

let worker = null, seq = 0;
const waiting = new Map();
function run(input) {
  if (!worker) {
    worker = new Worker(new URL('./bgworker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => { const w = waiting.get(e.data.id); if (!w) return; waiting.delete(e.data.id); if (e.data.error) w.rej(new Error(e.data.error)); else w.res(e.data.mask); };
    worker.onerror = e => { for (const w of waiting.values()) w.rej(new Error(e.message || 'worker')); waiting.clear(); worker = null; };
  }
  const id = ++seq;
  return new Promise((res, rej) => { waiting.set(id, { res, rej }); worker.postMessage({ id, model: MODEL, input, size: SIZE }, [input.buffer]); });
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export async function removeBackground(blob) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const W = Math.max(1, Math.round(bmp.width * k)), H = Math.max(1, Math.round(bmp.height * k));
  // the model's input: 320 × 320, each colour scaled by the brightest value, then normalised
  const small = canvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true });
  small.drawImage(bmp, 0, 0, SIZE, SIZE);
  const px = small.getImageData(0, 0, SIZE, SIZE).data;
  let max = 1;
  for (let i = 0; i < px.length; i += 4) max = Math.max(max, px[i], px[i + 1], px[i + 2]);
  const n = SIZE * SIZE, input = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let ch = 0; ch < 3; ch++) input[ch * n + i] = (px[i * 4 + ch] / max - MEAN[ch]) / STD[ch];
  const raw = await run(input);
  let lo = Infinity, hi = -Infinity;
  for (const v of raw) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = hi - lo || 1;
  // the mask, as a 320 × 320 picture whose see-through-ness is the model's answer
  const mc = canvas(SIZE, SIZE), mg = mc.getContext('2d');
  const md = mg.createImageData(SIZE, SIZE);
  for (let i = 0; i < n; i++) {
    const a = Math.min(1, Math.max(0, ((raw[i] - lo) / span - 0.08) / 0.84));   // a little crisper at the edges
    md.data[i * 4 + 3] = Math.round(a * 255);
  }
  mg.putImageData(md, 0, 0);
  // full size: the picture, then keep only where the (smoothly enlarged) mask is
  const out = canvas(W, H), g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(mc, 0, 0, W, H);
  g.globalCompositeOperation = 'source-in';
  g.drawImage(bmp, 0, 0, W, H);
  bmp.close?.();
  return new Promise((res, rej) => out.toBlob(b => (b ? res(b) : rej(new Error('png'))), 'image/png'));
}

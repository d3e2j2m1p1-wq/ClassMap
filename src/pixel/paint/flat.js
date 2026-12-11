// ═══════════════════════════════════════════════
//  A Paint picture as one image file, without opening the Paint editor: what the other ClassMap
//  apps get when a Paint picture is sent to them (src/site/catalog.js). Same renderer as Paint's
//  own Export, so the picture looks the same. Big pictures are scaled down to `max` on the long side.
// ═══════════════════════════════════════════════
import { gpuInfo, Renderer } from './gl.js';
import { inflateAll } from './doc.js';

export async function paintBlob(sp, { max = 2400 } = {}) {
  if (!gpuInfo()) throw new Error('webgl2');
  await inflateAll(sp);
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const rr = new Renderer(c);
  try {
    rr.setDoc(sp);
    const full = document.createElement('canvas'); full.width = sp.width; full.height = sp.height;
    const g = full.getContext('2d');
    rr.read(0, 0, sp.width, sp.height, (x, y, w, h, px) => g.putImageData(new ImageData(px, w, h), x, y));
    let out = full;
    const k = Math.min(1, max / Math.max(sp.width, sp.height));
    if (k < 1) {
      out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(sp.width * k)); out.height = Math.max(1, Math.round(sp.height * k));
      const o = out.getContext('2d');
      o.imageSmoothingQuality = 'high';
      o.drawImage(full, 0, 0, out.width, out.height);
      full.width = full.height = 0;
    }
    const blob = await new Promise(res => out.toBlob(res, 'image/png'));
    if (!blob) throw new Error('too-big');
    return blob;
  } finally { rr.destroy(); }
}

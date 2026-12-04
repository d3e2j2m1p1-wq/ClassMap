// ═══════════════════════════════════════════════
//  ClassMap Slides: the deck as a video or a GIF (Slides 14). Made in this browser, never uploaded.
//    Video: WebCodecs makes the frames (H.264 into an MP4 with mp4-muxer, or VP9 into a WebM with
//      webm-muxer when H.264 can't be made here; both MIT). A still slide is one frame held for its
//      time, so a long deck stays small; a short cross-fade joins the slides.
//    GIF: gifenc (MIT), each slide (and each animation step) one frame, looping.
//    Each slide shows for its auto-advance time if it has one, otherwise for the time picked.
//    Animation steps can show one after another (where each thing ends up, not the movement).
// ═══════════════════════════════════════════════
import { stage, snap } from './export.js';
import { motionRuntime } from './motion.js';
import { fmtOf } from './model.js';

const M = motionRuntime();
const FPS = 30, FADE = 0.5;

export const canMakeVideo = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

// The pictures to show, in order: [{ bitmap, seconds }]
async function stills(deck, { seconds = 5, steps = true, width, onProgress, part = 0.5 }) {
  const st = await stage(deck);
  try {
    const out = [];
    const f = fmtOf(deck);
    for (const [n, it] of st.shells.entries()) {
      onProgress?.(n * part / st.shells.length);
      const total = Math.max(1, +it.slide.advance || seconds);
      const groups = steps ? M.plan(it.shell, it.slide.anims) : [];
      const shots = groups.length + 1;
      // each step at least 1.5 s; the slide as a whole at least its own time
      const each = Math.max(1.5, total / shots);
      for (let k = 0; k < shots; k++) {
        if (groups.length) M.reset(groups, k);
        const blob = await snap(it.shell, { scale: width / f.w, bg: '#FFFFFF' });
        out.push({ bitmap: await createImageBitmap(blob), seconds: each, slide: n });
      }
      if (groups.length) M.reset(groups, groups.length);
    }
    return out;
  } finally { st.done(); }
}
const even = v => Math.max(2, Math.round(v / 2) * 2);
// The frame size: 1080p (or 720p) on the long side's matching edge, kept to an even number of pixels
export function frameSize(deck, quality = '1080') {
  const f = fmtOf(deck), short = quality === '720' ? 720 : 1080, long = quality === '720' ? 1280 : 1920;
  const k = f.w >= f.h ? Math.min(long / f.w, short / f.h) : Math.min(short / f.w, long / f.h);
  return { w: even(f.w * k), h: even(f.h * k) };
}

async function pickCodec(w, h) {
  const tries = [
    { kind: 'mp4', codec: 'avc1.640028' }, { kind: 'mp4', codec: 'avc1.4d0028' }, { kind: 'mp4', codec: 'avc1.42002a' },
    { kind: 'webm', codec: 'vp09.00.40.08' }, { kind: 'webm', codec: 'vp8' },
  ];
  for (const c of tries) {
    const config = { codec: c.codec, width: w, height: h, bitrate: 6_000_000, framerate: FPS, ...(c.kind === 'mp4' ? { avc: { format: 'avc' } } : {}) };
    try { if ((await VideoEncoder.isConfigSupported(config)).supported) return { ...c, config }; } catch { /* next */ }
  }
  return null;
}

// opts = { seconds, steps, quality: '1080' | '720', prefer: 'mp4' | 'webm', onProgress(0…1) }
export async function deckVideo(deck, opts = {}) {
  if (!canMakeVideo()) throw new Error('no-webcodecs');
  const { w, h } = frameSize(deck, opts.quality);
  const c = await pickCodec(w, h);
  if (!c) throw new Error('no-codec');
  const shots = await stills(deck, { ...opts, width: w, part: 0.6 });
  let muxer, target;
  if (c.kind === 'mp4') {
    const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
    target = new ArrayBufferTarget();
    muxer = new Muxer({ target, video: { codec: 'avc', width: w, height: h, frameRate: FPS }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  } else {
    const { Muxer, ArrayBufferTarget } = await import('webm-muxer');
    target = new ArrayBufferTarget();
    muxer = new Muxer({ target, video: { codec: c.codec.startsWith('vp09') ? 'V_VP9' : 'V_VP8', width: w, height: h, frameRate: FPS }, firstTimestampBehavior: 'offset' });
  }
  let failed = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { failed = e; } });
  enc.configure(c.config);
  const cv = new OffscreenCanvas(w, h), g = cv.getContext('2d');
  let t = 0;   // µs
  const put = async (draw, seconds, key) => {
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, w, h);
    draw();
    const dur = Math.round(seconds * 1e6);
    const fr = new VideoFrame(cv, { timestamp: t, duration: dur });
    enc.encode(fr, { keyFrame: key });
    fr.close();
    t += dur;
    if (enc.encodeQueueSize > 8) await new Promise(r => enc.addEventListener('dequeue', r, { once: true }));
    if (failed) throw failed;
  };
  const fit = bmp => g.drawImage(bmp, 0, 0, w, h);
  for (const [n, s] of shots.entries()) {
    opts.onProgress?.(0.6 + 0.4 * n / shots.length);
    const next = shots[n + 1];
    // a fade between slides (not between the steps of one slide)
    const fade = next && next.slide !== s.slide ? FADE : 0;
    await put(() => fit(s.bitmap), Math.max(0.5, s.seconds - fade), true);
    if (fade) {
      const frames = Math.round(fade * FPS);
      for (let k = 1; k <= frames; k++) await put(() => { fit(s.bitmap); g.globalAlpha = k / frames; fit(next.bitmap); g.globalAlpha = 1; }, 1 / FPS, false);
    }
  }
  // the last picture once more, so players show it to the end
  if (shots.length) await put(() => fit(shots.at(-1).bitmap), 1 / FPS, false);
  await enc.flush();
  enc.close();
  muxer.finalize();
  shots.forEach(s => s.bitmap.close?.());
  opts.onProgress?.(1);
  return { blob: new Blob([target.buffer], { type: c.kind === 'mp4' ? 'video/mp4' : 'video/webm' }), ext: c.kind, seconds: t / 1e6, w, h };
}

// opts = { seconds, steps, width: 480 | 800, onProgress }
export async function deckGIF(deck, opts = {}) {
  const f = fmtOf(deck);
  const width = even(Math.min(opts.width || 800, 1200)), height = even(width * f.h / f.w);
  const shots = await stills(deck, { ...opts, width, part: 0.6 });
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
  const gif = GIFEncoder();
  const cv = new OffscreenCanvas(width, height), g = cv.getContext('2d', { willReadFrequently: true });
  for (const [n, s] of shots.entries()) {
    opts.onProgress?.(0.6 + 0.4 * n / shots.length);
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, width, height);
    g.drawImage(s.bitmap, 0, 0, width, height);
    const { data } = g.getImageData(0, 0, width, height);
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), width, height, { palette, delay: Math.round(s.seconds * 1000), ...(n === 0 ? { repeat: 0 } : {}) });
    s.bitmap.close?.();
    await new Promise(r => setTimeout(r, 0));   // let the page breathe between frames
  }
  gif.finish();
  opts.onProgress?.(1);
  return { blob: new Blob([gif.bytes()], { type: 'image/gif' }), w: width, h: height };
}

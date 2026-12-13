// ═══════════════════════════════════════════════
//  ClassMap Slides 20: a video editor with a timeline. For a video on a slide, or a recording.
//    Cut a video into clips (Split), take clips out, trim their ends, put them in another order,
//    join other videos on, slow a clip down or speed it up, mute it, and put words over it.
//    Nothing changes the original: the edit is a list of clips ({ src, s, e, speed, mute, text, pos }),
//    so it can be opened and changed again. "Done" makes the new video right here, playing the clips
//    one after another onto a canvas and recording that (MediaRecorder). Nothing is uploaded.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { $, $$, el, esc, ICONS, openDialog, pickFile, toast, download } from './ui.js';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const MIN = 0.2;                                   // shortest clip, seconds
const TYPES = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const outType = () => TYPES.find(x => { try { return MediaRecorder.isTypeSupported(x); } catch { return false; } }) || '';
export const canEditVideo = () => typeof MediaRecorder !== 'undefined' && !!outType() && !!HTMLCanvasElement.prototype.captureStream;
const mmss = s => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`; };
const POS = [['bottom', 'Bottom'], ['middle', 'Middle'], ['top', 'Top']];

// ── The edit (pure; tested on its own) ──
export const clipLength = c => (c.e - c.s) / (c.speed || 1);
export const totalLength = clips => clips.reduce((n, c) => n + clipLength(c), 0);
export function fixEdit(x, sources = 1) {
  const clips = (Array.isArray(x?.clips) ? x.clips : []).map(c => ({
    src: Math.max(0, Math.min(sources - 1, Math.round(+c.src || 0))),
    s: Math.max(0, +c.s || 0), e: Math.max(0, +c.e || 0),
    speed: SPEEDS.includes(+c.speed) ? +c.speed : 1, mute: !!c.mute,
    text: String(c.text || '').slice(0, 200), pos: POS.some(p => p[0] === c.pos) ? c.pos : 'bottom',
  })).filter(c => c.e - c.s >= MIN / 2);
  return { clips };
}
// where edited time T falls: which clip, and how far into it (edited seconds)
export function clipAt(clips, T) {
  let at = 0;
  for (let i = 0; i < clips.length; i++) {
    const L = clipLength(clips[i]);
    if (T < at + L || i === clips.length - 1) return { i, start: at, local: Math.max(0, Math.min(L, T - at)) };
    at += L;
  }
  return { i: -1, start: 0, local: 0 };
}
export const startOf = (clips, i) => clips.slice(0, i).reduce((n, c) => n + clipLength(c), 0);
// cut the clip under T in two
export function split(clips, T) {
  const { i, local } = clipAt(clips, T);
  if (i < 0) return clips;
  const c = clips[i], cut = c.s + local * c.speed;
  if (cut - c.s < MIN || c.e - cut < MIN) return clips;
  return [...clips.slice(0, i), { ...c, e: cut }, { ...c, s: cut, text: c.text }, ...clips.slice(i + 1)];
}

// ── Reading a video ──
function videoOf(blob) {
  const v = document.createElement('video');
  v.preload = 'auto'; v.playsInline = true; v.crossOrigin = 'anonymous';
  v.src = URL.createObjectURL(blob);
  return v;
}
const once = (t0, ev, ms = 8000) => new Promise(res => { const tm = setTimeout(() => res(false), ms); t0.addEventListener(ev, () => { clearTimeout(tm); res(true); }, { once: true }); });
async function seek(v, s) {
  if (Math.abs(v.currentTime - s) < 0.01 && v.readyState >= 2) return;
  const p = once(v, 'seeked');
  v.currentTime = s;
  await p;
}
// A recording straight from the browser may not say how long it is: ask by looking at its end
async function ready(v) {
  if (v.readyState < 1) await once(v, 'loadedmetadata');
  if (!Number.isFinite(v.duration)) {
    const p = once(v, 'durationchange', 5000);
    v.currentTime = 1e7;
    await p;
    await seek(v, 0);
  }
  if (v.readyState < 2) await once(v, 'loadeddata', 5000);
  return { w: v.videoWidth || 1280, h: v.videoHeight || 720, d: Number.isFinite(v.duration) ? v.duration : 0 };
}

// ── Making the new video (as it plays) ──
// sources: [{ blob }], edit: { clips }. Resolves to { blob, ext, seconds, w, h }.
export async function renderEdit(sources, edit, { onProgress, signal } = {}) {
  const type = outType();
  if (!type) throw new Error('no-recorder');
  const vids = sources.map(s => videoOf(s.blob));
  try {
    const info = await Promise.all(vids.map(ready));
    const first = info[edit.clips[0]?.src || 0] || info[0];
    let W = first.w, H = first.h;
    const k = Math.min(1, 1920 / Math.max(W, H));
    W = Math.round(W * k / 2) * 2; H = Math.round(H * k / 2) * 2;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const stream = cv.captureStream(30);
    // the sound: every video into one track
    let ac = null;
    const gains = [];
    try {
      ac = new AudioContext();
      await ac.resume().catch(() => {});
      const dest = ac.createMediaStreamDestination();
      vids.forEach(v => { const src = ac.createMediaElementSource(v); const gn = ac.createGain(); src.connect(gn).connect(dest); gains.push(gn); });
      dest.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
    } catch { ac = null; vids.forEach(v => { v.muted = true; }); }
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6_000_000 });
    const parts = [];
    rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    const total = totalLength(edit.clips) || 1;
    let doneBefore = 0;
    const draw = (v, c) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      const vw = v.videoWidth || W, vh = v.videoHeight || H, f = Math.min(W / vw, H / vh);
      g.drawImage(v, (W - vw * f) / 2, (H - vh * f) / 2, vw * f, vh * f);
      if (c.text) caption(g, c.text, c.pos, W, H);
    };
    rec.start(250);
    rec.pause();
    for (const c of edit.clips) {
      if (signal?.aborted) throw new Error('cancelled');
      const v = vids[c.src];
      await seek(v, c.s);
      v.playbackRate = c.speed || 1;
      if (gains[c.src]) gains.forEach((gn, n) => { gn.gain.value = n === c.src && !c.mute ? 1 : 0; });
      else v.muted = !!c.mute;
      draw(v, c);
      rec.resume();
      await v.play().catch(() => { v.muted = true; return v.play(); });
      await new Promise((res, rej) => {
        let over = false, end = 0;
        const finish = err => { if (over) return; over = true; clearInterval(end); v.pause(); if (err) rej(err); else res(); };
        const tick = () => {
          if (over) return;
          if (signal?.aborted) { finish(new Error('cancelled')); return; }
          draw(v, c);
          onProgress?.(Math.min(1, (doneBefore + (v.currentTime - c.s) / (c.speed || 1)) / total));
          if (v.currentTime >= c.e - 0.02 || v.ended || v.paused) { finish(); return; }
          if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick); else requestAnimationFrame(tick);
        };
        // the frame callback stops when the video does: keep an eye on the end anyway
        end = setInterval(() => { if (v.currentTime >= c.e - 0.02 || v.ended) { draw(v, c); finish(); } }, 40);
        tick();
      });
      rec.pause();
      doneBefore += clipLength(c);
    }
    const stopped = once(rec, 'stop', 10000);
    rec.stop();
    await stopped;
    stream.getTracks().forEach(tr => tr.stop());
    ac?.close().catch(() => {});
    onProgress?.(1);
    const mime = type.split(';')[0];
    return { blob: new Blob(parts, { type: mime }), ext: mime.includes('mp4') ? 'mp4' : 'webm', seconds: totalLength(edit.clips), w: W, h: H };
  } finally {
    vids.forEach(v => { v.pause(); URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load(); });
  }
}
// words over the video: white, with a dark band behind them so they read on any picture
function caption(g, text, pos, W, H) {
  const size = Math.round(H * 0.06);
  g.font = `800 ${size}px Lexend, Nunito, system-ui, sans-serif`;
  const words = text.split(/\s+/), lines = [];
  let line = '';
  for (const w of words) { const next = line ? line + ' ' + w : w; if (g.measureText(next).width > W * 0.86 && line) { lines.push(line); line = w; } else line = next; }
  if (line) lines.push(line);
  const lh = size * 1.25, boxH = lines.length * lh + size * 0.6;
  const y0 = pos === 'top' ? H * 0.05 : pos === 'middle' ? (H - boxH) / 2 : H * 0.95 - boxH;
  const widest = Math.max(...lines.map(l => g.measureText(l).width));
  g.fillStyle = 'rgba(0,0,0,.62)';
  g.beginPath();
  g.roundRect?.((W - widest) / 2 - size * 0.5, y0, widest + size, boxH, size * 0.3);
  if (!g.roundRect) g.rect((W - widest) / 2 - size * 0.5, y0, widest + size, boxH);
  g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, W / 2, y0 + size * 0.3 + lh * i + lh / 2));
}

// ── The editor window ──
// sources: [{ key, blob, name }]; edit: { clips } or null (the whole of each video)
// addSource(file) → { key, blob, name } (where a new video is kept), or null
// Resolves to { blob, ext, seconds, edit, keys } or null (cancelled)
export async function editVideo({ sources, edit = null, addSource = null, title = '' }) {
  if (!canEditVideo()) { toast(t("This browser can't edit videos. Try Chrome, Edge or Safari 17 or later.")); return null; }
  const srcs = [...sources];
  const views = [];                                  // one <video> per source, for the preview
  const infos = [];
  const body = el('div', { class: 'sl-ve' });
  body.innerHTML = `<div class="sl-ve-top">
      <div class="sl-ve-view"><div class="sl-ve-screen"></div><p class="sl-ve-cap" hidden></p><p class="sl-ve-wait">${esc(t('Getting the video ready…'))}</p></div>
      <div class="sl-ve-side">
        <p class="sl-ve-clipname"></p>
        <label class="sl-field"><span>${esc(t('Speed'))}</span><select class="sl-ve-speed">${SPEEDS.map(s => `<option value="${s}">${s}×</option>`).join('')}</select></label>
        <label class="sl-ve-check"><input type="checkbox" class="sl-ve-mute"> ${esc(t('No sound in this clip'))}</label>
        <label class="sl-field"><span>${esc(t('Words over this clip'))}</span><input type="text" class="sl-ve-text" maxlength="200" placeholder="${esc(t('For example: Step 1: measure'))}"></label>
        <label class="sl-field"><span>${esc(t('Where the words go'))}</span><select class="sl-ve-pos">${POS.map(([v, l]) => `<option value="${v}">${esc(t(l))}</option>`).join('')}</select></label>
      </div>
    </div>
    <div class="sl-ve-bar" role="toolbar" aria-label="${esc(t('Video tools'))}">
      <button type="button" class="sl-tb-btn sl-ve-play" data-v="play" aria-label="${esc(t('Play'))}" title="${esc(t('Play or pause (Space)'))}">${ICONS.play}</button>
      <span class="sl-ve-time" aria-live="off">0:00.0 / 0:00.0</span>
      <span class="sl-tb-sep"></span>
      <button type="button" class="sl-tb-btn sl-tb-wide" data-v="split" title="${esc(t('Cut the clip in two where the line is (S)'))}">✂ ${esc(t('Split'))}</button>
      <button type="button" class="sl-tb-btn sl-tb-wide" data-v="delete" title="${esc(t('Take this clip out (Delete)'))}">${ICONS.trash} ${esc(t('Delete clip'))}</button>
      <button type="button" class="sl-tb-btn" data-v="left" aria-label="${esc(t('Move the clip earlier'))}" title="${esc(t('Move the clip earlier'))}">◀</button>
      <button type="button" class="sl-tb-btn" data-v="right" aria-label="${esc(t('Move the clip later'))}" title="${esc(t('Move the clip later'))}">▶</button>
      <span class="sl-tb-sep"></span>
      <button type="button" class="sl-tb-btn sl-tb-wide" data-v="add">+ ${esc(t('Add a video'))}</button>
      <span class="sl-tb-spacer"></span>
      <button type="button" class="sl-tb-btn" data-v="undo" aria-label="${esc(t('Undo'))}" title="${esc(t('Undo'))}">${ICONS.undo}</button>
      <button type="button" class="sl-tb-btn" data-v="redo" aria-label="${esc(t('Redo'))}" title="${esc(t('Redo'))}">${ICONS.redo}</button>
    </div>
    <div class="sl-ve-track" tabindex="0" role="listbox" aria-label="${esc(t('Clips'))}"><div class="sl-ve-clips"></div><div class="sl-ve-head" aria-hidden="true"></div></div>
    <p class="sl-hint-line">${esc(t('Click the timeline to move the line. Drag a clip’s edges to trim it, or drag the clip to move it. Space plays, S splits, Delete takes a clip out.'))}</p>
    <div class="sl-ve-out" hidden aria-live="polite"></div>`;
  const screen = $('.sl-ve-screen', body), track = $('.sl-ve-track', body), lane = $('.sl-ve-clips', body), head = $('.sl-ve-head', body), cap = $('.sl-ve-cap', body);
  let clips = [], cur = 0, T = 0, playing = false, raf = 0, past = [], future = [], busy = false;

  const addView = async src => {
    const v = videoOf(src.blob);
    v.className = 'sl-ve-v';
    v.hidden = true;
    screen.append(v);
    views.push(v);
    const i = await ready(v);
    infos.push(i);
    filmstrip(src.blob, i.d).then(urls => { src.thumbs = urls; paint(); }).catch(() => {});
    return i;
  };
  for (const s of srcs) await addView(s);
  $('.sl-ve-wait', body).remove();
  clips = edit?.clips?.length ? fixEdit(edit, srcs.length).clips.map(c => ({ ...c, e: Math.min(c.e, infos[c.src].d || c.e) }))
    : srcs.map((_, i) => ({ src: i, s: 0, e: infos[i].d, speed: 1, mute: false, text: '', pos: 'bottom' }));

  const keep = () => { past.push(JSON.stringify(clips)); if (past.length > 80) past.shift(); future = []; };
  const total = () => totalLength(clips);
  const clamp = () => { T = Math.max(0, Math.min(T, total())); cur = Math.max(0, Math.min(cur, clips.length - 1)); };
  // the preview shows the frame at T
  async function show() {
    clamp();
    const at = clipAt(clips, T);
    if (at.i < 0) { views.forEach(v => { v.hidden = true; }); return; }
    const c = clips[at.i];
    views.forEach((v, n) => { v.hidden = n !== c.src; });
    const v = views[c.src];
    if (!playing) await seek(v, Math.min(c.e - 0.01, c.s + at.local * c.speed));
    cap.hidden = !c.text; cap.textContent = c.text; cap.dataset.pos = c.pos;
  }
  function paint() {
    clamp();
    const len = total() || 1, W = track.clientWidth || 700, px = W / len;
    lane.innerHTML = clips.map((c, i) => {
      const L = clipLength(c), src = srcs[c.src];
      const strip = (src.thumbs || []).filter((_, n, a) => { const ts = (n + 0.5) / a.length * infos[c.src].d; return ts >= c.s && ts <= c.e; });
      return `<div class="sl-ve-clip${i === cur ? ' on' : ''}${c.mute ? ' muted' : ''}" role="option" aria-selected="${i === cur}" data-i="${i}" style="width:${Math.max(18, L * px - 3)}px"
        aria-label="${esc(t('Clip {}: {}', i + 1, mmss(L)))}">
        <span class="sl-ve-film">${strip.map(u => `<img src="${u}" alt="">`).join('')}</span>
        <span class="sl-ve-meta">${esc(mmss(L))}${c.speed !== 1 ? ` · ${c.speed}×` : ''}${c.mute ? ' · 🔇' : ''}${c.text ? ' · T' : ''}</span>
        <span class="sl-ve-grip l" data-grip="l" aria-hidden="true"></span><span class="sl-ve-grip r" data-grip="r" aria-hidden="true"></span></div>`;
    }).join('');
    paintHead();
    const c = clips[cur];
    $('.sl-ve-clipname', body).textContent = c ? t('Clip {} of {}', cur + 1, clips.length) : '';
    $('.sl-ve-speed', body).value = String(c?.speed || 1);
    $('.sl-ve-mute', body).checked = !!c?.mute;
    if (document.activeElement !== $('.sl-ve-text', body)) $('.sl-ve-text', body).value = c?.text || '';
    $('.sl-ve-pos', body).value = c?.pos || 'bottom';
    $('[data-v="delete"]', body).disabled = clips.length < 2;
    $('[data-v="left"]', body).disabled = cur < 1;
    $('[data-v="right"]', body).disabled = cur >= clips.length - 1;
    $('[data-v="undo"]', body).disabled = !past.length;
    $('[data-v="redo"]', body).disabled = !future.length;
  }
  function paintHead() {
    const len = total() || 1, W = track.clientWidth || 700;
    head.style.left = (T / len) * W + 'px';
    $('.sl-ve-time', body).textContent = `${mmss(T)} / ${mmss(total())}`;
  }
  const change = (fn, again = true) => { keep(); fn(); paint(); if (again) show(); };

  // playing the edit
  function stop() { playing = false; cancelAnimationFrame(raf); views.forEach(v => v.pause()); $('.sl-ve-play', body).innerHTML = ICONS.play; $('.sl-ve-play', body).setAttribute('aria-label', t('Play')); }
  async function play() {
    if (playing) { stop(); return; }
    if (T >= total() - 0.05) T = 0;
    playing = true;
    $('.sl-ve-play', body).innerHTML = '❚❚'; $('.sl-ve-play', body).setAttribute('aria-label', t('Pause'));
    let { i } = clipAt(clips, T);
    const go = async () => {
      if (!playing) return;
      const c = clips[i];
      const v = views[c.src], at = clipAt(clips, T);
      views.forEach((x, n) => { x.hidden = n !== c.src; if (n !== c.src) x.pause(); });
      await seek(v, c.s + (at.i === i ? at.local : 0) * c.speed);
      v.playbackRate = c.speed; v.muted = c.mute;
      cap.hidden = !c.text; cap.textContent = c.text; cap.dataset.pos = c.pos;
      await v.play().catch(() => { v.muted = true; return v.play().catch(() => {}); });
      const tick = () => {
        if (!playing) return;
        T = startOf(clips, i) + (v.currentTime - c.s) / c.speed;
        paintHead();
        if (v.currentTime >= c.e - 0.03 || v.ended) {
          v.pause();
          i++;
          if (i >= clips.length) { T = total(); paintHead(); stop(); return; }
          T = startOf(clips, i);
          go();
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    go();
  }

  // the timeline: click to move the line, drag edges to trim, drag a clip to move it
  track.addEventListener('pointerdown', e => {
    if (busy) return;
    const r = track.getBoundingClientRect(), len = total() || 1, px = r.width / len;
    const clipEl = e.target.closest('.sl-ve-clip'), grip = e.target.closest('[data-grip]');
    const x0 = e.clientX;
    if (playing) stop();
    if (grip && clipEl) {
      const i = +clipEl.dataset.i, c0 = { ...clips[i] }, side = grip.dataset.grip;
      cur = i; keep();
      track.setPointerCapture(e.pointerId);
      const move = ev => {
        const ds = (ev.clientX - x0) / px * c0.speed, c = clips[i];
        if (side === 'l') c.s = Math.max(0, Math.min(c0.e - MIN, c0.s + ds));
        else c.e = Math.min(infos[c.src].d || c0.e, Math.max(c0.s + MIN, c0.e + ds));
        T = startOf(clips, i) + (side === 'l' ? 0 : clipLength(c) - 0.01);
        paint(); show();
      };
      const up = () => { track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', up); paint(); show(); };
      track.addEventListener('pointermove', move); track.addEventListener('pointerup', up);
      e.preventDefault();
      return;
    }
    const at = ev => { T = Math.max(0, Math.min(len, (ev.clientX - r.left) / px)); };
    if (clipEl) {
      const i = +clipEl.dataset.i;
      let dragging = false;
      track.setPointerCapture(e.pointerId);
      const move = ev => {
        if (!dragging && Math.abs(ev.clientX - x0) < 6) return;
        dragging = true;
        clipEl.classList.add('dragging');
        clipEl.style.transform = `translateX(${ev.clientX - x0}px)`;
      };
      const up = ev => {
        track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', up);
        if (dragging) {
          // where it lands: before the first clip whose middle is to the right of the pointer
          const mids = $$('.sl-ve-clip', lane).map(x => { const b = x.getBoundingClientRect(); return b.left + b.width / 2; });
          let to = mids.findIndex((m, n) => n !== i && ev.clientX < m);
          if (to < 0) to = clips.length;
          if (to > i) to--;
          if (to !== i) { change(() => { const [c] = clips.splice(i, 1); clips.splice(to, 0, c); cur = to; T = startOf(clips, to); }); return; }
          paint(); return;
        }
        cur = i; at(ev); paint(); show();
      };
      track.addEventListener('pointermove', move); track.addEventListener('pointerup', up);
      return;
    }
    at(e); cur = clipAt(clips, T).i; paint(); show();
  });
  track.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); T += (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 5 : 1); clamp(); cur = clipAt(clips, T).i; paint(); show(); }
  });
  const act = async v => {
    if (busy) return;
    if (v === 'play') return play();
    stop();
    if (v === 'split') { const before = clips.length; keep(); clips = split(clips, T); if (clips.length === before) { past.pop(); toast(t('Too close to the end of a clip to split there.')); } else cur = clipAt(clips, T + 0.001).i; paint(); show(); }
    if (v === 'delete' && clips.length > 1) change(() => { clips.splice(cur, 1); T = startOf(clips, Math.min(cur, clips.length - 1)); });
    if (v === 'left' && cur > 0) change(() => { [clips[cur - 1], clips[cur]] = [clips[cur], clips[cur - 1]]; cur--; T = startOf(clips, cur); });
    if (v === 'right' && cur < clips.length - 1) change(() => { [clips[cur + 1], clips[cur]] = [clips[cur], clips[cur + 1]]; cur++; T = startOf(clips, cur); });
    if (v === 'undo' && past.length) { future.push(JSON.stringify(clips)); clips = JSON.parse(past.pop()); paint(); show(); }
    if (v === 'redo' && future.length) { past.push(JSON.stringify(clips)); clips = JSON.parse(future.pop()); paint(); show(); }
    if (v === 'add') {
      const [f] = await pickFile({ accept: 'video/*' });
      if (!f) return;
      if (f.size > 200 * 1024 * 1024) { toast(t('That video is too big (200 MB at most). Try a shorter clip.')); return; }
      const src = addSource ? await addSource(f) : { key: 'file-' + srcs.length, blob: f, name: f.name };
      if (!src) return;
      srcs.push(src);
      const i = await addView(src);
      change(() => { clips.push({ src: srcs.length - 1, s: 0, e: i.d, speed: 1, mute: false, text: '', pos: 'bottom' }); cur = clips.length - 1; T = startOf(clips, cur); });
    }
  };
  $('.sl-ve-bar', body).addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b && !b.disabled) act(b.dataset.v); });
  body.addEventListener('keydown', e => {
    if (e.target.closest('input, select, textarea')) return;
    if (e.key === ' ') { e.preventDefault(); act('play'); }
    else if (e.key.toLowerCase() === 's' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); act('split'); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); act('delete'); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); act(e.shiftKey ? 'redo' : 'undo'); }
  });
  $('.sl-ve-speed', body).addEventListener('change', e => change(() => { clips[cur].speed = +e.target.value; }));
  $('.sl-ve-mute', body).addEventListener('change', e => change(() => { clips[cur].mute = e.target.checked; }, false));
  $('.sl-ve-pos', body).addEventListener('change', e => change(() => { clips[cur].pos = e.target.value; }));
  const txt = $('.sl-ve-text', body);
  txt.addEventListener('focus', () => keep());
  txt.addEventListener('input', () => { if (clips[cur]) { clips[cur].text = txt.value; paint(); show(); } });
  new ResizeObserver(() => paint()).observe(track);

  paint(); show();
  let out = null;
  const outBox = $('.sl-ve-out', body);
  const make = async () => {
    busy = true; stop();
    body.classList.add('busy');
    outBox.hidden = false;
    outBox.innerHTML = `<p class="sl-share-busy"><span class="cm-orbit cm-orbit-sm" aria-hidden="true"></span><span class="sl-ve-pct">${esc(t('Making the video… it plays through once.'))}</span></p>`;
    try {
      const r = await renderEdit(srcs, { clips }, { onProgress: f => { const p = $('.sl-ve-pct', body); if (p) p.textContent = t('Making the video… {}%', Math.round(f * 100)); } });
      return r;
    } catch (err) {
      console.error(err);
      outBox.innerHTML = `<p class="sl-share-busy">${esc(t("Couldn't make the video in this browser. Try Chrome or Edge."))}</p>`;
      return null;
    } finally { busy = false; body.classList.remove('busy'); }
  };
  await openDialog({
    title: title || t('Edit video'), body, className: 'sl-ve-dialog',
    actions: [
      { label: t('Cancel'), value: null },
      { label: t('Download'), onClick: async () => { const r = await make(); if (r) { outBox.hidden = true; download(r.blob, `${(title || 'Video').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Video'} (edited).${r.ext}`); } return false; } },
      { label: t('Done'), kind: 'primary', onClick: async () => { const r = await make(); if (!r) return false; out = r; } },
    ],
  });
  stop();
  views.forEach(v => { URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load(); });
  if (!out) return null;
  return { ...out, edit: { clips }, keys: srcs.map(s => s.key) };
}

// little pictures along a clip (best effort: some videos can't be looked through quickly)
async function filmstrip(blob, d, n = 10) {
  if (!d) return [];
  const v = videoOf(blob);
  v.muted = true;
  try {
    await ready(v);
    const c = document.createElement('canvas');
    c.height = 54; c.width = Math.round(54 * (v.videoWidth || 16) / (v.videoHeight || 9));
    const g = c.getContext('2d'), out = [];
    for (let k = 0; k < n; k++) {
      await seek(v, (k + 0.5) / n * d);
      g.drawImage(v, 0, 0, c.width, c.height);
      out.push(c.toDataURL('image/jpeg', 0.6));
    }
    return out;
  } finally { URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load(); }
}

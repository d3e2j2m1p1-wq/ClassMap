// ═══════════════════════════════════════════════
//  ClassMap Slides: present and record (Slides 14). A lesson video of you presenting, made in this
//  browser and saved on this device. Nothing is uploaded.
//    The browser asks which tab to share (this one). Where it can (Chrome, Edge), only the slide is
//    recorded, not the bar or the rest of the window. The microphone and, if you like, your camera
//    (a round picture in the corner of the slide) are recorded too. Pause, carry on, stop.
//    MP4 where the browser can make it (Chrome 126+, Safari), WebM otherwise.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { el, esc, openDialog, download } from './ui.js';

export const canRecord = () => !!navigator.mediaDevices?.getDisplayMedia && typeof MediaRecorder !== 'undefined';
const TYPES = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const recordType = () => TYPES.find(x => { try { return MediaRecorder.isTypeSupported(x); } catch { return false; } }) || '';

// Ask what to record. Resolves to { camera, mic } or null.
export async function recordDialog() {
  if (!canRecord()) {
    await openDialog({ title: t('Record yourself presenting'), body: `<p>${esc(t('This browser can\'t record the screen. Use Chrome, Edge or Firefox on a computer, or Safari on a Mac.'))}</p>`, actions: [{ label: t('OK'), kind: 'primary', value: null }] });
    return null;
  }
  const body = el('div', { class: 'sl-dialog-col sl-rec-setup' });
  body.innerHTML = `<p>${esc(t('Present as usual while your browser records the slides and your voice. When you stop, the video is saved on this device: nothing is uploaded.'))}</p>
    <label class="sl-check"><input type="checkbox" class="rec-mic" checked> ${esc(t('Microphone (your voice)'))}</label>
    <label class="sl-check"><input type="checkbox" class="rec-cam"> ${esc(t('Camera (you, in a circle in the corner)'))}</label>
    <p class="sl-st-note">${esc(t('Your browser will ask which tab to share: pick this one, “ClassMap Slides”.'))}</p>`;
  let out = null;
  await openDialog({ title: t('Record yourself presenting'), body, actions: [{ label: t('Cancel'), value: null }, { label: t('Start recording'), kind: 'primary', onClick: () => { out = { mic: body.querySelector('.rec-mic').checked, camera: body.querySelector('.rec-cam').checked }; } }] });
  return out;
}

// Start recording the Present screen `ov` (the slide area `area`). Resolves to a controller, or throws
// ('cancelled' when the share was refused). opts = { mic, camera, onStop(result) }
export async function startRecording(ov, area, { mic = true, camera = false, onStop } = {}) {
  let screen;
  try {
    screen = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser', frameRate: 30 }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude' });
  } catch { throw new Error('cancelled'); }
  const vt = screen.getVideoTracks()[0];
  // only the slide area, where the browser can (Region Capture)
  try { if (typeof CropTarget !== 'undefined' && vt.cropTo) await vt.cropTo(await CropTarget.fromElement(area)); } catch { /* the whole tab */ }
  const tracks = [vt];
  let voice = null, cam = null, bubble = null;
  if (mic) { try { voice = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); tracks.push(...voice.getAudioTracks()); } catch { /* no microphone: record without sound */ } }
  if (camera) {
    try {
      cam = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 480, facingMode: 'user' } });
      bubble = el('div', { class: 'sl-rec-cam', title: t('Drag to move') });
      const v = el('video', { muted: '', playsinline: '', autoplay: '' });
      v.muted = true; v.srcObject = cam;
      bubble.append(v);
      area.append(bubble);
      v.play?.().catch(() => {});
      dragBubble(bubble, area);
    } catch { /* no camera */ }
  }
  const type = recordType();
  const rec = new MediaRecorder(new MediaStream(tracks), { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 5_000_000 });
  const parts = [];
  rec.ondataavailable = e => { if (e.data?.size) parts.push(e.data); };
  const bar = el('div', { class: 'sl-rec-bar', role: 'status' });
  bar.innerHTML = `<span class="sl-rec-dot" aria-hidden="true"></span><b class="sl-rec-time">0:00</b><button type="button" class="sl-rec-btn" data-r="pause">${esc(t('Pause'))}</button><button type="button" class="sl-rec-btn stop" data-r="stop">${esc(t('Stop recording'))}</button>`;
  ov.append(bar);
  ov.classList.add('recording');
  let ms = 0, last = performance.now(), tick = 0, stopped = false;
  const clock = () => { const s = Math.floor(ms / 1000); bar.querySelector('.sl-rec-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  tick = setInterval(() => { if (rec.state === 'recording') { const now = performance.now(); ms += now - last; last = now; clock(); } }, 250);
  const done = new Promise(res => { rec.onstop = () => res(); });
  const stop = async () => {
    if (stopped) return null;
    stopped = true;
    clearInterval(tick);
    if (rec.state !== 'inactive') rec.stop();
    await done;
    [screen, voice, cam].forEach(s => s?.getTracks().forEach(x => x.stop()));
    bubble?.remove(); bar.remove(); ov.classList.remove('recording', 'rec-paused');
    const blob = new Blob(parts, { type: (type || parts[0]?.type || 'video/webm').split(';')[0] });
    const result = { blob, seconds: Math.round(ms / 1000), ext: blob.type.includes('mp4') ? 'mp4' : 'webm' };
    onStop?.(result);
    return result;
  };
  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-r]');
    if (!b) return;
    e.stopPropagation();
    if (b.dataset.r === 'stop') stop();
    if (b.dataset.r === 'pause') {
      if (rec.state === 'recording') { rec.pause(); b.textContent = t('Carry on'); ov.classList.add('rec-paused'); }
      else if (rec.state === 'paused') { rec.resume(); last = performance.now(); b.textContent = t('Pause'); ov.classList.remove('rec-paused'); }
    }
  });
  vt.addEventListener('ended', () => stop());   // "Stop sharing" in the browser
  rec.start(1000);
  last = performance.now();
  return { stop, get state() { return rec.state; } };
}

function dragBubble(b, area) {
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    const r = b.getBoundingClientRect(), a = area.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    try { b.setPointerCapture(e.pointerId); } catch { /* */ }
    const move = m => {
      const x = Math.max(0, Math.min(a.width - r.width, m.clientX - a.left - dx)), y = Math.max(0, Math.min(a.height - r.height, m.clientY - a.top - dy));
      Object.assign(b.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto' });
    };
    const up = () => { b.removeEventListener('pointermove', move); b.removeEventListener('pointerup', up); };
    b.addEventListener('pointermove', move); b.addEventListener('pointerup', up);
  });
  b.addEventListener('click', e => e.stopPropagation());
}

// After stopping: watch it, download it
export async function recordingDone(result, title) {
  const url = URL.createObjectURL(result.blob);
  const mb = (result.blob.size / 1048576).toFixed(1);
  const body = el('div', { class: 'sl-dialog-col sl-rec-done' });
  body.innerHTML = `<video controls playsinline src="${url}"></video>
    <p class="sl-st-note">${esc(t('{} min {} s · {} MB · saved only when you download it', Math.floor(result.seconds / 60), result.seconds % 60, mb))}</p>`;
  const name = `${(title || 'Lesson').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Lesson'} (recording).${result.ext}`;
  const v = await openDialog({ title: t('Your recording'), body, className: 'sl-wide-dialog', actions: [{ label: t('Close'), value: null }, { label: t('Edit…'), value: 'edit' }, { label: t('Download'), kind: 'primary', onClick: () => { download(result.blob, name); return false; } }] });
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  // Slides 20: cut out the start and the end, the mistakes, and so on; then download the new one
  if (v === 'edit') {
    const { editVideo } = await import('./videoedit.js');
    const r = await editVideo({ sources: [{ key: 'rec', blob: result.blob }], title: t('Edit your recording') });
    return recordingDone(r ? { blob: r.blob, ext: r.ext, seconds: Math.round(r.seconds) } : result, title);
  }
}

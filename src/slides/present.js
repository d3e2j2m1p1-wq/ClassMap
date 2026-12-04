// ═══════════════════════════════════════════════
//  ClassMap Slides: present mode. Full screen, one slide at a time, scaled to fit any screen
//  (a laptop, a projector, an iPad). Works offline.
//  Next: → ↓ Space Page Down N, a tap on the right, a swipe left.   Back: ← ↑ Page Up P, a tap on
//  the left, a swipe right.   Home / End, or a slide number then Enter.   Esc leaves.
//  Clickers send Page Up/Page Down (and B or . for black), so they work too.
//  B or . black screen · W or , white screen · L laser pointer · S spotlight · D draw (Apple Pencil,
//  a finger or the mouse) · E wipe the drawing.
//  Presenter view (notes, timer, next slide) runs in a second window and stays in step through a
//  BroadcastChannel; a phone can be the clicker (clicker.js). The audience sees neither.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { esc, el, ICONS } from './ui.js';
import { FORMATS, fmtOf, slideTitle } from './model.js';
import { renderSlide, fitText, ensureFonts, thumb } from './render.js';
import { strokePath } from './blocks.js';
import { hostClicker, clickerDialog } from './clicker.js';
import { motionRuntime } from './motion.js';
import { startRecording, recordingDone } from './record.js';
import { playSound, playMusic, stopAllSounds } from './sounds.js';

const M = motionRuntime();
// "Calm" motion (the website's Make it yours) or the device's reduced motion: fades instead of movement
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (() => { try { return localStorage.getItem('cm-motion') === 'calm'; } catch { return false; } })();
// The music for slide i: its own, or a loop an earlier slide asked to keep playing
function musicFor(deck, i) {
  for (let j = i; j >= 0; j--) {
    const m = deck.slides[j].music;
    if (m) return j === i || m.carry ? m : null;
  }
  return null;
}

export const CHANNEL = 'classmap-slides-present';
const PEN = [['#F25F6B', 'Coral'], ['#F5C065', 'Yellow'], ['#3FE0D0', 'Teal'], ['#FFFFFF', 'White'], ['#111111', 'Black']];
const svgI = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  full: svgI('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  laser: svgI('<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'),
  spot: svgI('<circle cx="12" cy="12" r="5"/><path d="M3 3h18v18H3z" opacity=".4"/>'),
  pen: svgI('<path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/><path d="M14 6l3 3"/>'),
  wipe: svgI('<path d="M4 20h16M7 16l9-9 3 3-9 9H7v-3z"/>'),
  black: svgI('<rect x="3" y="5" width="18" height="14" rx="2" fill="currentColor"/>'),
  presenter: svgI('<rect x="2" y="4" width="12" height="9" rx="1.5"/><path d="M16 7h6v10h-9v-2"/><path d="M6 17h4M8 13v4"/>'),
  phone: svgI('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'),
  zoom: svgI('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5M11 8v6M8 11h6"/>'),
  contrast: svgI('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>'),
  ask: svgI('<path d="M4 5h16v11H9l-5 4z"/><path d="M10 9.5a2 2 0 1 1 2.5 1.9c-.5.2-.5.6-.5 1.1M12 14.5v.1"/>'),
};

// opts.record = { mic, camera }: present and record (Slides 14, record.js)
// Slides 15: opts.rehearse (time each slide; opts.onRehearsed(times, total) at the end),
// opts.auto = { seconds, loop } (plays by itself: slides without their own time get `seconds`)
export function present(deck, start = 0, onExit = () => {}, opts = {}) {
  const f = fmtOf(deck);
  let i = Math.max(0, Math.min(start, deck.slides.length - 1));
  let screen = '', tool = '', pen = PEN[0][0], typed = '', typedT = 0, k = 1;
  const ink = new Map();               // slide id → strokes (in slide pixels), for this showing only
  const ov = document.createElement('div');
  ov.className = 'sl-present' + (f.fixed ? '' : ' fluid');
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  ov.setAttribute('aria-label', t('Presenting “{}”', deck.title || t('Untitled deck')));
  ov.tabIndex = -1;
  const b = (a, icon, label, extra = '') => `<button type="button" class="sl-present-btn" data-a="${a}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${icon}</button>`;
  ov.innerHTML = `<div class="sl-present-stage"><canvas class="sl-ink" aria-hidden="true"></canvas></div>
    <div class="sl-laser" hidden></div><div class="sl-spot" hidden></div><div class="sl-blank" hidden></div>
    <div class="sl-present-goto" hidden></div>
    <div class="sl-reacts" aria-hidden="true"></div>
    <div class="sl-aud-shown" role="status" hidden></div>
    ${opts.rehearse ? `<div class="sl-rehearse" role="timer"><span>${esc(t('This slide'))} <b class="rh-slide">0:00</b></span><span>${esc(t('Total'))} <b class="rh-total">0:00</b></span><button type="button" class="rh-pause">${esc(t('Pause'))}</button></div>` : ''}
    <div class="sl-present-bar">
      <div class="sl-present-peek" aria-hidden="true"><span>${esc(t('Next'))}</span><div class="sl-peek-pic"></div></div>
      ${b('prev', ICONS.prev, t('Previous slide'))}
      <span class="sl-present-count" aria-live="polite"></span>
      ${b('next', ICONS.next, t('Next slide'))}
      <span class="sl-present-sep"></span>
      ${b('laser', I.laser, t('Laser pointer (L)'), 'aria-pressed="false"')}
      ${b('spot', I.spot, t('Spotlight (S)'), 'aria-pressed="false"')}
      ${b('pen', I.pen, t('Draw on the slide (D)'), 'aria-pressed="false"')}
      ${b('zoom', I.zoom, t('Zoom in on a spot (Z), then click it'), 'aria-pressed="false"')}
      <span class="sl-pen-colors" hidden>${PEN.map(([c, n]) => `<button type="button" class="sl-pen-c" data-c="${c}" style="background:${c}" aria-label="${esc(t(n))}" aria-pressed="${c === pen}"></button>`).join('')}${b('wipe', I.wipe, t('Wipe the drawing (E)'))}</span>
      ${b('black', I.black, t('Black screen (B)'), 'aria-pressed="false"')}
      ${b('contrast', I.contrast, t('High contrast (C): white and yellow words on black, for everyone to read'), `aria-pressed="${hcOn()}"`)}
      <span class="sl-present-sep"></span>
      ${b('full', I.full, t('Full screen (F)'))}
      ${b('presenter', I.presenter, t('Presenter view: notes, timer and the next slide, in another window'))}
      ${b('phone', I.phone, t('Use a phone as the clicker'))}
      ${b('ask', I.ask, t('Questions and reactions from the class (Q)'), 'aria-pressed="false"')}
      ${b('exit', ICONS.close, t('Stop presenting'))}
    </div>`;
  document.body.append(ov);
  // Slides 21: high contrast, remembered on this device (on by itself when the computer asks for more contrast)
  const setContrast = on => { ov.classList.toggle('sl-hc', on); ov.querySelector('[data-a="contrast"]')?.setAttribute('aria-pressed', String(on)); try { localStorage.setItem('slides:hc', on ? '1' : '0'); } catch { /* */ } };
  ov.classList.toggle('sl-hc', hcOn());
  const stage = ov.querySelector('.sl-present-stage'), canvas = ov.querySelector('.sl-ink'), g = canvas.getContext('2d');
  const q = s => ov.querySelector(s);
  const chan = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null;
  let clicker = null, clickBox = null;

  let wrap = null, groups = [], stepN = 0, moving = null, advanceT = 0;   // the slide on show, its animation steps, what's moving now
  const state = () => ({ t: 'state', deck: deck.id, i, n: deck.slides.length, screen, step: stepN, steps: groups.length });
  const tell = () => {
    chan?.postMessage(state());
    aud?.slide({ i, n: deck.slides.length, title: slideTitle(deck.slides[i]) || '' });
    rehearseAt(i);
    const s = deck.slides[i], nx = deck.slides[i + 1];
    clicker?.state({ i, n: deck.slides.length, title: slideTitle(s), notes: s.notes || '', next: nx ? slideTitle(nx) || t('Slide {}', i + 2) : '' });
  };
  // Show slide j. dir 1: going forward (its transition plays). end: all its steps already done (coming back).
  const show = (j, { dir = 0, end = false } = {}) => {
    clearTimeout(advanceT);
    moving?.finish(); moving = null;
    const from = wrap, sl = deck.slides[j];
    i = j;
    wrap = document.createElement('div');
    wrap.className = 'sl-pwrap';
    const s = renderSlide(deck, sl);
    wrap.append(s);
    stage.insertBefore(wrap, canvas);
    fitText(s);
    fit();
    groups = M.plan(s, sl.anims);
    stepN = end ? groups.length : 0;
    M.reset(groups, stepN);
    q('.sl-present-count').textContent = t('{} of {}', i + 1, deck.slides.length);
    const nx = deck.slides[i + 1], peek = q('.sl-peek-pic');
    peek.innerHTML = '';
    if (nx) peek.append(thumb(deck, nx, 140)); else peek.textContent = t('The end');
    const m = musicFor(deck, i);
    playMusic(m?.id || '', { volume: m?.vol || 0.6 });
    const tr = dir > 0 ? sl.transition : null;
    const autoStep = () => { if (!end && groups[0]?.auto && stepN === 0) step(); else armAdvance(); };
    if (from && tr && tr.kind !== 'none') {
      if (tr.sound) playSound(tr.sound);
      const r = M.transition(stage, from, wrap, tr.kind, { speed: tr.speed, calm: calm(), k });
      moving = r;
      r.done.then(() => { from.remove(); if (moving === r) { moving = null; autoStep(); } });
    } else {
      from?.remove();
      autoStep();
    }
    tell();
  };
  // The next step of the slide's animations
  const step = () => {
    const g = groups[stepN];
    if (!g) return;
    stepN++;
    const r = M.play(g, { calm: calm(), sound: id => playSound(id) });
    moving = r;
    r.done.then(() => { if (moving === r) { moving = null; if (stepN < groups.length && groups[stepN].auto) step(); else armAdvance(); } });
    tell();
  };
  // Moving on by itself after a few seconds (Animate → Next slide), once nothing is left to play
  const armAdvance = () => {
    clearTimeout(advanceT);
    const sec = deck.slides[i]?.advance || opts.auto?.seconds;
    if (!sec) return;
    // playing by itself: the steps come one after another too
    if (stepN < groups.length) { if (opts.auto) advanceT = setTimeout(() => { if (!screen && !clickBox) next(); }, 1500); return; }
    if (i >= deck.slides.length - 1) { if (opts.auto?.loop) advanceT = setTimeout(() => { if (!screen && !clickBox) show(0, { dir: 1 }); }, sec * 1000); return; }
    advanceT = setTimeout(() => { if (!screen && !clickBox) next(); }, sec * 1000);
  };
  const fit = () => {
    const s = wrap?.firstChild;
    if (!s) return;
    const W = ov.clientWidth, H = ov.clientHeight;
    k = f.fixed ? Math.min(W / f.w, H / f.h) : Math.min(W / f.w, 1.6);
    stage.querySelectorAll('.sl-pwrap > .sl-slide').forEach(x => { x.style.transform = `scale(${k})`; });
    const h = (f.fixed ? f.h : s.offsetHeight);
    stage.style.width = f.w * k + 'px';
    stage.style.height = h * k + 'px';
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(f.w * k * dpr); canvas.height = Math.round(h * k * dpr);
    canvas.style.width = f.w * k + 'px'; canvas.style.height = h * k + 'px';
    paintInk();
    ov.scrollTop = 0;
  };
  // ── drawing on the slide ──
  const strokes = () => { const id = deck.slides[i].id; if (!ink.has(id)) ink.set(id, []); return ink.get(id); };
  function paintInk(live) {
    const dpr = canvas.width / (f.w * k || 1);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    for (const s of [...(ink.get(deck.slides[i]?.id) || []), ...(live ? [live] : [])]) {
      g.strokeStyle = s.c; g.lineWidth = s.w; g.lineCap = 'round'; g.lineJoin = 'round';
      g.stroke(new Path2D(strokePath(s.pts)));
    }
  }
  let cur = null, penSeen = false;
  const at = e => { const r = canvas.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / k), Math.round((e.clientY - r.top) / k), 50]; };
  canvas.addEventListener('pointerdown', e => {
    if (tool !== 'pen') return;
    if (e.pointerType === 'pen') penSeen = true; else if (e.pointerType === 'touch' && penSeen) return;
    e.preventDefault(); e.stopPropagation();
    canvas.setPointerCapture(e.pointerId);
    cur = { c: pen, w: Math.max(3, 6 / Math.max(0.5, k) * (e.pointerType === 'pen' ? 0.5 + (e.pressure || 0.5) : 1)), pts: at(e), id: e.pointerId };
  });
  canvas.addEventListener('pointermove', e => {
    if (!cur || e.pointerId !== cur.id) return;
    for (const x of e.getCoalescedEvents?.() || [e]) cur.pts.push(...at(x));
    paintInk(cur);
  });
  const endStroke = e => { if (!cur || e.pointerId !== cur.id) return; e.stopPropagation(); const { id, ...s } = cur; void id; strokes().push(s); cur = null; paintInk(); };
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  // ── tools ──
  const setTool = x => {
    tool = tool === x ? '' : x;
    ov.dataset.tool = tool;
    for (const a of ['laser', 'spot', 'pen', 'zoom']) q(`[data-a="${a}"]`).setAttribute('aria-pressed', String(tool === a));
    if (tool !== 'zoom') unzoom();
    q('.sl-pen-colors').hidden = tool !== 'pen';
    q('.sl-laser').hidden = tool !== 'laser';
    q('.sl-spot').hidden = tool !== 'spot';
  };
  const setScreen = x => {
    screen = screen === x ? '' : x;
    const bl = q('.sl-blank');
    bl.hidden = !screen;
    bl.className = 'sl-blank ' + screen;
    q('[data-a="black"]').setAttribute('aria-pressed', String(screen === 'black'));
    tell();
  };
  ov.addEventListener('pointermove', e => {
    if (tool === 'laser') { const l = q('.sl-laser'); l.style.left = e.clientX + 'px'; l.style.top = e.clientY + 'px'; }
    if (tool === 'spot') { const r = Math.round(Math.min(innerWidth, innerHeight) * 0.17); q('.sl-spot').style.background = `radial-gradient(circle at ${e.clientX}px ${e.clientY}px, transparent ${r}px, rgba(0,0,0,0.78) ${r + 3}px)`; }
  });

  // Forward: first a click finishes whatever is still moving; then the slide's next step; then the next slide
  const next = () => {
    if (screen) { setScreen(screen); return; }
    if (moving) { const m = moving; moving = null; m.finish(); return; }
    if (stepN < groups.length) { step(); return; }
    if (i + 1 < deck.slides.length) show(i + 1, { dir: 1 });
  };
  const prev = () => {
    if (screen) { setScreen(screen); return; }
    clearTimeout(advanceT);
    if (moving) { const m = moving; moving = null; m.finish(); }
    const floor = groups[0]?.auto ? 1 : 0;
    if (stepN > floor) { stepN--; M.reset(groups, stepN); tell(); return; }
    if (i > 0) show(i - 1, { end: true });
  };
  const go = d => (d > 0 ? next() : prev());
  const goTo = j => { if (j >= 0 && j < deck.slides.length) { if (screen) setScreen(screen); show(j); } };
  const command = (c, arg) => {
    if (c === 'next') go(1); else if (c === 'prev') go(-1);
    else if (c === 'first') goTo(0); else if (c === 'last') goTo(deck.slides.length - 1);
    else if (c === 'go') goTo(+arg);
    else if (c === 'black' || c === 'white') setScreen(c);
    else if (c === 'exit') exit();
  };
  let recCtl = null;
  const exit = () => {
    // still recording: stop first (the recording then ends the show)
    if (recCtl && recCtl.state !== 'inactive') { const c = recCtl; recCtl = null; c.stop(); return; }
    clearTimeout(advanceT);
    stopAllSounds();
    aud?.stop(); aud = null;
    if (opts.rehearse) { rehearseAt(-1); clearInterval(rhTick); setTimeout(() => opts.onRehearsed?.(rhTimes, rhTimes.reduce((a, x) => a + (x || 0), 0)), 0); }
    removeEventListener('keydown', key, true);
    removeEventListener('resize', fit);
    document.removeEventListener('fullscreenchange', onFs);
    chan?.postMessage({ t: 'state', deck: deck.id, ended: true });
    chan?.close();
    clicker?.stop();
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    ov.remove();
    onExit(i);
  };
  const key = e => {
    const k0 = e.key;
    if (e.target.closest?.('.sl-present-stage :is(input, textarea)')) return;
    // Space and Enter press a focused button, tab or toggle on the slide
    if ((k0 === ' ' || k0 === 'Enter') && e.target.closest?.('.sl-present-stage :is(button, summary, a, video), .sl-present-bar button, .sl-clicker-box button')) return;
    if (/^\d$/.test(k0)) { typed = (typed + k0).slice(-3); const gt = q('.sl-present-goto'); gt.hidden = false; gt.textContent = t('Go to slide {}', typed); clearTimeout(typedT); typedT = setTimeout(() => { typed = ''; gt.hidden = true; }, 2500); e.preventDefault(); }
    else if (k0 === 'Enter' && typed) { e.preventDefault(); goTo(+typed - 1); typed = ''; q('.sl-present-goto').hidden = true; }
    else if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter', 'n', 'N'].includes(k0)) { e.preventDefault(); go(1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p', 'P'].includes(k0)) { e.preventDefault(); go(-1); }
    else if (k0 === 'Home') { e.preventDefault(); goTo(0); }
    else if (k0 === 'End') { e.preventDefault(); goTo(deck.slides.length - 1); }
    else if (['b', 'B', '.'].includes(k0)) { e.preventDefault(); setScreen('black'); }
    else if (['w', 'W', ','].includes(k0)) { e.preventDefault(); setScreen('white'); }
    else if (k0 === 'l' || k0 === 'L') setTool('laser');
    else if (k0 === 's' || k0 === 'S') setTool('spot');
    else if (k0 === 'd' || k0 === 'D') setTool('pen');
    else if (k0 === 'z' || k0 === 'Z') setTool('zoom');
    else if (k0 === 'q' || k0 === 'Q') toggleAudience();
    else if (k0 === 'c' || k0 === 'C') setContrast(!ov.classList.contains('sl-hc'));
    else if (k0 === 'e' || k0 === 'E') { strokes().length = 0; paintInk(); }
    else if (k0 === 'F5') e.preventDefault();          // some clickers send F5: don't reload the page
    else if (k0 === 'f' || k0 === 'F') toggleFull();
    else if (k0 === 'Escape') { e.preventDefault(); if (!q('.sl-aud-shown').hidden) q('.sl-aud-shown').hidden = true; else if (audBox) toggleAudience(); else if (clickBox) closeClicker(); else if (tool) setTool(tool); else if (screen) setScreen(screen); else exit(); }
    e.stopPropagation();
  };
  // Leaving full screen with the browser's own Esc also ends presenting. But browsers also leave
  // full screen when a window opens (presenter view): that keeps presenting, and F goes back.
  let wasFs = false, popupAt = 0;
  const onFs = () => {
    if (document.fullscreenElement) { wasFs = true; return; }
    if (wasFs && Date.now() - popupAt > 2500) exit();
    wasFs = false;
  };
  const toggleFull = () => { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); else ov.requestFullscreen?.().catch(() => {}); };
  addEventListener('keydown', key, true);
  addEventListener('resize', fit);
  document.addEventListener('fullscreenchange', onFs);

  // ── presenter view and the phone clicker ──
  chan?.addEventListener('message', ev => {
    const m = ev.data;
    if (m?.deck !== deck.id) return;
    if (m.t === 'hello') tell();
    if (m.t === 'cmd') command(m.c, m.i);
  });
  const openPresenter = () => {
    popupAt = Date.now();
    const w = window.open(`/slides/#presenter=${encodeURIComponent(deck.id)}`, 'cm-presenter-' + deck.id, 'popup,width=1180,height=760');
    if (!w) { q('.sl-present-goto').hidden = false; q('.sl-present-goto').textContent = t('Allow pop-ups for this site to open presenter view.'); setTimeout(() => { q('.sl-present-goto').hidden = true; }, 4000); }
  };
  const closeClicker = () => { clickBox?.el.remove(); clickBox = null; ov.focus(); };
  const openClicker = () => {
    if (clickBox) { closeClicker(); return; }
    clicker ||= hostClicker({
      code: c => clickBox?.show(c), phone: (n, w) => clickBox?.phone(n, w), allowed: () => { clickBox?.allowed(); tell(); },
      left: () => clickBox?.left(), error: m => clickBox?.error(m), cmd: c => command(c),
    });
    clickBox = clickerDialog(clicker, closeClicker);
    ov.append(clickBox.el);
  };

  ov.querySelector('.sl-present-bar').addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.c) { pen = btn.dataset.c; ov.querySelectorAll('.sl-pen-c').forEach(x => x.setAttribute('aria-pressed', String(x === btn))); return; }
    const a = btn.dataset.a;
    if (a === 'prev') go(-1); if (a === 'next') go(1); if (a === 'exit') exit();
    if (a === 'laser' || a === 'spot' || a === 'pen' || a === 'zoom') setTool(a);
    if (a === 'ask') toggleAudience();
    if (a === 'wipe') { strokes().length = 0; paintInk(); }
    if (a === 'black') setScreen('black');
    if (a === 'contrast') setContrast(!ov.classList.contains('sl-hc'));
    if (a === 'presenter') openPresenter();
    if (a === 'phone') openClicker();
    if (a === 'full') toggleFull();
  });
  q('.sl-blank').addEventListener('click', () => setScreen(screen));
  // tap or click: left third back, the rest forward (links, buttons and drawing still work)
  let sx = 0, sy = 0, st = 0;
  ov.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; st = Date.now(); });
  ov.addEventListener('pointerup', e => {
    if (tool === 'zoom' && !e.target.closest('.sl-present-bar, .sl-aud, .sl-rehearse') && Math.hypot(e.clientX - sx, e.clientY - sy) < 10) { zoomAt(e.clientX, e.clientY); return; }
    if (tool === 'pen' || e.target.closest('.sl-aud, .sl-rehearse, .sl-aud-shown') || e.target.closest('.sl-present-bar, .sl-clicker-box, .sl-blank, a, button, summary, details, video, iframe, input, .sl-tabs, .sl-embed, .sl-table-wrap, .sl-classroom')) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { go(dx < 0 ? 1 : -1); return; }
    if (Date.now() - st < 500 && Math.hypot(dx, dy) < 10 && f.fixed) go(e.clientX < innerWidth / 3 ? -1 : 1);
  });
  // buttons and links to another slide in the deck; buttons that play a sound
  ov.addEventListener('click', e => {
    const snd = e.target.closest('.sl-present-stage [data-sound]');
    if (snd) { e.preventDefault(); playSound(snd.dataset.sound); return; }
    const a = e.target.closest('[data-goto]');
    if (!a) return;
    e.preventDefault();
    goTo(deck.slides.findIndex(s => s.id === a.dataset.goto));
  });
  // ── Slides 15: zoom in on a spot ──
  let zoomed = false;
  function zoomAt(x, y) {
    if (!wrap) return;
    if (zoomed) { unzoom(); return; }
    const r = stage.getBoundingClientRect();
    stage.style.transformOrigin = `${x - r.left}px ${y - r.top}px`;
    stage.style.transform = 'scale(2.2)';
    stage.classList.add('sl-zoomed');
    zoomed = true;
  }
  function unzoom() { if (!zoomed) return; stage.style.transform = ''; stage.classList.remove('sl-zoomed'); zoomed = false; }

  // ── Slides 15: questions and reactions from the class (audience.js) ──
  let aud = null, audBox = null;
  function toggleAudience() {
    if (audBox) { audBox.el.remove(); audBox = null; q('[data-a="ask"]').setAttribute('aria-pressed', 'false'); ov.focus(); return; }
    import('./audience.js').then(A => {
      if (!aud) {
        aud = A.hostAudience({
          code: c => audBox?.code(c), people: n => audBox?.people(n), questions: qs => { audBox?.questions(qs); q('[data-a="ask"]').dataset.n = qs.length ? String(qs.length) : ''; },
          react: e => flyReaction(e), error: m => { const gt = q('.sl-present-goto'); gt.hidden = false; gt.textContent = m; setTimeout(() => { gt.hidden = true; }, 4000); },
        });
        tell();
      }
      audBox = A.audiencePanel(aud, { onClose: () => toggleAudience(), onShow: qn => showQuestion(qn) });
      if (aud.code) audBox.code(aud.code);
      audBox.questions(aud.questions);
      ov.append(audBox.el);
      q('[data-a="ask"]').setAttribute('aria-pressed', 'true');
    });
  }
  function flyReaction(e) {
    const box = q('.sl-reacts');
    if (box.childElementCount > 30) return;
    const r = el('span', { class: 'sl-react-fly' });
    r.textContent = e;
    r.style.left = (70 + Math.random() * 24) + '%';
    r.style.setProperty('--drift', `${Math.round(Math.random() * 60 - 30)}px`);
    box.append(r);
    setTimeout(() => r.remove(), 3200);
  }
  function showQuestion(qn) {
    if (!qn) return;
    const box = q('.sl-aud-shown');
    box.innerHTML = `<p>${esc(qn.text)}</p><small>${esc(qn.name || t('Anonymous'))}</small><button type="button" aria-label="${esc(t('Close'))}">×</button>`;
    box.hidden = false;
    box.querySelector('button').addEventListener('click', ev => { ev.stopPropagation(); box.hidden = true; });
  }

  // ── Slides 15: rehearse timings ──
  const rhTimes = deck.slides.map(() => 0);
  let rhAt = -1, rhSince = 0, rhPaused = false, rhTick = 0;
  const mmss = ms => { const s2 = Math.round(ms / 1000); return `${Math.floor(s2 / 60)}:${String(s2 % 60).padStart(2, '0')}`; };
  function rehearseAt(j) {
    if (!opts.rehearse) return;
    const now = performance.now();
    if (rhAt >= 0 && !rhPaused) rhTimes[rhAt] += now - rhSince;
    rhAt = j; rhSince = now;
  }
  if (opts.rehearse) {
    rhTick = setInterval(() => {
      if (rhPaused || rhAt < 0) return;
      const live = performance.now() - rhSince;
      q('.rh-slide').textContent = mmss(rhTimes[rhAt] + live);
      q('.rh-total').textContent = mmss(rhTimes.reduce((a, x) => a + x, 0) + live);
    }, 250);
    q('.rh-pause').addEventListener('click', ev => {
      ev.stopPropagation();
      if (!rhPaused) { rehearseAt(rhAt); rhPaused = true; ev.currentTarget.textContent = t('Carry on'); }
      else { rhPaused = false; rhSince = performance.now(); ev.currentTarget.textContent = t('Pause'); }
    });
  }
  if (opts.auto) ov.classList.add('auto');

  show(i);
  ensureFonts(deck).then(() => { const s = wrap?.firstChild; if (s) { fitText(s); fit(); } });
  ov.focus();
  if (opts.record) {
    // ask for the tab first (it needs the click that started this), then full screen
    startRecording(ov, stage, { ...opts.record, onStop: r => { recCtl = null; exit(); recordingDone(r, deck.title); } })
      .then(c => { recCtl = c; ov.focus(); })
      .catch(() => { exit(); opts.onRecordFail?.(); });
  } else ov.requestFullscreen?.().catch(() => {});
  return { exit, get index() { return i; } };
}

// High contrast while presenting: what this device chose last time, or what the computer asks for
function hcOn() {
  try { const v = localStorage.getItem('slides:hc'); if (v === '1' || v === '0') return v === '1'; } catch { /* */ }
  return !!globalThis.matchMedia?.('(prefers-contrast: more)').matches;
}

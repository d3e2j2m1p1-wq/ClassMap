// ═══════════════════════════════════════════════
//  ClassMap Slides: animations and slide transitions.
//    slide.anims       [{ id, block, kind: 'in'|'em'|'out', fx, start: 'click'|'with'|'after',
//                         speed: 'fast'|'normal'|'slow', delay (ms), by: 'whole'|'para', sound }]
//                      played in this order; "click" starts a new step, "with" / "after" join it.
//    slide.transition  { kind, speed, sound }   how this slide comes in
//    slide.advance     seconds before moving on by itself (0 or missing: on a click)
//    slide.music       { id, vol, carry }       a loop while the slide shows (carry: on the next slides too)
//  motionRuntime() has no imports and no outside names, so the web page export can carry it
//  as text (webpage.js) and the slides there move the same way.
//  Animations change only translate / scale / rotate / opacity / filter / clip-path, so a
//  block's own rotation on a freeform slide stays as it is.
// ═══════════════════════════════════════════════
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 16);

export const SPEEDS = [['fast', 'Fast'], ['normal', 'Normal'], ['slow', 'Slow']];
export const STARTS = [['click', 'On click'], ['with', 'With the one before'], ['after', 'After the one before']];
export const ENTRANCES = [
  ['fade', 'Fade in'], ['rise', 'Rise'], ['drop', 'Drop in'], ['from-left', 'From the left'], ['from-right', 'From the right'],
  ['zoom', 'Zoom in'], ['settle', 'Settle'], ['pop', 'Pop'], ['bounce', 'Bounce in'], ['wipe-right', 'Wipe right'],
  ['wipe-left', 'Wipe left'], ['wipe-up', 'Wipe up'], ['wipe-down', 'Wipe down'], ['blur', 'Blur in'], ['spin', 'Spin in'], ['flip', 'Flip in'],
];
export const EXITS = [
  ['fade', 'Fade out'], ['sink', 'Sink'], ['lift', 'Float away'], ['to-left', 'To the left'], ['to-right', 'To the right'],
  ['shrink', 'Shrink'], ['zoom', 'Zoom out'], ['wipe', 'Wipe away'], ['blur', 'Blur out'], ['spin', 'Spin out'], ['flip', 'Flip out'],
];
export const EMPHASES = [
  ['pulse', 'Pulse'], ['bounce', 'Bounce'], ['shake', 'Shake'], ['wobble', 'Wobble'], ['swing', 'Swing'], ['tada', 'Ta-da'],
  ['flash', 'Flash'], ['glow', 'Glow'], ['grow', 'Grow and back'], ['jelly', 'Jelly'], ['spin', 'Spin'], ['heartbeat', 'Heartbeat'],
];
export const TRANSITIONS = [
  ['none', 'None'], ['fade', 'Fade'], ['black', 'Fade through black'], ['push-left', 'Push'], ['push-up', 'Push up'],
  ['cover-left', 'Cover'], ['cover-up', 'Cover up'], ['uncover', 'Uncover'], ['wipe-right', 'Wipe'], ['wipe-down', 'Wipe down'],
  ['split', 'Split'], ['circle', 'Circle'], ['zoom', 'Zoom in'], ['zoom-out', 'Zoom out'], ['flip', 'Flip'], ['cube', 'Cube'], ['morph', 'Magic Move'],
];
export const ADVANCE = [0, 3, 5, 10, 15, 20, 30, 60];
export const EFFECTS = { in: ENTRANCES, em: EMPHASES, out: EXITS };
const has = (list, v) => list.some(([k]) => k === v);

// ── Keeping the data tidy (fixDeck, copies, deleted blocks) ──
export function fixMotion(slide, raw) {
  const ids = new Set(slide.blocks.map(b => b.id));
  const str = (x, n) => String(x ?? '').slice(0, n);
  if (Array.isArray(raw.anims)) {
    const a = raw.anims.filter(x => x && ids.has(x.block) && EFFECTS[x.kind] && has(EFFECTS[x.kind], x.fx)).slice(0, 200).map(x => ({
      id: str(x.id || uid(), 40), block: x.block, kind: x.kind, fx: x.fx,
      start: has(STARTS, x.start) ? x.start : 'click', speed: has(SPEEDS, x.speed) ? x.speed : 'normal',
      ...(+x.delay > 0 ? { delay: Math.min(10000, Math.round(+x.delay)) } : {}),
      ...(x.by === 'para' && x.kind !== 'em' ? { by: 'para' } : {}),
      ...(x.sound ? { sound: str(x.sound, 60) } : {}),
    }));
    if (a.length) slide.anims = a;
  }
  const tr = raw.transition;
  if (tr && has(TRANSITIONS, tr.kind) && (tr.kind !== 'none' || tr.sound)) {
    slide.transition = { kind: tr.kind, speed: has(SPEEDS, tr.speed) ? tr.speed : 'normal', ...(tr.sound ? { sound: str(tr.sound, 60) } : {}) };
  }
  if (+raw.advance > 0) slide.advance = Math.min(600, Math.round(+raw.advance));
  if (raw.music && raw.music.id) slide.music = { id: str(raw.music.id, 60), vol: Math.max(0.05, Math.min(1, +raw.music.vol || 0.6)), ...(raw.music.carry ? { carry: true } : {}) };
  return slide;
}
// A copy of a slide: its animations point at the copy's blocks
export function remapAnims(slide, idMap) {
  if (!slide.anims) return;
  slide.anims = slide.anims.filter(a => idMap.has(a.block)).map(a => ({ ...a, id: uid(), block: idMap.get(a.block) }));
  if (!slide.anims.length) delete slide.anims;
}
export const hasMotion = s => !!(s.anims?.length || (s.transition && s.transition.kind !== 'none') || s.music || s.advance);

// ═══════════════════════════════════════════════
//  The part that moves things. Self-contained on purpose (see the top).
// ═══════════════════════════════════════════════
export function motionRuntime() {
  const DUR = { fast: 350, normal: 600, slow: 1000 };
  const EASE = 'cubic-bezier(.22,.8,.3,1)';
  const T0 = { translate: '0 0', scale: '1', rotate: '0deg', opacity: 1, filter: 'none', clipPath: 'inset(0 0 0 0)' };
  const from = (a, b) => [a, b];
  const IN = {
    fade: from({ opacity: 0 }, { opacity: 1 }),
    rise: from({ opacity: 0, translate: '0 70px' }, { opacity: 1, translate: '0 0' }),
    drop: from({ opacity: 0, translate: '0 -70px' }, { opacity: 1, translate: '0 0' }),
    'from-left': from({ opacity: 0, translate: '-220px 0' }, { opacity: 1, translate: '0 0' }),
    'from-right': from({ opacity: 0, translate: '220px 0' }, { opacity: 1, translate: '0 0' }),
    zoom: from({ opacity: 0, scale: '0.55' }, { opacity: 1, scale: '1' }),
    settle: from({ opacity: 0, scale: '1.35' }, { opacity: 1, scale: '1' }),
    pop: [{ opacity: 0, scale: '0.3' }, { opacity: 1, scale: '1.12', offset: 0.6 }, { scale: '0.96', offset: 0.82 }, { opacity: 1, scale: '1' }],
    bounce: [{ opacity: 0, translate: '0 -140px' }, { opacity: 1, translate: '0 0', offset: 0.5 }, { translate: '0 -28px', offset: 0.68 }, { translate: '0 0', offset: 0.84 }, { translate: '0 -8px', offset: 0.93 }, { opacity: 1, translate: '0 0' }],
    'wipe-right': from({ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }),
    'wipe-left': from({ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0)' }),
    'wipe-up': from({ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }),
    'wipe-down': from({ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }),
    blur: from({ opacity: 0, filter: 'blur(18px)' }, { opacity: 1, filter: 'blur(0px)' }),
    spin: from({ opacity: 0, rotate: '-200deg', scale: '0.4' }, { opacity: 1, rotate: '0deg', scale: '1' }),
    flip: from({ opacity: 0, rotate: 'y 90deg' }, { opacity: 1, rotate: 'y 0deg' }),
  };
  const OUT = {
    fade: from({ opacity: 1 }, { opacity: 0 }),
    sink: from({ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 70px' }),
    lift: from({ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 -70px' }),
    'to-left': from({ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '-220px 0' }),
    'to-right': from({ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '220px 0' }),
    shrink: from({ opacity: 1, scale: '1' }, { opacity: 0, scale: '0.55' }),
    zoom: from({ opacity: 1, scale: '1' }, { opacity: 0, scale: '1.4' }),
    wipe: from({ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 100%)' }),
    blur: from({ opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(18px)' }),
    spin: from({ opacity: 1, rotate: '0deg', scale: '1' }, { opacity: 0, rotate: '200deg', scale: '0.4' }),
    flip: from({ opacity: 1, rotate: 'y 0deg' }, { opacity: 0, rotate: 'y 90deg' }),
  };
  const steps = (prop, vals, extra = {}) => vals.map((v, i) => ({ [prop]: v, offset: i / (vals.length - 1), ...extra }));
  const EM = {
    pulse: steps('scale', ['1', '1.08', '1', '1.08', '1']),
    bounce: steps('translate', ['0 0', '0 -34px', '0 0', '0 -14px', '0 0']),
    shake: steps('translate', ['0 0', '-16px 0', '16px 0', '-12px 0', '12px 0', '-6px 0', '0 0']),
    wobble: steps('rotate', ['0deg', '-7deg', '6deg', '-4deg', '2deg', '0deg']),
    swing: steps('rotate', ['0deg', '14deg', '-10deg', '5deg', '-3deg', '0deg'], { transformOrigin: '50% 0' }),
    tada: [{ scale: '1', rotate: '0deg' }, { scale: '0.92', rotate: '-4deg', offset: 0.15 }, { scale: '1.12', rotate: '4deg', offset: 0.35 }, { scale: '1.12', rotate: '-4deg', offset: 0.5 }, { scale: '1.12', rotate: '4deg', offset: 0.65 }, { scale: '1.12', rotate: '-2deg', offset: 0.8 }, { scale: '1', rotate: '0deg' }],
    flash: steps('opacity', [1, 0.15, 1, 0.15, 1]),
    glow: steps('filter', ['drop-shadow(0 0 0 rgb(255 205 60 / 0))', 'drop-shadow(0 0 22px rgb(255 205 60 / 0.95))', 'drop-shadow(0 0 0 rgb(255 205 60 / 0))']),
    grow: [{ scale: '1' }, { scale: '1.25', offset: 0.3 }, { scale: '1.25', offset: 0.7 }, { scale: '1' }],
    jelly: steps('scale', ['1 1', '1.22 0.8', '0.86 1.14', '1.06 0.95', '0.98 1.02', '1 1']),
    spin: steps('rotate', ['0deg', '360deg']),
    heartbeat: steps('scale', ['1', '1.16', '1', '1.16', '1', '1']),
  };
  const FRAMES = { in: IN, out: OUT, em: EM };

  // A text block "one paragraph at a time": its paragraphs, and each item of its lists.
  // Headings at the top stay put (the title shows; the points come one by one).
  const paras = el => {
    const all = [...(el.matches('.sl-text') ? el.children : el.querySelector('.sl-text')?.children || [])]
      .flatMap(k => (k.matches('ul, ol') ? [...k.children] : [k]));
    const kids = all.slice();
    while (kids.length > 1 && kids[0].matches('h1, h2, h3, h4, h5, h6')) kids.shift();
    return all.length > 1 ? kids : [el];
  };
  // The animations of a slide, cut into steps: each "on click" starts one. A first step that
  // starts "with" or "after" plays by itself when the slide comes in (auto).
  function plan(shell, anims) {
    const groups = [];
    let g = null;
    for (const a of anims || []) {
      const el = shell.querySelector('[data-id="' + String(a.block).replace(/["\\]/g, '') + '"]');
      if (!el) continue;
      const parts = a.by === 'para' && a.kind !== 'em' ? paras(el) : [el];
      parts.forEach((p, j) => {
        const start = j === 0 ? a.start || 'click' : 'click';
        if (!g || start === 'click') { g = { items: [], auto: start !== 'click' && !groups.length }; groups.push(g); }
        g.items.push({ el: p, kind: a.kind, fx: a.fx, dur: DUR[a.speed] || DUR.normal, delay: j === 0 ? +a.delay || 0 : 0, sound: j === 0 ? a.sound || '' : '', start });
      });
    }
    return groups;
  }
  // Show the slide as it is after `n` steps, at once (going back, jumping, starting)
  function reset(groups, n) {
    const all = groups.flatMap(g => g.items), vis = new Map();
    all.forEach(it => { (it.el.getAnimations ? it.el.getAnimations() : []).forEach(a => a.cancel()); if (!vis.has(it.el)) vis.set(it.el, it.kind !== 'in'); });
    groups.slice(0, n).forEach(g => g.items.forEach(it => { if (it.kind === 'in') vis.set(it.el, true); if (it.kind === 'out') vis.set(it.el, false); }));
    vis.forEach((v, el) => { el.style.visibility = v ? '' : 'hidden'; });
  }
  const run = anims => ({
    done: Promise.all(anims.map(a => a.finished.catch(() => {}))),
    finish() { anims.forEach(a => { try { a.finish(); } catch { /* gone */ } }); },
  });
  // One step. calm: a quick fade instead of movement (reduced motion, or "Calm" on the website)
  function play(g, { calm = false, sound = null } = {}) {
    const anims = [], timers = [];
    let prevStart = 0, prevEnd = 0;
    g.items.forEach((it, i) => {
      const dur = calm ? 180 : it.kind === 'em' && it.dur === DUR.normal ? 800 : it.dur;
      const at = (i === 0 ? 0 : it.start === 'after' ? prevEnd : prevStart) + it.delay;
      prevStart = at; prevEnd = at + dur;
      if (it.sound && sound) timers.push(setTimeout(() => sound(it.sound), at));
      if (calm && it.kind === 'em') return;
      const frames = calm ? (it.kind === 'in' ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }]) : (FRAMES[it.kind] || {})[it.fx];
      if (!frames || !it.el.animate) { it.el.style.visibility = it.kind === 'out' ? 'hidden' : ''; return; }
      if (it.kind === 'in') it.el.style.visibility = '';
      const a = it.el.animate(frames, { duration: dur, delay: at, easing: it.kind === 'em' ? 'ease-in-out' : EASE, fill: it.kind === 'in' ? 'backwards' : it.kind === 'out' ? 'forwards' : 'none' });
      if (it.kind === 'out') a.finished.then(() => { it.el.style.visibility = 'hidden'; a.cancel(); }, () => {});
      anims.push(a);
    });
    const r = run(anims);
    const finish = r.finish;
    r.finish = () => { timers.forEach(clearTimeout); finish(); };
    return r;
  }

  // ── Slide transitions: `from` and `to` are wrappers the size of the stage (to is on top) ──
  const key = el => el.dataset.mm || '';
  const look = el => { const i = el.querySelector('img'); return (i && (i.dataset.asset || i.getAttribute('src'))) || (el.textContent || '').trim().slice(0, 80); };
  function morph(from, to, dur, k) {
    const anims = [];
    const old = [...from.querySelectorAll('[data-id]')].filter(e => !e.parentElement.closest('[data-id]'));
    const nw = [...to.querySelectorAll('[data-id]')].filter(e => !e.parentElement.closest('[data-id]'));
    const used = new Set(), pairs = [];
    for (const pass of [key, look]) {
      for (const e of nw) {
        if (pairs.some(p => p[1] === e)) continue;
        const kk = pass(e);
        if (!kk) continue;
        const o = old.find(x => !used.has(x) && pass(x) === kk);
        if (o) { used.add(o); pairs.push([o, e]); }
      }
    }
    for (const [o, e] of pairs) {
      const a = o.getBoundingClientRect(), b = e.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      const dx = (a.left + a.width / 2 - (b.left + b.width / 2)) / k, dy = (a.top + a.height / 2 - (b.top + b.height / 2)) / k;
      o.style.visibility = 'hidden';
      anims.push(e.animate([{ translate: `${dx}px ${dy}px`, scale: `${a.width / b.width} ${a.height / b.height}` }, { translate: '0 0', scale: '1 1' }], { duration: dur, easing: 'cubic-bezier(.45,0,.2,1)' }));
    }
    for (const e of nw) if (!pairs.some(p => p[1] === e)) anims.push(e.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: dur, easing: 'ease' }));
    // the new slide's background fades in under the moving pieces; what was left of the old one fades out
    anims.push(from.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur * 0.6, fill: 'forwards' }));
    anims.push(to.animate([{ opacity: 0.001 }, { opacity: 1 }], { duration: Math.min(260, dur * 0.4), easing: 'ease' }));
    return anims;
  }
  function transition(stage, from, to, kind, { speed = 'normal', calm = false, k = 1 } = {}) {
    const dur = calm ? 200 : { fast: 450, normal: 800, slow: 1300 }[speed] || 800;
    const W = stage.clientWidth, H = stage.clientHeight;
    const A = [], f = (el, frames, o = {}) => A.push(el.animate(frames, { duration: dur, easing: EASE, ...o }));
    if (!from || kind === 'none' || !to.animate) return run([]);
    if (calm && kind !== 'none') kind = 'fade';
    switch (kind) {
      case 'fade': f(to, [{ opacity: 0 }, { opacity: 1 }], { easing: 'ease' }); break;
      case 'black':
        f(from, [{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { fill: 'forwards', easing: 'ease' });
        f(to, [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], { easing: 'ease' }); break;
      case 'push-left': f(from, [{ translate: '0 0' }, { translate: `${-W}px 0` }], { fill: 'forwards' }); f(to, [{ translate: `${W}px 0` }, { translate: '0 0' }]); break;
      case 'push-up': f(from, [{ translate: '0 0' }, { translate: `0 ${-H}px` }], { fill: 'forwards' }); f(to, [{ translate: `0 ${H}px` }, { translate: '0 0' }]); break;
      case 'cover-left': f(to, [{ translate: `${W}px 0` }, { translate: '0 0' }]); break;
      case 'cover-up': f(to, [{ translate: `0 ${H}px` }, { translate: '0 0' }]); break;
      case 'uncover': from.style.zIndex = '2'; f(from, [{ translate: '0 0' }, { translate: `${-W}px 0` }], { fill: 'forwards' }); break;
      case 'wipe-right': f(to, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { easing: 'ease-in-out' }); break;
      case 'wipe-down': f(to, [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { easing: 'ease-in-out' }); break;
      case 'split': f(to, [{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0% 0 0%)' }], { easing: 'ease-in-out' }); break;
      case 'circle': f(to, [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }], { easing: 'ease-in' }); break;
      case 'zoom': f(from, [{ scale: '1', opacity: 1 }, { scale: '1.15', opacity: 0 }], { fill: 'forwards' }); f(to, [{ scale: '0.75', opacity: 0 }, { scale: '1', opacity: 1 }]); break;
      case 'zoom-out': f(from, [{ scale: '1', opacity: 1 }, { scale: '0.6', opacity: 0 }], { fill: 'forwards' }); f(to, [{ scale: '1.3', opacity: 0 }, { scale: '1', opacity: 1 }]); break;
      case 'flip':
        stage.style.perspective = '1800px';
        f(from, [{ rotate: 'y 0deg', opacity: 1 }, { rotate: 'y -90deg', opacity: 1, offset: 0.5 }, { rotate: 'y -90deg', opacity: 0 }], { fill: 'forwards', easing: 'ease-in-out' });
        f(to, [{ rotate: 'y 90deg', opacity: 0 }, { rotate: 'y 90deg', opacity: 0, offset: 0.5 }, { rotate: 'y 0deg', opacity: 1 }], { easing: 'ease-in-out' }); break;
      case 'cube':
        stage.style.perspective = '1800px';
        f(from, [{ transformOrigin: '100% 50%', rotate: 'y 0deg', translate: '0 0' }, { transformOrigin: '100% 50%', rotate: 'y -90deg', translate: `${-W}px 0` }], { fill: 'forwards', easing: 'ease-in-out' });
        f(to, [{ transformOrigin: '0% 50%', rotate: 'y 90deg', translate: `${W}px 0` }, { transformOrigin: '0% 50%', rotate: 'y 0deg', translate: '0 0' }], { easing: 'ease-in-out' }); break;
      case 'morph': A.push(...morph(from, to, dur, k)); break;
      default: f(to, [{ opacity: 0 }, { opacity: 1 }]);
    }
    const r = run(A);
    r.done.then(() => { stage.style.perspective = ''; });
    return r;
  }
  return { plan, reset, play, transition, DUR, T0 };
}

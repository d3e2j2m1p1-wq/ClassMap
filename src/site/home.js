// ═══════════════════════════════════════════════
//  ClassMap home page
//  · hero: the things around the teacher sit at three depths; they lean toward the mouse and
//    drift apart as you scroll, and the glass box tilts a little
//  · "What's inside": each panel's picture (a frozen copy of the app's demo) drifts inside its
//    panel, decorations float in the margins at three depths, a paper plane flies down its trail
//  Only transforms change while you scroll, and sizes are measured once (again on resize),
//  so the page never has to be laid out again mid-scroll. Calm motion turns all of it off.
//  Everything here runs in the browser; nothing is sent anywhere.
// ═══════════════════════════════════════════════
import { startShell, onFrame, kick, calm, t } from './shell.js';
import { mountSeating } from './demos/seating.js';
import { mountNotes } from './demos/notes.js';
import { mountSlides } from './demos/slides.js';
import { mountLibrary } from './demos/library.js';
import { mountPixel } from './demos/pixel.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

startShell();

// ── the pictures in the panels: the real demos, frozen (inert, no clicks) ──
const MOUNT = { seating: mountSeating, notes: mountNotes, slides: mountSlides, library: mountLibrary, pixel: mountPixel };
for (const host of $$('.shot-host')) MOUNT[host.dataset.demo]?.(host);

// ── the season's snow (December): soft flakes, made here so the page itself stays small ──
const snow = $('.hero .snow');
if (snow && document.documentElement.dataset.season === 'december') {
  const r = n => Math.random() * n;
  snow.innerHTML = Array.from({ length: 34 }, () => {
    const s = 4 + r(9), far = s < 7;
    return `<i style="left:${r(100).toFixed(1)}%;--s:${s.toFixed(1)}px;--o:${(far ? 0.5 : 0.85).toFixed(2)};--b:${far ? 1 : 0}px;--t:${(9 + r(9)).toFixed(1)}s;--w:-${r(18).toFixed(1)}s;--x:${(r(60) - 30).toFixed(0)}px"></i>`;
  }).join('');
}

// ── hero ──
const hero = $('.hero'), glass = $('.glass');
const pieces = $$('.hero .hl').map(el => ({ el, d: parseFloat(el.dataset.d) || 0, side: parseFloat(el.dataset.side) || 0 }));
const aim = { mx: 0, my: 0 }, cur = { mx: 0, my: 0 };
let heroH = 0;
if (hero && matchMedia('(pointer: fine)').matches) {
  hero.addEventListener('pointermove', e => {
    const b = hero.getBoundingClientRect();
    aim.mx = ((e.clientX - b.left) / b.width) * 2 - 1;
    aim.my = ((e.clientY - b.top) / b.height) * 2 - 1;
    kick();
  });
  hero.addEventListener('pointerleave', () => { aim.mx = 0; aim.my = 0; kick(); });
}
function drawHero(y, still) {
  if (!hero) return false;
  if (!heroH) heroH = hero.offsetHeight;
  let moving = false;
  for (const k of ['mx', 'my']) {
    const goal = still ? 0 : aim[k];
    cur[k] += (goal - cur[k]) * 0.12;
    if (Math.abs(goal - cur[k]) > 0.002) moving = true; else cur[k] = goal;
  }
  if (y > heroH + 80 && !moving) return false;
  const { mx, my } = cur, sy = still ? 0 : Math.min(y, heroH);
  for (const p of pieces) {
    const x = mx * 24 * p.d + p.side * sy * 0.16 * p.d;
    const yy = my * 18 * p.d - sy * 0.34 * p.d;
    const r = mx * 3 * p.d + p.side * sy * 0.035 * p.d;
    p.el.style.transform = `translate3d(${x.toFixed(1)}px,${yy.toFixed(1)}px,0) rotate(${r.toFixed(2)}deg)`;
  }
  if (glass) glass.style.transform = still ? '' : `perspective(1200px) rotateX(${(my * -2.5).toFixed(2)}deg) rotateY(${(mx * 3.5).toFixed(2)}deg) translateY(${(-sy * 0.1).toFixed(1)}px)`;
  return moving;
}

// ── what's inside: measured once, then only transforms ──
const inside = $('.inside');
let shots = null, floats = null, trail = null;
function measure() {
  const y = scrollY;
  // on a narrow screen each picture is the desktop-size demo, scaled down to fit (like a screenshot)
  for (const host of $$('.shot-host')) {
    const box = host.parentElement, W = box.clientWidth, H = box.clientHeight, base = host.dataset.demo === 'seating' ? 720 : 620;
    if (W && W < base) { const k = W / base; Object.assign(host.style, { inset: 'auto', left: '0', top: '0', width: base + 'px', height: (H / k) + 'px', transform: `scale(${k})` }); }
    else Object.assign(host.style, { inset: '', left: '', top: '', width: '', height: '', transform: '' });
  }
  shots = $$('.pn-shot').map(el => { const r = el.closest('.pn').getBoundingClientRect(); return { el, top: r.top + y, h: r.height, rot: parseFloat(el.dataset.rot) || 0, k: '' }; });
  floats = $$('.fl').map(el => { const r = el.getBoundingClientRect(); return { img: el.firstElementChild, top: r.top + y, h: r.height, f: parseFloat(el.dataset.f) || 0, rot: parseFloat(el.firstElementChild.style.rotate) || 0, k: '' }; });
  const r = inside?.getBoundingClientRect();
  trail = r ? { top: r.top + y, h: r.height, w: r.width, path: $('.trail-path'), mask: $('.trail-mask'), plane: $('.plane') } : null;
  if (trail?.path?.getTotalLength) trail.len = trail.path.getTotalLength();
  heroH = 0;
}
if (inside) new ResizeObserver(() => { shots = null; kick(); }).observe(inside);
addEventListener('resize', () => { shots = null; heroH = 0; kick(); });

function drawInside(y, still) {
  if (!shots) measure();
  const vh = innerHeight, amp = innerWidth < 820 ? 0.5 : 1;
  for (const s of shots) {
    const vy = s.top - y + s.h / 2; if (vy < -vh || vy > vh * 2) continue;
    const c = clamp((vy - vh / 2) / (vh / 2 + s.h / 2), -1, 1);
    const shift = still ? 0 : c * 26 * amp, rot = still ? 0 : s.rot * Math.min(1, Math.abs(c) * 1.8);
    const k = shift.toFixed(1) + '|' + rot.toFixed(2);
    if (s.k !== k) { s.k = k; s.el.style.translate = `0 ${shift.toFixed(1)}px`; s.el.style.rotate = rot.toFixed(2) + 'deg'; }
  }
  for (const o of floats) {
    const vy = o.top - y + o.h / 2; if (vy < -vh || vy > vh * 2 || !o.img) continue;
    const d = vy - vh / 2, off = still ? 0 : d * o.f * amp, r = o.rot + (still ? 0 : (d / vh) * 12 * (o.f >= 0 ? 1 : -1));
    const k = off.toFixed(1) + '|' + r.toFixed(1);
    if (o.k !== k) { o.k = k; o.img.style.transform = `translate3d(0,${off.toFixed(1)}px,0)`; o.img.style.rotate = r.toFixed(1) + 'deg'; }
  }
  // the paper plane follows its dotted trail, which draws itself as you go
  if (trail?.len && trail.plane) {
    const top = trail.top - y;
    if (top < vh + 200 && top + trail.h > -200) {
      const p = still ? 1 : clamp((vh * 0.55 - top) / trail.h);
      trail.mask?.setAttribute('stroke-dashoffset', (1 - p).toFixed(4));
      const a = trail.path.getPointAtLength(trail.len * p), b = trail.path.getPointAtLength(Math.min(trail.len, trail.len * p + 4));
      const ang = Math.atan2((b.y - a.y) * trail.h / 1000, (b.x - a.x) * trail.w / 1000) * 180 / Math.PI;
      const pl = trail.plane.style;
      pl.left = (a.x / 10) + '%'; pl.top = (a.y / 10) + '%';
      pl.transform = `translate(-50%,-50%) rotate(${(p >= 1 ? 0 : ang).toFixed(1)}deg)`;
      pl.opacity = p <= 0 ? '0' : '1';
    }
  }
  return false;
}

// ── phones: the app cards are one row you swipe; the dots under it show which card is in view and
//    take you to a card (home.css). On a computer the row and the dots aren't there.
const row = $('.pn-apps');
if (row) {
  const cards = [...row.querySelectorAll(':scope > .pn')];
  const dots = document.createElement('div');
  dots.className = 'pn-dots';
  const name = c => c.querySelector('.pn-tag span[data-t]')?.textContent.trim() || c.id;
  dots.innerHTML = cards.map((c, i) => `<button type="button" data-i="${i}" aria-label="${t('showApp').replace('{}', name(c))}"></button>`).join('');
  row.after(dots);
  const pos = c => c.offsetLeft - cards[0].offsetLeft;      // where a card starts in the row
  const at = () => {
    if (row.scrollLeft >= row.scrollWidth - row.clientWidth - 2) return cards.length - 1;   // all the way along: the last card
    const x = row.scrollLeft + row.clientWidth * 0.3;
    let i = 0; cards.forEach((c, k) => { if (pos(c) <= x) i = k; });
    return i;
  };
  const paintDots = () => { const i = at(); dots.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-current', String(k === i))); };
  row.addEventListener('scroll', paintDots, { passive: true });
  dots.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const c = cards[+b.dataset.i];
    row.scrollTo({ left: pos(c), behavior: calm() ? 'auto' : 'smooth' });
  });
  paintDots();
}

onFrame((y, still) => {
  const a = drawHero(y, still);
  const b = drawInside(y, still);
  return a || b;
});
kick();

// ═══════════════════════════════════════════════
//  The Apps page: every app as a small working copy you can try right here.
//  Seating charts is always awake. The other windows wake up when you rest the mouse on them
//  (a quarter of a second, so passing over does nothing) or tap them, with a ripple from where
//  you touched. One woken by hovering goes back to sleep a moment after the mouse leaves; one woken
//  with a click or tap stays awake until another one wakes (or Esc). One awake at a time.
//  Nothing you do here is saved or sent anywhere.
// ═══════════════════════════════════════════════
import { startShell, calm } from './shell.js';
import { mountSeating } from './demos/seating.js';
import { mountNotes } from './demos/notes.js';
import { mountSlides } from './demos/slides.js';
import { mountLibrary } from './demos/library.js';
import { mountPixel } from './demos/pixel.js';

startShell();

const MOUNT = { seating: h => mountSeating(h, { tutorial: true }), notes: mountNotes, slides: mountSlides, library: mountLibrary, pixel: mountPixel };
for (const host of document.querySelectorAll('.demo-host')) MOUNT[host.dataset.demo]?.(host);

const cards = [...document.querySelectorAll('.ac')];
let live = null, byTap = false, enterT = 0, leaveT = 0;

function wake(card, focus = false, tap = false) {
  if (card === live) { byTap = byTap || tap; return; }
  if (live) sleep(live, false);
  live = card; byTap = tap;
  card.classList.add('live');
  const host = card.querySelector('.demo-host');
  host.inert = false;
  if (focus) host.querySelector('button, input')?.focus({ preventScroll: true });
}
function sleep(card, wobble = true) {
  card.classList.remove('live');
  if (!card.classList.contains('ac-seating')) card.querySelector('.demo-host').inert = true;
  card.style.setProperty('--tx', '0'); card.style.setProperty('--ty', '0');
  if (wobble && !calm() && card.animate) card.animate([{ scale: '1' }, { scale: '0.975 1.025' }, { scale: '1.015 0.985' }, { scale: '1' }], { duration: 520, easing: 'ease-out' });
  if (live === card) live = null;
}
function aimAt(card, e) {
  const r = card.getBoundingClientRect();
  card.style.setProperty('--px', (e.clientX - r.left) + 'px');
  card.style.setProperty('--py', (e.clientY - r.top) + 'px');
  if (!calm()) {
    card.style.setProperty('--tx', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
    card.style.setProperty('--ty', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
  }
  const w = card.querySelector('.ac-win').getBoundingClientRect();
  card.style.setProperty('--vx', (e.clientX - w.left) + 'px');
  card.style.setProperty('--vy', (e.clientY - w.top) + 'px');
}

for (const card of cards) {
  const seat = card.classList.contains('ac-seating');
  card.addEventListener('pointermove', e => aimAt(card, e));
  card.addEventListener('pointerdown', e => aimAt(card, e));
  card.addEventListener('pointerleave', e => {
    card.style.setProperty('--tx', '0'); card.style.setProperty('--ty', '0');
    if (seat || e.pointerType !== 'mouse') return;
    // a drag or a pen stroke can report a "leave" while the mouse is still over the card
    const r = card.getBoundingClientRect();
    if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) return;
    clearTimeout(enterT);
    if (live !== card || byTap) return;          // opened with a click or tap: stays open until another one wakes
    leaveT = setTimeout(() => { if (live === card) sleep(card); }, 450);
  });
  if (seat) continue;
  card.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(leaveT);
    if (live === card) return;
    clearTimeout(enterT);
    enterT = setTimeout(() => wake(card), 250);
  });
  // a tap (or Enter on the "Try it" button) wakes it straight away
  card.querySelector('.ac-wake').addEventListener('click', e => { clearTimeout(enterT); clearTimeout(leaveT); wake(card, e.detail === 0, true); });
  card.addEventListener('keydown', e => { if (e.key === 'Escape' && live === card) { sleep(card); card.querySelector('.ac-wake').focus(); } });
}

// cards wobble in the first time the grid is on screen
const grid = document.querySelector('.apps-grid');
if (grid && 'IntersectionObserver' in window && !calm()) {
  grid.classList.add('wait');
  const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); grid.classList.remove('wait'); grid.classList.add('in'); } }, { threshold: 0.05 });
  io.observe(grid);
}

// apps/#notes (from "Try it" on the home page) opens with that window awake
const fromHash = () => { const c = cards.find(x => '#' + x.id === location.hash); if (c && !c.classList.contains('ac-seating')) wake(c, false, true); };
addEventListener('hashchange', fromHash);
fromHash();

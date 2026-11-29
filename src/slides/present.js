// ═══════════════════════════════════════════════
//  ClassMap Slides: present mode. Full screen, one slide at a time, scaled to fit.
//  Next: → ↓ Space Page Down, a click or tap on the right, a swipe left.
//  Back: ← ↑ Page Up, a click or tap on the left, a swipe right.   Home / End. Esc leaves.
//  Clickers send Page Up/Page Down, so they work too.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { esc, ICONS } from './ui.js';
import { FORMATS } from './model.js';
import { renderSlide, fitText, ensureFonts } from './render.js';

export function present(deck, start = 0, onExit = () => {}) {
  const f = FORMATS[deck.format];
  let i = Math.max(0, Math.min(start, deck.slides.length - 1));
  const ov = document.createElement('div');
  ov.className = 'sl-present' + (f.fixed ? '' : ' fluid');
  ov.setAttribute('role', 'dialog');
  ov.setAttribute('aria-modal', 'true');
  ov.setAttribute('aria-label', t('Presenting “{}”', deck.title || t('Untitled deck')));
  ov.tabIndex = -1;
  ov.innerHTML = `<div class="sl-present-stage"></div>
    <div class="sl-present-bar">
      <button type="button" class="sl-present-btn" data-a="prev" aria-label="${esc(t('Previous slide'))}">${ICONS.prev}</button>
      <span class="sl-present-count" aria-live="polite"></span>
      <button type="button" class="sl-present-btn" data-a="next" aria-label="${esc(t('Next slide'))}">${ICONS.next}</button>
      <button type="button" class="sl-present-btn" data-a="exit" aria-label="${esc(t('Stop presenting'))}">${ICONS.close}</button>
    </div>`;
  document.body.append(ov);
  const stage = ov.querySelector('.sl-present-stage');

  const draw = () => {
    stage.innerHTML = '';
    const s = renderSlide(deck, deck.slides[i]);
    stage.append(s);
    fitText(s);
    fit();
    ov.querySelector('.sl-present-count').textContent = t('{} of {}', i + 1, deck.slides.length);
    // the next slide's pictures, so moving on is instant
    const n = deck.slides[i + 1];
    if (n) renderSlide(deck, n);
  };
  const fit = () => {
    const s = stage.firstChild;
    if (!s) return;
    const W = ov.clientWidth, H = ov.clientHeight;
    const k = f.fixed ? Math.min(W / f.w, H / f.h) : Math.min(W / f.w, 1.6);
    s.style.transform = `scale(${k})`;
    stage.style.width = f.w * k + 'px';
    stage.style.height = (f.fixed ? f.h : s.offsetHeight) * k + 'px';
    ov.scrollTop = 0;
  };
  const go = d => { const j = i + d; if (j < 0 || j >= deck.slides.length) return; i = j; draw(); };
  const exit = () => {
    removeEventListener('keydown', key, true);
    removeEventListener('resize', fit);
    document.removeEventListener('fullscreenchange', onFs);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    ov.remove();
    onExit(i);
  };
  const key = e => {
    const k = e.key;
    // Space and Enter press a focused button, tab or toggle on the slide
    if ((k === ' ' || k === 'Enter') && e.target.closest?.('.sl-present-stage :is(button, summary, a, video)')) return;
    if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter', 'n'].includes(k)) { e.preventDefault(); go(1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p'].includes(k)) { e.preventDefault(); go(-1); }
    else if (k === 'Home') { e.preventDefault(); i = 0; draw(); }
    else if (k === 'End') { e.preventDefault(); i = deck.slides.length - 1; draw(); }
    else if (k === 'Escape') { e.preventDefault(); exit(); }
    e.stopPropagation();
  };
  // leaving full screen with the browser's own Esc also ends presenting
  let wasFs = false;
  const onFs = () => { if (document.fullscreenElement) wasFs = true; else if (wasFs) exit(); };
  addEventListener('keydown', key, true);
  addEventListener('resize', fit);
  document.addEventListener('fullscreenchange', onFs);

  ov.querySelector('.sl-present-bar').addEventListener('click', e => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'prev') go(-1); if (a === 'next') go(1); if (a === 'exit') exit();
  });
  // tap or click: left third back, the rest forward (links still work)
  let sx = 0, sy = 0, st = 0;
  ov.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; st = Date.now(); });
  ov.addEventListener('pointerup', e => {
    if (e.target.closest('.sl-present-bar, a, button, summary, details, video, iframe, input, .sl-tabs, .sl-embed, .sl-table-wrap')) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { go(dx < 0 ? 1 : -1); return; }
    if (Date.now() - st < 500 && Math.hypot(dx, dy) < 10 && f.fixed) go(e.clientX < innerWidth / 3 ? -1 : 1);
  });
  // buttons and links to another slide in the deck
  ov.addEventListener('click', e => {
    const a = e.target.closest('[data-goto]');
    if (!a) return;
    e.preventDefault();
    const j = deck.slides.findIndex(s => s.id === a.dataset.goto);
    if (j >= 0) { i = j; draw(); }
  });
  draw();
  ensureFonts(deck).then(() => { const s = stage.firstChild; if (s) { fitText(s); fit(); } });
  ov.focus();
  ov.requestFullscreen?.().catch(() => {});
  return { exit, get index() { return i; } };
}

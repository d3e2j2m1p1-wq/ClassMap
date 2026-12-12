// ═══════════════════════════════════════════════
//  Bottom sheet (phone.css: .ph-sheet)
//  · openSheet({ title, content, modal, snap, onClose }) → { el, body, close, setSnap }
//      modal: true  = a choice; the page behind dims, a tap outside or Escape closes it, and
//                     focus stays inside until it closes
//      modal: false = it sits over the bottom of the page and the page stays usable
//                     (e.g. "tap a seat" while it's open)
//      snap: 'auto' (as tall as its content) | 'half' | 'full'
//      parent: where it goes in the page (default the end of the page); an app that finds its own
//              parts by looking inside one element opens its sheets in that element
//    Swipe the handle or the title down to close it; up makes it full height.
//  · swipeSheet(handleEl, { up, down, tap }): the same swipe, for an app's own panel
//  Words: English by default; Seating's translator turns them into Spanish as they appear, and apps
//  that translate as they write (Slides, Pixel) pass closeLabel.
// ═══════════════════════════════════════════════
let openOne = null;

export function swipeSheet(handle, { up, down, tap } = {}) {
  if (!handle) return handle;
  let start = null, swipedAt = 0;
  handle.style.touchAction = 'none';
  // a swipe is not also a tap: the click that follows it is dropped
  handle.addEventListener('click', e => {
    if (Date.now() - swipedAt < 450 && !e.target.closest('button, a, input, select')) { swipedAt = 0; e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
  handle.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('button, a, input, select, textarea')) return;
    start = { y: e.clientY, x: e.clientX, t: Date.now(), id: e.pointerId };
    try { handle.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }    // the lift is ours even off the handle
  });
  const end = e => {
    if (!start || e.pointerId !== start.id) return;
    const dy = e.clientY - start.y, dx = e.clientX - start.x;
    start = null;
    if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx)) { swipedAt = Date.now(); (dy < 0 ? up : down)?.(); e.preventDefault(); }
    else if (Math.abs(dy) < 8 && Math.abs(dx) < 8) tap?.(e);
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', () => { start = null; });
  return handle;
}

export function openSheet({ title = '', content = '', modal = true, snap = 'auto', onClose, label, className = '', closeLabel = 'Close', parent = document.body } = {}) {
  openOne?.close(true);
  const back = modal ? document.createElement('div') : null;
  const el = document.createElement('section');
  el.className = 'ph-sheet ph-sheet-in ' + className;
  el.setAttribute('role', 'dialog');
  if (modal) el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', label || title);
  if (snap !== 'auto') el.dataset.snap = snap;
  // the handle is for dragging (✕ closes): not a button, so a swipe that starts on it can't close the sheet by accident
  el.innerHTML = `<div class="ph-sheet-handle" aria-hidden="true"></div>
    <div class="ph-sheet-head"><h2 class="ph-sheet-title"></h2>
      <button type="button" class="ph-icon-btn ph-sheet-x"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>
    <div class="ph-sheet-body"></div>`;
  el.querySelector('.ph-sheet-title').textContent = title;
  // apps whose words are translated as they're written (Slides, Pixel) pass their own word for Close
  el.querySelector('.ph-sheet-x').setAttribute('aria-label', closeLabel);
  const body = el.querySelector('.ph-sheet-body');
  if (typeof content === 'string') body.innerHTML = content; else if (content) body.append(content);
  const before = document.activeElement;
  let closed = false;
  const onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab' || !modal) return;
    const f = [...el.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  };
  function close(quick = false) {
    if (closed) return;
    closed = true;
    if (openOne?.el === el) openOne = null;
    document.removeEventListener('keydown', onKey, true);
    const gone = () => { el.remove(); back?.remove(); };
    if (quick || matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.calm) gone();
    else { el.classList.add('ph-sheet-closing'); back?.style.setProperty('opacity', '0'); setTimeout(gone, 260); }
    if (modal && before?.isConnected && !quick) before.focus?.({ preventScroll: true });
    onClose?.();
  }
  const setSnap = s => { if (s === 'auto') delete el.dataset.snap; else el.dataset.snap = s; };
  el.querySelector('.ph-sheet-x').onclick = () => close();
  [el.querySelector('.ph-sheet-handle'), el.querySelector('.ph-sheet-head')].forEach(h => swipeSheet(h, {
    up: () => setSnap('full'),
    down: () => (el.dataset.snap === 'full' && snap !== 'full' ? setSnap(snap) : close()),
  }));
  if (back) { back.className = 'ph-sheet-backdrop'; back.onclick = () => close(); parent.appendChild(back); }
  parent.appendChild(el);
  document.addEventListener('keydown', onKey, true);
  if (modal) (el.querySelector('.ph-sheet-body button, .ph-sheet-body input, .ph-sheet-body [href]') || el.querySelector('.ph-sheet-x')).focus({ preventScroll: true });
  openOne = { el, close };
  return { el, body, close, setSnap };
}

// Any open sheet (an app closes it when it changes screens)
export function closeSheets() { openOne?.close(true); }

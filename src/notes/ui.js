// ═══════════════════════════════════════════════
//  The new ClassMap Notes: small shared pieces. Icons, escaping, short messages at the bottom
//  (toast) and the dialog that asks before anything is deleted for good.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const svg = d => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`;
export const ICONS = {
  back: svg('M15 5l-7 7 7 7'),
  trash: svg('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'),
  restore: svg('M4 12a8 8 0 1 0 2.3-5.6M4 4v5h5'),
  page: svg('M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5'),
  list: svg('M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01'),
  board: svg('M3 5h18v12H3zM8 21l4-4 4 4M7 13l3-3 3 2 4-4'),
  close: svg('M6 6l12 12M18 6L6 18'),
  more: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>',
  pin: svg('M9 4h6l-1 6 3 3H7l3-3zM12 13v7'),
  plus: svg('M12 5v14M5 12h14'),
  heading: svg('M6 4v16M18 4v16M6 12h12'),
  edit: svg('M4 20h4L19 9l-4-4L4 16zM14 6l4 4'),
  search: svg('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4'),
  check: svg('M5 12l5 5 9-10'),
  again: svg('M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5'),
  blk_text: svg('M5 6V4h14v2M12 4v16M9 20h6'),
  blk_h1: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><text x="12" y="17" text-anchor="middle" font-size="13" font-weight="900" fill="currentColor" font-family="Nunito, sans-serif">H1</text></svg>',
  blk_h2: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><text x="12" y="17" text-anchor="middle" font-size="12" font-weight="900" fill="currentColor" font-family="Nunito, sans-serif">H2</text></svg>',
  blk_h3: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><text x="12" y="16.5" text-anchor="middle" font-size="10.5" font-weight="900" fill="currentColor" font-family="Nunito, sans-serif">H3</text></svg>',
  blk_check: svg('M4 5h5v5H4zM5.5 7.5l1 1 2-2M12 7.5h8M4 14h5v5H4zM12 16.5h8'),
  blk_bullets: svg('M10 6h10M10 12h10M10 18h10M5 6h.01M5 12h.01M5 18h.01'),
  blk_numbers: svg('M10 6h10M10 12h10M10 18h10M4 4h2v4M4 10h2.5l-2.5 3h2.5M4 16.5h2.5l-1 1.5 1 1.5H4'),
  blk_table: svg('M3 5h18v14H3zM3 10h18M3 15h18M9 5v14M15 5v14'),
  blk_picture: svg('M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5h.01'),
  blk_quote: svg('M6 7h4v4c0 3-2 5-4 5M14 7h4v4c0 3-2 5-4 5'),
  blk_divider: svg('M3 12h18'),
  bold: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><text x="12" y="18" text-anchor="middle" font-size="17" font-weight="900" fill="currentColor" font-family="Nunito, sans-serif">B</text></svg>',
  italic: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><text x="12" y="18" text-anchor="middle" font-size="17" font-style="italic" font-weight="700" fill="currentColor" font-family="Georgia, serif">I</text></svg>',
  undo: svg('M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'),
  redo: svg('M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3'),
  print: svg('M7 8V3h10v5M7 17H4v-7h16v7h-3M7 14h10v7H7z'),
  tablemenu: svg('M3 5h18v14H3zM3 10h18M9 5v14M15 15l3 3 3-3'),
  archive: svg('M3 4h18v4H3zM5 8v12h14V8M10 12h4'),
  gear: svg('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'),
  folder: svg('M3 6h6l2 2h10v11H3z'),
  cursor: svg('M5 3l14 8-6 1.5L10 19z'),
  pen: svg('M4 20l1-5L16 4l4 4L9 19zM14 6l4 4'),
  marker: svg('M9 15l-4 4h6l1-1M9 15l8-8 3 3-8 8zM14 6l4 4'),
  eraser: svg('M7 20h12M5 15l9-9 5 5-8 8H8zM10 10l5 5'),
  sticky: svg('M5 4h14v10l-6 6H5zM13 20v-6h6'),
  shape: svg('M4 14h7v7H4zM17.5 3l4 7h-8z M14 17.5a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0'),
  grab: svg('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7'),
  blk_grab: svg('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7'),
  send: svg('M4 12h12M11 6l6 6-6 6M20 4v16'),
  people: svg('M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 3.5a4 4 0 0 1 0 7.5M19 14a6 6 0 0 1 3 5.2V21'),
  offline: svg('M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.5-2.8M19 13a10 10 0 0 0-2-1.4M2 9.3a15 15 0 0 1 4.3-2.6M12 20h.01'),
};

// A short message at the bottom of the screen, with up to two buttons (Undo, Start again…)
//   toast('Crossed off Milk', { actions: [{ label: 'Undo', run }] })
let toastTimer = 0;
export function toast(text, { actions = [], ms = actions.length ? 6000 : 3200 } = {}) {
  let el = $('.nt-toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'nt-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
  }
  el.innerHTML = `<span class="nt-toast-text">${esc(text)}</span>${actions.map((a, i) => `<button type="button" class="nt-toast-btn" data-i="${i}">${esc(a.label)}</button>`).join('')}`;
  el.onclick = e => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    hideToast();
    actions[+b.dataset.i].run();
  };
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, ms);
}
export function hideToast() { clearTimeout(toastTimer); const el = $('.nt-toast'); if (el) el.hidden = true; }

// A small menu under a button: items [{ label, icon, run, checked (a choice), kind: 'danger', sep }]
// Escape or a tap outside closes it; arrow keys move through it.
export function openMenu(anchor, items, { label = '' } = {}) {
  closeMenu();
  const m = document.createElement('div');
  m.className = 'nt-menu';
  m.setAttribute('role', 'menu');
  if (label) m.setAttribute('aria-label', label);
  m.innerHTML = items.map((it, i) => it.sep ? '<div class="nt-menu-sep" role="separator"></div>'
    : it.title ? `<div class="nt-menu-title">${esc(it.title)}</div>`
    : `<button type="button" class="nt-menu-item${it.kind ? ' nt-menu-' + it.kind : ''}" role="${it.checked === undefined ? 'menuitem' : 'menuitemradio'}"${it.checked === undefined ? '' : ` aria-checked="${!!it.checked}"`} data-i="${i}">${it.icon || ''}<span>${esc(it.label)}</span>${it.checked ? '<b class="nt-menu-tick" aria-hidden="true">✓</b>' : ''}</button>`).join('');
  document.body.append(m);
  const r = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  m.style.left = Math.max(8, Math.min(r.right - w, vw - w - 8)) + 'px';
  m.style.top = (r.bottom + 6 + h > vh - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
  const buttons = [...m.querySelectorAll('button')];
  const close = (focusBack = true) => { closeMenu(); if (focusBack) anchor.focus?.(); };
  m.addEventListener('click', e => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    close(false);
    items[+b.dataset.i].run?.();
  });
  m.addEventListener('keydown', e => {
    const i = buttons.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); buttons[(i + 1) % buttons.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); buttons[(i - 1 + buttons.length) % buttons.length].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') close(false);
  });
  // a tap outside closes this menu (only this one: a menu opened and closed again at once must not
  // leave a listener behind that closes the next one)
  const token = {};
  const outside = e => { if (menuToken === token && !m.contains(e.target) && !anchor.contains(e.target)) close(false); };
  setTimeout(() => { if (menuToken === token) document.addEventListener('pointerdown', outside, true); });
  menuToken = token;
  menuClose = () => { document.removeEventListener('pointerdown', outside, true); m.remove(); };
  anchor.setAttribute('aria-expanded', 'true');
  menuAnchor = anchor;
  (m.querySelector('[aria-checked="true"]') || buttons[0])?.focus();
}
let menuClose = null, menuAnchor = null, menuToken = null;
export function closeMenu() {
  menuClose?.(); menuClose = null; menuToken = null;
  menuAnchor?.setAttribute('aria-expanded', 'false'); menuAnchor = null;
}

// A dialog: resolves with the chosen action's value, or null when closed (Escape, ✕ or outside)
export function openDialog({ title, body = '', actions = [] }) {
  return new Promise(resolve => {
    const before = document.activeElement;
    const wrap = document.createElement('div');
    wrap.className = 'nt-overlay';
    wrap.innerHTML = `<div class="nt-dialog" role="dialog" aria-modal="true" aria-labelledby="ntDlgTitle">
      <div class="nt-dialog-head"><h2 id="ntDlgTitle">${esc(title)}</h2><button type="button" class="nt-icon-btn nt-dialog-x" aria-label="${esc(t('Close'))}" title="${esc(t('Close'))}">${ICONS.close}</button></div>
      <div class="nt-dialog-body">${body}</div>
      <div class="nt-dialog-actions">${actions.map((a, i) => `<button type="button" class="nt-btn${a.kind ? ' nt-btn-' + a.kind : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div>
    </div>`;
    const finish = v => { wrap.remove(); document.removeEventListener('keydown', key, true); before?.focus?.(); resolve(v); };
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); finish(null); return; }
      if (e.key !== 'Tab') return;
      const f = [...wrap.querySelectorAll('button')];
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    };
    wrap.addEventListener('click', e => {
      if (e.target === wrap || e.target.closest('.nt-dialog-x')) { finish(null); return; }
      const b = e.target.closest('[data-i]');
      if (b) finish(actions[+b.dataset.i].value);
    });
    document.addEventListener('keydown', key, true);
    document.body.append(wrap);
    (wrap.querySelector('.nt-dialog-actions button:not(.nt-btn-danger)') || wrap.querySelector('button')).focus();
  });
}

// Asks for a short text (a name): resolves with it, or null
export function askText({ title, value = '', label, ok }) {
  return new Promise(resolve => {
    let input = null;
    const p = openDialog({ title, body: `<label class="nt-field"><span>${esc(label)}</span><input type="text" class="nt-input" maxlength="120" value="${esc(value)}" autocomplete="off"></label>`,
      actions: [{ label: t('Cancel'), value: null }, { label: ok, kind: 'primary', value: 'ok' }] });
    input = document.querySelector('.nt-dialog .nt-input');
    input.focus(); input.select();
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); document.querySelector('.nt-dialog .nt-btn-primary').click(); } });
    let typed = value;
    input.addEventListener('input', () => { typed = input.value; });
    p.then(v => resolve(v === 'ok' && typed.trim() ? typed.trim() : null));
  });
}

// Keeps a bar at the bottom of the screen (the typing bar, a page's tools on a phone) just above the
// on-screen keyboard. Returns a function that stops it.
// While the keyboard is up, the page itself stops scrolling: the body is pinned to the part of the screen you
// can see (the visual viewport, --nt-vv-top and --nt-vv-h) and only the notes area scrolls (html.nt-kb in
// notes.css). Otherwise iPhones scroll the whole page under the keyboard and a fixed bar can't keep up: it
// jumps behind the keyboard and back. It also follows every frame while the keyboard is up, because iOS
// reports the keyboard moving late.
export function followKeyboard(el) {
  const vv = window.visualViewport, html = document.documentElement;
  if (!el) return () => {};
  const size = () => html.style.setProperty('--nt-bar-h', el.offsetHeight + 'px');
  if (!vv) { size(); return () => html.style.removeProperty('--nt-bar-h'); }
  const main = el.closest('.nt-main') || document.querySelector('.nt-main');
  let locked = false, raf = 0;
  const lock = on => {
    if (on === locked || !main) return;
    locked = on;
    if (on) {
      const y = window.scrollY;
      html.classList.add('nt-kb');
      main.scrollTop = y;                    // the same notes stay in view
    } else {
      const y = main.scrollTop;
      html.classList.remove('nt-kb');
      main.scrollTop = 0;
      window.scrollTo(0, y);
    }
  };
  const place = () => {
    const kb = innerHeight - vv.height;                          // what the keyboard covers (when not zoomed in)
    const zoomed = vv.scale > 1.05;
    if (!zoomed && kb > 80) lock(true);
    else if (zoomed || kb < 40) lock(false);
    if (locked) {
      html.style.setProperty('--nt-vv-top', vv.offsetTop + 'px');
      html.style.setProperty('--nt-vv-h', vv.height + 'px');
      if (window.scrollY) window.scrollTo(0, 0);
      el.style.transform = '';
    } else {
      const covered = Math.max(0, innerHeight - vv.height - vv.offsetTop);
      el.style.transform = covered > 1 ? `translateY(${-covered}px)` : '';
    }
    html.style.setProperty('--nt-kb', Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px');
  };
  // what you're typing (the caret on a page, or the item you're renaming) stays in view above the bar
  let revealing = 0;
  const reveal = () => {
    revealing = 0;
    const a = document.activeElement;
    if (!locked || !a || !main.contains(a) || el.contains(a)) return;
    let r = null;
    const sel = getSelection();
    if (a.isContentEditable && sel.rangeCount) {
      const range = sel.getRangeAt(0), rects = range.getClientRects();
      const node = range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement;
      r = rects.length ? rects[rects.length - 1] : node?.getBoundingClientRect();
    }
    if (!r || (!r.width && !r.height)) r = a.isContentEditable ? null : a.getBoundingClientRect();
    if (!r) return;
    const bottom = el.getBoundingClientRect().top - 12, top = main.getBoundingClientRect().top + 8;
    if (r.bottom > bottom) main.scrollTop += r.bottom - bottom;
    else if (r.top < top) main.scrollTop -= top - r.top;
  };
  const soon = () => { if (locked && !revealing) revealing = requestAnimationFrame(reveal); };
  document.addEventListener('selectionchange', soon);
  const frame = () => { place(); raf = locked ? requestAnimationFrame(frame) : 0; };
  const onChange = () => {
    const was = locked;
    place();
    if (locked && !raf) raf = requestAnimationFrame(frame);
    if (locked) soon();
    if (locked !== was) main?.dispatchEvent(new Event('scroll'));   // so anything watching the scroll looks again
  };
  vv.addEventListener('resize', onChange);
  vv.addEventListener('scroll', onChange);
  onChange();
  // how tall the bar is (with its suggestions), so messages and the end of the list sit just above it
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null;
  ro?.observe(el); size();
  return () => {
    vv.removeEventListener('resize', onChange); vv.removeEventListener('scroll', onChange); ro?.disconnect();
    document.removeEventListener('selectionchange', soon);
    cancelAnimationFrame(raf); raf = 0; cancelAnimationFrame(revealing); revealing = 0;
    lock(false);
    el.style.transform = '';
    for (const v of ['--nt-kb', '--nt-bar-h', '--nt-vv-top', '--nt-vv-h']) html.style.removeProperty(v);
  };
}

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
  const outside = e => { if (!m.contains(e.target) && !anchor.contains(e.target)) close(false); };
  setTimeout(() => document.addEventListener('pointerdown', outside, true));
  menuClose = () => { document.removeEventListener('pointerdown', outside, true); m.remove(); };
  anchor.setAttribute('aria-expanded', 'true');
  menuAnchor = anchor;
  (m.querySelector('[aria-checked="true"]') || buttons[0])?.focus();
}
let menuClose = null, menuAnchor = null;
export function closeMenu() {
  menuClose?.(); menuClose = null;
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

// Keeps a bar at the bottom of the screen above a phone's keyboard. Returns a function that stops it.
export function followKeyboard(el) {
  const vv = window.visualViewport;
  if (!el) return () => {};
  if (!vv) { document.documentElement.style.setProperty('--nt-bar-h', el.offsetHeight + 'px'); return () => document.documentElement.style.removeProperty('--nt-bar-h'); }
  const place = () => {
    const covered = Math.max(0, innerHeight - vv.height - vv.offsetTop);
    el.style.transform = covered > 1 ? `translateY(${-covered}px)` : '';
    document.documentElement.style.setProperty('--nt-kb', covered + 'px');
  };
  vv.addEventListener('resize', place);
  vv.addEventListener('scroll', place);
  place();
  // how tall the bar is (with its suggestions), so messages sit just above it
  const size = () => document.documentElement.style.setProperty('--nt-bar-h', el.offsetHeight + 'px');
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null;
  ro?.observe(el); size();
  return () => {
    vv.removeEventListener('resize', place); vv.removeEventListener('scroll', place); ro?.disconnect();
    el.style.transform = '';
    for (const v of ['--nt-kb', '--nt-bar-h']) document.documentElement.style.removeProperty(v);
  };
}

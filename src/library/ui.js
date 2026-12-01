// ═══════════════════════════════════════════════
//  ClassMap Library: dialogs, menus, toasts and icons in the ClassMap paper look
//  (the same pieces as ClassMap Slides, with lb- class names).
// ═══════════════════════════════════════════════
import { t } from './i18n.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v === false || v == null) continue; e.setAttribute(k, v === true ? '' : v); } if (html) e.innerHTML = html; return e; };

const svg = p => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
export const ICONS = {
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  more: svg('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
  search: svg('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  scan: svg('<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><path d="M8 9v6M11 9v6M14 9v6M17 9v6"/>'),
  star: svg('<path d="M12 3.8l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.4l-5.1 2.8 1.1-5.6-4.2-3.9 5.7-.7z"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  download: svg('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 16.5v2A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-2"/>'),
  upload: svg('<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M4.5 16.5v2A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-2"/>'),
  list: svg('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'),
  headphones: svg('<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3.5" y="14" width="4.5" height="6.5" rx="1.5"/><rect x="16" y="14" width="4.5" height="6.5" rx="1.5"/>'),
  book: svg('<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/>'),
};

// openDialog({ title, body: html | Node, actions: [{ label, kind, value, onClick }] }) → Promise<value>
export function openDialog({ title, body = '', actions = [{ label: t('OK'), kind: 'primary', value: true }], className = '', onOpen } = {}) {
  return new Promise(resolve => {
    const ov = el('div', { class: 'lb-overlay' });
    ov.innerHTML = `<div class="lb-dialog ${className}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="lb-dialog-head"><h2>${esc(title)}</h2><button type="button" class="lb-icon-btn lb-dialog-x" aria-label="${esc(t('Close'))}">${ICONS.close}</button></div>
      <div class="lb-dialog-body"></div><div class="lb-dialog-actions"></div></div>`;
    const bodyEl = $('.lb-dialog-body', ov);
    if (typeof body === 'string') bodyEl.innerHTML = body; else bodyEl.append(body);
    const before = document.activeElement;
    const close = v => { ov.remove(); removeEventListener('keydown', key, true); before?.focus?.(); resolve(v); };
    const acts = $('.lb-dialog-actions', ov);
    if (!actions.length) acts.remove();
    for (const a of actions) {
      const b = el('button', { type: 'button', class: 'lb-btn ' + (a.kind === 'primary' ? 'lb-btn-primary' : a.kind === 'danger' ? 'lb-btn-danger' : 'lb-btn-ghost') + (a.className ? ' ' + a.className : '') });
      b.textContent = a.label;
      b.addEventListener('click', async () => { if (a.onClick) { const keep = await a.onClick(ov); if (keep === false) return; } close(a.value); });
      acts.append(b);
    }
    $('.lb-dialog-x', ov).addEventListener('click', () => close(null));
    ov.addEventListener('pointerdown', e => { if (e.target === ov) close(null); });
    // only the newest dialog listens, so Escape closes one at a time
    const key = e => {
      if ($$('.lb-overlay').at(-1) !== ov) return;
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(null); }
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !['file', 'checkbox'].includes(e.target.type) && !e.target.dataset.enter) { e.preventDefault(); $('.lb-btn-primary', acts)?.click(); }
      if (e.key === 'Tab') {   // keep the keyboard inside the dialog
        const f = $$('button, input, select, textarea, a[href], [tabindex="0"]', ov).filter(x => !x.disabled && x.offsetParent);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
        else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
      }
    };
    addEventListener('keydown', key, true);
    document.body.append(ov);
    const api = { close, root: ov };
    onOpen?.(ov, api);
    ($('[autofocus]', ov) || $('.lb-btn-primary', acts) || acts.lastChild)?.focus?.();
  });
}
export const confirmBox = (title, message, { ok = t('OK'), danger = false } = {}) =>
  openDialog({ title, body: `<p>${esc(message)}</p>`, actions: [{ label: t('Cancel'), value: false }, { label: ok, kind: danger ? 'danger' : 'primary', value: true }] });

let toastEl = null, toastT = 0;
export function toast(msg, ms = 2800) {
  toastEl ||= document.body.appendChild(el('div', { class: 'lb-toast', role: 'status', 'aria-live': 'polite' }));
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove('show'), ms);
}

// A small menu under a button. items: [{ label, value, danger, hidden, sep }] → Promise<value | null>
let openMenu = null;
export function menu(anchor, items) {
  openMenu?.(null);
  return new Promise(resolve => {
    const m = el('div', { class: 'lb-menu', role: 'menu' });
    for (const it of items.filter(i => !i.hidden)) {
      if (it.sep) { m.append(el('hr')); continue; }
      const b = el('button', { type: 'button', role: 'menuitem', class: it.danger ? 'danger' : '' });
      b.textContent = it.label;
      b.addEventListener('click', e => { e.stopPropagation(); done(it.value); });
      m.append(b);
    }
    document.body.append(m);
    const r = anchor.getBoundingClientRect();
    const w = m.offsetWidth, h = m.offsetHeight;
    let x = r.right - w, y = r.bottom + 6;
    x = Math.max(8, Math.min(innerWidth - w - 8, x));
    if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 6);
    m.style.left = x + 'px'; m.style.top = y + 'px';
    m.querySelector('button')?.focus();
    const outside = e => { if (!m.contains(e.target)) done(null); };
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); anchor.focus?.(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const bs = $$('button', m), i = bs.indexOf(document.activeElement);
        bs.at((i + (e.key === 'ArrowDown' ? 1 : -1)) % bs.length)?.focus();
      }
    };
    setTimeout(() => addEventListener('pointerdown', outside, true), 0);
    addEventListener('keydown', key, true);
    function done(v) { m.remove(); removeEventListener('pointerdown', outside, true); removeEventListener('keydown', key, true); openMenu = null; resolve(v); }
    openMenu = done;
  });
}

export function pickFile({ accept = '', capture = '' } = {}) {
  return new Promise(resolve => {
    const i = el('input', { type: 'file', accept, capture: capture || null, hidden: true });
    i.addEventListener('change', () => { resolve(i.files[0] || null); i.remove(); });
    i.addEventListener('cancel', () => { resolve(null); i.remove(); });
    document.body.append(i);
    i.click();
  });
}
// Several files, or a whole folder
export function pickFiles({ accept = '', folder = false } = {}) {
  return new Promise(resolve => {
    const i = el('input', { type: 'file', accept: folder ? null : accept, multiple: true, webkitdirectory: folder || null, hidden: true });
    i.addEventListener('change', () => { resolve([...i.files]); i.remove(); });
    i.addEventListener('cancel', () => { resolve([]); i.remove(); });
    document.body.append(i);
    i.click();
  });
}
export const canPickFolder = () => 'webkitdirectory' in document.createElement('input') && !/iPad|iPhone|iPod/.test(navigator.userAgent);
export function download(blob, name) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

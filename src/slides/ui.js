// ═══════════════════════════════════════════════
//  ClassMap Slides: dialogs, menus and toasts in the ClassMap paper look.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v === false || v == null) continue; e.setAttribute(k, v === true ? '' : v); } if (html) e.innerHTML = html; return e; };

const X = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

// openDialog({ title, body: html | Node, actions: [{ label, kind, value, onClick }] }) → Promise<value>
export function openDialog({ title, body = '', actions = [{ label: t('OK'), kind: 'primary', value: true }], className = '', onOpen } = {}) {
  return new Promise(resolve => {
    const ov = el('div', { class: 'sl-overlay' });
    ov.innerHTML = `<div class="sl-dialog ${className}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="sl-dialog-head"><h2>${esc(title)}</h2><button type="button" class="sl-icon-btn sl-dialog-x" aria-label="${esc(t('Close'))}">${X}</button></div>
      <div class="sl-dialog-body"></div><div class="sl-dialog-actions"></div></div>`;
    const bodyEl = $('.sl-dialog-body', ov);
    if (typeof body === 'string') bodyEl.innerHTML = body; else bodyEl.append(body);
    const before = document.activeElement;
    const close = v => { ov.remove(); removeEventListener('keydown', key, true); before?.focus?.(); resolve(v); };
    const acts = $('.sl-dialog-actions', ov);
    for (const a of actions) {
      const b = el('button', { type: 'button', class: 'sl-btn ' + (a.kind === 'primary' ? 'sl-btn-primary' : a.kind === 'danger' ? 'sl-btn-danger' : 'sl-btn-ghost') });
      b.textContent = a.label;
      b.addEventListener('click', async () => { if (a.onClick) { const keep = await a.onClick(ov); if (keep === false) return; } close(a.value); });
      acts.append(b);
    }
    $('.sl-dialog-x', ov).addEventListener('click', () => close(null));
    ov.addEventListener('pointerdown', e => { if (e.target === ov) close(null); });
    const key = e => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(null); }
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'file') { e.preventDefault(); $('.sl-btn-primary', acts)?.click(); }
    };
    addEventListener('keydown', key, true);
    document.body.append(ov);
    onOpen?.(ov);
    ($('[autofocus]', ov) || $('.sl-btn-primary', acts) || acts.lastChild)?.focus();
  });
}
export const confirmBox = (title, message, { ok = t('OK'), danger = false } = {}) =>
  openDialog({ title, body: `<p>${esc(message)}</p>`, actions: [{ label: t('Cancel'), value: false }, { label: ok, kind: danger ? 'danger' : 'primary', value: true }] });

export function promptBox(title, value = '', { label = t('Name'), ok = t('Save'), placeholder = '' } = {}) {
  const body = el('label', { class: 'sl-field' }, `<span>${esc(label)}</span><input type="text" maxlength="120" autofocus value="${esc(value)}" placeholder="${esc(placeholder)}">`);
  let v = null;
  return openDialog({
    title, body, onOpen: () => setTimeout(() => $('input', body).select(), 0),
    actions: [{ label: t('Cancel'), value: null }, { label: ok, kind: 'primary', onClick: () => { v = $('input', body).value.trim(); } }],
  }).then(r => (r === undefined ? v : null));
}

let toastEl = null, toastT = 0;
export function toast(msg, ms = 2800) {
  toastEl ||= document.body.appendChild(el('div', { class: 'sl-toast', role: 'status', 'aria-live': 'polite' }));
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove('show'), ms);
}

// A small menu under a button. items: [{ label, value, danger, hidden }] → Promise<value | null>
let openMenu = null;
export function menu(anchor, items, { side = 'below' } = {}) {
  openMenu?.(null);
  return new Promise(resolve => {
    const m = el('div', { class: 'sl-menu', role: 'menu' });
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
    let x = side === 'right' ? r.right + 6 : r.right - w, y = side === 'right' ? r.top : r.bottom + 6;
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

// Pick files (pictures, PowerPoint, backups)
export function pickFile({ accept = '', capture = '', multiple = false } = {}) {
  return new Promise(resolve => {
    const i = el('input', { type: 'file', accept, capture: capture || null, multiple: multiple || null, hidden: true });
    i.addEventListener('change', () => { resolve([...i.files]); i.remove(); });
    document.body.append(i);
    i.click();
  });
}
export function download(blob, name) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export const isTouch = () => matchMedia('(pointer: coarse)').matches;

// Little line icons (stroke = currentColor)
const svg = p => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
export const ICONS = {
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  more: svg('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
  play: svg('<path d="M7 5l12 7-12 7z"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  redo: svg('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'),
  image: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  text: svg('<path d="M5 6h14M12 6v13"/>'),
  bold: svg('<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>'),
  italic: svg('<path d="M14 5h-4M14 19h-4M14 5l-4 14"/>'),
  underline: svg('<path d="M7 4v7a5 5 0 0 0 10 0V4M5 20h14"/>'),
  bullets: svg('<circle cx="5" cy="7" r="1.2"/><circle cx="5" cy="12" r="1.2"/><circle cx="5" cy="17" r="1.2"/><path d="M10 7h10M10 12h10M10 17h10"/>'),
  numbers: svg('<path d="M4 6h2v4M4 10h3M4 14h3l-3 4h3M10 7h10M10 12h10M10 17h10"/>'),
  left: svg('<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>'),
  center: svg('<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>'),
  right: svg('<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  list: svg('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'),
  grid: svg('<rect x="4" y="4" width="7" height="5" rx="1"/><rect x="13" y="4" width="7" height="5" rx="1"/><rect x="4" y="11" width="7" height="5" rx="1"/><rect x="13" y="11" width="7" height="5" rx="1"/>'),
  notes: svg('<path d="M6 4h9l4 4v12H6z"/><path d="M9 12h7M9 16h5"/>'),
  upload: svg('<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M4.5 16.5v2A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-2"/>'),
  download: svg('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 16.5v2A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-2"/>'),
  folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  search: svg('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>'),
  close: X,
  prev: svg('<path d="M15 5l-7 7 7 7"/>'),
  next: svg('<path d="M9 5l7 7-7 7"/>'),
};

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
      const b = el('button', { type: 'button', class: 'sl-btn ' + (a.kind === 'primary' ? 'sl-btn-primary' : a.kind === 'danger' ? 'sl-btn-danger' : 'sl-btn-ghost') + (a.className ? ' ' + a.className : '') });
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

// A password: twice when it's being set (so a typo can't lock the file for good)
export function passwordBox(title, { confirm = false, message = '', ok = t('OK'), error = '' } = {}) {
  const body = el('div', { class: 'sl-pw' }, `${message ? `<p>${esc(message)}</p>` : ''}
    <label class="sl-field"><span>${esc(t('Password'))}</span><input type="password" class="sl-pw-1" autocomplete="new-password" minlength="${confirm ? 6 : 1}" autofocus></label>
    ${confirm ? `<label class="sl-field"><span>${esc(t('The same password again'))}</span><input type="password" class="sl-pw-2" autocomplete="new-password"></label>` : ''}
    <p class="sl-pw-err" role="alert">${esc(error)}</p>`);
  let v = null;
  return openDialog({
    title, body,
    actions: [{ label: t('Cancel'), value: null }, { label: ok, kind: 'primary', onClick: () => {
      const a = $('.sl-pw-1', body).value, b = confirm ? $('.sl-pw-2', body).value : a;
      const err = $('.sl-pw-err', body);
      if (confirm && a.length < 6) { err.textContent = t('Use at least 6 characters.'); return false; }
      if (a !== b) { err.textContent = t("The two passwords don't match."); return false; }
      if (!a) return false;
      v = a;
    } }],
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
    // a long menu on a short screen: it stays on the screen and scrolls
    if (y + h > innerHeight - 8) { y = Math.max(8, Math.min(y, innerHeight - 8 - Math.min(h, innerHeight - 16))); m.style.maxHeight = (innerHeight - 8 - y) + 'px'; }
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

// The / menu: a menu you can type into to narrow it down. items: [{ label, value, group, keys, hidden }]
// Enter picks the first match; Escape gives back null.
export function palette(anchor, items, { placeholder = '' } = {}) {
  openMenu?.(null);
  return new Promise(resolve => {
    const all = items.filter(i => !i.hidden);
    const m = el('div', { class: 'sl-menu sl-palette', role: 'dialog', 'aria-label': placeholder || t('Menu') });
    m.innerHTML = `<input type="text" class="sl-palette-q" aria-label="${esc(placeholder)}" placeholder="${esc(placeholder)}" autocomplete="off"><div class="sl-palette-list" role="listbox"></div>`;
    const q = $('.sl-palette-q', m), list = $('.sl-palette-list', m);
    const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    let shown = [], at = 0;
    const draw = () => {
      const words = norm(q.value).split(/\s+/).filter(Boolean);
      shown = all.filter(i => { const h = norm(i.label + ' ' + (i.group || '') + ' ' + (i.keys || '')); return words.every(w => h.includes(w)); });
      at = Math.min(at, Math.max(0, shown.length - 1));
      list.innerHTML = '';
      let g = null;
      shown.forEach((it, n) => {
        if (it.group && it.group !== g) { g = it.group; list.append(el('div', { class: 'sl-palette-group' }, esc(g))); }
        const b = el('button', { type: 'button', role: 'option', class: n === at ? 'on' : '', 'aria-selected': String(n === at) });
        b.textContent = it.label;
        b.addEventListener('click', e => { e.stopPropagation(); done(it.value); });
        list.append(b);
      });
      if (!shown.length) list.append(el('div', { class: 'sl-palette-none' }, esc(t('Nothing matches'))));
      list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    };
    q.addEventListener('input', () => { at = 0; draw(); });
    q.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % Math.max(1, shown.length); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (shown[at]) done(shown[at].value); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); }
      else if (e.key === 'Backspace' && !q.value) { e.preventDefault(); done(false); }   // as if the / was typed and deleted
    });
    draw();
    document.body.append(m);
    const r = anchor.getBoundingClientRect();
    const w = m.offsetWidth, h = m.offsetHeight;
    let x = r.left, y = r.bottom + 6;
    x = Math.max(8, Math.min(innerWidth - w - 8, x));
    if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 6);
    m.style.left = x + 'px'; m.style.top = y + 'px';
    q.focus();
    const outside = e => { if (!m.contains(e.target)) done(null); };
    setTimeout(() => addEventListener('pointerdown', outside, true), 0);
    function done(v) { m.remove(); removeEventListener('pointerdown', outside, true); openMenu = null; resolve(v); }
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
  comment: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
  share: svg('<path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6h14v-6"/>'),
  send: svg('<path d="M4 12l16-8-6 16-3-7z"/>'),
  history: svg('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  print: svg('<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="2"/><path d="M7 14h10v6H7z"/>'),
  drive: svg('<path d="M8 4h8l5 9-4 7H7l-4-7z"/><path d="M8 4l5 9h8M3 13h10l-4 7"/>'),
  web: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
  picture: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>'),
  file: svg('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>'),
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
  layout: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9h17M11 9v10.5"/>'),
  palette: svg('<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 1.9-.9 1.6-1.9-.4-1.3.5-2.6 1.9-2.6H18a2.5 2.5 0 0 0 2.5-2.5C20.5 7.3 16.7 3.5 12 3.5z"/><circle cx="7.8" cy="11" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="8" r="1"/>'),
  move: svg('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'),
  free: svg('<rect x="3.5" y="5" width="9" height="7" rx="1.5" transform="rotate(-8 8 8.5)"/><rect x="11.5" y="11" width="9" height="8" rx="1.5"/>'),
  rotate: svg('<path d="M19 12a7 7 0 1 1-2.05-4.95M19 4.5V8h-3.5"/>'),
  setup: svg('<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M8 7.5h8M8 16.5h5"/>'),
  prev: svg('<path d="M15 5l-7 7 7 7"/>'),
  next: svg('<path d="M9 5l7 7-7 7"/>'),
};

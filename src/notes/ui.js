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
  offline: svg('M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.5-2.8M19 13a10 10 0 0 0-2-1.4M2 9.3a15 15 0 0 1 4.3-2.6M12 20h.01'),
};

// A short message at the bottom of the screen
let toastTimer = 0;
export function toast(text, ms = 3200) {
  let el = $('.nt-toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'nt-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
  }
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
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

// ═══════════════════════════════════════════════
//  The new ClassMap Notes: one stack (#/stack/<kind>:<name>). Every note of that kind with that
//  name, newest first, each with when it was last opened, what it holds and its own ⋯.
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { esc, ICONS } from './ui.js';
import { listNotes } from './store.js';
import { noteName } from './names.js';
import { stackKey, seen } from './tidy.js';
import { when, noteMenu } from './home.js';

let root = null, key = '', notes = [];

export async function show(el, k) {
  root = el; key = k;
  await draw();
  root.onclick = e => {
    const more = e.target.closest('.nt-row-more');
    if (!more) return;
    const n = notes.find(x => x.id === more.closest('[data-id]').dataset.id);
    if (n) noteMenu(more, n);
  };
}
export const refresh = () => draw();
export function leave() { if (root) root.onclick = null; root = null; }

async function draw() {
  if (!root) return;
  const all = await listNotes();
  if (!root) return;
  notes = all.filter(n => !n.archivedAt && stackKey(n) === key).sort((a, b) => seen(b) - seen(a));
  const focus = document.activeElement?.dataset?.focusKey;
  if (!notes.length) { location.hash = '#/'; return; }
  const name = noteName(notes[0]), list = notes[0].kind === 'list';
  document.title = name + ' — ' + t('ClassMap Notes');
  root.innerHTML = `<div class="nt-wrap">
    <div class="nt-trash-head">
      <a class="nt-btn nt-btn-ghost nt-back" href="#/" data-focus-key="back" aria-label="${esc(t('Back to Notes'))}">${ICONS.back}<span>${esc(t('Notes'))}</span></a>
      <h1 class="nt-h1" data-no-i18n>${esc(name)}</h1>
    </div>
    <p class="nt-hint">${esc(list ? tn(notes.length, '1 list with this name', '{} lists with this name') : tn(notes.length, '1 page with this name', '{} pages with this name'))}</p>
    <ul class="nt-rows">${notes.map(n => {
      const sub = list ? (n.total ? (n.left ? tn(n.left, '1 left', '{} left') : t('All done')) : t('Empty list')) : (n.preview?.[0] || '');
      return `<li class="nt-row" data-id="${esc(n.id)}">
        <a class="nt-row-link" href="#/${esc(n.kind)}/${esc(n.id)}" data-focus-key="o-${esc(n.id)}">
          <span class="nt-kind">${ICONS[n.kind]}</span>
          <span class="nt-row-text"><b>${esc(when(seen(n)))}</b><small data-no-i18n>${esc(sub)}</small></span>
        </a>
        <button type="button" class="nt-icon-btn nt-row-more" data-focus-key="m-${esc(n.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t('More for “{}”', noteName(n) + ' · ' + when(seen(n))))}" title="${esc(t('More'))}">${ICONS.more}</button>
      </li>`;
    }).join('')}</ul>
  </div>`;
  if (focus) root.querySelector(`[data-focus-key="${focus}"]`)?.focus();
}

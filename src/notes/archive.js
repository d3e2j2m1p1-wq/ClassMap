// ═══════════════════════════════════════════════
//  The new ClassMap Notes: the Archive (#/archive). Notes put away by hand or by tidy-up. They
//  leave the home screen, but search still finds them, and opening one brings it back.
// ═══════════════════════════════════════════════
import { t, tk } from './i18n.js';
import { esc, ICONS, toast } from './ui.js';
import { listNotes, updateNote, trashNote, restoreNote } from './store.js';
import { kindName, noteName } from './names.js';
import { when } from './home.js';

let root = null;

export async function show(el) {
  root = el;
  document.title = t('Archive — ClassMap Notes');
  await draw();
  root.onclick = click;
}
export const refresh = () => draw();
export function leave() { if (root) root.onclick = null; root = null; }

async function draw() {
  if (!root) return;
  const notes = (await listNotes()).filter(n => n.archivedAt).sort((a, b) => b.archivedAt - a.archivedAt);
  if (!root) return;
  const focus = document.activeElement?.dataset?.focusKey;
  root.innerHTML = `<div class="nt-wrap">
    <div class="nt-trash-head">
      <a class="nt-btn nt-btn-ghost nt-back" href="#/" data-focus-key="back" aria-label="${esc(t('Back to Notes'))}">${ICONS.back}<span>${esc(t('Notes'))}</span></a>
      <h1 class="nt-h1">${esc(tk('place:Archive'))}</h1>
    </div>
    <p class="nt-hint">${esc(t('Archived notes don’t show on the home screen, but search still finds them. Opening one brings it back.'))}</p>
    ${notes.length ? `<ul class="nt-rows">${notes.map(n => `<li class="nt-row" data-id="${esc(n.id)}">
        <a class="nt-row-link" href="#/${esc(n.kind)}/${esc(n.id)}" data-focus-key="o-${esc(n.id)}">
          <span class="nt-kind" title="${esc(kindName(n))}">${ICONS[n.kind] || ICONS.page}</span>
          <span class="nt-row-text"><b id="nt-n-${esc(n.id)}" data-no-i18n>${esc(noteName(n))}</b><small>${esc(t('Archived {}', when(n.archivedAt)))}</small></span>
        </a>
        <span class="nt-row-actions">
          <button type="button" class="nt-btn nt-btn-ghost nt-unarchive" data-focus-key="u-${esc(n.id)}" aria-describedby="nt-n-${esc(n.id)}">${ICONS.restore}<span>${esc(t('Bring back'))}</span></button>
          <button type="button" class="nt-icon-btn nt-arch-trash" data-focus-key="t-${esc(n.id)}" aria-describedby="nt-n-${esc(n.id)}" aria-label="${esc(t('Move to the trash'))}" title="${esc(t('Move to the trash'))}">${ICONS.trash}</button>
        </span>
      </li>`).join('')}</ul>`
    : `<div class="nt-empty nt-empty-small"><p>${esc(t('Nothing in the archive.'))}</p></div>`}
  </div>`;
  if (focus) root.querySelector(`[data-focus-key="${focus}"]`)?.focus();
}

async function click(e) {
  const b = e.target.closest('button'), row = e.target.closest('[data-id]');
  const link = e.target.closest('.nt-row-link');
  if (link && row) {          // opening one brings it back
    e.preventDefault();
    await updateNote(row.dataset.id, { archivedAt: 0 }, { touch: false });
    location.hash = link.getAttribute('href');
    return;
  }
  if (!b || !row) return;
  const id = row.dataset.id, name = row.querySelector('b').textContent;
  if (b.matches('.nt-unarchive')) {
    const was = (await listNotes()).find(n => n.id === id)?.archivedAt || Date.now();
    await updateNote(id, { archivedAt: 0 }, { touch: false });
    toast(t('“{}” is back on the home screen', name), { actions: [{ label: t('Undo'), run: () => updateNote(id, { archivedAt: was }, { touch: false }) }] });
  } else if (b.matches('.nt-arch-trash')) {
    await trashNote(id);
    toast(t('“{}” is in the trash', name), { actions: [{ label: t('Undo'), run: () => restoreNote(id) }] });
  }
}

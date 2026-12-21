// ═══════════════════════════════════════════════
//  The new ClassMap Notes: the Trash (#/trash). What was deleted, how long each thing has left,
//  Restore, Delete now and Empty trash. Deleting for good always asks first, with Cancel ready.
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { esc, ICONS, toast, openDialog } from './ui.js';
import { listNotes, restoreNote, deleteForever, emptyTrash } from './store.js';
import { trashDays, daysLeft } from './days.js';
import { kindName, noteName } from './names.js';

let root = null;

export async function show(el) {
  root = el;
  document.title = t('Trash — ClassMap Notes');
  await draw();
  root.onclick = click;
}
export const refresh = () => draw();
export function leave() { if (root) root.onclick = null; root = null; }

async function draw() {
  if (!root) return;
  const trashed = await listNotes({ trashed: true });
  if (!root) return;
  const days = trashDays(), now = Date.now();
  const left = n => {
    const d = daysLeft(n, now, days);
    return d <= 0 ? t('Gone later today') : d === 1 ? t('Gone tomorrow') : tn(d, 'Gone in {} day', 'Gone in {} days');
  };
  const focus = document.activeElement?.dataset?.focusKey;
  root.innerHTML = `<div class="nt-wrap">
    <div class="nt-trash-head">
      <a class="nt-btn nt-btn-ghost nt-back" href="#/" data-focus-key="back" aria-label="${esc(t('Back to Notes'))}">${ICONS.back}<span>${esc(t('Notes'))}</span></a>
      <h1 class="nt-h1">${esc(t('Trash'))}</h1>
      <button type="button" class="nt-btn nt-btn-ghost nt-empty-trash" data-focus-key="empty"${trashed.length ? '' : ' disabled'}>${esc(t('Empty trash'))}</button>
    </div>
    <p class="nt-hint">${esc(tn(days, 'Things you delete stay here for {} day, then they’re gone for good.', 'Things you delete stay here for {} days, then they’re gone for good.'))}</p>
    ${trashed.length ? `<ul class="nt-rows">${trashed.map(n => `<li class="nt-row" data-id="${esc(n.id)}">
        <span class="nt-kind" title="${esc(kindName(n))}">${ICONS[n.kind] || ICONS.page}</span>
        <span class="nt-row-text"><b id="nt-n-${esc(n.id)}" data-no-i18n>${esc(noteName(n))}</b><small class="nt-left">${esc(left(n))}</small></span>
        <span class="nt-row-actions">
          <button type="button" class="nt-btn nt-btn-ghost nt-restore" data-focus-key="r-${esc(n.id)}" aria-describedby="nt-n-${esc(n.id)}">${ICONS.restore}<span>${esc(t('Restore'))}</span></button>
          <button type="button" class="nt-btn nt-btn-ghost nt-delete" data-focus-key="d-${esc(n.id)}" aria-describedby="nt-n-${esc(n.id)}">${ICONS.trash}<span>${esc(t('Delete now'))}</span></button>
        </span>
      </li>`).join('')}</ul>`
    : `<div class="nt-empty nt-empty-small"><p>${esc(t('The trash is empty.'))}</p></div>`}
  </div>`;
  if (focus) root.querySelector(`[data-focus-key="${focus}"]`)?.focus();
}

async function click(e) {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const id = b.closest('[data-id]')?.dataset.id;
  try {
    if (b.matches('.nt-restore') && id) {
      await restoreNote(id);
      toast(t('Restored'));
    } else if (b.matches('.nt-delete') && id) {
      const label = b.closest('.nt-row').querySelector('b').textContent;
      const ok = await openDialog({ title: t('Delete “{}” now?', label), body: `<p>${esc(t('It will be gone for good. This can’t be undone.'))}</p>`,
        actions: [{ label: t('Cancel'), value: false }, { label: t('Delete now'), kind: 'danger', value: true }] });
      if (ok) { await deleteForever(id); toast(t('Deleted')); }
    } else if (b.matches('.nt-empty-trash')) {
      const n = root.querySelectorAll('.nt-row').length;
      const ok = await openDialog({ title: t('Empty the trash?'), body: `<p>${esc(tn(n, '{} thing will be gone for good. This can’t be undone.', '{} things will be gone for good. This can’t be undone.'))}</p>`,
        actions: [{ label: t('Cancel'), value: false }, { label: t('Empty trash'), kind: 'danger', value: true }] });
      if (ok) { await emptyTrash(); toast(t('The trash is empty.')); }
    }
  } catch {
    toast(t('Couldn’t save: this browser is blocking storage'));
  }
}

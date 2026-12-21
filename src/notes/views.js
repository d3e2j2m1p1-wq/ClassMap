// ═══════════════════════════════════════════════
//  The new ClassMap Notes, N0: the two screens there are so far.
//    Home (#/)        a preview notice, any notes there are, and the way to the trash. The real
//                     home screen (pinned, lists in progress, recent, the typing bar) is N1.
//    Trash (#/trash)  what was deleted, how long each thing has left, Restore, Delete now and
//                     Empty trash. Deleting for good always asks first.
//  "Add a test note" is only for trying the groundwork (saving, the trash, offline); N1 replaces it.
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { esc, ICONS, toast, openDialog } from './ui.js';
import { listNotes, createNote, trashNote, restoreNote, deleteForever, emptyTrash } from './store.js';
import { trashDays, daysLeft } from './days.js';

const KIND_NAME = { page: 'Page', list: 'List', board: 'Board' };
const untitled = n => ({ page: t('Untitled page'), list: t('Untitled list'), board: t('Untitled board') }[n.kind] || t('Untitled'));
const name = n => n.title || untitled(n);

let root = null, storageOk = true;
export function initViews(el, { storage = true } = {}) { root = el; storageOk = storage; }

export async function render() {
  if (!root) return;
  const trash = location.hash === '#/trash';
  document.body.classList.toggle('nt-in-trash', trash);
  if (!storageOk) { root.innerHTML = blocked(); return; }
  let notes = [], trashed = [];
  try { [notes, trashed] = await Promise.all([listNotes(), listNotes({ trashed: true })]); } catch { root.innerHTML = blocked(); return; }
  const focus = document.activeElement?.dataset?.focusKey;
  root.innerHTML = trash ? trashScreen(trashed) : homeScreen(notes, trashed.length);
  document.title = trash ? t('Trash — ClassMap Notes') : t('ClassMap Notes (preview)');
  if (focus) root.querySelector(`[data-focus-key="${focus}"]`)?.focus();
}

const blocked = () => `<div class="nt-wrap"><div class="nt-banner nt-banner-warn" role="alert">
  <b>${esc(t('This browser is blocking storage'))}</b>
  <p>${esc(t('Notes can’t be saved here. A private window, or a setting that blocks site data, can cause this.'))}</p></div></div>`;

function homeScreen(notes, trashCount) {
  return `<div class="nt-wrap">
    <div class="nt-banner" role="note">
      <span class="nt-tag">${esc(t('Preview'))}</span>
      <p>${esc(t('This is the new Notes, still being built. Your notes are still in Notes as usual.'))}</p>
      <span class="nt-banner-actions">
        <a class="nt-btn nt-btn-ghost nt-open-old" href="/notes/">${esc(t('Open Notes'))}</a>
        <button type="button" class="nt-btn nt-btn-ghost nt-add-test" data-focus-key="add">${esc(t('Add a test note'))}</button>
      </span>
    </div>
    ${notes.length ? `<h1 class="nt-h1">${esc(t('Notes'))}</h1>
      <ul class="nt-rows">${notes.map(n => `<li class="nt-row" data-id="${esc(n.id)}">
        <span class="nt-kind" title="${esc(t(KIND_NAME[n.kind]))}">${ICONS[n.kind] || ICONS.page}</span>
        <span class="nt-row-text"><b data-no-i18n>${esc(name(n))}</b><small>${esc(t(KIND_NAME[n.kind]))}</small></span>
        <button type="button" class="nt-icon-btn nt-to-trash" data-focus-key="t-${esc(n.id)}" aria-label="${esc(t('Move “{}” to the trash', name(n)))}" title="${esc(t('Move to the trash'))}">${ICONS.trash}</button>
      </li>`).join('')}</ul>`
    : `<div class="nt-empty">
      <img src="/art/wren.webp" width="804" height="728" alt="">
      <h1>${esc(t('Nothing here yet'))}</h1>
      <p>${esc(t('Lists, pages and boards come next. What you make stays on this device and works with no internet.'))}</p>
    </div>`}
    <a class="nt-trash-link" href="#/trash" data-focus-key="trash">${ICONS.trash}<span>${esc(t('Trash'))}</span>${trashCount ? `<span class="nt-count" aria-label="${esc(tn(trashCount, '{} thing', '{} things'))}">${trashCount}</span>` : ''}</a>
  </div>`;
}

function trashScreen(trashed) {
  const days = trashDays(), now = Date.now();
  const left = n => {
    const d = daysLeft(n, now, days);
    return d <= 0 ? t('Gone later today') : d === 1 ? t('Gone tomorrow') : tn(d, 'Gone in {} day', 'Gone in {} days');
  };
  return `<div class="nt-wrap">
    <div class="nt-trash-head">
      <a class="nt-btn nt-btn-ghost nt-back" href="#/" data-focus-key="back" aria-label="${esc(t('Back to Notes'))}">${ICONS.back}<span>${esc(t('Notes'))}</span></a>
      <h1 class="nt-h1">${esc(t('Trash'))}</h1>
      <button type="button" class="nt-btn nt-btn-ghost nt-empty-trash" data-focus-key="empty"${trashed.length ? '' : ' disabled'}>${esc(t('Empty trash'))}</button>
    </div>
    <p class="nt-hint">${esc(tn(days, 'Things you delete stay here for {} day, then they’re gone for good.', 'Things you delete stay here for {} days, then they’re gone for good.'))}</p>
    ${trashed.length ? `<ul class="nt-rows">${trashed.map(n => `<li class="nt-row" data-id="${esc(n.id)}">
        <span class="nt-kind" title="${esc(t(KIND_NAME[n.kind]))}">${ICONS[n.kind] || ICONS.page}</span>
        <span class="nt-row-text"><b id="nt-n-${esc(n.id)}" data-no-i18n>${esc(name(n))}</b><small class="nt-left">${esc(left(n))}</small></span>
        <span class="nt-row-actions">
          <button type="button" class="nt-btn nt-btn-ghost nt-restore" data-focus-key="r-${esc(n.id)}" aria-describedby="nt-n-${esc(n.id)}">${ICONS.restore}<span>${esc(t('Restore'))}</span></button>
          <button type="button" class="nt-btn nt-btn-ghost nt-delete" data-focus-key="d-${esc(n.id)}" aria-describedby="nt-n-${esc(n.id)}">${ICONS.trash}<span>${esc(t('Delete now'))}</span></button>
        </span>
      </li>`).join('')}</ul>`
    : `<div class="nt-empty nt-empty-small"><p>${esc(t('The trash is empty.'))}</p></div>`}
  </div>`;
}

// ── what the buttons do ──
let tests = 0;
export function wireViews() {
  root.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const id = b.closest('[data-id]')?.dataset.id;
    try {
      if (b.matches('.nt-add-test')) {
        const all = await listNotes();
        tests = Math.max(tests, all.length) + 1;
        await createNote({ kind: 'page', title: t('Test note {}', tests) });
      } else if (b.matches('.nt-to-trash') && id) {
        await trashNote(id);
        toast(t('Moved to the trash'));
      } else if (b.matches('.nt-restore') && id) {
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
  });
}


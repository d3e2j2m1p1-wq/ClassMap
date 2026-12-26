// ═══════════════════════════════════════════════
//  The new ClassMap Notes: Settings (#/settings) and the first-run setup.
//    Settings   every choice in prefs.js, grouped as in the plan, with a search box that finds a
//               setting by its name, its group, its choices or other words for it (in English and
//               Spanish). A change is saved the moment it's made. Folders, when on, are managed here.
//    Setup      shown once, on the first visit: the four starred choices, on one short screen.
//               Skip keeps the defaults. Settings has everything after that.
//  Language, light or dark and the colour themes stay in ClassMap's "Make it yours".
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { esc, ICONS, toast, askText, openDialog } from './ui.js';
import { pref, setPref, markSetupDone, folderNames, setFolderNames } from './prefs.js';
import { listNotes, updateNote } from './store.js';
import { norm } from './list.js';
import { driveReady, turnOn, turnOff, sync } from './drive.js';
import { hasOld } from './moveover.js';

// group, setting, label, the choices (or a switch), other words to find it by; * = in the setup
const OPT = (value, label) => ({ value, label });
export const SETTINGS = [
  { group: 'Home', name: 'showPinned', label: 'Show Pinned', words: 'home pins top', type: 'toggle' },
  { group: 'Home', name: 'showLists', label: 'Show Lists in progress', words: 'home lists', type: 'toggle' },
  { group: 'Home', name: 'showRecent', label: 'Show Recent', words: 'home recent latest', type: 'toggle' },
  { group: 'Home', name: 'layout', label: 'Notes on the home screen', words: 'cards rows layout look compact', options: [OPT('cards', 'Cards'), OPT('rows', 'Rows')] },
  { group: 'Home', name: 'stacks', label: 'Stack notes with the same name', words: 'stacks group same name duplicates', type: 'toggle' },
  { group: 'Lists', name: 'checked', star: true, label: 'Checked items', words: 'cross off tick done sink hide vanish', options: [OPT('cross', 'Cross off'), OPT('sink', 'Cross off and sink to the bottom'), OPT('hide', 'Vanish')] },
  { group: 'Lists', name: 'done', star: true, label: 'When everything on a list is crossed off', words: 'finished done complete trash keep', options: [OPT('trash', 'Move it to the trash'), OPT('keep', 'Keep it'), OPT('ask', 'Ask me')] },
  { group: 'Lists', name: 'usual', label: 'Offer the usual items when a list starts again', words: 'usual again restart repeat weekly', type: 'toggle' },
  { group: 'Lists', name: 'suggest', label: 'Suggestions from items added before', words: 'suggestions past items autocomplete', type: 'toggle' },
  { group: 'Writing', name: 'newKind', star: true, label: 'New notes start as', words: 'new page list default start', options: [OPT('page', 'A page'), OPT('list', 'A list')] },
  { group: 'Writing', name: 'dash', label: 'Start with “- ” for a list', words: 'dash shortcut hyphen', type: 'toggle', hidden: () => pref('newKind') === 'list' || !pref('kindList') },
  { group: 'Writing', name: 'textSize', label: 'Text size', words: 'text size font big small large', options: [OPT('small', 'Small'), OPT('medium', 'Medium'), OPT('large', 'Large')] },
  { group: 'Kinds of note', name: 'kindPage', label: 'Pages', words: 'pages kinds turn off', type: 'toggle', locked: () => !pref('kindList') && !pref('kindBoard') },
  { group: 'Kinds of note', name: 'kindList', label: 'Lists', words: 'lists kinds turn off', type: 'toggle', locked: () => !pref('kindPage') && !pref('kindBoard') },
  { group: 'Kinds of note', name: 'kindBoard', label: 'Boards', words: 'boards whiteboard kinds turn off', type: 'toggle', locked: () => !pref('kindPage') && !pref('kindList') },
  { group: 'Boards and live', name: 'liveEdit', label: 'On a live board, guests can', words: 'live board guests edit approval approve share join', options: [OPT('approve', 'Add things, with my approval'), OPT('anyone', 'Edit the board')], hidden: () => !pref('kindBoard') },
  { group: 'Boards and live', name: 'cursors', label: 'Show where others are pointing', words: 'cursors pointers names live', type: 'toggle', hidden: () => !pref('kindBoard') },
  { group: 'Tidy-up', name: 'tidy', star: true, label: 'Notes you haven’t opened in a while', words: 'tidy archive old clean up automatic', options: [OPT('off', 'Leave them'), OPT('ask', 'Ask me'), OPT('auto', 'Archive them by themselves')] },
  { group: 'Tidy-up', name: 'tidyAfter', label: 'After', words: 'months tidy how long', options: [OPT(1, '1 month'), OPT(3, '3 months'), OPT(6, '6 months')], hidden: () => pref('tidy') === 'off' },
  { group: 'Trash', name: 'trashDays', label: 'Empty the trash after', words: 'trash days delete empty', options: [OPT(1, '1 day'), OPT(7, '7 days'), OPT(30, '30 days')] },
  { group: 'Folders', name: 'folders', label: 'Folders', words: 'folders organize group', type: 'toggle', help: 'One level of folders. They filter the home screen.' },
  { group: 'Saving', name: 'drive', label: 'Keep a copy in Google Drive', words: 'drive google sync backup cloud devices', type: 'toggle', help: 'Your notes in your own Drive, kept up to date, and on every device where you turn this on.', hidden: () => !driveReady() },
  { group: 'Saving', name: 'export', label: 'Export everything', words: 'export backup download zip markdown copy save', type: 'action', help: 'One .zip file: every note, its pictures, and the pages as Markdown to read anywhere.' },
  { group: 'Saving', name: 'oldnotes', label: 'Bring in notes from the old Notes', words: 'old notes affine move import bring notebooks', type: 'action', help: 'The notes the old Notes kept in this browser, written since they last came over. They stay there too.', hidden: () => !hasOld() },
  { group: 'Saving', name: 'import', label: 'Bring back a backup', words: 'import restore backup zip upload', type: 'action', help: 'Merges a backup into the notes here. Nothing here is lost.' },
];
const GROUPS = ['Home', 'Lists', 'Writing', 'Kinds of note', 'Boards and live', 'Tidy-up', 'Trash', 'Folders', 'Saving'];

let root = null, query = '';

export async function show(el) {
  root = el; query = '';
  document.title = t('Settings — ClassMap Notes');
  root.innerHTML = `<div class="nt-wrap nt-settings">
    <div class="nt-trash-head">
      <a class="nt-btn nt-btn-ghost nt-back" href="#/" aria-label="${esc(t('Back to Notes'))}">${ICONS.back}<span>${esc(t('Notes'))}</span></a>
      <h1 class="nt-h1">${esc(t('Settings'))}</h1>
    </div>
    <label class="nt-search"><span aria-hidden="true">${ICONS.search}</span><input type="search" class="nt-search-input" placeholder="${esc(t('Find a setting'))}" aria-label="${esc(t('Find a setting'))}" autocomplete="off"></label>
    <div class="nt-settings-body"></div>
  </div>`;
  root.querySelector('.nt-search-input').addEventListener('input', e => { query = e.target.value; draw(); });
  root.onclick = click;
  root.onchange = change;
  await draw();
}
export const refresh = () => draw();
export function leave() { if (root) { root.onclick = null; root.onchange = null; } root = null; }

const matches = (s, q) => !q || norm([s.label, t(s.label), s.group, t(s.group), s.words, t(s.words), s.help ? t(s.help) : '',
  ...(s.options || []).flatMap(o => [o.label, t(o.label)])].join(' ')).includes(q);

async function draw() {
  if (!root) return;
  const body = root.querySelector('.nt-settings-body'), q = norm(query);
  const focus = document.activeElement?.dataset?.focusKey;
  let html = '';
  for (const g of GROUPS) {
    const rows = SETTINGS.filter(s => s.group === g && !s.hidden?.() && matches(s, q));
    const folderRows = g === 'Folders' && pref('folders') && (!q || matches(SETTINGS.find(s => s.name === 'folders'), q));
    if (!rows.length) continue;
    html += `<section class="nt-set-group"><h2 class="nt-section-title">${esc(t(g))}</h2>${rows.map(row).join('')}${folderRows ? await foldersBlock() : ''}</section>`;
  }
  if (!q || norm(t('Language, light or dark, colour themes') + ' language theme dark light colour color idioma tema oscuro claro').includes(q)) {
    html += `<section class="nt-set-group"><h2 class="nt-section-title">${esc(t('Language and look'))}</h2>
      <p class="nt-hint">${esc(t('Language, light or dark, and colour themes are set for all of ClassMap in Make it yours, on the home page.'))}</p>
      <a class="nt-btn nt-btn-ghost nt-set-link" href="/">${esc(t('Go to ClassMap’s home page'))}</a></section>`;
  }
  if (!html) html = `<div class="nt-empty nt-empty-small"><p>${esc(t('No setting matches “{}”.', query.trim()))}</p></div>`;
  body.innerHTML = html;
  if (focus) body.querySelector(`[data-focus-key="${focus}"]`)?.focus();
}

function row(s) {
  if (s.type === 'action') return `<div class="nt-set-row nt-set-action"><span class="nt-set-text"><b>${esc(t(s.label))}</b>${s.help ? `<small>${esc(t(s.help))}</small>` : ''}</span>
    <button type="button" class="nt-btn nt-btn-ghost" data-act="${s.name}" data-focus-key="${s.name}">${esc(t(s.name === 'export' ? 'Export' : s.name === 'oldnotes' ? 'Bring them in' : 'Choose a file'))}</button></div>`;
  const v = pref(s.name), id = 'nt-set-' + s.name;
  if (s.type === 'toggle') {
    const locked = s.locked?.() && v;
    return `<div class="nt-set-row"><label class="nt-switch" for="${id}">
      <span class="nt-set-text"><b>${esc(t(s.label))}</b>${s.help ? `<small>${esc(t(s.help))}</small>` : ''}${locked ? `<small>${esc(t('One kind of note always stays on.'))}</small>` : ''}</span>
      <input type="checkbox" role="switch" id="${id}" data-pref="${s.name}" data-focus-key="${s.name}"${v ? ' checked' : ''}${locked ? ' disabled' : ''}><span class="nt-switch-track" aria-hidden="true"></span>
    </label></div>`;
  }
  return `<fieldset class="nt-set-row nt-set-choice"><legend><b>${esc(t(s.label))}</b>${s.star ? '' : ''}</legend>
    <div class="nt-seg">${s.options.map(o => `<label class="nt-seg-opt"><input type="radio" name="${id}" data-pref="${s.name}" data-focus-key="${s.name}-${o.value}" value="${esc(String(o.value))}"${v === o.value ? ' checked' : ''}><span>${esc(t(o.label))}</span></label>`).join('')}</div>
  </fieldset>`;
}

async function foldersBlock() {
  const names = folderNames(), notes = await listNotes();
  const count = f => notes.filter(n => n.folder === f && !n.archivedAt).length;
  return `<div class="nt-set-folders">
    ${names.length ? `<ul class="nt-rows">${names.map(f => `<li class="nt-row" data-folder="${esc(f)}">
      <span class="nt-kind">${ICONS.folder}</span><span class="nt-row-text"><b data-no-i18n>${esc(f)}</b><small>${esc(count(f) === 1 ? t('1 note') : t('{} notes', count(f)))}</small></span>
      <button type="button" class="nt-icon-btn nt-folder-rename" data-focus-key="fr-${esc(f)}" aria-label="${esc(t('Rename {}', f))}" title="${esc(t('Rename'))}">${ICONS.edit}</button>
      <button type="button" class="nt-icon-btn nt-folder-delete" data-focus-key="fd-${esc(f)}" aria-label="${esc(t('Delete the folder {}', f))}" title="${esc(t('Delete'))}">${ICONS.close}</button>
    </li>`).join('')}</ul>` : `<p class="nt-hint">${esc(t('No folders yet.'))}</p>`}
    <button type="button" class="nt-btn nt-btn-ghost nt-folder-new" data-focus-key="fnew">${ICONS.plus}<span>${esc(t('New folder'))}</span></button>
  </div>`;
}

function change(e) {
  const el = e.target.closest('[data-pref]');
  if (!el) return;
  const s = SETTINGS.find(x => x.name === el.dataset.pref);
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (s.options) v = s.options.find(o => String(o.value) === v)?.value;
  // Drive: turning it on asks Google first (from this tap)
  if (s.name === 'drive') {
    if (!v) { turnOff(); draw(); return; }
    el.checked = false;
    turnOn().then(ok => { if (ok) toast(t('Your notes are in Google Drive now.')); else if (!pref('drive')) toast(t('Google Drive didn’t connect. Try again.')); draw(); });
    return;
  }
  if (!setPref(s.name, v)) { toast(t('That can’t be changed right now.')); }
  draw();
}

async function click(e) {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.act === 'export') { exportNow(b); return; }
  if (b.dataset.act === 'import') { importNow(); return; }
  if (b.dataset.act === 'oldnotes') { bringOld(b); return; }
  const f = b.closest('[data-folder]')?.dataset.folder;
  if (b.matches('.nt-folder-new')) {
    const name = await askText({ title: t('New folder'), label: t('Folder name'), ok: t('Make it') });
    if (name) setFolderNames([...folderNames(), name]);
    draw();
  } else if (b.matches('.nt-folder-rename') && f) {
    const name = await askText({ title: t('Rename {}', f), label: t('Folder name'), value: f, ok: t('Rename') });
    if (!name || name === f) return;
    setFolderNames(folderNames().map(x => (x === f ? name : x)));
    for (const n of (await listNotes()).filter(n => n.folder === f)) await updateNote(n.id, { folder: name }, { touch: false });
    draw();
  } else if (b.matches('.nt-folder-delete') && f) {
    const ok = await openDialog({ title: t('Delete the folder {}?', f), body: `<p>${esc(t('The notes in it stay. They just won’t be in a folder.'))}</p>`,
      actions: [{ label: t('Cancel'), value: false }, { label: t('Delete the folder'), kind: 'danger', value: true }] });
    if (!ok) return;
    setFolderNames(folderNames().filter(x => x !== f));
    for (const n of (await listNotes()).filter(n => n.folder === f)) await updateNote(n.id, { folder: '' }, { touch: false });
    draw();
  }
}

// ── the first-run setup ──
export function openSetup() {
  const starred = SETTINGS.filter(s => s.star);
  const wrap = document.createElement('div');
  wrap.className = 'nt-overlay nt-setup-wrap';
  wrap.innerHTML = `<div class="nt-dialog nt-setup" role="dialog" aria-modal="true" aria-labelledby="ntSetupTitle">
    <div class="nt-setup-head"><img src="/art/wren.webp" width="804" height="728" alt=""><div><h2 id="ntSetupTitle">${esc(t('Set up Notes your way'))}</h2>
      <p>${esc(t('Four quick choices. You can change them any time in Settings.'))}</p></div></div>
    <div class="nt-setup-body">${starred.map(row).join('')}</div>
    <div class="nt-dialog-actions"><button type="button" class="nt-btn nt-btn-ghost nt-setup-skip">${esc(t('Skip'))}</button><button type="button" class="nt-btn nt-btn-primary nt-setup-done">${esc(t('Done'))}</button></div>
  </div>`;
  const before = document.activeElement;
  const finish = () => { markSetupDone(); wrap.remove(); document.removeEventListener('keydown', key, true); before?.focus?.(); dispatchEvent(new CustomEvent('nt-prefs', { detail: { name: 'setup' } })); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); finish(); } };
  wrap.addEventListener('change', e => {
    const el = e.target.closest('[data-pref]');
    if (!el) return;
    const s = SETTINGS.find(x => x.name === el.dataset.pref);
    setPref(s.name, s.options ? s.options.find(o => String(o.value) === el.value)?.value : el.checked);
  });
  wrap.querySelector('.nt-setup-skip').addEventListener('click', finish);
  wrap.querySelector('.nt-setup-done').addEventListener('click', finish);
  document.addEventListener('keydown', key, true);
  document.body.append(wrap);
  wrap.querySelector('input:checked')?.focus();
}

// ── Saving: a backup out, a backup in ──
async function exportNow(b) {
  b.disabled = true;
  toast(t('Getting your notes ready…'), { ms: 20000 });
  try {
    const { exportAll, backupName } = await import('./backup.js');
    const blob = await exportAll();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = backupName();
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast(t('Saved {}', a.download));
  } catch { toast(t('Couldn’t make the backup. Try again.')); }
  finally { b.disabled = false; }
}
function importNow() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.zip,.json,application/zip,application/json';
  input.className = 'nt-import-file';
  input.hidden = true;
  input.addEventListener('change', async () => {
    const f = input.files?.[0];
    input.remove();
    if (!f) return;
    try {
      const { importBackup } = await import('./backup.js');
      const r = await importBackup(f);
      toast(r.added || r.changed ? t('Brought back: {} new, {} updated', r.added, r.changed) : t('Everything in that backup is already here.'));
      if (pref('drive')) sync();
    } catch { toast(t('That isn’t a ClassMap Notes backup.')); }
  });
  document.body.append(input);
  input.click();
}
async function bringOld(b) {
  b.disabled = true;
  toast(t('Bringing in your notes from the old Notes…'), { ms: 60000 });
  try {
    const { moveOver } = await import('./moveover.js');
    const r = await moveOver();
    const n = r.pages + r.boards;
    toast(!n ? t('Everything from the old Notes is already here.') : n === 1 ? t('Brought in 1 note from the old Notes.') : t('Brought in {} notes from the old Notes.', n));
    if (n && pref('drive')) sync();
  } catch { toast(t('Couldn’t bring in the old notes. Try again from Settings → Saving.')); }
  finally { b.disabled = false; }
}

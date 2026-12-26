// ═══════════════════════════════════════════════
//  The new ClassMap Notes: the home screen (#/). Calm on purpose, even after a year of notes:
//    Pinned             what the person pinned, always first (pins never move)
//    Lists in progress  lists with something still to cross off (8, then Show all)
//    Recent             everything else, most recently opened first (12, then Show all)
//  Notes of the same kind with the same name fold into one stack (Sub plan ×5); tapping it lists
//  them (stack.js). Archived notes leave the home screen but search still finds them.
//  Tidy-up (Settings): "Ask me" shows one line about notes not opened for months, with Tidy up and
//  Not now; "Automatic" archives them when Notes opens (main.js).
//  With folders on (Settings), a row of folders filters the screen.
//
//  The bar at the bottom searches as you type (names and what's in the notes). While typing, notes
//  whose names start with it are offered above the bar ("Open your Groceries list"). Enter opens the
//  note with that name, or starts a new page (or list, by the setting); "- " first starts a list.
//  Each card's ⋯: Pin, Rename, Archive, Move to folder (with folders on), Move to the trash (Undo).
//  At the bottom: Archive · Trash · Settings.
// ═══════════════════════════════════════════════
import { t, tn, tk } from './i18n.js';
import { esc, ICONS, toast, openMenu, askText, openDialog, followKeyboard } from './ui.js';
import { listNotes, createNote, updateNote, trashNote, restoreNote } from './store.js';
import { kindName, noteName } from './names.js';
import { norm } from './list.js';
import { pref, folderNames, setFolderNames } from './prefs.js';
import { homeSections, staleNotes, stacks, seen, CAPS } from './tidy.js';
import { openDoc } from './store.js';
import * as B from './board.js';

const PREVIEW_KEY = 'cm-notes-preview-hidden';
const SNOOZE_KEY = 'cm-notes-tidy-snooze';
const SNOOZE = 14 * 24 * 60 * 60 * 1000;
let root = null, query = '', stopKeyboard = null, notesNow = [], trashCount = 0;
const expanded = new Set();     // sections opened with Show all, while Notes is open
let folder = null;
try { folder = sessionStorage.getItem('cm-notes-folder') || null; } catch { /* blocked */ }

export async function show(el) {
  root = el;
  query = '';
  document.title = t('ClassMap Notes (preview)');
  root.innerHTML = `<div class="nt-wrap nt-home"><div class="nt-home-body"></div></div>
    <div class="nt-bar-wrap">
      <div class="nt-chips nt-open-chips" hidden></div>
      <form class="nt-bar" role="search" autocomplete="off">
        <span class="nt-bar-icon" aria-hidden="true">${ICONS.search}</span>
        <input class="nt-bar-input" type="text" enterkeyhint="go" maxlength="120" placeholder="${esc(placeholder())}" aria-label="${esc(placeholder(true))}">
        <button type="submit" class="nt-btn nt-btn-primary nt-bar-go">${ICONS.plus}<span>${esc(t('New page'))}</span></button>
      </form>
    </div>`;
  const form = root.querySelector('.nt-bar'), input = root.querySelector('.nt-bar-input');
  input.addEventListener('input', () => { query = input.value; draw(); });
  input.addEventListener('keydown', e => { if (e.key === 'Escape' && input.value) { input.value = ''; query = ''; draw(); } });
  form.addEventListener('submit', e => { e.preventDefault(); go(input.value); });
  root.querySelector('.nt-open-chips').addEventListener('pointerdown', e => { if (e.target.closest('.nt-chip') && document.activeElement === input) e.preventDefault(); });
  root.onclick = click;
  stopKeyboard = followKeyboard(root.querySelector('.nt-bar-wrap'));
  await draw();
}
export const refresh = () => draw();
export function leave() { stopKeyboard?.(); stopKeyboard = null; if (root) root.onclick = null; root = null; }

function placeholder(long = false) {
  const kind = pref('newKind'), dash = pref('dash') && kind === 'page';
  if (long) return kind === 'list' ? t('Search, or name a new list') : dash ? t('Search, or name a new page. Start with a dash for a list.') : t('Search, or name a new page');
  if (kind === 'list') return t('Search, or name a new list');
  return dash && !matchMedia('(max-width: 700px)').matches ? t('Search, or name a new page (- for a list)') : t('Search, or name a new page');
}

let drawing = 0;
async function draw() {
  if (!root) return;
  const my = ++drawing;
  const [notes, trashed] = await Promise.all([listNotes(), listNotes({ trashed: true })]);
  if (my !== drawing || !root) return;    // a newer draw started meanwhile (typing, or a change): it draws, not this one
  if (!root) return;
  notesNow = notes; trashCount = trashed.length;
  const body = root.querySelector('.nt-home-body');
  const focus = document.activeElement?.dataset?.focusKey;
  const q = norm(wanted(query).name);
  const foldersOn = pref('folders'), names = foldersOn ? folderNames() : [];
  if (folder && !names.includes(folder)) folder = null;
  const archived = notes.filter(n => n.archivedAt).length;
  let html = '';

  let hidden = false;
  try { hidden = localStorage.getItem(PREVIEW_KEY) === '1'; } catch { /* blocked */ }
  if (!hidden && !q) html += `<div class="nt-banner nt-preview" role="note">
      <span class="nt-tag">${esc(t('Preview'))}</span>
      <p>${esc(t('This is the new Notes, still being built. Your notes are still in Notes as usual.'))}</p>
      <span class="nt-banner-actions"><a class="nt-btn nt-btn-ghost nt-open-old" href="/notes/">${esc(t('Open Notes'))}</a></span>
      <button type="button" class="nt-icon-btn nt-preview-x" data-focus-key="px" aria-label="${esc(t('Hide this notice'))}" title="${esc(t('Hide this notice'))}">${ICONS.close}</button>
    </div>`;

  // tidy-up, "Ask me": one calm line
  const months = pref('tidyAfter'), stale = pref('tidy') === 'ask' && !q ? staleNotes(notes, { months }) : [];
  let snoozed = 0;
  try { snoozed = Number(localStorage.getItem(SNOOZE_KEY)) || 0; } catch { /* blocked */ }
  const tidyMsg = stale.length === 1 ? (months === 1 ? t('1 note hasn’t been opened in a month.') : t('1 note hasn’t been opened in {} months.', months))
    : months === 1 ? t('{} notes haven’t been opened in a month.', stale.length) : t('{} notes haven’t been opened in {} months.', stale.length, months);
  if (stale.length && Date.now() - snoozed > SNOOZE) html += `<div class="nt-tidy" role="note">
      <p>${esc(tidyMsg)}</p>
      <span class="nt-tidy-actions"><button type="button" class="nt-btn nt-btn-ghost nt-tidy-go" data-focus-key="tidy">${esc(t('Tidy up'))}</button>
      <button type="button" class="nt-btn nt-btn-ghost nt-tidy-later" data-focus-key="later">${esc(t('Not now'))}</button></span>
    </div>`;

  // folders
  if (names.length && !q) html += `<div class="nt-folders" role="group" aria-label="${esc(t('Folders'))}">
      <button type="button" class="nt-folder-chip" aria-pressed="${!folder}" data-folder="">${esc(t('All'))}</button>
      ${names.map(f => `<button type="button" class="nt-folder-chip" aria-pressed="${folder === f}" data-folder="${esc(f)}" data-no-i18n>${esc(f)}</button>`).join('')}
    </div>`;

  if (q) {
    const hits = notes.filter(n => norm(noteName(n) + ' ' + (n.text || '')).includes(q))
      .sort((a, b) => (!!a.archivedAt - !!b.archivedAt) || (norm(noteName(b)).startsWith(q) - norm(noteName(a)).startsWith(q)) || seen(b) - seen(a));
    // results fold into stacks too (archived ones on their own, after)
    const fold = list => (pref('stacks') ? stacks(list) : list.map(n => ({ key: 'one:' + n.id, notes: [n], top: n })));
    const starts = g => norm(noteName(g.top)).startsWith(q);
    const groups = [...fold(hits.filter(n => !n.archivedAt)).sort((a, b) => starts(b) - starts(a)), ...fold(hits.filter(n => n.archivedAt)).map(g => ({ ...g, archived: true }))];
    html += hits.length ? section(t('Results for “{}”', query.trim()), groups, 'results', true)
      : `<div class="nt-empty nt-empty-small"><p>${esc(wanted(query).kind === 'list' ? t('Nothing matches “{}”. Press Enter to start a list called that.', wanted(query).name) : t('Nothing matches “{}”. Press Enter to start a page called that.', wanted(query).name))}</p></div>`;
  } else if (!notes.filter(n => !n.archivedAt).length) {
    html += `<div class="nt-empty">
      <img src="/art/wren.webp" width="804" height="728" alt="">
      <h1>${esc(t('Nothing here yet'))}</h1>
      <p>${esc(pref('newKind') === 'list' ? t('Type a name below to start a list, like Groceries. Everything stays on this device and works with no internet.')
        : pref('dash') ? t('Type a name below to start a page. Start with a dash for a list, like - Groceries. Everything stays on this device and works with no internet.')
        : t('Type a name below to start a page. Everything stays on this device and works with no internet.'))}</p>
    </div>`;
  } else {
    const s = homeSections(notes, { useStacks: pref('stacks'), folder, show: { pinned: pref('showPinned'), lists: pref('showLists'), recent: pref('showRecent') } });
    if (s.pinned.length) html += section(t('Pinned'), s.pinned, 'pinned');
    if (s.lists.length) html += section(t('Lists in progress'), s.lists, 'lists');
    if (s.recent.length) html += section(t('Recent'), s.recent, 'recent');
    if (!s.pinned.length && !s.lists.length && !s.recent.length) html += `<div class="nt-empty nt-empty-small"><p>${esc(folder ? t('Nothing in this folder yet.') : t('Nothing to show here. Settings → Home decides what shows.'))}</p></div>`;
  }
  html += `<nav class="nt-home-foot" aria-label="${esc(t('More places'))}">
    <a class="nt-foot-link" href="#/archive" data-focus-key="archive">${ICONS.archive}<span>${esc(tk('place:Archive'))}</span>${archived ? `<span class="nt-count">${archived}</span>` : ''}</a>
    <a class="nt-foot-link nt-trash-link" href="#/trash" data-focus-key="trash">${ICONS.trash}<span>${esc(t('Trash'))}</span>${trashCount ? `<span class="nt-count" aria-label="${esc(tn(trashCount, '{} thing', '{} things'))}">${trashCount}</span>` : ''}</a>
    <a class="nt-foot-link" href="#/settings" data-focus-key="settings">${ICONS.gear}<span>${esc(t('Settings'))}</span></a>
  </nav>`;
  body.innerHTML = html;
  root.querySelector('.nt-home').classList.toggle('nt-layout-rows', pref('layout') === 'rows');

  // what Enter will do, and the notes that start with what was typed
  const inp = root.querySelector('.nt-bar-input');
  if (inp.placeholder !== placeholder()) { inp.placeholder = placeholder(); inp.setAttribute('aria-label', placeholder(true)); }
  const w = wanted(query), match = findNote(w);
  const go = root.querySelector('.nt-bar-go');
  go.querySelector('span').textContent = !w.name ? t('New') : match ? t('Open') : w.kind === 'list' ? t('New list') : t('New page');
  if (!w.name) go.setAttribute('aria-haspopup', 'menu'); else go.removeAttribute('aria-haspopup');
  openChips(w, match);
  if (focus) body.querySelector(`[data-focus-key="${focus}"]`)?.focus();
}

function openChips(w, match) {
  const box = root.querySelector('.nt-open-chips'), q = norm(w.name);
  const offer = q ? notesNow.filter(n => (n.kind === 'list' || n.kind === 'page') && n.title && norm(n.title).startsWith(q) && n !== match && (!w.dash || n.kind === 'list'))
    .sort((a, b) => (!!a.archivedAt - !!b.archivedAt) || seen(b) - seen(a)) : [];
  // one per name and kind: the newest of a stack
  const seenKeys = new Set(), picks = [];
  for (const n of offer) { const k = n.kind + norm(n.title); if (!seenKeys.has(k)) { seenKeys.add(k); picks.push(n); } if (picks.length === 3) break; }
  box.innerHTML = picks.map(n => `<button type="button" class="nt-chip nt-open-chip" data-open="${esc(n.id)}">${ICONS[n.kind]}<span>${esc(
    (n.kind === 'list' ? t('Open your {} list', n.title) : t('Open your {} page', n.title)) + (n.archivedAt ? ' · ' + t('archived') : ''))}</span></button>`).join('');
  box.hidden = !picks.length;
}

function section(title, list, key, all = false) {
  const cap = CAPS[key], open = all || expanded.has(key) || !cap || list.length <= cap;
  const shown = open ? list : list.slice(0, cap);
  return `<section class="nt-section nt-sec-${key}">
  <h2 class="nt-section-title">${esc(title)}</h2>
  <ul class="nt-cards">${shown.map(card).join('')}</ul>
  ${!open ? `<button type="button" class="nt-btn nt-btn-ghost nt-show-all" data-sec="${key}" data-focus-key="all-${key}">${esc(t('Show all ({})', list.length))}</button>` : ''}
</section>`;
}

function card(stack) {
  const n = stack.top, list = n.kind === 'list', many = stack.notes.length;
  if (many > 1 && stack.archived) stack = { ...stack, key: 'arch:' + stack.key };
  if (many > 1) {
    const sub = list ? tn(many, '1 list', '{} lists') : tn(many, '1 page', '{} pages');
    return `<li class="nt-card nt-stack" data-stack="${esc(stack.key)}">
      <a class="nt-card-main" href="${stack.archived ? '#/archive' : '#/stack/' + encodeURIComponent(stack.key)}" data-focus-key="s-${esc(stack.key)}">
        <span class="nt-card-top"><span class="nt-kind">${ICONS[n.kind] || ICONS.page}</span><b data-no-i18n>${esc(noteName(n))}</b><span class="nt-stack-count" aria-label="${esc(sub)}">×${many}</span>${n.pinned ? `<span class="nt-pinned" title="${esc(t('Pinned'))}">${ICONS.pin}</span>` : ''}</span>
        <small>${esc(sub)} · ${esc(stack.archived ? t('Archived') : t('newest {}', when(seen(n))))}</small>
      </a>
      ${stack.archived ? '' : `<button type="button" class="nt-icon-btn nt-card-more" data-focus-key="m-${esc(stack.key)}" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t('More for “{}”', noteName(n)))}" title="${esc(t('More'))}">${ICONS.more}</button>`}
    </li>`;
  }
  const sub = list ? (n.total ? (n.left ? tn(n.left, '1 left', '{} left') + ' · ' + tn(n.total, '1 item', '{} items') : t('All done')) : t('Empty list')) : kindName(n);
  const tags = [n.archivedAt ? t('Archived') : '', pref('folders') && n.folder ? n.folder : ''].filter(Boolean);
  const preview = n.preview?.length && pref('layout') !== 'rows' ? `<ul class="nt-card-preview${list ? '' : ' nt-plain'}" data-no-i18n>${n.preview.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : '';
  return `<li class="nt-card" data-id="${esc(n.id)}">
    <a class="nt-card-main" href="#/${esc(n.kind)}/${esc(n.id)}" data-focus-key="c-${esc(n.id)}">
      <span class="nt-card-top"><span class="nt-kind">${ICONS[n.kind] || ICONS.page}</span><b data-no-i18n>${esc(noteName(n))}</b>${n.pinned ? `<span class="nt-pinned" title="${esc(t('Pinned'))}">${ICONS.pin}</span>` : ''}</span>
      <small>${esc(sub)}${tags.map(x => ` · <span class="nt-tagline">${esc(x)}</span>`).join('')}</small>${preview}
    </a>
    <button type="button" class="nt-icon-btn nt-card-more" data-focus-key="m-${esc(n.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t('More for “{}”', noteName(n)))}" title="${esc(t('More'))}">${ICONS.more}</button>
  </li>`;
}

// "today", "yesterday", "Dec 3" — in the person's language
export function when(ms) {
  const d = new Date(ms), now = new Date(), day = 864e5;
  const mid = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((mid(now) - mid(d)) / day);
  if (diff <= 0) return t('today');
  if (diff === 1) return t('yesterday');
  const lang = document.documentElement.lang || 'en';
  return d.toLocaleDateString(lang, d.getFullYear() === now.getFullYear() ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
}

// What the bar would start: "- Groceries" is a list called Groceries (with the dash shortcut on);
// otherwise the kind new notes start as
function wanted(typed) {
  const m = pref('dash') ? String(typed).match(/^\s*[-–—•*]\s*(.*)$/) : null;
  return m ? { kind: 'list', name: m[1].trim(), dash: true } : { kind: pref('newKind'), name: String(typed).trim(), dash: false };
}
// a note whose name is exactly what was typed (any case, any accents), newest first, archived last;
// with a dash, only a list
const findNote = ({ name, kind, dash }) => {
  const q = norm(name);
  if (!q) return null;
  const same = notesNow.filter(n => (n.kind === 'list' || n.kind === 'page') && norm(n.title) === q)
    .sort((a, b) => (!!a.archivedAt - !!b.archivedAt) || seen(b) - seen(a));
  return same.find(n => n.kind === kind) || (dash ? null : same[0]) || null;
};

async function openNote(n) {
  if (n.archivedAt) { await updateNote(n.id, { archivedAt: 0 }, { touch: false }); toast(t('“{}” is back from the archive', noteName(n))); }
  location.hash = `#/${n.kind}/${n.id}`;
}

async function go(typed) {
  const w = wanted(typed);
  if (!w.name) { plusMenu(); return; }
  const found = findNote(w);
  try {
    if (found) { await openNote(found); return; }
    const n = await createNote({ kind: w.kind, title: w.name });
    if (pref('folders') && folder) await updateNote(n.id, { folder }, { touch: false });
    location.hash = `#/${n.kind}/${n.id}?new`;
  } catch { toast(t('Couldn’t save: this browser is blocking storage')); }
}

async function click(e) {
  const x = e.target.closest('.nt-preview-x');
  if (x) { try { localStorage.setItem(PREVIEW_KEY, '1'); } catch { /* blocked */ } draw(); return; }
  const chip = e.target.closest('[data-open]');
  if (chip) { const n = notesNow.find(y => y.id === chip.dataset.open); if (n) openNote(n); return; }
  const all = e.target.closest('.nt-show-all');
  if (all) { expanded.add(all.dataset.sec); draw(); return; }
  const f = e.target.closest('.nt-folder-chip');
  if (f) { folder = f.dataset.folder || null; try { sessionStorage.setItem('cm-notes-folder', folder || ''); } catch { /* blocked */ } draw(); return; }
  if (e.target.closest('.nt-tidy-later')) { try { localStorage.setItem(SNOOZE_KEY, String(Date.now())); } catch { /* blocked */ } draw(); return; }
  if (e.target.closest('.nt-tidy-go')) { tidyUp(); return; }
  const more = e.target.closest('.nt-card-more');
  if (!more) return;
  const stackKey = more.closest('[data-stack]')?.dataset.stack;
  if (stackKey) { stackMenu(more, stackKey); return; }
  const id = more.closest('[data-id]').dataset.id, n = notesNow.find(y => y.id === id);
  if (n) noteMenu(more, n);
}

// the ⋯ of one note (the stack screen uses it too)
export function noteMenu(anchor, n, { after } = {}) {
  const id = n.id;
  openMenu(anchor, [
    { label: n.pinned ? t('Unpin') : t('Pin to the top'), icon: ICONS.pin, run: () => updateNote(id, { pinned: !n.pinned }, { touch: false }) },
    { label: t('Rename'), icon: ICONS.edit, run: async () => {
      const name = await askText({ title: t('Rename'), label: t('Name'), value: n.title, ok: t('Rename') });
      if (name) await updateNote(id, { title: name }, { touch: false });
    } },
    ...(pref('folders') ? [{ label: t('Move to a folder'), icon: ICONS.folder, run: () => moveToFolder([n]) }] : []),
    n.archivedAt
      ? { label: t('Take out of the archive'), icon: ICONS.archive, run: () => updateNote(id, { archivedAt: 0 }, { touch: false }) }
      : { label: t('Archive'), icon: ICONS.archive, run: async () => {
        await updateNote(id, { archivedAt: Date.now(), pinned: false }, { touch: false });
        toast(t('“{}” is in the archive', noteName(n)), { actions: [{ label: t('Undo'), run: () => updateNote(id, { archivedAt: 0, pinned: !!n.pinned }, { touch: false }) }] });
        after?.();
      } },
    { sep: true },
    { label: t('Move to the trash'), icon: ICONS.trash, kind: 'danger', run: async () => {
      await trashNote(id);
      toast(t('“{}” is in the trash', noteName(n)), { actions: [{ label: t('Undo'), run: () => restoreNote(id) }] });
      after?.();
    } },
  ], { label: noteName(n) });
}

function stackMenu(anchor, key) {
  const notes = notesNow.filter(n => !n.archivedAt && !n.trashedAt && (n.kind + ':' + norm(n.title)) === key).sort((a, b) => seen(b) - seen(a));
  if (!notes.length) return;
  const name = noteName(notes[0]);
  openMenu(anchor, [
    { label: t('Open the newest'), icon: ICONS[notes[0].kind], run: () => { location.hash = `#/${notes[0].kind}/${notes[0].id}`; } },
    ...(pref('folders') ? [{ label: t('Move all to a folder'), icon: ICONS.folder, run: () => moveToFolder(notes) }] : []),
    { label: t('Archive all but the newest'), icon: ICONS.archive, run: async () => {
      const old = notes.slice(1), at = Date.now();
      for (const n of old) await updateNote(n.id, { archivedAt: at, pinned: false }, { touch: false });
      toast(old.length === 1 ? t('Archived 1 older “{}”', name) : t('Archived {} older “{}”', old.length, name), {
        actions: [{ label: t('Undo'), run: async () => { for (const n of old) await updateNote(n.id, { archivedAt: 0, pinned: !!n.pinned }, { touch: false }); } }] });
    } },
  ], { label: name });
}

// tidy-up, "Ask me": which of the old notes go to the archive (all of them ticked)
async function tidyUp() {
  const months = pref('tidyAfter'), stale = staleNotes(notesNow, { months }).sort((a, b) => seen(a) - seen(b));
  if (!stale.length) return;
  const body = `<p>${esc(months === 1 ? t('Not opened in a month. They go to the archive, where search still finds them.') : t('Not opened in {} months. They go to the archive, where search still finds them.', months))}</p>
    <ul class="nt-tidy-list">${stale.map(n => `<li><label class="nt-tick"><input type="checkbox" checked value="${esc(n.id)}"><span data-no-i18n>${esc(noteName(n))}</span><small>${esc(when(seen(n)))}</small></label></li>`).join('')}</ul>`;
  let picked = stale.map(n => n.id);
  const p = openDialog({ title: t('Tidy up'), body, actions: [{ label: t('Cancel'), value: false }, { label: tn(stale.length, 'Archive 1', 'Archive {}'), kind: 'primary', value: true }] });
  const dlg = document.querySelector('.nt-dialog');
  dlg.addEventListener('change', () => {
    picked = [...dlg.querySelectorAll('.nt-tidy-list input:checked')].map(i => i.value);
    const b = dlg.querySelector('.nt-btn-primary');
    b.textContent = tn(picked.length, 'Archive 1', 'Archive {}');
    b.disabled = !picked.length;
  });
  if (!(await p) || !picked.length) return;
  const at = Date.now();
  for (const id of picked) await updateNote(id, { archivedAt: at }, { touch: false });
  try { localStorage.setItem(SNOOZE_KEY, String(Date.now())); } catch { /* blocked */ }
  toast(tn(picked.length, 'Moved 1 note to the archive', 'Moved {} notes to the archive'), { actions: [
    { label: t('Undo'), run: async () => { for (const id of picked) await updateNote(id, { archivedAt: 0 }, { touch: false }); } },
    { label: t('Open Archive'), run: () => { location.hash = '#/archive'; } },
  ] });
}

// folders: pick one, or make a new one
export async function moveToFolder(notes) {
  const names = folderNames(), now = notes.length === 1 ? notes[0].folder || '' : null;
  const body = `<div class="nt-folder-pick" role="radiogroup" aria-label="${esc(t('Folders'))}">
    <label class="nt-tick"><input type="radio" name="nt-f" value=""${now === '' ? ' checked' : ''}><span>${esc(t('No folder'))}</span></label>
    ${names.map(f => `<label class="nt-tick"><input type="radio" name="nt-f" value="${esc(f)}"${now === f ? ' checked' : ''}><span data-no-i18n>${esc(f)}</span></label>`).join('')}
    <label class="nt-tick nt-tick-new"><input type="radio" name="nt-f" value="__new"${!names.length ? ' checked' : ''}><span>${esc(t('New folder'))}</span></label>
    <input type="text" class="nt-input nt-new-folder" maxlength="40" placeholder="${esc(t('Folder name'))}" aria-label="${esc(t('Folder name'))}"${names.length ? ' hidden' : ''}>
  </div>`;
  const p = openDialog({ title: notes.length === 1 ? t('Move “{}” to a folder', noteName(notes[0])) : t('Move to a folder'), body, actions: [{ label: t('Cancel'), value: false }, { label: t('Move'), kind: 'primary', value: true }] });
  const dlg = document.querySelector('.nt-dialog'), nameBox = dlg.querySelector('.nt-new-folder');
  let choice = dlg.querySelector('input[name="nt-f"]:checked')?.value ?? '', typed = '';
  dlg.addEventListener('change', e => { if (e.target.name === 'nt-f') { choice = e.target.value; nameBox.hidden = choice !== '__new'; if (!nameBox.hidden) nameBox.focus(); } });
  nameBox.addEventListener('input', () => { typed = nameBox.value; });
  if (!(await p)) return;
  let target = choice;
  if (choice === '__new') {
    target = typed.trim();
    if (!target) return;
    target = setFolderNames([...names, target]).find(f => f.toLowerCase() === target.toLowerCase()) || target;
  }
  for (const n of notes) await updateNote(n.id, { folder: target }, { touch: false });
  toast(target ? t('Moved to {}', target) : t('Taken out of its folder'));
}

// The + menu (the bar's button with nothing typed): the kinds of note that are on
function plusMenu() {
  const b = root.querySelector('.nt-bar-go');
  const items = [
    pref('kindPage') && { label: t('New page'), icon: ICONS.page, run: () => start('page') },
    pref('kindList') && { label: t('New list'), icon: ICONS.list, run: () => start('list') },
    pref('kindBoard') && { label: t('New board…'), icon: ICONS.board, run: pickBoard },
  ].filter(Boolean);
  openMenu(b, items, { label: t('New') });
}
async function start(kind, title = '') {
  try {
    const n = await createNote({ kind, title });
    if (pref('folders') && folder) await updateNote(n.id, { folder }, { touch: false });
    location.hash = `#/${kind}/${n.id}?new`;
    return n;
  } catch { toast(t('Couldn’t save: this browser is blocking storage')); return null; }
}

// A new board: blank, or one of the five templates (as in Slides)
export async function pickBoard() {
  const mini = tpl => {
    const items = B.templateItems(tpl.id, s => s);
    const fill = { yellow: '#FFE873', pink: '#FFB8CB', blue: '#AEDBFF', green: '#BDEDAC', orange: '#FFC891', purple: '#D9C2FF' };
    const col = { ink: 'currentColor', teal: '#0E8A9E', coral: '#F25F6B', green: '#3BA55C', amber: '#F5A524', white: '#fff' };
    return `<svg viewBox="0 0 ${B.W} ${B.H}" aria-hidden="true">${items.map(i => {
      if (i.type === 'sticky') return `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="16" fill="${fill[i.color]}"/>`;
      if (i.type === 'text') return `<rect x="${i.align === 'center' ? i.x + i.w / 2 - 300 : i.x}" y="${i.y + 10}" width="${i.size === 'p' ? 900 : 600}" height="${i.size === 'h1' ? 60 : 36}" rx="18" fill="currentColor" opacity="${i.size === 'h1' ? 0.7 : 0.4}"/>`;
      if (i.type === 'shape' && i.shape === 'ellipse') return `<ellipse cx="${i.x + i.w / 2}" cy="${i.y + i.h / 2}" rx="${i.w / 2}" ry="${i.h / 2}" fill="${col[i.color]}" opacity="${i.op}"/>`;
      if (i.type === 'shape' && i.shape === 'line') return `<line x1="${i.x}" y1="${i.y}" x2="${i.x + i.w}" y2="${i.y + i.h}" stroke="currentColor" stroke-width="14"/>`;
      if (i.type === 'shape') return `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" rx="40" fill="${i.fill ? col[i.color] : 'none'}" opacity="${i.fill ? i.op : 1}" stroke="${i.fill ? 'none' : 'currentColor'}" stroke-width="12"${i.dash ? ' stroke-dasharray="40 26"' : ''}/>`;
      return '';
    }).join('')}</svg>`;
  };
  const body = `<div class="nt-tpl-grid">${B.TEMPLATES.map(x => `<button type="button" class="nt-tpl" data-tpl="${x.id}"><span class="nt-tpl-pic">${mini(x)}</span><b>${esc(t(x.name))}</b><small>${esc(t(x.sub))}</small></button>`).join('')}</div>`;
  let picked = null;
  const p = openDialog({ title: t('New board'), body, actions: [{ label: t('Cancel'), value: null }] });
  const dlg = document.querySelector('.nt-dialog');
  dlg.classList.add('nt-dialog-wide');
  dlg.addEventListener('click', e => { const c = e.target.closest('[data-tpl]'); if (c) { picked = c.dataset.tpl; dlg.querySelector('.nt-dialog-x').click(); } });
  await p;
  if (!picked) return;
  const tpl = B.TEMPLATES.find(x => x.id === picked);
  const n = await createNote({ kind: 'board', title: tpl.id === 'blank' ? '' : t(tpl.name) }).catch(() => null);
  if (!n) { toast(t('Couldn’t save: this browser is blocking storage')); return; }
  const items = B.templateItems(tpl.id, s => t(s));
  if (items.length) {
    const hh = await openDoc(n.id);
    B.addMany(hh.doc, items);
    await updateNote(n.id, B.boardSummary(hh.doc), { touch: false });
    await hh.close();
  }
  if (pref('folders') && folder) await updateNote(n.id, { folder }, { touch: false });
  location.hash = `#/board/${n.id}${tpl.id === 'blank' ? '?new' : ''}`;
}

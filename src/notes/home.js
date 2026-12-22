// ═══════════════════════════════════════════════
//  The new ClassMap Notes: the home screen (#/).
//    Pinned             what the person pinned, always first
//    Lists in progress  lists with something still to cross off (or nothing on them yet)
//    Recent             everything else, most recently opened first
//  The bar at the bottom searches as you type (names and what's in the notes). Enter opens the
//  note with that name, or starts a new page when there isn't one (N2). Starting with "- " starts a
//  list instead (Groceries → a page, - Groceries → a list). Settings (N3) can make lists the default. Each card's ⋯ has Pin, Rename
//  and Move to the trash (with Undo).
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { esc, ICONS, toast, openMenu, askText, followKeyboard } from './ui.js';
import { listNotes, createNote, updateNote, trashNote, restoreNote } from './store.js';
import { kindName, noteName } from './names.js';
import { norm } from './list.js';
import { pref } from './prefs.js';

const PREVIEW_KEY = 'cm-notes-preview-hidden';
const RECENT_MAX = 12;
let root = null, query = '', stopKeyboard = null, notesNow = [], trashCount = 0;

export async function show(el) {
  root = el;
  query = '';
  document.title = t('ClassMap Notes (preview)');
  root.innerHTML = `<div class="nt-wrap nt-home"><div class="nt-home-body"></div></div>
    <div class="nt-bar-wrap">
      <form class="nt-bar" role="search" autocomplete="off">
        <span class="nt-bar-icon" aria-hidden="true">${ICONS.search}</span>
        <input class="nt-bar-input" type="text" enterkeyhint="go" maxlength="120" placeholder="${esc(matchMedia('(max-width: 700px)').matches ? t('Search, or name a new page') : t('Search, or name a new page (- for a list)'))}" aria-label="${esc(t('Search, or name a new page. Start with a dash for a list.'))}">
        <button type="submit" class="nt-btn nt-btn-primary nt-bar-go">${ICONS.plus}<span>${esc(t('New list'))}</span></button>
      </form>
    </div>`;
  const form = root.querySelector('.nt-bar'), input = root.querySelector('.nt-bar-input');
  input.addEventListener('input', () => { query = input.value; draw(); });
  input.addEventListener('keydown', e => { if (e.key === 'Escape' && input.value) { input.value = ''; query = ''; draw(); } });
  form.addEventListener('submit', e => { e.preventDefault(); go(input.value); });
  root.onclick = click;
  stopKeyboard = followKeyboard(root.querySelector('.nt-bar-wrap'));
  await draw();
}
export const refresh = () => draw();
export function leave() { stopKeyboard?.(); stopKeyboard = null; if (root) root.onclick = null; root = null; }

const isLive = n => n.kind === 'list' && !(n.total > 0 && n.left === 0);
const seen = n => n.openedAt || n.updatedAt || 0;

async function draw() {
  if (!root) return;
  const [notes, trashed] = await Promise.all([listNotes(), listNotes({ trashed: true })]);
  if (!root) return;
  notesNow = notes; trashCount = trashed.length;
  const body = root.querySelector('.nt-home-body');
  const focus = document.activeElement?.dataset?.focusKey;
  const q = norm(wanted(query).name);
  let html = '';
  let hidden = false;
  try { hidden = localStorage.getItem(PREVIEW_KEY) === '1'; } catch { /* blocked */ }
  if (!hidden && !q) html += `<div class="nt-banner nt-preview" role="note">
      <span class="nt-tag">${esc(t('Preview'))}</span>
      <p>${esc(t('This is the new Notes, still being built. Your notes are still in Notes as usual.'))}</p>
      <span class="nt-banner-actions"><a class="nt-btn nt-btn-ghost nt-open-old" href="/notes/">${esc(t('Open Notes'))}</a></span>
      <button type="button" class="nt-icon-btn nt-preview-x" data-focus-key="px" aria-label="${esc(t('Hide this notice'))}" title="${esc(t('Hide this notice'))}">${ICONS.close}</button>
    </div>`;

  if (q) {
    const hits = notes.filter(n => norm(noteName(n) + ' ' + (n.text || '')).includes(q))
      .sort((a, b) => (norm(noteName(b)).startsWith(q) - norm(noteName(a)).startsWith(q)) || seen(b) - seen(a));
    html += hits.length ? section(t('Results for “{}”', query.trim()), hits, 'results')
      : `<div class="nt-empty nt-empty-small"><p>${esc(t('Nothing matches “{}”. Press Enter to start a list called that.', query.trim()))}</p></div>`;
  } else if (!notes.length) {
    html += `<div class="nt-empty">
      <img src="/art/wren.webp" width="804" height="728" alt="">
      <h1>${esc(t('Nothing here yet'))}</h1>
      <p>${esc(t('Type a name below to start a page. Start with a dash for a list, like - Groceries. Everything stays on this device and works with no internet.'))}</p>
    </div>`;
  } else {
    const pinned = notes.filter(n => n.pinned).sort((a, b) => seen(b) - seen(a));
    const live = notes.filter(n => !n.pinned && isLive(n)).sort((a, b) => b.updatedAt - a.updatedAt);
    const recent = notes.filter(n => !n.pinned && !isLive(n)).sort((a, b) => seen(b) - seen(a)).slice(0, RECENT_MAX);
    if (pinned.length) html += section(t('Pinned'), pinned, 'pinned');
    if (live.length) html += section(t('Lists in progress'), live, 'lists');
    if (recent.length) html += section(t('Recent'), recent, 'recent');
  }
  html += `<a class="nt-trash-link" href="#/trash" data-focus-key="trash">${ICONS.trash}<span>${esc(t('Trash'))}</span>${trashCount ? `<span class="nt-count" aria-label="${esc(tn(trashCount, '{} thing', '{} things'))}">${trashCount}</span>` : ''}</a>`;
  body.innerHTML = html;
  // the bar's button says what Enter will do
  const w = wanted(query), match = findNote(w), kind = w.kind;
  root.querySelector('.nt-bar-go span').textContent = match ? t('Open') : kind === 'list' ? t('New list') : t('New page');
  if (focus) body.querySelector(`[data-focus-key="${focus}"]`)?.focus();
}

const section = (title, notes, key) => `<section class="nt-section nt-sec-${key}">
  <h2 class="nt-section-title">${esc(title)}</h2>
  <ul class="nt-cards">${notes.map(card).join('')}</ul>
</section>`;

function card(n) {
  const list = n.kind === 'list';
  const sub = list ? (n.total ? (n.left ? tn(n.left, '1 left', '{} left') + ' · ' + tn(n.total, '1 item', '{} items') : t('All done')) : t('Empty list')) : kindName(n);
  const preview = n.preview?.length ? `<ul class="nt-card-preview${list ? '' : ' nt-plain'}" data-no-i18n>${n.preview.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : '';
  return `<li class="nt-card" data-id="${esc(n.id)}">
    <a class="nt-card-main" href="#/${esc(n.kind)}/${esc(n.id)}" data-focus-key="c-${esc(n.id)}">
      <span class="nt-card-top"><span class="nt-kind">${ICONS[n.kind] || ICONS.page}</span><b data-no-i18n>${esc(noteName(n))}</b>${n.pinned ? `<span class="nt-pinned" title="${esc(t('Pinned'))}">${ICONS.pin}</span>` : ''}</span>
      <small>${esc(sub)}</small>${preview}
    </a>
    <button type="button" class="nt-icon-btn nt-card-more" data-focus-key="m-${esc(n.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t('More for “{}”', noteName(n)))}" title="${esc(t('More'))}">${ICONS.more}</button>
  </li>`;
}

// What the bar would start: "- Groceries" is a list called Groceries; otherwise the usual kind
function wanted(typed) {
  const m = String(typed).match(/^\s*[-–—•*]\s*(.*)$/);
  return m ? { kind: 'list', name: m[1].trim(), dash: true } : { kind: pref('newKind'), name: String(typed).trim(), dash: false };
}
// a note whose name is exactly what was typed (any case, any accents); with a dash, only a list
const findNote = ({ name, kind, dash }) => {
  const q = norm(name);
  if (!q) return null;
  const same = notesNow.filter(n => (n.kind === 'list' || n.kind === 'page') && norm(n.title) === q);
  return same.find(n => n.kind === kind) || (dash ? null : same[0]) || null;
};

async function go(typed) {
  const w = wanted(typed);
  if (!w.name) { root.querySelector('.nt-bar-input').focus(); return; }
  const found = findNote(w);
  try {
    const n = found || await createNote({ kind: w.kind, title: w.name });
    location.hash = `#/${n.kind}/${n.id}${found ? '' : '?new'}`;
  } catch { toast(t('Couldn’t save: this browser is blocking storage')); }
}

async function click(e) {
  const x = e.target.closest('.nt-preview-x');
  if (x) { try { localStorage.setItem(PREVIEW_KEY, '1'); } catch { /* blocked */ } draw(); return; }
  const more = e.target.closest('.nt-card-more');
  if (!more) return;
  const id = more.closest('[data-id]').dataset.id, n = notesNow.find(x => x.id === id);
  if (!n) return;
  openMenu(more, [
    { label: n.pinned ? t('Unpin') : t('Pin to the top'), icon: ICONS.pin, run: () => updateNote(id, { pinned: !n.pinned }, { touch: false }) },
    { label: t('Rename'), icon: ICONS.edit, run: async () => {
      const name = await askText({ title: t('Rename'), label: t('Name'), value: n.title, ok: t('Rename') });
      if (name) await updateNote(id, { title: name }, { touch: false });
    } },
    { sep: true },
    { label: t('Move to the trash'), icon: ICONS.trash, kind: 'danger', run: async () => {
      await trashNote(id);
      toast(t('“{}” is in the trash', noteName(n)), { actions: [{ label: t('Undo'), run: () => restoreNote(id) }] });
    } },
  ], { label: noteName(n) });
}

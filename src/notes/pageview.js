// ═══════════════════════════════════════════════
//  The new ClassMap Notes: a page (#/page/<id>).
//    • The name at the top, then the writing (editor.js). Enter in the name goes to the writing.
//    • The toolbar: heading size, bold, italic, bullets, numbers, checklist, picture, table, undo
//      and redo. On a phone it sits above the keyboard. Inside a table, a table button adds and
//      removes rows and columns. Inside a checklist, "Make it a list" turns it into a list
//      (with what's crossed off), and leaves a link to it in the page.
//    • Pictures: the picture button, the / menu, pasting or dropping. They're made smaller first
//      (at most 1,800 px) and kept on this device with the page.
//    • ⋯: Print, Pin, Move to the trash. Printing shows only the name and the writing.
//  A page opened and left with no name and nothing in it is deleted on the way out.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { esc, ICONS, toast, openMenu, followKeyboard } from './ui.js';
import { getNote, updateNote, openDoc, createNote, trashNote, restoreNote, deleteForever, saveFile } from './store.js';
import { noteName } from './names.js';
import { createEditor, BLOCKS } from './editor.js';
import { pageSummary, pageIsEmpty, checklistItems } from './page.js';
import { pref } from './prefs.js';
import * as L from './list.js';
import * as B from './board.js';
import { grabIntoPage, sendToSlides } from './connect.js';

const MAX_SIDE = 1800;
let root = null, id = null, note = null, h = null, doc = null, editor = null;
let summaryTimer = 0, stopKeyboard = null, leaving = false;

export async function show(el, noteId, { fresh = false } = {}) {
  root = el; id = noteId; leaving = false;
  note = await getNote(id).catch(() => null);
  if (!note || note.trashedAt || note.kind !== 'page') { gone(); return; }
  try { h = await openDoc(id); } catch { gone(); return; }
  if (root !== el || id !== noteId) { h.close(); return; }
  doc = h.doc;
  updateNote(id, { openedAt: Date.now() }, { touch: false }).catch(() => {});
  document.title = noteName(note) + ' — ' + t('ClassMap Notes');
  shell();
  editor = createEditor(root.querySelector('.nt-page-body'), doc, {
    placeholder: t('Start writing, or type / for headings, checklists, tables and pictures'),
    onPicture: files => (files?.length ? addPictures(files) : root.querySelector('.nt-file').click()),
    onGrab: () => grabIntoPage(editor, id),
    onChange: () => { clearTimeout(summaryTimer); const d = doc, nid = id; summaryTimer = setTimeout(() => { summaryTimer = 0; saveSummary(nid, d); }, 400); },
    onSelection: tools,
  });
  root.querySelector('.nt-page-body').addEventListener('click', followLink);
  tools();
  if (fresh) root.querySelector('.nt-title').focus();
}

export function refresh() {
  if (!root || !id) return;
  getNote(id).then(n => {
    if (!root || !n) return;
    if (n.trashedAt) { if (!leaving) location.hash = '#/'; return; }
    const was = note; note = n;
    const title = root.querySelector('.nt-title');
    if (title && document.activeElement !== title && was.title !== n.title) { title.value = n.title; root.querySelector('.nt-print-title').textContent = noteName(n); }
  }).catch(() => {});
}

export async function leave() {
  stopKeyboard?.(); stopKeyboard = null;
  const wasId = id, wasDoc = doc, handle = h, wasNote = note, ed = editor;
  root = null; id = null; h = null; doc = null; editor = null;
  if (!handle) return;
  ed?.destroy();
  if (summaryTimer) { clearTimeout(summaryTimer); summaryTimer = 0; }
  await saveSummary(wasId, wasDoc);
  const empty = pageIsEmpty(wasDoc);
  await handle.close();
  if (empty && !(wasNote?.title || '').trim() && !leaving) {
    const n = await getNote(wasId).catch(() => null);
    if (n && !n.title && !n.trashedAt) { await trashNote(wasId); await deleteForever(wasId); }
  }
}

const saveSummary = (nid, d) => updateNote(nid, pageSummary(d), { touch: false }).catch(() => {});

function gone() {
  root.innerHTML = `<div class="nt-wrap"><div class="nt-empty nt-empty-small">
    <p>${esc(t('This page isn’t on this device any more.'))}</p>
    <a class="nt-btn nt-btn-ghost" href="#/">${ICONS.back}<span>${esc(t('Back to Notes'))}</span></a></div></div>`;
  id = null;
}

const TOOLS = [
  { key: 'style', icon: ICONS.blk_h2, label: 'Text style' },
  { key: 'bold', icon: ICONS.bold, label: 'Bold', run: c => c.toggleBold(), active: e => e.isActive('bold') },
  { key: 'italic', icon: ICONS.italic, label: 'Italic', run: c => c.toggleItalic(), active: e => e.isActive('italic') },
  { key: 'bullets', icon: ICONS.blk_bullets, label: 'Bulleted list', run: c => c.toggleBulletList(), active: e => e.isActive('bulletList') },
  { key: 'numbers', icon: ICONS.blk_numbers, label: 'Numbered list', run: c => c.toggleOrderedList(), active: e => e.isActive('orderedList') },
  { key: 'check', icon: ICONS.blk_check, label: 'Checklist', run: c => c.toggleTaskList(), active: e => e.isActive('taskList') },
  { key: 'picture', icon: ICONS.blk_picture, label: 'Picture' },
  { key: 'table', icon: ICONS.blk_table, label: 'Table', run: c => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }) },
  { key: 'tablemenu', icon: ICONS.tablemenu, label: 'Rows and columns', only: e => e.isActive('table') },
  { key: 'tolist', icon: ICONS.list, label: 'Make it a list', text: true, only: e => e.isActive('taskList') },
  { sep: true },
  { key: 'undo', icon: ICONS.undo, label: 'Undo', run: c => c.undo(), can: e => e.can().undo() },
  { key: 'redo', icon: ICONS.redo, label: 'Redo', run: c => c.redo(), can: e => e.can().redo() },
];

function shell() {
  root.innerHTML = `<div class="nt-wrap nt-page-screen">
      <div class="nt-list-head nt-page-head">
        <a class="nt-icon-btn nt-back" href="#/" aria-label="${esc(t('Back to Notes'))}" title="${esc(t('Back to Notes'))}">${ICONS.back}</a>
        <input class="nt-title" type="text" maxlength="120" enterkeyhint="next" value="${esc(note.title)}" placeholder="${esc(t('Untitled page'))}" aria-label="${esc(t('Page name'))}" data-no-i18n>
        <button type="button" class="nt-icon-btn nt-page-more" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t('Page options'))}" title="${esc(t('Page options'))}">${ICONS.more}</button>
      </div>
      <h1 class="nt-print-title" data-no-i18n>${esc(noteName(note))}</h1>
      <div class="nt-toolbar-wrap"><div class="nt-toolbar" role="toolbar" aria-label="${esc(t('Formatting'))}">
        ${TOOLS.map(x => x.sep ? '<span class="nt-tool-sep" aria-hidden="true"></span>'
          : `<button type="button" class="nt-tool${x.text ? ' nt-tool-text' : ''}" data-tool="${x.key}" aria-label="${esc(t(x.label))}" title="${esc(t(x.label))}"${x.run && x.active ? ' aria-pressed="false"' : ''}${x.key === 'style' || x.key === 'tablemenu' ? ' aria-haspopup="menu" aria-expanded="false"' : ''}>${x.icon}${x.text ? `<span>${esc(t(x.label))}</span>` : ''}</button>`).join('')}
      </div></div>
      <div class="nt-page-body"></div>
      <input type="file" class="nt-file" accept="image/*" multiple hidden>
    </div>`;
  const title = root.querySelector('.nt-title');
  title.addEventListener('change', () => rename(title.value));
  title.addEventListener('keydown', e => { if (e.key === 'Enter' && editor) { e.preventDefault(); editor.view.focus(); editor.commands.focus('start'); } });
  root.querySelector('.nt-file').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addPictures(f); });
  const bar = root.querySelector('.nt-toolbar');
  // the toolbar never takes the cursor (or a phone's keyboard) away from the writing
  bar.addEventListener('pointerdown', e => { if (e.target.closest('.nt-tool')) e.preventDefault(); });
  bar.addEventListener('click', e => { const b = e.target.closest('.nt-tool'); if (b && !b.disabled) tool(b); });
  root.querySelector('.nt-page-more').addEventListener('click', e => menu(e.currentTarget));
  stopKeyboard = followKeyboard(root.querySelector('.nt-toolbar-wrap'));
}

// the toolbar shows what's on where the cursor is
function tools() {
  if (!root || !editor) return;
  for (const x of TOOLS) {
    if (x.sep) continue;
    const b = root.querySelector(`[data-tool="${x.key}"]`);
    if (!b) continue;
    if (x.only) b.hidden = !x.only(editor);
    if (x.active) b.setAttribute('aria-pressed', String(!!x.active(editor)));
    if (x.can) b.disabled = !x.can(editor);
  }
  const lvl = [1, 2, 3].find(l => editor.isActive('heading', { level: l }));
  root.querySelector('[data-tool="style"]').innerHTML = lvl ? ICONS['blk_h' + lvl] : ICONS.blk_text;
}

function tool(b) {
  const key = b.dataset.tool, x = TOOLS.find(y => y.key === key);
  if (key === 'picture') { root.querySelector('.nt-file').click(); return; }
  if (key === 'style') {
    const items = BLOCKS.filter(k => ['text', 'h1', 'h2', 'h3'].includes(k.key));
    const on = k => (k.key === 'text' ? editor.isActive('paragraph') : editor.isActive('heading', { level: +k.key[1] }));
    openMenu(b, items.map(k => ({ label: t(k.label), icon: ICONS['blk_' + k.key], checked: on(k), run: () => { editor.view.focus(); k.run(editor.chain().focus()).run(); } })), { label: t('Text style') });
    return;
  }
  if (key === 'tablemenu') { tableMenu(b); return; }
  if (key === 'tolist') { makeList(); return; }
  x.run(editor.chain().focus()).run();
  tools();
}

function tableMenu(b) {
  const go = f => () => { editor.view.focus(); f(editor.chain().focus()).run(); };
  openMenu(b, [
    { label: t('Add a row below'), run: go(c => c.addRowAfter()) },
    { label: t('Add a row above'), run: go(c => c.addRowBefore()) },
    { label: t('Add a column to the right'), run: go(c => c.addColumnAfter()) },
    { label: t('Add a column to the left'), run: go(c => c.addColumnBefore()) },
    { sep: true },
    { label: t('Header row'), checked: editor.isActive('tableHeader'), run: go(c => c.toggleHeaderRow()) },
    { sep: true },
    { label: t('Delete this row'), run: go(c => c.deleteRow()) },
    { label: t('Delete this column'), run: go(c => c.deleteColumn()) },
    { label: t('Delete the table'), kind: 'danger', run: go(c => c.deleteTable()) },
  ], { label: t('Rows and columns') });
}

// links: a link to another note opens it here; any other opens in a new tab
function followLink(e) {
  const a = e.target.closest('a[href]');
  if (!a) return;
  e.preventDefault();
  const href = a.getAttribute('href');
  if (href.startsWith('#/')) location.hash = href;
  else if (/^https?:\/\//i.test(href)) window.open(href, '_blank', 'noopener,noreferrer');
}

// ── pictures ──
async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 1.5e6 && /^image\/(jpeg|png|webp|gif)$/.test(file.type)) { bmp.close?.(); return file; }
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    const out = await new Promise(res => c.toBlob(res, 'image/webp', 0.85));
    return out || await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85)) || file;
  } catch { return /^image\/(jpeg|png|webp|gif)$/.test(file.type) ? file : null; }
}
async function addPictures(files) {
  const nid = id;
  for (const f of files.slice(0, 10)) {
    const blob = await shrink(f);
    if (!blob || !editor || id !== nid) { if (!blob) toast(t('That picture couldn’t be added.')); continue; }
    try {
      const file = await saveFile(nid, blob);
      editor.chain().focus().insertContent({ type: 'image', attrs: { file, alt: f.name.replace(/\.[a-z0-9]+$/i, '') } }).run();
    } catch { toast(t('Couldn’t save: this browser is blocking storage')); }
  }
}

// ── a checklist becomes a list ──
function makeList() {
  const { state } = editor, $from = state.selection.$from;
  let depth = $from.depth;
  while (depth > 0 && $from.node(depth).type.name !== 'taskList') depth--;
  if (depth <= 0) return;
  // the outermost checklist around the cursor
  for (let d = depth - 1; d > 0; d--) if ($from.node(d).type.name === 'taskList') depth = d;
  const node = $from.node(depth), from = $from.before(depth), to = from + node.nodeSize;
  const items = checklistItems(node.toJSON());
  if (!items.length) { toast(t('This checklist is empty.')); return; }
  // its name: the heading just above it, or else the page's name
  let heading = '';
  state.doc.nodesBetween(0, from, n => { if (n.type.name === 'heading') heading = n.textContent.trim(); return n.type.name !== 'table'; });
  const name = heading || note.title || noteName(note);
  createNote({ kind: 'list', title: name }).then(async n => {
    const hh = await openDoc(n.id);
    L.fill(hh.doc, items.map(i => ({ kind: 'item', text: i.text, done: i.done })));
    await updateNote(n.id, L.summary(L.read(hh.doc)), { touch: false });
    await hh.close();
    if (!editor) return;
    editor.chain().focus().insertContentAt({ from, to }, { type: 'paragraph', content: [
      { type: 'text', text: '→ ' },
      { type: 'text', text: name, marks: [{ type: 'link', attrs: { href: '#/list/' + n.id, target: null } }] },
    ] }).run();
    toast(t('“{}” is now a list', name), { actions: [{ label: t('Open it'), run: () => { location.hash = '#/list/' + n.id; } }] });
  }).catch(() => toast(t('Couldn’t save: this browser is blocking storage')));
}

async function rename(value) {
  note = await updateNote(id, { title: value.trim() }, { touch: false }) || note;
  document.title = noteName(note) + ' — ' + t('ClassMap Notes');
  root.querySelector('.nt-print-title').textContent = noteName(note);
}

function menu(anchor) {
  openMenu(anchor, [
    { label: t('Print'), icon: ICONS.print, run: () => { editor?.commands.blur(); setTimeout(() => window.print(), 50); } },
    ...(pref('kindBoard') ? [{ label: t('Flip to a board'), icon: ICONS.board, run: flipToBoard }] : []),
    { label: t('Add from ClassMap…'), icon: ICONS.grab, run: () => grabIntoPage(editor, id) },
    { label: t('Send to Slides'), icon: ICONS.send, run: () => sendToSlides(note) },
    { label: note.pinned ? t('Unpin') : t('Pin to the top'), icon: ICONS.pin, run: async () => { note = await updateNote(id, { pinned: !note.pinned }, { touch: false }) || note; } },
    { sep: true },
    { label: t('Move to the trash'), icon: ICONS.trash, kind: 'danger', run: async () => {
      const nid = id, name = noteName(note);
      leaving = true;
      await trashNote(nid);
      location.hash = '#/';
      toast(t('“{}” is in the trash', name), { actions: [{ label: t('Undo'), run: async () => { await restoreNote(nid); location.hash = '#/page/' + nid; } }] });
    } },
  ], { label: t('Page options') });
}

// A page and a board share one document: flipping shows the other side. The first time, the board
// is filled from the page (headings become labels, everything else sticky notes). The page stays.
async function flipToBoard() {
  const nid = id, d = doc;
  if (B.boardIsEmpty(d) && editor) B.addMany(d, B.boardFromPage(editor.getJSON(), note.title));
  leaving = true;
  await updateNote(nid, { kind: 'board' }, { touch: false });
  location.hash = '#/board/' + nid;
  toast(t('Flipped to a board. The page is still there: ⋯ → Flip to a page.'));
}

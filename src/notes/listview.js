// ═══════════════════════════════════════════════
//  The new ClassMap Notes: a list (#/list/<id>).
//    • The bar at the bottom adds items, under the heading tapped last (tap it again, or ✕, to stop).
//      Start with # (or press the heading button) to add a heading instead. Items added before come
//      back as suggestions while typing, and go under the same heading as last time.
//    • One tap crosses an item off; the message at the bottom has Undo.
//    • Checked items (⋯): cross off in place, cross off and sink to the bottom, or vanish (with
//      "Show 3 checked").
//    • Edit (or a long press on an item) to rename or delete items and headings. Swipe an item to the left
//      to delete it (the message has Undo).
//    • When everything is crossed off, the list goes to the trash a moment later (Undo, Start again).
//      What was on it is kept as the list's usual items: Start again, or a new list with the same
//      name, can bring them back. (When finished: trash, keep or ask, in prefs.js.)
//  A list someone opened and left with no name and nothing on it is deleted on the way out.
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { esc, ICONS, toast, openMenu, followKeyboard } from './ui.js';
import { getNote, updateNote, openDoc, createNote, trashNote, restoreNote, deleteForever,
  rememberItem, pastItems, saveUsual, getUsual } from './store.js';
import { noteName } from './names.js';
import { pref, setPref } from './prefs.js';
import * as L from './list.js';
import { grabIntoList } from './connect.js';

const FINISH_AFTER = 1600;   // ms between the last cross-off and the list going to the trash
const LONG_PRESS = 550;

let root = null, id = null, note = null, h = null, doc = null;
let target = null, editing = false, showChecked = false, headingMode = false;
let past = [], usual = null, finishTimer = 0, summaryTimer = 0, drawPending = 0, stopKeyboard = null, focusItem = null;

export async function show(el, noteId, { fresh = false } = {}) {
  root = el; id = noteId;
  target = null; editing = false; showChecked = false; headingMode = false; focusItem = null;
  note = await getNote(id).catch(() => null);
  if (!note || note.trashedAt || note.kind !== 'list') { gone(); return; }
  try { h = await openDoc(id); } catch { gone(); return; }
  if (root !== el || id !== noteId) { h.close(); return; }
  doc = h.doc;
  doc.on('update', onUpdate);
  updateNote(id, { openedAt: Date.now() }, { touch: false }).catch(() => {});
  [past, usual] = await Promise.all([pastItems().catch(() => []), getUsual(note.title).catch(() => null)]);
  document.title = noteName(note) + ' — ' + t('ClassMap Notes');
  shell();
  drawBody();
  const input = root.querySelector('.nt-bar-input');
  if (fresh || !L.read(doc).length) input.focus({ preventScroll: true });
}

export function refresh() {     // another note changed, or this one's record (name, pinned)
  if (!root || !id) return;
  getNote(id).then(n => {
    if (!root || !n) return;
    if (n.trashedAt) { if (!finishing) location.hash = '#/'; return; }
    const was = note; note = n;
    const title = root.querySelector('.nt-title');
    if (title && document.activeElement !== title && was.title !== n.title) title.value = n.title;
  }).catch(() => {});
}

export async function leave() {
  const pendingFinish = !!finishTimer;
  clearTimeout(finishTimer); finishTimer = 0; clearTimeout(drawPending);
  stopKeyboard?.(); stopKeyboard = null;
  const wasId = id, wasDoc = doc, handle = h, wasNote = note;
  if (root) root.onclick = null;
  root = null; id = null; h = null; doc = null;
  if (!handle) return;
  wasDoc.off('update', onUpdate);
  if (summaryTimer) { clearTimeout(summaryTimer); summaryTimer = 0; await saveSummary(wasId, wasDoc); }
  const empty = !L.read(wasDoc).length;
  const all = L.read(wasDoc);
  await handle.close();
  // left during the moment between the last cross-off and the trash: it still goes
  if (pendingFinish && L.isDone(all)) {
    await trashNote(wasId).catch(() => {});
    toast(t('“{}” is done and in the trash', noteName(wasNote)), { ms: 8000, actions: [
      { label: t('Undo'), run: () => restoreNote(wasId) },
      { label: t('Start again'), run: () => startAgainFrom(wasNote?.title, L.usualOf(all)) },
    ] });
    return;
  }
  // opened, never named, nothing added: not worth keeping
  if (empty && !(wasNote?.title || '').trim() && !finishing) {
    const n = await getNote(wasId).catch(() => null);
    if (n && !n.title && !n.trashedAt) { await trashNote(wasId); await deleteForever(wasId); }
  }
}

function gone() {
  root.innerHTML = `<div class="nt-wrap"><div class="nt-empty nt-empty-small">
    <p>${esc(t('This list isn’t on this device any more.'))}</p>
    <a class="nt-btn nt-btn-ghost" href="#/">${ICONS.back}<span>${esc(t('Back to Notes'))}</span></a></div></div>`;
  id = null;
}

// ── the screen ──
function shell() {
  root.innerHTML = `<div class="nt-wrap nt-list-screen" data-title="${esc(noteName(note))}">
      <div class="nt-list-head">
        <a class="nt-icon-btn nt-back" href="#/" aria-label="${esc(t('Back to Notes'))}" title="${esc(t('Back to Notes'))}">${ICONS.back}</a>
        <input class="nt-title" type="text" maxlength="120" enterkeyhint="done" value="${esc(note.title)}" placeholder="${esc(t('Untitled list'))}" aria-label="${esc(t('List name'))}" data-no-i18n>
        <button type="button" class="nt-btn nt-btn-ghost nt-edit" aria-pressed="false">${esc(t('Edit'))}</button>
        <button type="button" class="nt-icon-btn nt-list-more" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t('List options'))}" title="${esc(t('List options'))}">${ICONS.more}</button>
      </div>
      <p class="nt-list-count" aria-live="polite"></p>
      <div class="nt-list-body"></div>
    </div>
    <div class="nt-bar-wrap">
      <div class="nt-chips" aria-live="off"></div>
      <form class="nt-bar" autocomplete="off">
        <button type="button" class="nt-icon-btn nt-bar-mode" aria-pressed="false" aria-label="${esc(t('Add a heading'))}" title="${esc(t('Add a heading (or start with #)'))}">${ICONS.heading}</button>
        <input class="nt-bar-input" type="text" enterkeyhint="enter" maxlength="200" placeholder="${esc(t('Add an item'))}" aria-label="${esc(t('Add an item'))}">
        <button type="submit" class="nt-btn nt-btn-primary nt-bar-go" aria-label="${esc(t('Add'))}">${ICONS.plus}<span>${esc(t('Add'))}</span></button>
      </form>
    </div>`;
  const form = root.querySelector('.nt-bar'), input = root.querySelector('.nt-bar-input'), title = root.querySelector('.nt-title');
  form.addEventListener('submit', e => { e.preventDefault(); addTyped(); });
  input.addEventListener('input', chips);
  input.addEventListener('keydown', e => { if (e.key === 'Escape') { if (input.value) { input.value = ''; chips(); } else if (target) { target = null; drawBody(); } } });
  title.addEventListener('change', () => rename(title.value));
  title.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); title.blur(); input.focus(); } });
  // keep the keyboard up when a suggestion or the heading button is tapped
  root.querySelector('.nt-bar-wrap').addEventListener('pointerdown', e => { if (e.target.closest('.nt-chip, .nt-bar-mode, .nt-under') && document.activeElement === input) e.preventDefault(); });
  root.onclick = click;
  root.addEventListener('contextmenu', e => { const b = e.target.closest('.nt-check'); if (b && !editing) { e.preventDefault(); startEditing(b.dataset.id); } });
  wireLongPress();
  stopKeyboard = followKeyboard(root.querySelector('.nt-bar-wrap'));
}

function setHeadingMode(on) {
  headingMode = on;
  const b = root.querySelector('.nt-bar-mode'), input = root.querySelector('.nt-bar-input');
  b.setAttribute('aria-pressed', String(on));
  input.placeholder = on ? t('Add a heading') : t('Add an item');
  input.setAttribute('aria-label', input.placeholder);
  chips();
}

function onUpdate() {
  clearTimeout(drawPending);
  drawPending = setTimeout(drawBody, 16);
  clearTimeout(summaryTimer);
  const d = doc, nid = id;
  summaryTimer = setTimeout(() => { summaryTimer = 0; saveSummary(nid, d); }, 300);
  if (finishTimer && !L.isDone(L.read(doc))) { clearTimeout(finishTimer); finishTimer = 0; }
}
const saveSummary = (nid, d) => updateNote(nid, L.summary(L.read(d)), { touch: false }).catch(() => {});

function drawBody() {
  if (!root || !doc) return;
  const body = root.querySelector('.nt-list-body');
  const all = L.read(doc), style = pref('checked'), s = L.summary(all);
  if (target && !all.some(e => e.id === target && e.kind === 'heading')) target = null;
  const active = document.activeElement, hadFocus = body.contains(active);
  const focusId = hadFocus ? active.dataset?.id : null;
  const caret = hadFocus && active.classList.contains('nt-item-edit') ? active.selectionStart : null;
  root.querySelector('.nt-list-count').textContent = s.total ? (s.left === 1 ? t('1 left of {}', s.total) : s.left ? t('{} left of {}', s.left, s.total) : t('All crossed off')) : '';
  root.querySelector('.nt-edit').textContent = editing ? t('Done') : t('Edit');
  root.querySelector('.nt-edit').setAttribute('aria-pressed', String(editing));
  root.querySelector('.nt-edit').hidden = !all.length && !editing;
  root.classList.toggle('nt-is-editing', editing);

  let hiddenCount = 0, html = '';
  if (!all.length) {
    const offer = pref('usual') && usual?.entries?.length;
    const n = usual?.entries?.filter(e => e.kind !== 'heading').length || 0;
    html = `<div class="nt-list-empty">
      <p>${esc(t('Type below to add the first item. Start with # for a heading, like # Costco.'))}</p>
      ${offer ? `<button type="button" class="nt-btn nt-btn-ghost nt-add-usual">${ICONS.again}<span>${esc(tn(n, 'Add your usual item', 'Add your usual {} items'))}</span></button>` : ''}
    </div>`;
  } else {
    for (const sec of L.sections(all)) {
      let items = sec.items;
      if (!editing && (style === 'sink' || (style === 'hide' && showChecked))) items = [...items.filter(e => !e.done), ...items.filter(e => e.done).sort((a, b) => a.doneAt - b.doneAt)];
      if (!editing && style === 'hide' && !showChecked) { hiddenCount += items.filter(e => e.done).length; items = items.filter(e => !e.done); }
      if (sec.heading) html += headingRow(sec.heading, sec.items);
      html += `<ul class="nt-items"${sec.heading ? ` aria-labelledby="nt-h-${esc(sec.heading.id)}"` : ''}>${items.map(itemRow).join('')}</ul>`;
    }
    if (!editing && style === 'hide' && (hiddenCount || showChecked) && s.total - s.left) {
      html += `<button type="button" class="nt-btn nt-btn-ghost nt-show-checked" aria-pressed="${showChecked}">${esc(showChecked ? t('Hide checked') : tn(hiddenCount, 'Show 1 checked', 'Show {} checked'))}</button>`;
    }
    if (L.isDone(all) && pref('done') !== 'trash') {
      html += `<div class="nt-done-card" role="status"><b>${esc(t('All done!'))}</b>
        <span class="nt-done-actions"><button type="button" class="nt-btn nt-btn-ghost nt-again">${ICONS.again}<span>${esc(t('Start again'))}</span></button>
        ${pref('done') === 'ask' ? `<button type="button" class="nt-btn nt-btn-ghost nt-finish">${ICONS.trash}<span>${esc(t('Move to the trash'))}</span></button>` : ''}</span></div>`;
    }
  }
  body.innerHTML = html;
  if (wantEnd) showEnd();
  // the "adding under" chip
  chips();
  // put the focus back where it was (the rows were drawn again)
  const want = focusItem || focusId;
  focusItem = null;
  if (want) {
    const el = body.querySelector(editing ? `.nt-item-edit[data-id="${want}"]` : `[data-id="${want}"]`) || (hadFocus ? body.querySelector('button, input') : null);
    if (el) {
      el.focus({ preventScroll: !!hadFocus });
      if (caret !== null && el.setSelectionRange) try { el.setSelectionRange(caret, caret); } catch { /* not text */ }
    }
  }
}

function headingRow(hd, items) {
  const left = items.filter(e => !e.done).length;
  if (editing) return `<div class="nt-heading nt-row-edit"><input class="nt-item-edit nt-heading-edit" data-id="${esc(hd.id)}" value="${esc(hd.text)}" maxlength="200" aria-label="${esc(t('Heading'))}" data-no-i18n>
    <button type="button" class="nt-icon-btn nt-item-del" data-id="${esc(hd.id)}" aria-label="${esc(t('Delete heading “{}”', hd.text))}" title="${esc(t('Delete'))}">${ICONS.close}</button></div>`;
  return `<h2 class="nt-heading" id="nt-h-${esc(hd.id)}"><button type="button" class="nt-heading-btn" data-id="${esc(hd.id)}" aria-pressed="${target === hd.id}" title="${esc(target === hd.id ? t('New items go here. Tap to stop.') : t('Tap to add items here'))}">
    <span data-no-i18n>${esc(hd.text)}</span>${items.length ? `<small>${left ? left : '✓'}</small>` : ''}</button></h2>`;
}

function itemRow(e) {
  if (editing) return `<li class="nt-item nt-row-edit"><input class="nt-item-edit" data-id="${esc(e.id)}" value="${esc(e.text)}" maxlength="200" aria-label="${esc(t('Item'))}" data-no-i18n>
    <button type="button" class="nt-icon-btn nt-item-del" data-id="${esc(e.id)}" aria-label="${esc(t('Delete “{}”', e.text))}" title="${esc(t('Delete'))}">${ICONS.close}</button></li>`;
  return `<li class="nt-item${e.done ? ' nt-done' : ''}"><button type="button" class="nt-check" data-id="${esc(e.id)}" aria-pressed="${e.done}">
    <span class="nt-circle" aria-hidden="true">${ICONS.check}</span><span class="nt-item-text" data-no-i18n>${esc(e.text)}</span></button></li>`;
}

// the row above the bar: where new items go, then suggestions
function chips() {
  if (!root) return;
  const box = root.querySelector('.nt-chips'), input = root.querySelector('.nt-bar-input');
  const all = doc ? L.read(doc) : [];
  const hd = target && all.find(e => e.id === target);
  let html = hd && !headingMode ? `<button type="button" class="nt-under" aria-label="${esc(t('Adding under {}. Tap to stop.', hd.text))}">↳ <span data-no-i18n>${esc(hd.text)}</span> ${ICONS.close}</button>` : '';
  const typed = input.value.replace(/^#+\s*/, '');
  if (pref('suggest') && !headingMode && !input.value.startsWith('#') && typed.trim()) {
    const open = all.filter(e => e.kind === 'item' && !e.done).map(e => e.text);
    for (const p of L.suggest(past, typed, open, matchMedia('(max-width: 700px)').matches ? 3 : 4)) {
      html += `<button type="button" class="nt-chip" data-text="${esc(p.text)}" data-heading="${esc(p.heading || '')}" aria-label="${esc(t('Add {}', p.text))}" data-no-i18n>${esc(p.text)}</button>`;
    }
  }
  box.innerHTML = html;
  box.hidden = !html;
}

// ── adding ──
async function addTyped() {
  const input = root.querySelector('.nt-bar-input');
  let text = input.value.trim();
  const heading = headingMode || text.startsWith('#');
  text = text.replace(/^#+\s*/, '').trim();
  if (!text) { input.value = ''; setHeadingMode(false); return; }
  input.value = '';
  if (heading) {
    target = L.add(doc, { text, kind: 'heading' });
    setHeadingMode(false);
  } else {
    addItem(text, target);
  }
  chips();
  scrollToEnd();
}

function addItem(text, under) {
  const all = L.read(doc);
  const hd = under && all.find(e => e.id === under);
  L.add(doc, { text, under });
  if (finishTimer) { clearTimeout(finishTimer); finishTimer = 0; }
  rememberItem(text, hd?.text || '').then(() => pastItems()).then(p => { past = p; }).catch(() => {});
}

// the item just added comes into view, above the bar (after the rows are drawn again, a moment later)
let wantEnd = false;
function scrollToEnd() { wantEnd = true; }
function showEnd() {
  wantEnd = false;
  requestAnimationFrame(() => {
    const last = target ? root?.querySelector(`[aria-labelledby="nt-h-${target}"] .nt-item:last-child`) : root?.querySelector('.nt-items:last-of-type .nt-item:last-child');
    last?.scrollIntoView({ block: 'nearest' });
  });
}

// ── taps ──
let swallow = false;
async function click(e) {
  if (swallow) { swallow = false; e.preventDefault(); return; }
  const b = e.target.closest('button');
  if (!b || !root?.contains(b)) return;
  const bid = b.dataset.id;
  if (b.matches('.nt-check')) cross(bid);
  else if (b.matches('.nt-heading-btn')) { target = target === bid ? null : bid; drawBody(); root.querySelector('.nt-bar-input').focus({ preventScroll: true }); }
  else if (b.matches('.nt-under')) { target = null; chips(); drawBody(); }
  else if (b.matches('.nt-chip')) {
    const all = L.read(doc);
    const under = target || all.find(x => x.kind === 'heading' && L.norm(x.text) === L.norm(b.dataset.heading))?.id || null;
    addItem(b.dataset.text, under);
    const input = root.querySelector('.nt-bar-input');
    input.value = ''; chips();
    scrollToEnd();
  }
  else if (b.matches('.nt-bar-mode')) { setHeadingMode(!headingMode); root.querySelector('.nt-bar-input').focus({ preventScroll: true }); }
  else if (b.matches('.nt-edit')) editing ? stopEditing() : startEditing();
  else if (b.matches('.nt-item-del')) remove(bid);
  else if (b.matches('.nt-list-more')) menu(b);
  else if (b.matches('.nt-show-checked')) { showChecked = !showChecked; drawBody(); }
  else if (b.matches('.nt-add-usual')) { L.fill(doc, usual.entries); }
  else if (b.matches('.nt-again')) startAgain();
  else if (b.matches('.nt-finish')) finish();
}

function cross(itemId) {
  const done = L.toggle(doc, itemId);
  const e = L.read(doc).find(x => x.id === itemId);
  if (!e) return;
  toast(done ? t('Crossed off “{}”', e.text) : t('“{}” is back on the list', e.text),
    { actions: [{ label: t('Undo'), run: () => { if (doc) L.setDone(doc, itemId, !done); } }], ms: 4000 });
  const all = L.read(doc);
  if (done && L.isDone(all)) finished(all);
}

// everything is crossed off
let finishing = false;
function finished(all) {
  saveUsual(note.title || noteName(note), L.usualOf(all)).then(() => getUsual(note.title)).then(u => { usual = u; }).catch(() => {});
  if (pref('done') !== 'trash') return;
  clearTimeout(finishTimer);
  finishTimer = setTimeout(finish, FINISH_AFTER);
}

async function finish() {
  finishTimer = 0;
  if (!doc) return;
  const all = L.read(doc), name = noteName(note), title = note.title, nid = id;
  await saveUsual(title || name, L.usualOf(all)).catch(() => {});
  finishing = true;
  try {
    await updateNote(nid, L.summary(all), { touch: false });
    await trashNote(nid);
    location.hash = '#/';
  } finally { setTimeout(() => { finishing = false; }, 500); }
  toast(t('“{}” is done and in the trash', name), { ms: 8000, actions: [
    { label: t('Undo'), run: async () => { await restoreNote(nid); location.hash = '#/list/' + nid; } },
    { label: t('Start again'), run: () => startAgainFrom(title, L.usualOf(all)) },
  ] });
}

async function startAgain() {
  const all = L.read(doc);
  await saveUsual(note.title || noteName(note), L.usualOf(all)).catch(() => {});
  const nid = id, name = note.title;
  finishing = true;
  try { await trashNote(nid); } finally { setTimeout(() => { finishing = false; }, 500); }
  await startAgainFrom(name, L.usualOf(all));
}

async function startAgainFrom(title, entries) {
  const n = await createNote({ kind: 'list', title: title || '' });
  const hh = await openDoc(n.id);
  L.fill(hh.doc, entries);
  await updateNote(n.id, L.summary(L.read(hh.doc)), { touch: false });
  await hh.close();
  location.hash = '#/list/' + n.id;
  toast(t('Started again with your usual items'));
}

async function rename(value) {
  const title = value.trim();
  note = await updateNote(id, { title }, { touch: false }) || note;
  document.title = noteName(note) + ' — ' + t('ClassMap Notes');
  root.querySelector('.nt-list-screen').dataset.title = noteName(note);
  usual = await getUsual(title).catch(() => null);
  if (!L.read(doc).length) drawBody();
}

// ── editing ──
function startEditing(focusId = null) {
  editing = true;
  focusItem = focusId;
  drawBody();
  if (!focusId) root.querySelector('.nt-item-edit')?.focus();
  root.querySelector('.nt-list-body').addEventListener('change', onEditChange);
  root.querySelector('.nt-list-body').addEventListener('keydown', onEditKey);
}
function stopEditing() {
  for (const inp of root.querySelectorAll('.nt-item-edit')) commit(inp);
  editing = false;
  root.querySelector('.nt-list-body').removeEventListener('change', onEditChange);
  root.querySelector('.nt-list-body').removeEventListener('keydown', onEditKey);
  drawBody();
  root.querySelector('.nt-edit').focus();
}
function commit(inp) {
  const e = L.read(doc).find(x => x.id === inp.dataset.id);
  if (!e) return;
  if (!inp.value.trim()) { inp.value = e.text; return; }
  L.setText(doc, inp.dataset.id, inp.value);
}
const onEditChange = e => { if (e.target.matches('.nt-item-edit')) commit(e.target); };
function onEditKey(e) {
  if (!e.target.matches('.nt-item-edit')) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    commit(e.target);
    const all = [...root.querySelectorAll('.nt-item-edit')], i = all.indexOf(e.target);
    (all[i + 1] || root.querySelector('.nt-edit')).focus();
  } else if (e.key === 'Escape') { e.preventDefault(); stopEditing(); }
}
function remove(itemId, { keepFocus = false } = {}) {
  const all = L.read(doc), e = all.find(x => x.id === itemId), i = all.findIndex(x => x.id === itemId);
  if (!e) return;
  const next = all[i + 1] || all[i - 1];
  L.remove(doc, itemId);
  if (target === itemId) target = null;
  focusItem = keepFocus ? null : next?.id || null;
  toast(e.kind === 'heading' ? t('Heading deleted. Its items stay.') : t('Deleted “{}”', e.text),
    { ms: 4000, actions: [{ label: t('Undo'), run: () => { if (doc) L.insertAt(doc, i, e); } }] });
  if (!L.read(doc).length && editing) stopEditing();
}

// a long press on an item starts editing it
function wireLongPress() {
  let timer = 0, sx = 0, sy = 0;
  const body = root.querySelector('.nt-list-body');
  root.addEventListener('pointerdown', () => { swallow = false; }, true);
  body.addEventListener('pointerdown', e => {
    const b = e.target.closest('.nt-check');
    if (!b || editing || e.button > 0) return;
    sx = e.clientX; sy = e.clientY;
    clearTimeout(timer);
    timer = setTimeout(() => { if (editing || !root) return; swallow = true; navigator.vibrate?.(10); startEditing(b.dataset.id); }, LONG_PRESS);
  });
  const cancel = () => clearTimeout(timer);
  body.addEventListener('pointerup', cancel);
  body.addEventListener('pointercancel', cancel);
  body.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) cancel(); });
  document.addEventListener('scroll', cancel, { passive: true, capture: true });   // the page, or the notes area while the keyboard is up
  wireSwipe(body, cancel);
}

// Swipe an item to the left to delete it. A short swipe springs back; past about a third of the row (or a
// quick flick) it slides away and is deleted, with Undo in the message. Up and down still scroll the list.
const SWIPE_START = 10, SWIPE_FAR = 0.35, FLICK = 0.6;   // px before it counts; share of the row; px per ms
function wireSwipe(body, cancelLongPress) {
  let s = null;        // { id, row, btn, x, y, t, dx, on }
  const reset = (row, btn) => { row.classList.remove('nt-swiping'); btn.style.transform = ''; row.querySelector('.nt-swipe-del')?.remove(); };
  body.addEventListener('pointerdown', e => {
    const btn = e.target.closest('.nt-check');
    if (!btn || editing || e.button > 0 || s) return;
    s = { id: btn.dataset.id, row: btn.closest('.nt-item'), btn, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, on: false, pid: e.pointerId };
  });
  body.addEventListener('pointermove', e => {
    if (!s || e.pointerId !== s.pid) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.on) {
      if (Math.abs(dy) > SWIPE_START && Math.abs(dy) > Math.abs(dx)) { s = null; return; }   // scrolling
      if (dx > -SWIPE_START || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      s.on = true;
      cancelLongPress();
      try { s.btn.setPointerCapture(e.pointerId); } catch { /* already gone */ }
      s.row.classList.add('nt-swiping');
      s.row.insertAdjacentHTML('afterbegin', `<span class="nt-swipe-del" aria-hidden="true">${ICONS.trash}<span>${esc(t('Delete'))}</span></span>`);
    }
    s.dx = Math.min(0, dx);
    s.v = (e.clientX - (s.lx ?? s.x)) / Math.max(1, e.timeStamp - (s.lt ?? s.t));
    s.lx = e.clientX; s.lt = e.timeStamp;
    s.btn.style.transform = `translateX(${s.dx}px)`;
    s.row.classList.toggle('nt-swipe-far', -s.dx > s.row.offsetWidth * SWIPE_FAR);
  });
  const end = e => {
    if (!s || (e.pointerId !== undefined && e.pointerId !== s.pid)) return;
    const { id: itemId, row, btn, dx, on, v = 0 } = s;
    s = null;
    if (!on) return;
    swallow = true;                                   // the click that follows isn't a cross-off
    setTimeout(() => { swallow = false; }, 400);
    const far = -dx > row.offsetWidth * SWIPE_FAR || (v < -FLICK && -dx > 40);
    if (e.type === 'pointercancel' || !far) {
      btn.style.transition = 'transform 0.18s ease-out';
      btn.style.transform = '';
      setTimeout(() => { btn.style.transition = ''; reset(row, btn); }, 200);
      return;
    }
    btn.style.transition = 'transform 0.16s ease-in';
    btn.style.transform = `translateX(${-row.offsetWidth - 20}px)`;
    navigator.vibrate?.(10);
    setTimeout(() => { if (doc) remove(itemId, { keepFocus: true }); }, 150);
  };
  body.addEventListener('pointerup', end);
  body.addEventListener('pointercancel', end);
}

// ── the ⋯ menu ──
function menu(anchor) {
  const style = pref('checked'), all = L.read(doc), anyDone = all.some(e => e.done);
  const pick = v => () => { setPref('checked', v); showChecked = false; drawBody(); };
  openMenu(anchor, [
    { title: t('Checked items') },
    { label: t('Cross off'), checked: style === 'cross', run: pick('cross') },
    { label: t('Cross off and sink to the bottom'), checked: style === 'sink', run: pick('sink') },
    { label: t('Vanish'), checked: style === 'hide', run: pick('hide') },
    { sep: true },
    ...(all.length ? [{ label: t('Edit items'), icon: ICONS.edit, run: () => startEditing() }] : []),
    ...(anyDone ? [{ label: t('Uncheck everything'), icon: ICONS.again, run: () => {
      const was = all.filter(e => e.done).map(e => e.id);
      L.uncheckAll(doc);
      toast(t('Everything is back on the list'), { actions: [{ label: t('Undo'), run: () => { if (doc) doc.transact(() => was.forEach(x => L.setDone(doc, x, true))); } }] });
    } },
    // after the shop: clear what's crossed off, keep the rest (the list isn't "done", so it stays)
    { label: t('Delete crossed-off items'), icon: ICONS.trash, run: () => {
      const gone = L.read(doc).map((e, i) => ({ e, i })).filter(x => x.e.kind === 'item' && x.e.done);
      doc.transact(() => gone.forEach(x => L.remove(doc, x.e.id)));
      toast(tn(gone.length, 'Deleted 1 crossed-off item', 'Deleted {} crossed-off items'), { ms: 5000, actions: [{ label: t('Undo'), run: () => {
        if (doc) doc.transact(() => gone.forEach(x => L.insertAt(doc, x.i, x.e)));
      } }] });
    } }] : []),
    { label: note.pinned ? t('Unpin') : t('Pin to the top'), icon: ICONS.pin, run: async () => { note = await updateNote(id, { pinned: !note.pinned }, { touch: false }) || note; } },
    { label: t('Print'), icon: ICONS.print, run: () => setTimeout(() => window.print(), 50) },
    { label: t('Add names from ClassMap…'), icon: ICONS.grab, run: () => { const d = doc; if (d) grabIntoList(d); } },
    { sep: true },
    { label: t('Move to the trash'), icon: ICONS.trash, kind: 'danger', run: async () => {
      const nid = id, name = noteName(note);
      finishing = true;
      try { await trashNote(nid); location.hash = '#/'; } finally { setTimeout(() => { finishing = false; }, 500); }
      toast(t('“{}” is in the trash', name), { actions: [{ label: t('Undo'), run: async () => { await restoreNote(nid); location.hash = '#/list/' + nid; } }] });
    } },
  ], { label: t('List options') });
}

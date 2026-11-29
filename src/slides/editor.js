// ═══════════════════════════════════════════════
//  ClassMap Slides: the editor. Slide strip (or list) on the left, the slide in the middle,
//  speaker notes underneath, and one toolbar that changes with what's selected:
//  text formatting for a text box, size and alt text for a picture. Layout, Theme and Freeform
//  sit at the right of the toolbar (and in the / menu).
//  Undo and redo cover the whole deck; everything saves itself on this device.
// ═══════════════════════════════════════════════
import { TextSelection } from 'prosemirror-state';
import { t, tn } from './i18n.js';
import { $, $$, el, esc, ICONS, menu, palette, openDialog, pickFile, toast, isTouch, confirmBox, promptBox } from './ui.js';
import { FORMATS, contentSlide, textBlock, imageBlock, cloneSlide, slideTitle, textDoc, uid } from './model.js';
import { saveDeck, putAsset, deleteDeck } from './store.js';
import { slideShell, imageEl, hydrate, thumb, fillSlide, placeFree, fitText, overflowing, ensureFonts } from './render.js';
import { LAYOUTS, LIST_LAYOUTS, layoutOf, slotFor, applyLayout } from './layouts.js';
import { getTheme } from './themes.js';
import { enterFree, backToGrid, newBox, drawFrame } from './freeform.js';
import { layoutPicker, themePicker, themeBuilder, pageSetup } from './design.js';
import { createEditor, setStyle, currentStyle, toggleList, listState, markActive, toggle, setAlign, currentAlign, setColor, setLink, linkAt, replaceDoc, COLORS, focusEnd, focusStart } from './pm.js';
import { present } from './present.js';

const CLIP = 'slides:clipboard';
let root, onClose;
let deck = null, cur = 0, views = new Map(), activeView = null, selected = null;   // selected = { kind: 'text'|'image', id }
let undoStack = [], redoStack = [], base = '', burst = false, burstT = 0, saveT = 0, thumbT = 0;
let stripMode = 'thumbs';
let formatting = false;     // a toolbar change (bold, colour, list…) is its own Undo step, apart from typing
try { stripMode = localStorage.getItem('slides:strip') === 'list' ? 'list' : 'thumbs'; } catch { /* default */ }

const slide = () => deck.slides[cur];
const fmt = () => FORMATS[deck.format];

export function initEditor(el0, close) {
  root = el0; onClose = close;
  root.innerHTML = `
    <div class="sl-toolbar" role="toolbar" aria-label="${esc(t('Slide tools'))}">
      <div class="sl-tb-group">
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="add-slide">${ICONS.plus}<span>${esc(t('Slide'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="add-text">${ICONS.text}<span>${esc(t('Text'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="add-image">${ICONS.image}<span>${esc(t('Picture'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide sl-camera" data-a="add-camera" ${isTouch() ? '' : 'hidden'}>${ICONS.camera}<span>${esc(t('Camera'))}</span></button>
      </div>
      <div class="sl-tb-group sl-tb-text" hidden>
        <select class="sl-style" aria-label="${esc(t('Text style'))}">
          <option value="title">${esc(t('Title'))}</option><option value="heading">${esc(t('Heading'))}</option>
          <option value="subheading">${esc(t('Subheading'))}</option><option value="text">${esc(t('Text'))}</option>
        </select>
        <button type="button" class="sl-tb-btn" data-a="strong" aria-label="${esc(t('Bold'))}" title="${esc(t('Bold'))}">${ICONS.bold}</button>
        <button type="button" class="sl-tb-btn" data-a="em" aria-label="${esc(t('Italic'))}" title="${esc(t('Italic'))}">${ICONS.italic}</button>
        <button type="button" class="sl-tb-btn" data-a="underline" aria-label="${esc(t('Underline'))}" title="${esc(t('Underline'))}">${ICONS.underline}</button>
        <span class="sl-tb-sep"></span>
        <button type="button" class="sl-tb-btn" data-a="bullets" aria-label="${esc(t('Bulleted list'))}" title="${esc(t('Bulleted list'))}">${ICONS.bullets}</button>
        <button type="button" class="sl-tb-btn" data-a="numbers" aria-label="${esc(t('Numbered list'))}" title="${esc(t('Numbered list'))}">${ICONS.numbers}</button>
        <span class="sl-tb-sep"></span>
        <button type="button" class="sl-tb-btn" data-a="left" aria-label="${esc(t('Align left'))}" title="${esc(t('Align left'))}">${ICONS.left}</button>
        <button type="button" class="sl-tb-btn" data-a="center" aria-label="${esc(t('Center'))}" title="${esc(t('Center'))}">${ICONS.center}</button>
        <button type="button" class="sl-tb-btn" data-a="right" aria-label="${esc(t('Align right'))}" title="${esc(t('Align right'))}">${ICONS.right}</button>
        <span class="sl-tb-sep"></span>
        <button type="button" class="sl-tb-btn" data-a="link" aria-label="${esc(t('Link'))}" title="${esc(t('Link'))}">${ICONS.link}</button>
        <span class="sl-colors" role="group" aria-label="${esc(t('Text colour'))}">
          ${['default', ...COLORS].map(c => `<button type="button" class="sl-color c-${c}" data-color="${c}" aria-label="${esc(t(COLOR_NAMES[c]))}" title="${esc(t(COLOR_NAMES[c]))}"></button>`).join('')}
        </span>
        <span class="sl-tb-sep"></span>
        <button type="button" class="sl-tb-btn" data-a="block-menu" aria-label="${esc(t('Text box options'))}" title="${esc(t('Text box options'))}">${ICONS.more}</button>
      </div>
      <div class="sl-tb-group sl-tb-image" hidden>
        <span class="sl-tb-label">${esc(t('Size'))}</span>
        <div class="sl-seg" role="group" aria-label="${esc(t('Picture size'))}">
          ${[['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['full', 'Full width']].map(([v, l]) => `<button type="button" data-size="${v}">${esc(t(l))}</button>`).join('')}
        </div>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="alt">${esc(t('Alt text'))}</button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="replace">${esc(t('Replace'))}</button>
        <button type="button" class="sl-tb-btn" data-a="up" aria-label="${esc(t('Move up'))}" title="${esc(t('Move up'))}">${ICONS.up}</button>
        <button type="button" class="sl-tb-btn" data-a="down" aria-label="${esc(t('Move down'))}" title="${esc(t('Move down'))}">${ICONS.down}</button>
        <button type="button" class="sl-tb-btn" data-a="delete-block" aria-label="${esc(t('Delete picture'))}" title="${esc(t('Delete picture'))}">${ICONS.trash}</button>
        <button type="button" class="sl-tb-btn" data-a="block-menu" aria-label="${esc(t('Picture options'))}" title="${esc(t('Picture options'))}">${ICONS.more}</button>
      </div>
      <div class="sl-tb-spacer"></div>
      <div class="sl-tb-group sl-tb-design">
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="layout" title="${esc(t('Layout'))}">${ICONS.layout}<span>${esc(t('Layout'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="theme" title="${esc(t('Theme'))}">${ICONS.palette}<span>${esc(t('Theme'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="free" aria-pressed="false">${ICONS.free}<span class="sl-free-label">${esc(t('Freeform'))}</span></button>
      </div>
      <div class="sl-tb-group">
        <button type="button" class="sl-tb-btn" data-a="strip-mode" aria-label="${esc(t('Switch between slides and list'))}" title="${esc(t('Switch between slides and list'))}"></button>
        <button type="button" class="sl-tb-btn" data-a="notes" aria-label="${esc(t('Speaker notes'))}" title="${esc(t('Speaker notes'))}" aria-pressed="false">${ICONS.notes}</button>
      </div>
    </div>
    <div class="sl-work">
      <aside class="sl-strip" aria-label="${esc(t('Slides'))}">
        <ol class="sl-strip-list" tabindex="0"></ol>
        <div class="sl-strip-foot">
          <button type="button" class="sl-btn sl-btn-ghost sl-add-slide">${ICONS.plus}<span>${esc(t('New slide'))}</span></button>
          <button type="button" class="sl-btn sl-btn-ghost sl-paste-slides" hidden></button>
        </div>
      </aside>
      <div class="sl-center">
        <div class="sl-stage"><div class="sl-stage-inner"></div><p class="sl-overflow" hidden>${esc(t('Text runs off the slide. Move some to a new slide, or make it shorter.'))}</p></div>
        <div class="sl-notes" hidden>
          <label><span>${esc(t('Speaker notes'))}</span><textarea class="sl-notes-text" rows="3" placeholder="${esc(t('What to say on this slide (only you see these)'))}"></textarea></label>
        </div>
      </div>
    </div>`;
  const tb = $('.sl-toolbar', root);
  // keep the text cursor where it is while using the toolbar
  tb.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  tb.addEventListener('click', onToolbar);
  $('.sl-style', tb).addEventListener('change', e => {
    if (!activeView) return;
    if (burst) endBurst();
    formatting = true; setStyle(activeView, e.target.value); formatting = false;
  });
  $('.sl-add-slide', root).addEventListener('click', () => addSlide());
  $('.sl-paste-slides', root).addEventListener('click', pasteSlides);
  const notes = $('.sl-notes-text', root);
  notes.addEventListener('input', () => { touch(); slide().notes = notes.value; changed(true); });
  initStrip();
  const stage = $('.sl-stage', root);
  new ResizeObserver(() => fitStage()).observe(stage);
  stage.addEventListener('pointerdown', e => {
    if (e.target === stage || e.target.classList.contains('sl-stage-inner') || e.target.classList.contains('sl-slide')) select(null);
  });
  stage.addEventListener('dragover', e => { if ([...(e.dataTransfer?.items || [])].some(i => i.kind === 'file')) e.preventDefault(); });
  stage.addEventListener('drop', e => {
    const files = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    addImages(files);
  });
  addEventListener('keydown', onKey);
}
// Text colours are stored by name; each theme has its own five shades (so the names describe the role)
const COLOR_NAMES = { default: 'Default colour', ink: 'Main text colour', teal: 'Accent 1', coral: 'Accent 2', amber: 'Accent 3', green: 'Accent 4' };

// ── Opening and closing a deck ──
const AT = id => 'slides:at:' + id;
export function openDeck(d, at = null) {
  deck = d;
  if (at == null) { try { at = Number(sessionStorage.getItem(AT(d.id))) || 0; } catch { at = 0; } }
  cur = Math.max(0, Math.min(at, deck.slides.length - 1));
  undoStack = []; redoStack = []; base = JSON.stringify(deck); burst = false;
  selected = null; activeView = null;
  $('.sl-deck-title').value = deck.title;
  setSaved('');
  renderStrip();
  renderSlide();
  updatePaste();
  paintStripMode();
  ensureFonts(deck).then(() => { if (deck === d) { renderStrip(); refit(); } });
}
const refit = () => { checkOverflow(); fitStage(); drawFree(); };
export async function closeDeck() {
  if (!deck) return;
  clearTimeout(thumbT);
  await flushSave();
  destroyViews();
  deck = null;
}
export const currentDeck = () => deck;
// A new deck: the cursor goes at the end of its title
export function focusTitle() { const v = views.values().next().value; if (v) { const h = v.state.doc.firstChild; v.focus(); v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1 + (h?.content.size || 0)))); } }
export const flush = () => { if (burst) endBurst(); return flushSave(); };

// ── Changes, saving, undo ──
// Call before a change: the state before it becomes one Undo step. Typing keeps adding to the same
// step until it pauses for a moment.
function touch(typing = true) {
  if (!burst) { undoStack.push(base); if (undoStack.length > 100) undoStack.shift(); redoStack = []; }
  if (typing) {
    burst = true;
    clearTimeout(burstT);
    burstT = setTimeout(endBurst, 800);
  } else endBurst();
}
function endBurst() { burst = false; clearTimeout(burstT); if (deck) base = JSON.stringify(deck); }
// After a change: save soon, and redraw the slide's thumbnail
function changed(typing = false) {
  if (!typing) endBurst();
  scheduleSave();
  clearTimeout(thumbT);
  thumbT = setTimeout(() => { refreshThumb(cur); checkOverflow(); }, typing ? 300 : 0);
}
function scheduleSave() {
  setSaved('saving');
  clearTimeout(saveT);
  saveT = setTimeout(flushSave, 600);
}
async function flushSave() {
  clearTimeout(saveT);
  if (!deck) return;
  deck.updatedAt = Date.now();
  try { await saveDeck(deck); setSaved('saved'); } catch { setSaved('error'); }
}
function setSaved(s) {
  const e = $('.sl-saved');
  if (!e) return;
  e.textContent = s === 'saving' ? t('Saving…') : s === 'saved' ? t('Saved') : s === 'error' ? t('Not saved: this browser is blocking storage') : '';
  e.classList.toggle('err', s === 'error');
}
export function undo() { step(undoStack, redoStack); }
export function redo() { step(redoStack, undoStack); }
function step(from, to) {
  if (burst) endBurst();
  if (!from.length || !deck) return;
  const id = slide()?.id;
  to.push(JSON.stringify(deck));
  const next = JSON.parse(from.pop());
  Object.keys(deck).forEach(k => delete deck[k]);
  Object.assign(deck, next);
  base = JSON.stringify(deck);
  const i = deck.slides.findIndex(s => s.id === id);
  cur = i >= 0 ? i : Math.min(cur, deck.slides.length - 1);
  $('.sl-deck-title').value = deck.title;
  selected = null;
  renderStrip(); renderSlide();
  scheduleSave();
}
export function setTitle(v) { if (!deck) return; touch(); deck.title = v; changed(true); }

// ── The slide strip ──
function initStrip() {
  const list = $('.sl-strip-list', root);
  list.addEventListener('click', e => {
    const more = e.target.closest('.sl-strip-more');
    const item = e.target.closest('.sl-strip-item');
    if (!item) return;
    const i = Number(item.dataset.i);
    if (more) { e.stopPropagation(); slideMenu(more, i); return; }
    if (dragged) return;
    goTo(i);
  });
  list.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea')) return;
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const d = e.key === 'ArrowDown' ? 1 : -1;
      if (e.altKey) moveSlide(cur, cur + d); else goTo(cur + d, true);
    } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSlide(cur); }
    else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSlide(cur); }
    else if (mod && e.key.toLowerCase() === 'c') { e.preventDefault(); copySlides([cur]); }
    else if (mod && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteSlides(); }
  });
  // drag to reorder (mouse: right away; touch and pen: press and hold)
  let start = null, timer = 0, line = null;
  list.addEventListener('pointerdown', e => {
    const item = e.target.closest('.sl-strip-item');
    if (!item || e.target.closest('.sl-strip-more') || e.button > 0) return;
    start = { x: e.clientX, y: e.clientY, i: Number(item.dataset.i), id: e.pointerId, active: false, touch: e.pointerType !== 'mouse' };
    if (start.touch) timer = setTimeout(() => { if (start) begin(); }, 350);
  });
  const begin = () => {
    start.active = true; dragged = true;
    list.classList.add('dragging');
    line = el('li', { class: 'sl-drop-line', 'aria-hidden': 'true' });
    try { list.setPointerCapture(start.id); } catch { /* */ }
  };
  list.addEventListener('pointermove', e => {
    if (!start) return;
    if (!start.active) {
      if (start.touch) { if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) { clearTimeout(timer); start = null; } return; }
      if (Math.abs(e.clientY - start.y) < 6) return;
      begin();
    }
    e.preventDefault();
    const target = dropIndex(e.clientY);
    const items = $$('.sl-strip-item', list);
    if (target >= items.length) list.append(line); else list.insertBefore(line, items[target]);
    start.to = target;
  });
  const end = () => {
    clearTimeout(timer);
    if (start?.active) {
      line?.remove(); list.classList.remove('dragging');
      if (start.to != null) {
        const to = start.to > start.i ? start.to - 1 : start.to;
        if (to !== start.i) moveSlide(start.i, to);
      }
      setTimeout(() => { dragged = false; }, 0);
    }
    start = null;
  };
  list.addEventListener('pointerup', end);
  list.addEventListener('pointercancel', end);
  list.addEventListener('contextmenu', e => { if (start?.touch) e.preventDefault(); });
}
let dragged = false;
function dropIndex(y) {
  const items = $$('.sl-strip-item', $('.sl-strip-list', root));
  for (let i = 0; i < items.length; i++) {
    const r = items[i].getBoundingClientRect();
    if (y < r.top + r.height / 2) return i;
  }
  return items.length;
}
function renderStrip() {
  const list = $('.sl-strip-list', root);
  list.innerHTML = '';
  deck.slides.forEach((s, i) => list.append(stripItem(s, i)));
  markCurrent();
}
const thumbW = () => (innerWidth < 760 ? 120 : 172);
function stripItem(s, i) {
  const li = el('li', { class: 'sl-strip-item', 'data-i': i, 'data-id': s.id });
  const title = slideTitle(s) || t('Slide {}', i + 1);
  li.innerHTML = `<span class="sl-strip-n">${i + 1}</span><div class="sl-strip-thumb"></div><span class="sl-strip-title">${esc(title)}</span>
    <button type="button" class="sl-icon-btn sl-strip-more" aria-label="${esc(t('Options for slide {}', i + 1))}">${ICONS.more}</button>`;
  li.setAttribute('aria-label', t('Slide {}', i + 1) + ': ' + title);
  if (stripMode === 'thumbs') $('.sl-strip-thumb', li).append(thumb(deck, s, thumbW()));
  return li;
}
function refreshThumb(i) {
  if (!deck) return;
  const old = $(`.sl-strip-item[data-i="${i}"]`, root);
  if (!old || !deck.slides[i]) return;
  const n = stripItem(deck.slides[i], i);
  old.replaceWith(n);
  markCurrent();
}
function markCurrent() {
  if (deck) { try { sessionStorage.setItem(AT(deck.id), String(cur)); } catch { /* */ } }
  $$('.sl-strip-item', root).forEach(li => {
    const on = Number(li.dataset.i) === cur;
    li.classList.toggle('current', on);
    li.setAttribute('aria-current', on ? 'true' : 'false');
  });
  $('.sl-strip-item.current', root)?.scrollIntoView({ block: 'nearest' });
}
function paintStripMode() {
  root.classList.toggle('strip-list', stripMode === 'list');
  const b = $('[data-a="strip-mode"]', root);
  b.innerHTML = stripMode === 'list' ? ICONS.grid : ICONS.list;
}
function goTo(i, keepFocus) {
  if (i < 0 || i >= deck.slides.length) return;
  if (burst) endBurst();
  cur = i;
  selected = null;
  markCurrent();
  renderSlide();
  if (keepFocus) $('.sl-strip-list', root).focus();
}
async function slideMenu(btn, i) {
  const v = await menu(btn, [
    { label: t('Duplicate'), value: 'dup' },
    { label: t('Copy'), value: 'copy' },
    { label: t('Move up'), value: 'up', hidden: i === 0 },
    { label: t('Move down'), value: 'down', hidden: i === deck.slides.length - 1 },
    { label: t('Merge with the slide above'), value: 'merge', hidden: i === 0 },
    { sep: true },
    { label: t('Delete slide'), value: 'del', danger: true },
  ], { side: 'right' });
  if (v === 'dup') duplicateSlide(i);
  if (v === 'copy') copySlides([i]);
  if (v === 'up') moveSlide(i, i - 1);
  if (v === 'down') moveSlide(i, i + 1);
  if (v === 'merge') mergeUp(i);
  if (v === 'del') deleteSlide(i);
}

// ── Slide actions (each one Undo step) ──
export function addSlide(s = contentSlide(), at = cur + 1) {
  touch(false);
  deck.slides.splice(at, 0, s);
  cur = at;
  renderStrip(); renderSlide();
  changed();
  // put the cursor in the new slide's title
  const first = views.values().next().value;
  if (first) focusStart(first);
}
function duplicateSlide(i) {
  touch(false);
  deck.slides.splice(i + 1, 0, cloneSlide(deck.slides[i]));
  cur = i + 1;
  renderStrip(); renderSlide(); changed();
  toast(t('Slide duplicated'));
}
function deleteSlide(i) {
  touch(false);
  deck.slides.splice(i, 1);
  if (!deck.slides.length) deck.slides.push(contentSlide());
  cur = Math.min(i, deck.slides.length - 1);
  renderStrip(); renderSlide(); changed();
  toast(t('Slide deleted. Undo brings it back.'));
}
function moveSlide(from, to) {
  if (to < 0 || to >= deck.slides.length || from === to) return;
  touch(false);
  const [s] = deck.slides.splice(from, 1);
  deck.slides.splice(to, 0, s);
  cur = to;
  renderStrip(); renderSlide(); changed();
}
function mergeUp(i) {
  if (i < 1) return;
  touch(false);
  const [s] = deck.slides.splice(i, 1);
  const prev = deck.slides[i - 1];
  prev.blocks.push(...s.blocks);
  if (s.notes) prev.notes = [prev.notes, s.notes].filter(Boolean).join('\n\n');
  cur = i - 1;
  renderStrip(); renderSlide(); changed();
}
// Copy slides to paste into this deck or another one
function copySlides(idx) {
  const slides = idx.map(i => deck.slides[i]);
  try { localStorage.setItem(CLIP, JSON.stringify({ at: Date.now(), slides })); } catch { toast(t("Couldn't copy: this browser is blocking storage")); return; }
  toast(tn(slides.length, 'Copied {} slide. Paste it here or in another deck.', 'Copied {} slides. Paste them here or in another deck.'));
  updatePaste();
}
function clip() { try { return JSON.parse(localStorage.getItem(CLIP) || 'null'); } catch { return null; } }
function updatePaste() {
  const c = clip(), b = $('.sl-paste-slides', root);
  b.hidden = !c?.slides?.length;
  if (c?.slides?.length) b.textContent = tn(c.slides.length, 'Paste {} slide', 'Paste {} slides');
}
function pasteSlides() {
  const c = clip();
  if (!c?.slides?.length) return;
  touch(false);
  const copies = c.slides.map(cloneSlide);
  deck.slides.splice(cur + 1, 0, ...copies);
  cur += copies.length;
  renderStrip(); renderSlide(); changed();
}
addEventListener('storage', e => { if (e.key === CLIP && deck) updatePaste(); });

// ── The slide being edited ──
function destroyViews() { views.forEach(v => v.destroy()); views.clear(); activeView = null; }
function renderSlide() {
  destroyViews();
  frame = null;
  const inner = $('.sl-stage-inner', root);
  inner.innerHTML = '';
  const s = slide();
  const shell = slideShell(deck, s);
  shell.classList.add('editing');
  fillSlide(shell, deck, s, blockEl, emptySlot);
  const L = layoutOf(s);
  if (LIST_LAYOUTS.includes(L.id) && !isFree()) {
    const body = $('.slot-body', shell);
    if (body) body.dataset.hint = t('Make a bulleted or numbered list to show it as {}', t(L.name).toLowerCase());
  }
  inner.append(shell, el('div', { class: 'sl-free-layer' }));
  hydrate(shell);
  paintSwatches();
  fitStage();
  $('.sl-notes-text', root).value = s.notes || '';
  paintToolbar();
  checkOverflow();
}
const isFree = () => !!(slide()?.free && fmt().fixed);
// An empty part of the layout: buttons to fill it
function emptySlot(slotEl, def) {
  const wrap = el('div', { class: 'sl-slot-add' });
  if (def.kind !== 'media') {
    const b = el('button', { type: 'button', class: 'sl-add-text' }, ICONS.plus + esc(def.kind === 'title' ? t('Add a title') : t('Text')));
    b.addEventListener('click', () => addText({ slot: def.id, title: def.kind === 'title' }));
    wrap.append(b);
  }
  if (def.kind !== 'title') {
    const b = el('button', { type: 'button', class: 'sl-add-pic' }, ICONS.image + esc(t('Picture')));
    b.addEventListener('click', async () => addImages(await pickFile({ accept: 'image/*', multiple: true }), null, def.id));
    wrap.append(b);
  }
  slotEl.append(wrap);
}
// The toolbar's colour dots show this theme's colours
function paintSwatches() {
  const th = getTheme(deck), tb = $('.sl-toolbar', root);
  tb.style.setProperty('--sw-fg', th.fg); tb.style.setProperty('--sw-bg', th.bg);
  for (const [k, v] of Object.entries(th.palette)) tb.style.setProperty('--sw-' + k, v);
}
function blockEl(b) {
  if (b.type === 'image') {
    const fig = imageEl(b);
    fig.classList.add('sl-block');
    fig.dataset.id = b.id;
    fig.tabIndex = 0;
    fig.setAttribute('role', 'button');
    fig.setAttribute('aria-label', t('Picture') + (b.alt ? ': ' + b.alt : ''));
    if (selected?.id === b.id) fig.classList.add('selected');
    fig.addEventListener('click', () => select({ kind: 'image', id: b.id }));
    // freeform: press on a picture and drag to move it
    fig.addEventListener('pointerdown', e => {
      if (!isFree() || e.button > 0) return;
      e.preventDefault();
      select({ kind: 'image', id: b.id });
      frame?.drag?.(e, 'move');
    });
    fig.addEventListener('keydown', e => {
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteBlock(b.id); }
      if (e.key === 'Enter') select({ kind: 'image', id: b.id });
    });
    return fig;
  }
  const box = el('div', { class: 'sl-block sl-textbox', 'data-id': b.id });
  const view = createEditor(box, b.doc, {
    label: t('Slide text'),
    placeholders: { heading: l => t(l === 1 ? 'Title' : l === 2 ? 'Slide title' : 'Subheading'), text: t('Type, or press / for more') },
    onChange: json => { touch(!formatting); b.doc = json; changed(!formatting); paintToolbar(); },
    onFocus: v => { activeView = v; selected = { kind: 'text', id: b.id }; markSelected(); paintToolbar(); },
    onSelection: v => { if (v === activeView) paintToolbar(); },
    onUndo: undo, onRedo: redo,
    onSlash: v => slashMenu(v, b),
    onFiles: files => addImages(files, b.id),
    onEmptyDelete: () => {
      if (slide().blocks.length < 2) return false;
      deleteBlock(b.id);
      return true;
    },
  });
  views.set(b.id, view);
  return box;
}
// Scale the slide to fit the space (fixed slides fit both ways; fluid ones fit the width)
function fitStage() {
  const stage = $('.sl-stage', root), inner = $('.sl-stage-inner', root), shell = $('.sl-slide', inner);
  if (!shell || !deck) return;
  const f = fmt();
  const pad = innerWidth < 760 ? 16 : 40;
  const w = stage.clientWidth - pad * 2, h = stage.clientHeight - pad * 2;
  const k = Math.max(0.15, f.fixed ? Math.min(w / f.w, h / f.h) : Math.min(1, w / f.w));
  shell.style.transform = `scale(${k})`;
  inner.style.width = f.w * k + 'px';
  inner.style.height = (f.fixed ? f.h : shell.offsetHeight) * k + 'px';
  if (frame) drawFree();
}
function checkOverflow() {
  const shell = $('.sl-stage .sl-slide', root);
  if (!shell || !deck) return;
  fitText(shell);
  const over = overflowing(shell);
  $('.sl-overflow', root).hidden = !over;
  if (!fmt().fixed) fitStage();
}
function select(s) {
  selected = s;
  if (!s || s.kind !== 'text') { activeView = null; if (document.activeElement?.closest?.('.sl-textbox')) document.activeElement.blur(); }
  markSelected();
  paintToolbar();
  if (s?.kind === 'image') $(`.sl-block[data-id="${s.id}"]`, root)?.focus();
}
function markSelected() {
  $$('.sl-stage .sl-block', root).forEach(e => e.classList.toggle('selected', (selected?.kind === 'image' || isFree()) && e.dataset.id === selected?.id));
}
// Freeform: the frame and handles around the chosen block
let frame = null;
function drawFree() {
  const layer = $('.sl-free-layer', root);
  if (!layer || !deck) return;
  const s = slide(), b = isFree() && selected && s.blocks.find(x => x.id === selected.id);
  if (!b) { layer.innerHTML = ''; frame = null; return; }
  const shell = $('.sl-stage .sl-slide', root);
  const k = shell.getBoundingClientRect().width / shell.offsetWidth || 1;
  const others = s.blocks.filter(x => x !== b && x.box).map(x => ({ box: x.box, h: $(`[data-id="${x.id}"]`, shell)?.offsetHeight || 0 }));
  frame = drawFrame({ layer, shell, k, block: b, others, onBegin: () => touch(false), onEnd: () => changed() });
}
function paintToolbar() {
  const tbText = $('.sl-tb-text', root), tbImg = $('.sl-tb-image', root);
  const textOn = !!(activeView && selected?.kind === 'text' && views.get(selected.id) === activeView);
  tbText.hidden = !textOn;
  tbImg.hidden = selected?.kind !== 'image';
  if (textOn) {
    const st = activeView.state;
    $('.sl-style', root).value = currentStyle(st);
    for (const m of ['strong', 'em', 'underline']) $(`[data-a="${m}"]`, root).setAttribute('aria-pressed', String(markActive(st, m)));
    const l = listState(st);
    $('[data-a="bullets"]', root).setAttribute('aria-pressed', String(l === 'bullets'));
    $('[data-a="numbers"]', root).setAttribute('aria-pressed', String(l === 'numbers'));
    const a = currentAlign(st);
    for (const x of ['left', 'center', 'right']) $(`[data-a="${x}"]`, root).setAttribute('aria-pressed', String(a === x));
    $('[data-a="link"]', root).setAttribute('aria-pressed', String(!!linkAt(st)));
  }
  if (selected?.kind === 'image') {
    const b = slide().blocks.find(x => x.id === selected.id);
    $$('[data-size]', root).forEach(x => x.setAttribute('aria-pressed', String(b?.size === x.dataset.size)));
  }
  $('[data-a="notes"]', root).setAttribute('aria-pressed', String(!$('.sl-notes', root).hidden));
  const fb = $('[data-a="free"]', root);
  fb.hidden = !fmt().fixed;
  fb.setAttribute('aria-pressed', String(isFree()));
  $('.sl-free-label', fb).textContent = isFree() ? t('Back to grid') : t('Freeform');
  fb.title = isFree() ? t('Put the blocks back into the layout') : t('Move, resize and rotate blocks anywhere');
  if (selected?.kind === 'image') {
    const b = slide().blocks.find(x => x.id === selected.id);
    const L = layoutOf(slide());
    const inMedia = b && !isFree() && L.slots.find(x => x.id === slotFor(L, b))?.kind === 'media';
    $('.sl-tb-image .sl-seg', root).hidden = !!inMedia;
    $('.sl-tb-image .sl-tb-label', root).hidden = !!inMedia;
  }
  drawFree();
}

// ── Toolbar ──
async function onToolbar(e) {
  const b = e.target.closest('button');
  if (!b) return;
  if (burst) endBurst();
  formatting = true;
  try { await toolbarAction(b); } finally { formatting = false; }
}
async function toolbarAction(b) {
  if (b.dataset.color && activeView) { setColor(activeView, b.dataset.color); return; }
  if (b.dataset.size) { setImageSize(b.dataset.size); return; }
  const a = b.dataset.a;
  const v = activeView;
  switch (a) {
    case 'add-slide': addSlide(); break;
    case 'add-text': addText(); break;
    case 'add-image': addImages(await pickFile({ accept: 'image/*', multiple: true })); break;
    case 'add-camera': addImages(await pickFile({ accept: 'image/*', capture: 'environment' })); break;
    case 'strong': case 'em': case 'underline': if (v) toggle(v, a); break;
    case 'bullets': if (v) toggleList(v, false); break;
    case 'numbers': if (v) toggleList(v, true); break;
    case 'left': case 'center': case 'right': if (v) setAlign(v, a); break;
    case 'link': if (v) {
      const now = linkAt(v.state);
      const href = await promptBox(t('Link'), now, { label: t('Web address'), ok: t('Save'), placeholder: 'https://' });
      if (href !== null) setLink(v, href);
      else v.focus();
    } break;
    case 'block-menu': blockMenu(b); break;
    case 'layout': chooseLayout(); break;
    case 'theme': chooseTheme(); break;
    case 'free': toggleFree(); break;
    case 'alt': editAlt(); break;
    case 'replace': replaceImage(); break;
    case 'up': moveBlock(selected?.id, -1); break;
    case 'down': moveBlock(selected?.id, 1); break;
    case 'delete-block': if (selected) deleteBlock(selected.id); break;
    case 'strip-mode':
      stripMode = stripMode === 'list' ? 'thumbs' : 'list';
      try { localStorage.setItem('slides:strip', stripMode); } catch { /* */ }
      paintStripMode(); renderStrip(); break;
    case 'notes': {
      const n = $('.sl-notes', root);
      n.hidden = !n.hidden;
      paintToolbar(); fitStage();
      if (!n.hidden) $('.sl-notes-text', root).focus();
      break;
    }
  }
}
async function blockMenu(btn) {
  const id = selected?.id;
  if (!id) return;
  const s = slide(), i = s.blocks.findIndex(x => x.id === id), blk = s.blocks[i];
  if (!blk) return;
  const L = layoutOf(s), free = isFree();
  const here = slotFor(L, blk);
  const slots = free ? [] : L.slots.filter(x => x.id !== here && x.label && (blk.type === 'image' ? x.kind !== 'title' : x.kind !== 'media'));
  const v = await menu(btn, [
    { label: t('Move up'), value: 'up', hidden: free || i < 1 },
    { label: t('Move down'), value: 'down', hidden: free || i >= s.blocks.length - 1 },
    ...slots.map(x => ({ label: t('Move to: {}', t(x.label)), value: 'slot:' + x.id })),
    { label: t('Bring to front'), value: 'front', hidden: !free || i === s.blocks.length - 1 },
    { label: t('Send to back'), value: 'back', hidden: !free || i === 0 },
    { label: t('Move to a new slide'), value: 'split' },
    { sep: true },
    { label: blk.type === 'image' ? t('Delete picture') : t('Delete text box'), value: 'del', danger: true },
  ]);
  if (v === 'up') moveBlock(id, -1);
  if (v === 'down') moveBlock(id, 1);
  if (v === 'del') deleteBlock(id);
  if (v?.startsWith('slot:')) { touch(false); blk.slot = v.slice(5); renderSlide(); changed(); }
  if (v === 'front' || v === 'back') {
    touch(false);
    s.blocks.splice(i, 1);
    if (v === 'front') s.blocks.push(blk); else s.blocks.unshift(blk);
    renderSlide(); changed(); select({ kind: blk.type === 'image' ? 'image' : 'text', id });
  }
  if (v === 'split') {
    touch(false);
    const [one] = s.blocks.splice(i, 1);
    delete one.slot; delete one.box; delete one.from;
    const ns = { id: uid(), notes: '', blocks: [one] };
    deck.slides.splice(cur + 1, 0, ns);
    cur += 1;
    renderStrip(); renderSlide(); changed();
  }
}
// ── Layout, theme, freeform ──
async function chooseLayout() {
  const id = await layoutPicker(slide());
  if (id) setLayout(id);
}
function setLayout(id) {
  touch(false);
  const s = slide();
  if (s.free) backToGrid(s);
  applyLayout(s, id);
  selected = null;
  renderSlide(); changed();
  toast(t('Layout: {}', t(LAYOUTS.find(l => l.id === id)?.name || '')));
}
async function chooseTheme() {
  const r = await themePicker(deck, slide());
  if (!r) return;
  if ('build' in r) {
    const th = await themeBuilder(deck, slide(), r.build, { match: r.match });
    if (th && th !== 'deleted') setTheme('custom', th);
    else if (th === 'deleted' && deck.theme === 'custom' && deck.customTheme?.key === r.build?.key) toast(t('Theme deleted from your list. This deck keeps it until you pick another.'));
    return;
  }
  setTheme(r.theme, r.customTheme);
}
async function setTheme(id, custom) {
  touch(false);
  deck.theme = id;
  if (id === 'custom') deck.customTheme = custom; else delete deck.customTheme;
  await ensureFonts(deck);
  renderStrip(); renderSlide(); changed();
}
function toggleFree() {
  if (!fmt().fixed) return;
  touch(false);
  const s = slide();
  if (s.free) { backToGrid(s); toast(t('Back to the grid. Every block is still here.')); }
  else { enterFree(s, $('.sl-stage .sl-slide', root)); toast(t('Freeform: drag the Move tab, the side handles or the round arrow.')); }
  selected = null;
  renderSlide(); changed();
}
async function setupPage() {
  const r = await pageSetup(deck);
  if (!r) return;
  touch(false);
  deck.format = r.format;
  deck.setup = r.setup;
  renderStrip(); renderSlide(); changed();
}
function insertAt() {
  const s = slide();
  if (!selected) return s.blocks.length;
  const i = s.blocks.findIndex(b => b.id === selected.id);
  return i < 0 ? s.blocks.length : i + 1;
}
function addText({ slot, title } = {}) {
  touch(false);
  const b = textBlock(title ? { type: 'doc', content: [{ type: 'heading', attrs: { level: 2, align: null } }] } : textDoc());
  const s = slide();
  const sel = selected && s.blocks.find(x => x.id === selected.id);
  if (slot) b.slot = slot;
  else if (sel?.slot && sel.type === 'text' && layoutOf(s).slots.find(x => x.id === sel.slot)?.kind === 'any') b.slot = sel.slot;
  if (isFree()) b.box = newBox(s, false);
  s.blocks.splice(isFree() ? s.blocks.length : insertAt(), 0, b);
  selected = { kind: 'text', id: b.id };
  renderSlide(); changed();
  const v = views.get(b.id);
  if (v) focusEnd(v);
}
async function addImages(files, afterId, slot) {
  files = (files || []).filter(f => f && f.type.startsWith('image/'));
  if (!files.length) return;
  const hashes = [];
  for (const f of files) {
    try { hashes.push(await putAsset(f)); } catch { toast(t("Couldn't add that picture: this browser is blocking storage")); return; }
  }
  touch(false);
  const s = slide();
  let at = afterId ? s.blocks.findIndex(b => b.id === afterId) + 1 : insertAt();
  if (at <= 0) at = s.blocks.length;
  const onlyPictures = s.blocks.every(b => b.type === 'image' || !b.doc.content?.some(n => n.content?.length));
  const blocks = hashes.map(h => imageBlock(h, '', files.length > 1 ? 's' : onlyPictures ? 'l' : 'm'));
  const L = layoutOf(s);
  blocks.forEach((b, n) => {
    if (slot) b.slot = slot;
    if (isFree()) { b.box = newBox(s, true); b.box.x += n * 30; b.box.y += n * 30; }
  });
  if (!slot && !L.slots.some(x => x.kind === 'media')) {
    const near = s.blocks[at - 1];
    if (near?.slot && L.slots.find(x => x.id === near.slot)?.kind === 'any') blocks.forEach(b => { b.slot = near.slot; });
  }
  if (isFree()) at = s.blocks.length;
  s.blocks.splice(at, 0, ...blocks);
  selected = { kind: 'image', id: blocks.at(-1).id };
  renderSlide(); changed();
  select(selected);
}
function setImageSize(size) {
  const b = slide().blocks.find(x => x.id === selected?.id);
  if (!b) return;
  touch(false); b.size = size; renderSlide(); changed();
}
async function editAlt() {
  const b = slide().blocks.find(x => x.id === selected?.id);
  if (!b) return;
  const v = await promptBox(t('Alt text'), b.alt || '', { label: t('Describe the picture for people who can\'t see it'), ok: t('Save') });
  if (v === null) return;
  touch(false); b.alt = v; renderSlide(); changed();
}
async function replaceImage() {
  const b = slide().blocks.find(x => x.id === selected?.id);
  if (!b) return;
  const [f] = await pickFile({ accept: 'image/*' });
  if (!f) return;
  const h = await putAsset(f);
  touch(false); b.asset = h; renderSlide(); changed();
}
function moveBlock(id, d) {
  const s = slide(), i = s.blocks.findIndex(b => b.id === id), j = i + d;
  if (i < 0 || j < 0 || j >= s.blocks.length) return;
  touch(false);
  [s.blocks[i], s.blocks[j]] = [s.blocks[j], s.blocks[i]];
  renderSlide(); changed();
  if (selected?.kind === 'text') { const v = views.get(id); if (v) focusEnd(v); }
}
function deleteBlock(id) {
  const s = slide(), i = s.blocks.findIndex(b => b.id === id);
  if (i < 0) return;
  touch(false);
  s.blocks.splice(i, 1);
  selected = null;
  renderSlide(); changed();
  const prev = s.blocks[Math.max(0, i - 1)];
  if (prev?.type === 'text') { const v = views.get(prev.id); if (v) focusEnd(v); }
}

// ── The / menu: type to narrow it down ──
async function slashMenu(view, b) {
  const pos = view.coordsAtPos(view.state.selection.from);
  const anchor = el('span', { class: 'sl-caret-anchor' });
  anchor.style.left = pos.left + 'px'; anchor.style.top = pos.top + 'px'; anchor.style.height = (pos.bottom - pos.top) + 'px';
  document.body.append(anchor);
  const gT = t('Text'), gI = t('Insert'), gL = t('Layout'), gD = t('Design');
  const v = await palette(anchor, [
    { label: t('Title'), value: 'title', group: gT }, { label: t('Heading'), value: 'heading', group: gT },
    { label: t('Subheading'), value: 'subheading', group: gT }, { label: t('Text'), value: 'text', group: gT },
    { label: t('Bulleted list'), value: 'bullets', group: gT }, { label: t('Numbered list'), value: 'numbers', group: gT },
    { label: t('Picture'), value: 'image', group: gI }, { label: t('Camera'), value: 'camera', group: gI, hidden: !isTouch() },
    { label: t('New slide'), value: 'slide', group: gI },
    ...LAYOUTS.map(L => ({ label: t(L.name), value: 'layout:' + L.id, group: gL, keys: 'layout ' + L.id })),
    { label: t('Theme…'), value: 'theme', group: gD }, { label: t('Page setup…'), value: 'setup', group: gD },
    { label: isFree() ? t('Back to grid') : t('Freeform'), value: 'free', group: gD, hidden: !fmt().fixed },
  ], { placeholder: t('Type to search') });
  anchor.remove();
  if (v === false) { view.focus(); return; }
  if (v === null) { view.focus(); view.dispatch(view.state.tr.insertText('/')); return; }
  if (['title', 'heading', 'subheading', 'text'].includes(v)) { view.focus(); setStyle(view, v); }
  if (v === 'bullets') { view.focus(); toggleList(view, false); }
  if (v === 'numbers') { view.focus(); toggleList(view, true); }
  if (v === 'image') addImages(await pickFile({ accept: 'image/*', multiple: true }), b.id);
  if (v === 'camera') addImages(await pickFile({ accept: 'image/*', capture: 'environment' }), b.id);
  if (v === 'slide') addSlide();
  if (v.startsWith?.('layout:')) setLayout(v.slice(7));
  if (v === 'theme') chooseTheme();
  if (v === 'setup') setupPage();
  if (v === 'free') toggleFree();
}

// ── Deck-level actions from the top bar ──
export async function deckMenu(btn) {
  const v = await menu(btn, [
    { label: t('Page setup…'), value: 'setup' },
    { label: t('Theme…'), value: 'theme' },
    { label: t('Copy all slides'), value: 'copy-all' },
    { sep: true },
    { label: t('Delete deck'), value: 'delete', danger: true },
  ]);
  if (v === 'setup') setupPage();
  if (v === 'theme') chooseTheme();
  if (v === 'copy-all') copySlides(deck.slides.map((_, i) => i));
  if (v === 'delete' && await confirmBox(t('Delete this deck?'), t('“{}” will be deleted from this device. This can\'t be undone.', deck.title || t('Untitled deck')), { ok: t('Delete'), danger: true })) {
    const id = deck.id;
    clearTimeout(saveT);
    destroyViews(); deck = null;
    await deleteDeck(id);
    toast(t('Deck deleted'));
    onClose(true);
  }
}
export const FORMAT_CHOICES = [
  ['slides16', 'Slides 16:9', 'For projectors and screens'],
  ['slides4', 'Slides 4:3', 'For older projectors'],
  ['cards', 'Cards', 'Scroll on any screen; grow with the content'],
  ['page', 'Page', 'A document: handouts, one-pagers'],
];
export function formatPicker(value) {
  const wrap = el('div', { class: 'sl-formats', role: 'radiogroup', 'aria-label': t('Slide size') });
  wrap.innerHTML = FORMAT_CHOICES.map(([v, name, sub]) => `<button type="button" role="radio" class="sl-format" data-f="${v}" aria-checked="${v === value}">
    <span class="sl-format-pic f-${v}"></span><b>${esc(t(name))}</b><small>${esc(t(sub))}</small></button>`).join('');
  wrap.addEventListener('click', e => {
    const b = e.target.closest('[data-f]');
    if (!b) return;
    $$('[data-f]', wrap).forEach(x => x.setAttribute('aria-checked', String(x === b)));
  });
  return wrap;
}
export function startPresenting() {
  if (!deck) return;
  if (burst) endBurst();
  flushSave();
  present(deck, cur, i => { if (deck) goTo(i); });
}

// Keys that work anywhere in the editor
function onKey(e) {
  if (!deck || root.hidden || document.querySelector('.sl-overlay, .sl-present')) return;
  const mod = e.metaKey || e.ctrlKey;
  const typing = e.target.closest?.('.ProseMirror, input, textarea, select');
  if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
  else if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redo(); }
  else if (e.key === 'F5' || (mod && e.key === 'Enter')) { e.preventDefault(); startPresenting(); }
  else if (e.key === 'Escape' && selected && !typing) select(null);
}

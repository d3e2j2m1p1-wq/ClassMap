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
import { getAsset } from './store.js';
import { saveDeck, putAsset, deleteDeck, snapshot } from './store.js';
import { paintComments, wireComments, openComments } from './comments.js';
import { shareDialog } from './sharedlg.js';
import { historyDialog } from './history.js';
import { brandFromPptx } from './pptx.js';
import { slideShell, imageEl, hydrate, thumb, fillSlide, placeFree, fitText, overflowing, ensureFonts } from './render.js';
import { LAYOUTS, LIST_LAYOUTS, layoutOf, slotFor, applyLayout } from './layouts.js';
import { getTheme } from './themes.js';
import { enterFree, backToGrid, newBox, drawFrame } from './freeform.js';
import { renderBlock, shapeEl } from './blocks.js';
import { isVisual, newTable, newToggle, newTabs, newCard, proseWords } from './blockdata.js';
import { providerName } from './embeds.js';
import { sampleChart } from './charts.js';
import { DIAGRAM_KINDS, DIAGRAM_SAMPLES } from './diagrams.js';
import { pickIcon, pickIllustration, pickPixel, editChart, editDiagram, editEmbed, editButton, editSources, linkDialog } from './insert.js';
import { editDrawing } from './draw.js';
import { editTimer, editPicker, editSeating, editTally, editGame, editCards, bellRingerSlide, exitTicketSlide } from './classedit.js';
import { readingLevel } from './reading.js';
import { getLang } from './i18n.js';
import { docText } from './model.js';
import { layoutPicker, themePicker, themeBuilder, pageSetup } from './design.js';
import { createEditor, setStyle, currentStyle, toggleList, listState, markActive, toggle, setAlign, currentAlign, setColor, setLink, linkAt, replaceDoc, COLORS, focusEnd, focusStart } from './pm.js';
import { present } from './present.js';
import { pasteDialog } from './textimport.js';
import { remixDialog, remixDeck, asTemplate } from './remix.js';
import { aiSettings } from './ai.js';
import { aiMenu, aiSettingsDialog, helperUsable, previewChanges, run, SPARK, CHECK_FACTS } from './aipanel.js';
import { applyChanges, continueWriting } from './aitasks.js';
import { deckCheckDialog } from './deckcheck.js';
import { paintMotion, wireMotion, paintBadges } from './motionpanel.js';
import { hasMotion } from './motion.js';

const CLIP = 'slides:clipboard';
let root, onClose;
let deck = null, cur = 0, views = new Map(), activeView = null, selected = null;   // selected = { kind: 'text'|'image', id }
let undoStack = [], redoStack = [], base = '', burst = false, burstT = 0, saveT = 0, thumbT = 0;
let stripMode = 'thumbs';
let formatting = false;     // a toolbar change (bold, colour, list…) is its own Undo step, apart from typing
try { stripMode = localStorage.getItem('slides:strip') === 'list' ? 'list' : 'thumbs'; } catch { /* default */ }

const MOTION_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 4l7 8-7 8"/><path d="M4 12h9" opacity=".55"/><path d="M4 7h5M4 17h5" opacity=".35"/></svg>';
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
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="insert" aria-haspopup="true">${ICONS.plus}<span>${esc(t('Insert'))}</span></button>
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
      <div class="sl-tb-group sl-tb-obj" hidden>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="obj-edit">${esc(t('Edit'))}</button>
        <span class="sl-tb-label sl-obj-size-l">${esc(t('Size'))}</span>
        <div class="sl-seg sl-obj-size" role="group" aria-label="${esc(t('Size'))}">
          ${[['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['full', 'Full width']].map(([v, l]) => `<button type="button" data-osize="${v}">${esc(t(l))}</button>`).join('')}
        </div>
        <button type="button" class="sl-tb-btn" data-a="up" aria-label="${esc(t('Move up'))}" title="${esc(t('Move up'))}">${ICONS.up}</button>
        <button type="button" class="sl-tb-btn" data-a="down" aria-label="${esc(t('Move down'))}" title="${esc(t('Move down'))}">${ICONS.down}</button>
        <button type="button" class="sl-tb-btn" data-a="delete-block" aria-label="${esc(t('Delete'))}" title="${esc(t('Delete'))}">${ICONS.trash}</button>
        <button type="button" class="sl-tb-btn" data-a="block-menu" aria-label="${esc(t('More options'))}" title="${esc(t('More options'))}">${ICONS.more}</button>
      </div>
      <div class="sl-tb-group sl-tb-table" hidden>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="row-add">+ ${esc(t('Row'))}</button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="col-add">+ ${esc(t('Column'))}</button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="row-del">− ${esc(t('Row'))}</button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="col-del">− ${esc(t('Column'))}</button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="header" aria-pressed="false">${esc(t('Header row'))}</button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="table-chart">${esc(t('Make a chart'))}</button>
        <button type="button" class="sl-tb-btn" data-a="block-menu" aria-label="${esc(t('More options'))}" title="${esc(t('More options'))}">${ICONS.more}</button>
      </div>
      <div class="sl-tb-spacer"></div>
      <div class="sl-tb-group sl-tb-design">
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="layout" title="${esc(t('Layout'))}">${ICONS.layout}<span>${esc(t('Layout'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="theme" title="${esc(t('Theme'))}">${ICONS.palette}<span>${esc(t('Theme'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="motion" aria-pressed="false" title="${esc(t('Animations, transitions and sound'))}">${MOTION_ICON}<span>${esc(t('Animate'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="free" aria-pressed="false">${ICONS.free}<span class="sl-free-label">${esc(t('Freeform'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide sl-ai-btn" data-a="ai" hidden title="${esc(t('AI helper'))}">${SPARK}<span>${esc(t('AI helper'))}</span></button>
      </div>
      <div class="sl-tb-group">
        <button type="button" class="sl-tb-btn" data-a="strip-mode" aria-label="${esc(t('Switch between slides and list'))}" title="${esc(t('Switch between slides and list'))}"></button>
        <button type="button" class="sl-tb-btn" data-a="notes" aria-label="${esc(t('Speaker notes'))}" title="${esc(t('Speaker notes'))}" aria-pressed="false">${ICONS.notes}</button>
        <button type="button" class="sl-tb-btn sl-cm-btn" data-a="comments" aria-label="${esc(t('Comments'))}" title="${esc(t('Comments'))}" aria-pressed="false">${ICONS.comment}<span class="sl-cm-count" aria-hidden="true"></span></button>
      </div>
    </div>
    <div class="sl-work">
      <aside class="sl-strip" aria-label="${esc(t('Slides'))}">
        <ol class="sl-strip-list" tabindex="0" aria-label="${esc(t('Slides. Up and down arrows move between them; Alt with an arrow moves a slide.'))}"></ol>
        <div class="sl-strip-foot">
          <button type="button" class="sl-btn sl-btn-ghost sl-add-slide">${ICONS.plus}<span>${esc(t('New slide'))}</span></button>
          <button type="button" class="sl-btn sl-btn-ghost sl-paste-slides" hidden></button>
        </div>
      </aside>
      <div class="sl-center">
        <div class="sl-stage" role="region"><p class="sl-sr" aria-live="polite"></p><div class="sl-stage-inner"></div><button type="button" class="sl-reading" hidden></button><p class="sl-ai-flag" role="note" hidden><span>${esc(t('The AI helper wrote some of this slide.'))} ${esc(CHECK_FACTS())}</span><button type="button" class="sl-btn sl-btn-ghost sl-ai-checked">${esc(t('I checked it'))}</button></p><p class="sl-overflow" hidden>${esc(t('Text runs off the slide. Move some to a new slide, or make it shorter.'))}</p></div>
        <div class="sl-notes" hidden>
          <label><span>${esc(t('Speaker notes'))}</span><textarea class="sl-notes-text" rows="3" placeholder="${esc(t('What to say on this slide (only you see these)'))}"></textarea></label>
        </div>
        <div class="sl-comments" role="region" aria-label="${esc(t('Comments'))}" hidden></div>
      </div>
      <aside class="sl-motion" role="region" aria-label="${esc(t('Animate'))}" hidden></aside>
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
  $('.sl-reading', root).addEventListener('click', e => toast(t('{}. This is a rough guide from sentence and word length: shorter sentences and everyday words make slides easier to read.', e.currentTarget.textContent), 6000));
  $('.sl-paste-slides', root).addEventListener('click', pasteSlides);
  const notes = $('.sl-notes-text', root);
  notes.addEventListener('input', () => { touch(); slide().notes = notes.value; changed(true); });
  wireComments($('.sl-comments', root), () => slide(), fn => {
    touch(false); fn(slide()); changed();
    paintComments($('.sl-comments', root), slide()); paintToolbar(); refreshThumb(cur);
  });
  wireMotion($('.sl-motion', root), {
    getDeck: () => deck, getSlide: () => slide(),
    change: (fn, msg) => { touch(false); fn(slide()); changed(); paintMotionPanel(); renderStrip(); if (msg) toast(msg); },
  });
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
  $('.sl-ai-checked', root).addEventListener('click', () => { touch(false); delete slide().ai; changed(); paintAIFlag(); });
  addEventListener('slides:ai', paintAIButton);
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
  thumbCache.clear();
  snapshot(deck, { why: 'opened', force: true }).catch(() => {});     // the deck as it was when opened (if it changed since the last one)
  selected = null; activeView = null;
  $('.sl-deck-title').value = deck.title;
  setSaved('');
  renderStrip();
  renderSlide();
  updatePaste();
  paintStripMode();
  ensureFonts(deck).then(() => { if (deck === d) { renderStrip(); refit(); } });
  paintAIButton();
  if (applyOnOpen?.id === d.id) { const c = applyOnOpen.changes; applyOnOpen = null; applyAI(c); }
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
  try { await saveDeck(deck); setSaved('saved'); } catch { setSaved('error'); return; }
  // version history: a snapshot at most every 10 minutes of editing
  snapshot(deck).catch(() => {});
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
  thumbIO?.disconnect();
  list.innerHTML = '';
  deck.slides.forEach((s, i) => list.append(stripItem(s, i)));
  markCurrent();
  // forget the pictures of slides that are gone
  const ids = new Set(deck.slides.map(x => x.id));
  for (const id of thumbCache.keys()) if (!ids.has(id)) thumbCache.delete(id);
}
const thumbW = () => (innerWidth < 760 ? 120 : 172);
// Big decks stay quick: a slide's little picture is kept until the slide (or the look) changes,
// and pictures far down the list are only drawn when they scroll into view.
const thumbCache = new Map();     // slide id → { key, node }
let thumbIO = null;
const lookKey = () => [deck.theme, JSON.stringify(deck.customTheme || ''), deck.format, JSON.stringify(deck.setup || ''), thumbW()].join('|');
function thumbFor(s) {
  const key = lookKey() + JSON.stringify(s);
  const c = thumbCache.get(s.id);
  if (c && c.key === key) return c.node;
  const node = thumb(deck, s, thumbW());
  thumbCache.set(s.id, { key, node });
  return node;
}
function lazyThumb(li, s) {
  const box = $('.sl-strip-thumb', li);
  const f = FORMATS[deck.format] || FORMATS.slides16;
  box.style.minHeight = Math.round(f.h * thumbW() / f.w) + 'px';
  thumbIO ||= new IntersectionObserver(entries => entries.forEach(en => {
    if (!en.isIntersecting) return;
    thumbIO.unobserve(en.target);
    const sl = deck?.slides.find(x => x.id === en.target.dataset.id);
    const b = $('.sl-strip-thumb', en.target);
    if (sl && b && !b.firstChild) { b.append(thumbFor(sl)); b.style.minHeight = ''; }
  }), { root: $('.sl-strip-list', root), rootMargin: '600px' });
  thumbIO.observe(li);
}
function stripItem(s, i) {
  const li = el('li', { class: 'sl-strip-item', 'data-i': i, 'data-id': s.id });
  const title = slideTitle(s) || t('Slide {}', i + 1);
  li.innerHTML = `<span class="sl-strip-n">${i + 1}</span><div class="sl-strip-thumb"></div><span class="sl-strip-title">${esc(title)}</span>
    <button type="button" class="sl-icon-btn sl-strip-more" aria-label="${esc(t('Options for slide {}', i + 1))}">${ICONS.more}</button>${hasMotion(s) ? `<span class="sl-strip-mo" title="${esc(t('Animations or a transition'))}">${MOTION_ICON}</span>` : ''}${openComments(s) ? `<span class="sl-strip-cmt" title="${esc(tn(openComments(s), '{} comment', '{} comments'))}">${ICONS.comment}${openComments(s)}</span>` : ''}`;
  li.setAttribute('aria-label', t('Slide {}', i + 1) + ': ' + title);
  if (stripMode === 'thumbs') {
    if (i < 16 || Math.abs(i - cur) < 8 || thumbCache.get(s.id)) $('.sl-strip-thumb', li).append(thumbFor(s));
    else lazyThumb(li, s);
  }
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
  if (keepFocus) {
    $('.sl-strip-list', root).focus();
    $('.sl-sr', root).textContent = t('Slide {} of {}', cur + 1, deck.slides.length) + ': ' + (slideTitle(slide()) || t('no title'));
  }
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
  if (fmt().single) { toast(t('A graphic is one card. Change the size in Page setup to add slides.')); return; }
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
  $('.sl-stage', root).setAttribute('aria-label', t('Slide {} of {}', cur + 1, deck.slides.length));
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
  if (!$('.sl-comments', root).hidden) paintComments($('.sl-comments', root), s);
  paintMotionPanel();
  paintToolbar();
  checkOverflow();
  paintAIFlag();
}
const isFree = () => !!(slide()?.free && fmt().fixed);
// The Animate panel and the numbers on the blocks, when it's open
function paintMotionPanel() {
  const box = $('.sl-motion', root);
  if (!box || !deck) return;
  if (!box.hidden) paintMotion(box, slide(), { selectedId: selected?.id || '' });
  paintBadges($('.sl-stage', root), slide(), !box.hidden);
}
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
    const more = el('button', { type: 'button', class: 'sl-add-more' }, ICONS.plus + esc(t('More')));
    more.addEventListener('click', () => insertMenu(more, { slot: def.id }));
    wrap.append(b, more);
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
  if (b.type === 'text') return textEl(b);
  if (b.type === 'table') return tableEl(b);
  if (b.type === 'card' || b.type === 'toggle' || b.type === 'tabs' || (b.type === 'shape' && b.shape !== 'line')) return boxEl(b);
  // pictures and the other things you place (charts, diagrams, drawings, icons, video, embeds, buttons, sources)
  const kind = b.type === 'image' ? 'image' : 'obj';
  const fig = b.type === 'image' ? imageEl(b) : renderBlock(b, { imageEl });
  fig.classList.add('sl-block', 'sl-objblock');
  fig.dataset.id = b.id;
  fig.tabIndex = 0;
  fig.setAttribute('role', 'button');
  fig.setAttribute('aria-label', t(TYPE_NAMES[b.type] || 'Block') + (b.alt ? ': ' + b.alt : b.type === 'image' && !b.decorative ? ' (' + t('no alt text') + ')' : ''));
  if (selected?.id === b.id) fig.classList.add('selected');
  // a picture with no alt text says so (only here, never on the slide itself)
  if (b.type === 'image' && !String(b.alt || '').trim() && !b.decorative) {
    // a tap target for mouse and touch; screen readers hear "no alt text" in the picture's name instead
    const chip = el('button', { type: 'button', class: 'sl-alt-chip', tabindex: '-1', 'aria-hidden': 'true' });
    chip.textContent = t('Add alt text');
    chip.addEventListener('click', e => { e.stopPropagation(); select({ kind: 'image', id: b.id }); editAlt(b.id); });
    fig.append(chip);
  }
  // links and buttons inside don't navigate while editing; the embed cover's Load button still works
  fig.addEventListener('click', e => {
    if (!e.target.closest('.sl-embed-load')) { const a = e.target.closest('a'); if (a) e.preventDefault(); }
    select({ kind, id: b.id });
  });
  fig.addEventListener('dblclick', () => { if (kind === 'obj') editBlock(b.id); });
  // freeform: press on it and drag to move it
  fig.addEventListener('pointerdown', e => {
    if (!isFree() || e.button > 0 || e.target.closest('video, iframe, .sl-embed-load')) return;
    e.preventDefault();
    select({ kind, id: b.id });
    frame?.drag?.(e, 'move');
  });
  fig.addEventListener('keydown', e => {
    if (e.target !== fig) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteBlock(b.id); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (kind === 'obj' && selected?.id === b.id) editBlock(b.id); else select({ kind, id: b.id }); }
  });
  return fig;
}
const TYPE_NAMES = { timer: 'Timer', picker: 'Name picker', seating: 'Seating chart', tally: 'Hands-up tally', gameboard: 'Review game board', flashcards: 'Flashcards', shape: 'Shape', image: 'Picture', video: 'Video', chart: 'Chart', diagram: 'Diagram', drawing: 'Drawing', icon: 'Icon', embed: 'Embed', button: 'Button', sources: 'Sources', table: 'Table', card: 'Box', toggle: 'Toggle', tabs: 'Tabs' };

// A ProseMirror editor for some text inside a block. `key` names it in `views` (the block id for
// the main text, so focusing and the / menu work the same everywhere).
function editorIn(mount, b, key, getDoc, setDoc, { placeholder, emptyDelete = false } = {}) {
  const view = createEditor(mount, getDoc(), {
    label: t('Slide text'),
    placeholders: { heading: l => t(l === 1 ? 'Title' : l === 2 ? 'Slide title' : 'Subheading'), text: placeholder || t('Type, or press / for more') },
    onChange: (json, v) => { touch(!formatting); setDoc(json); changed(!formatting); paintToolbar(); if (key === b.id && b.doc) plusPlus(v, b); },
    onFocus: v => { activeView = v; selected = { kind: 'text', id: b.id }; markSelected(); paintToolbar(); },
    onSelection: v => { if (v === activeView) paintToolbar(); },
    onUndo: undo, onRedo: redo,
    onSlash: v => slashMenu(v, b),
    onFiles: files => addImages(files, b.id),
    onEmptyDelete: () => {
      if (!emptyDelete || slide().blocks.length < 2) return false;
      deleteBlock(b.id);
      return true;
    },
  });
  views.set(key, view);
  return view;
}
function textEl(b) {
  const box = el('div', { class: 'sl-block sl-textbox', 'data-id': b.id });
  editorIn(box, b, b.id, () => b.doc, d => { b.doc = d; }, { emptyDelete: true });
  return box;
}
// Boxes (nested cards), toggles and tabs: text you edit in place, inside a frame
const tabAt = new Map();          // which tab each tabs block shows while editing
function boxEl(b) {
  if (b.type === 'shape') {
    const sh = shapeEl(b);
    sh.classList.add('sl-block', 'sl-boxblock');
    sh.dataset.id = b.id;
    const mount = el('div', { class: 'sl-shape-text' });
    sh.append(mount);
    editorIn(mount, b, b.id, () => b.doc || { type: 'doc', content: [{ type: 'paragraph', attrs: { align: 'center' } }] }, d => { b.doc = d; }, { placeholder: t('Text') });
    return sh;
  }
  const box = el('div', { class: 'sl-block sl-boxblock', 'data-id': b.id });
  if (b.type === 'card') {
    box.classList.add('sl-cardblock', 'tone-' + (b.tone || 'plain'));
    editorIn(box, b, b.id, () => b.doc, d => { b.doc = d; }, { placeholder: t('Text in a box') });
    return box;
  }
  if (b.type === 'toggle') {
    box.classList.add('sl-toggle', 'editing-toggle');
    const head = el('div', { class: 'sl-toggle-head' }, `<span class="sl-toggle-caret" aria-hidden="true">▸</span>`);
    const title = el('input', { type: 'text', class: 'sl-toggle-title', placeholder: t('Toggle title (tap it to open when presenting)'), 'aria-label': t('Toggle title'), maxlength: 300 });
    title.value = b.title || '';
    title.addEventListener('input', () => { touch(true); b.title = title.value; changed(true); });
    title.addEventListener('focus', () => { activeView = null; selected = { kind: 'obj', id: b.id }; markSelected(); paintToolbar(); });
    title.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); const v = views.get(b.id); if (v) focusStart(v); } });
    head.append(title);
    const bodyEl = el('div', { class: 'sl-toggle-body' });
    box.append(head, bodyEl);
    editorIn(bodyEl, b, b.id, () => b.doc, d => { b.doc = d; }, { placeholder: t('What shows when it opens') });
    return box;
  }
  // tabs
  box.classList.add('sl-tabs');
  const at = Math.min(tabAt.get(b.id) || 0, b.tabs.length - 1);
  const list = el('div', { class: 'sl-tablist', role: 'tablist' });
  b.tabs.forEach((x, i) => {
    const tab = el('div', { class: 'sl-tab', role: 'tab', 'aria-selected': String(i === at) });
    const inp = el('input', { type: 'text', class: 'sl-tab-label', placeholder: t('Tab {}', i + 1), 'aria-label': t('Tab {} name', i + 1), maxlength: 60 });
    inp.value = x.label || '';
    inp.size = Math.max(5, (inp.value || inp.placeholder).length + 1);
    inp.addEventListener('input', () => { touch(true); x.label = inp.value; inp.size = Math.max(5, inp.value.length + 1); changed(true); });
    inp.addEventListener('focus', () => {
      activeView = null; selected = { kind: 'obj', id: b.id }; markSelected(); paintToolbar();
      if (i !== (tabAt.get(b.id) || 0)) { tabAt.set(b.id, i); renderSlide(); $$(`.sl-stage .sl-block[data-id="${b.id}"] .sl-tab-label`, root)[i]?.focus(); }
    });
    tab.append(inp);
    list.append(tab);
  });
  const add = el('button', { type: 'button', class: 'sl-tab-add', 'aria-label': t('Add a tab'), title: t('Add a tab') }, '+');
  add.addEventListener('click', () => {
    if (b.tabs.length >= 8) return;
    touch(false); b.tabs.push({ label: '', doc: textDoc() }); tabAt.set(b.id, b.tabs.length - 1); renderSlide(); changed();
    $(`.sl-block[data-id="${b.id}"] .sl-tab:last-of-type input`, root)?.focus();
  });
  list.append(add);
  const panel = el('div', { class: 'sl-tabpanel' });
  box.append(list, panel);
  const tab = b.tabs[at];
  editorIn(panel, b, b.id, () => tab.doc, d => { tab.doc = d; }, { placeholder: t('What this tab shows') });
  return box;
}

// Tables: type straight into the cells (Tab moves on, and adds a row at the end)
function tableEl(b) {
  const wrap = el('div', { class: 'sl-block sl-table-wrap', 'data-id': b.id });
  const tb = el('table', { class: 'sl-table' });
  b.rows.forEach((r, i) => {
    const tr = el('tr');
    r.forEach((c, j) => {
      const td = el(i === 0 && b.header ? 'th' : 'td');
      td.contentEditable = 'plaintext-only';
      if (td.contentEditable !== 'plaintext-only') td.contentEditable = 'true';
      td.textContent = c;
      td.dataset.r = i; td.dataset.c = j;
      td.setAttribute('aria-label', t('Row {}, column {}', i + 1, j + 1));
      td.addEventListener('focus', () => { activeView = null; selected = { kind: 'table', id: b.id, r: i, c: j }; markSelected(); paintToolbar(); });
      td.addEventListener('input', () => { touch(true); b.rows[i][j] = td.innerText.replace(/\n$/, ''); changed(true); });
      td.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\t/g, ' ')); });
      td.addEventListener('keydown', e => {
        if (e.key === 'Tab') {
          e.preventDefault();
          let r2 = i, c2 = j + (e.shiftKey ? -1 : 1);
          if (c2 >= r.length) { c2 = 0; r2++; } if (c2 < 0) { c2 = r.length - 1; r2--; }
          if (r2 >= b.rows.length) { tableOp('row-add', b.id, i, j); r2 = b.rows.length - 1; }
          if (r2 >= 0) focusCell(b.id, r2, c2);
        } else if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          if (i + 1 < b.rows.length) focusCell(b.id, i + 1, j); else { tableOp('row-add', b.id, i, j); focusCell(b.id, i + 1, j); }
        } else if (e.key === 'Escape') { td.blur(); select({ kind: 'obj', id: b.id }); }
      });
      tr.append(td);
    });
    tb.append(tr);
  });
  wrap.append(tb);
  return wrap;
}
function focusCell(id, r, c) {
  const td = $(`.sl-stage .sl-block[data-id="${id}"] [data-r="${r}"][data-c="${c}"]`, root);
  if (!td) return;
  td.focus();
  const sel = getSelection(), rg = document.createRange();
  rg.selectNodeContents(td); rg.collapse(false); sel.removeAllRanges(); sel.addRange(rg);
}
function tableOp(op, id = selected?.id, r = selected?.r ?? 0, c = selected?.c ?? 0) {
  const b = slide().blocks.find(x => x.id === id);
  if (!b || b.type !== 'table') return;
  touch(false);
  const cols = b.rows[0].length;
  if (op === 'row-add') b.rows.splice(r + 1, 0, Array(cols).fill(''));
  if (op === 'col-add' && cols < 20) b.rows.forEach(row => row.splice(c + 1, 0, ''));
  if (op === 'row-del' && b.rows.length > 1) b.rows.splice(r, 1);
  if (op === 'col-del' && cols > 1) b.rows.forEach(row => row.splice(c, 1));
  if (op === 'header') b.header = !b.header;
  renderSlide(); changed();
  const r2 = op === 'row-add' ? r + 1 : Math.min(r, b.rows.length - 1), c2 = op === 'col-add' ? c + 1 : Math.min(c, b.rows[0].length - 1);
  if (op !== 'header') focusCell(id, r2, c2); else focusCell(id, r, c);
}
function chartFromTable(id = selected?.id) {
  const b = slide().blocks.find(x => x.id === id);
  if (!b) return;
  const head = b.header ? b.rows[0].slice() : ['', ...b.rows[0].slice(1).map((_, i) => t('Series {}', i + 1))];
  const rows = (b.header ? b.rows.slice(1) : b.rows).map(r => r.slice());
  insertBlock({ type: 'chart', kind: 'bar', head, rows, size: 'l' }, { after: id });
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
  paintReading();
  const over = overflowing(shell);
  $('.sl-overflow', root).hidden = !over;
  if (!fmt().fixed) fitStage();
}
const SIZED = new Set(['video', 'chart', 'diagram', 'drawing', 'icon', 'embed', 'shape', 'timer', 'picker', 'seating', 'tally', 'gameboard', 'flashcards']);
const EDITABLE = new Set(['chart', 'diagram', 'drawing', 'icon', 'embed', 'button', 'sources', 'timer', 'picker', 'seating', 'tally', 'gameboard', 'flashcards']);
function select(s) {
  selected = s;
  const mo = $('.sl-motion', root);
  if (s?.id && mo && !mo.hidden && mo.dataset.pick !== s.id) { mo.dataset.pick = s.id; paintMotionPanel(); }
  if (!s || s.kind !== 'text') { activeView = null; if (document.activeElement?.closest?.('.sl-textbox, .sl-boxblock') && s?.kind !== 'obj' && s?.kind !== 'table') document.activeElement.blur(); }
  markSelected();
  paintToolbar();
  if (s?.kind === 'image' || (s?.kind === 'obj' && !document.activeElement?.closest?.(`.sl-block[data-id="${s.id}"]`))) $(`.sl-stage .sl-block[data-id="${s.id}"]`, root)?.focus();
}
function markSelected() {
  $$('.sl-stage .sl-block', root).forEach(e => e.classList.toggle('selected', (selected?.kind === 'image' || selected?.kind === 'obj' || isFree()) && e.dataset.id === selected?.id));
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
  const textOn = !!(activeView && selected?.kind === 'text' && [...views.values()].includes(activeView));
  tbText.hidden = !textOn;
  tbImg.hidden = selected?.kind !== 'image';
  $('.sl-tb-table', root).hidden = selected?.kind !== 'table';
  const ob = selected?.kind === 'obj' && slide().blocks.find(x => x.id === selected.id);
  $('.sl-tb-obj', root).hidden = !ob;
  if (ob) {
    const sized = SIZED.has(ob.type);
    $('.sl-obj-size', root).hidden = !sized; $('.sl-obj-size-l', root).hidden = !sized;
    $$('[data-osize]', root).forEach(x => x.setAttribute('aria-pressed', String(ob.size === x.dataset.osize)));
    $('[data-a="obj-edit"]', root).hidden = !EDITABLE.has(ob.type);
  }
  if (selected?.kind === 'table') {
    const tb = slide().blocks.find(x => x.id === selected.id);
    $('[data-a="header"]', root).setAttribute('aria-pressed', String(!!tb?.header));
  }
  $('[data-a="add-slide"]', root).hidden = !!fmt().single;
  $('.sl-add-slide', root).hidden = !!fmt().single;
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
  $('[data-a="comments"]', root).setAttribute('aria-pressed', String(!$('.sl-comments', root).hidden));
  $('[data-a="motion"]', root).setAttribute('aria-pressed', String(!$('.sl-motion', root).hidden));
  const nc = slide() ? openComments(slide()) : 0;
  $('.sl-cm-count', root).textContent = nc ? String(nc) : '';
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
  if (b.dataset.osize) { setImageSize(b.dataset.osize); return; }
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
      const r = await linkDialog(deck, linkAt(v.state) || '');
      if (r) setLink(v, r.href, r.label);
      else v.focus();
    } break;
    case 'insert': insertMenu(b); break;
    case 'obj-edit': editBlock(selected?.id); break;
    case 'row-add': case 'col-add': case 'row-del': case 'col-del': case 'header': tableOp(a); break;
    case 'table-chart': chartFromTable(); break;
    case 'block-menu': blockMenu(b); break;
    case 'layout': chooseLayout(); break;
    case 'theme': chooseTheme(); break;
    case 'ai': openAI(b); break;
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
    case 'comments': {
      const c = $('.sl-comments', root);
      c.hidden = !c.hidden;
      if (!c.hidden) paintComments(c, slide());
      paintToolbar(); fitStage();
      if (!c.hidden) $('.sl-cm-add textarea', c)?.focus();
      break;
    }
    case 'motion': {
      const m = $('.sl-motion', root);
      m.hidden = !m.hidden;
      paintMotionPanel(); paintToolbar(); fitStage();
      if (!m.hidden) $('select, button', m)?.focus();
      break;
    }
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
  const slots = free ? [] : L.slots.filter(x => x.id !== here && x.label && (isVisual(blk) ? x.kind !== 'title' : x.kind !== 'media'));
  const v = await menu(btn, [
    { label: t('Move up'), value: 'up', hidden: free || i < 1 },
    { label: t('Move down'), value: 'down', hidden: free || i >= s.blocks.length - 1 },
    ...slots.map(x => ({ label: t('Move to: {}', t(x.label)), value: 'slot:' + x.id })),
    { label: t('Bring to front'), value: 'front', hidden: !free || i === s.blocks.length - 1 },
    { label: t('Send to back'), value: 'back', hidden: !free || i === 0 },
    { label: t('Move to a new slide'), value: 'split', hidden: !!fmt().single },
    { label: blk.tone === 'accent' ? t('Plain box') : t('Box in the accent colour'), value: 'tone', hidden: blk.type !== 'card' },
    { label: blk.open ? t('Starts closed when presenting') : t('Starts open when presenting'), value: 'open', hidden: blk.type !== 'toggle' },
    { label: t('Delete this tab'), value: 'deltab', hidden: blk.type !== 'tabs' || blk.tabs.length < 2 },
    { label: t('Alt text'), value: 'alt', hidden: !['video', 'drawing', 'icon', 'chart'].includes(blk.type) },
    { label: t('Colour…'), value: 'color', hidden: blk.type !== 'icon' && blk.type !== 'shape' },
    { label: t('Size…'), value: 'size', hidden: blk.type !== 'shape' || isFree() },
    { sep: true },
    { label: blk.type === 'image' ? t('Delete picture') : blk.type === 'text' ? t('Delete text box') : t('Delete'), value: 'del', danger: true },
  ]);
  if (v === 'tone') { touch(false); blk.tone = blk.tone === 'accent' ? 'plain' : 'accent'; renderSlide(); changed(); }
  if (v === 'open') { touch(false); blk.open = !blk.open; renderSlide(); changed(); toast(blk.open ? t('Starts open when presenting') : t('Starts closed when presenting')); }
  if (v === 'deltab') { touch(false); const at = tabAt.get(blk.id) || 0; blk.tabs.splice(at, 1); tabAt.set(blk.id, Math.max(0, at - 1)); renderSlide(); changed(); }
  if (v === 'alt') editAlt();
  if (v === 'color') {
    const c = await menu(btn, [['accent', 'Accent'], ['ink', 'Main text colour'], ['teal', 'Accent 1'], ['coral', 'Accent 2'], ['amber', 'Accent 3'], ['green', 'Accent 4']].map(([value, l]) => ({ label: t(l), value })));
    if (c) { touch(false); if (blk.type === 'shape') { if (blk.shape === 'line') blk.line = c; else blk.fill = c; } else blk.color = c; renderSlide(); changed(); }
  }
  if (v === 'size') {
    const z = await menu(btn, [['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['full', 'Full width']].map(([value, l]) => ({ label: t(l), value })));
    if (z) { touch(false); blk.size = z; renderSlide(); changed(); }
  }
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
  // a school's or company's colours and fonts, from one of their PowerPoints (or Google Slides, through Drive)
  if (r.brand) {
    const file = await (shareHooks.brandFile || (async () => (await pickFile({ accept: '.pptx,.potx,application/vnd.openxmlformats-officedocument.presentationml.presentation' }))[0]))();
    if (!file) return;
    let b;
    try { b = await brandFromPptx(file); } catch { toast(t("Couldn't read the colours from that file. Is it a PowerPoint (.pptx)?"), 5000); return; }
    if (b.missing.length) toast(t('{} isn’t one of the fonts here, so a similar one is used. You can add the font file in the theme builder.', b.missing.join(', ')), 7000);
    const th = await themeBuilder(deck, slide(), { name: b.name, src: b.src });
    if (th && th !== 'deleted') setTheme('custom', th);
    return;
  }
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
async function addImages(files, afterId, slot, { pixel = false, alt = '' } = {}) {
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
  const onlyPictures = s.blocks.every(b => b.type !== 'text' || !b.doc.content?.some(n => n.content?.length));
  const blocks = hashes.map(h => ({ ...imageBlock(h, alt, files.length > 1 ? 's' : onlyPictures ? 'l' : 'm'), ...(pixel ? { pixel: true } : {}) }));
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
async function editAlt(id = selected?.id) {
  const b = slide().blocks.find(x => x.id === id);
  if (!b) return false;
  const body = el('div', { class: 'sl-dialog-col' });
  body.innerHTML = `<label class="sl-field"><span>${esc(t('Describe the picture for people who can\'t see it'))}</span><input type="text" class="sl-alt-in" maxlength="250" autofocus></label>
    <label class="sl-check"><input type="checkbox" class="sl-alt-deco"> <span>${esc(t('Decorative: it adds nothing to the lesson, so screen readers skip it'))}</span></label>`;
  const inp = $('.sl-alt-in', body), deco = $('.sl-alt-deco', body);
  inp.value = b.alt || ''; deco.checked = !!b.decorative;
  const sync = () => { inp.disabled = deco.checked; };
  deco.addEventListener('change', sync); sync();
  let r = null;
  await openDialog({ title: t('Alt text'), body, actions: [{ label: t('Cancel'), value: null }, { label: t('Save'), kind: 'primary', onClick: () => { r = { alt: deco.checked ? '' : inp.value.trim(), decorative: deco.checked }; } }] });
  if (!r) return false;
  touch(false);
  b.alt = r.alt;
  if (r.decorative) b.decorative = true; else delete b.decorative;
  renderSlide(); changed();
  return true;
}
// Deck check (deckcheck.js): Go to slide, and the fixes that take a tap
async function deckCheck() {
  if (!deck) return;
  if (burst) endBurst();
  const at = id => deck.slides.findIndex(x => x.id === id);
  await deckCheckDialog(deck, {
    go: id => { const i = at(id); if (i >= 0) goTo(i); },
    fix: async f => {
      const i = at(f.slide);
      if (i < 0) return false;
      if (f.kind === 'empty') { deleteSlide(i); return true; }
      goTo(i);
      if (f.kind === 'alt') return editAlt(f.block);
      if (f.kind === 'table') { const b = slide().blocks.find(x => x.id === f.block); if (!b) return false; touch(false); b.header = true; renderSlide(); changed(); return true; }
      return false;
    },
  });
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
  if (s.anims) { s.anims = s.anims.filter(x => x.block !== id); if (!s.anims.length) delete s.anims; }
  selected = null;
  renderSlide(); changed();
  const prev = s.blocks[Math.max(0, i - 1)];
  if (prev?.type === 'text') { const v = views.get(prev.id); if (v) focusEnd(v); }
}

// ── Inserting blocks ──
const INSERT = [
  ['Pictures', [['picture', 'Picture'], ['camera', 'Camera'], ['video', 'Video'], ['illustration', 'ClassMap pictures'], ['pixel', 'Pixel art'], ['icon', 'Icon'], ['drawing', 'Drawing']]],
  ['Data', [['table', 'Table'], ['chart', 'Chart']]],
  ['Diagrams', DIAGRAM_KINDS.map(([k, l]) => ['diagram:' + k, l])],
  ['Classroom', [['timer', 'Timer'], ['picker', 'Name picker'], ['seating', 'Seating chart'], ['tally', 'Hands-up tally'], ['gameboard', 'Review game board'], ['flashcards', 'Flashcards'], ['slide:bell', 'Bell ringer slide'], ['slide:exit', 'Exit ticket slide']]],
  ['Shapes', [['shape:rect', 'Rectangle'], ['shape:roundRect', 'Rounded rectangle'], ['shape:ellipse', 'Circle'], ['shape:triangle', 'Triangle'], ['shape:rightArrow', 'Arrow'], ['shape:star5', 'Star'], ['shape:line', 'Line']]],
  ['Interactive', [['button', 'Button'], ['embed', 'Embed'], ['toggle', 'Toggle'], ['tabs', 'Tabs'], ['card', 'Box']]],
  ['More', [['sources', 'Sources'], ['text', 'Text']]],
];
const insertItems = () => INSERT.flatMap(([g, items]) => items.map(([v, l]) => ({ label: t(l), value: v, group: t(g), keys: v + ' ' + l, hidden: v === 'camera' && !isTouch() })));
async function insertMenu(anchor, opts = {}) {
  const v = await palette(anchor, insertItems(), { placeholder: t('Type to search') });
  if (v) runInsert(v, opts);
}
const TEXTY = new Set(['card', 'toggle', 'tabs']);
// Put a new block on the slide (one Undo step): after the chosen block, in the same part of the layout
function insertBlock(data, { after, slot } = {}) {
  touch(false);
  const s = slide();
  const b = { id: uid(), ...data };
  const L = layoutOf(s);
  const near = s.blocks.find(x => x.id === (after || selected?.id));
  if (slot) b.slot = slot;
  else if (near?.slot) { const k = L.slots.find(x => x.id === near.slot)?.kind; if (k === 'any' || (k === 'media' && isVisual(b))) b.slot = near.slot; }
  if (isFree()) b.box = newBox(s, isVisual(b));
  let at = isFree() ? s.blocks.length : after ? s.blocks.findIndex(x => x.id === after) + 1 : insertAt();
  if (at <= 0) at = s.blocks.length;
  s.blocks.splice(at, 0, b);
  selected = { kind: b.type === 'table' ? 'table' : 'obj', id: b.id, r: 0, c: 0 };
  renderSlide(); changed();
  if (b.type === 'table') focusCell(b.id, 0, 0);
  else if (b.type === 'toggle') $(`.sl-stage .sl-block[data-id="${b.id}"] .sl-toggle-title`, root)?.focus();
  else if (TEXTY.has(b.type)) { const v = views.get(b.id); if (v) focusEnd(v); }
  else select(selected);
  return b;
}
// The theme's real colours, for the drawing canvas
const drawColor = c => { const th = getTheme(deck); return c === 'bg' ? th.bg : c === 'white' ? '#FFFFFF' : c === 'black' ? '#111111' : th.palette[c] || th.fg; };
async function runInsert(v, { after, slot } = {}) {
  const at = { after, slot };
  if (v === 'text') return addText({ slot });
  if (v === 'picture') return addImages(await pickFile({ accept: 'image/*', multiple: true }), after, slot);
  if (v === 'camera') return addImages(await pickFile({ accept: 'image/*', capture: 'environment' }), after, slot);
  if (v === 'video') {
    const [f] = await pickFile({ accept: 'video/*' });
    if (!f) return;
    if (f.size > 200 * 1024 * 1024) { toast(t('That video is too big (200 MB at most). Try a shorter clip.')); return; }
    try { insertBlock({ type: 'video', asset: await putAsset(f), size: 'l', alt: '' }, at); } catch { toast(t("Couldn't add that video: this browser is blocking storage")); }
    return;
  }
  if (v === 'illustration') { const r = await pickIllustration(); if (r) addImages([r.blob], after, slot, { alt: r.alt }); return; }
  if (v === 'pixel') { const r = await pickPixel(); if (r) addImages([r.blob], after, slot, { pixel: true, alt: r.alt }); return; }
  if (v === 'icon') { const r = await pickIcon(); if (r) insertBlock({ type: 'icon', name: r.name, svg: r.svg, color: 'accent', size: 's' }, at); return; }
  if (v === 'drawing') {
    const d = { w: 1200, h: 675, strokes: [] };
    const strokes = await editDrawing(d, drawColor);
    if (strokes?.length) insertBlock({ type: 'drawing', ...d, strokes, size: 'l' }, at);
    return;
  }
  if (v === 'table') return insertBlock(newTable(), at);
  // classroom
  const cl = { timer: editTimer, picker: editPicker, seating: editSeating, tally: editTally, gameboard: editGame, flashcards: editCards }[v];
  if (cl) { const r = await cl(); if (r) insertBlock({ type: v, ...r, size: v === 'timer' || v === 'picker' ? 'm' : 'l' }, at); return; }
  if (v === 'slide:bell') return addSlide(bellRingerSlide());
  if (v === 'slide:exit') return addSlide(exitTicketSlide());
  if (v.startsWith('shape:')) {
    const k = v.slice(6);
    return insertBlock({ type: 'shape', shape: k, fill: k === 'line' ? null : 'accent', line: k === 'line' ? 'ink' : null, lw: 4, ar: k === 'line' ? 40 : ['ellipse', 'star5', 'triangle'].includes(k) ? 1 : 1.6, ...(k === 'line' ? { flat: 'h' } : {}), size: k === 'line' ? 'l' : 's' }, at);
  }
  if (v === 'chart') { const r = await editChart(deck, sampleChart()); if (r) insertBlock({ type: 'chart', ...r, size: 'l' }, at); return; }
  if (v.startsWith('diagram:')) {
    const k = v.slice(8);
    const r = await editDiagram(deck, { kind: k, text: t(DIAGRAM_SAMPLES[k]) });
    if (r) insertBlock({ type: 'diagram', ...r, size: 'l' }, at);
    return;
  }
  if (v === 'button') { const r = await editButton(deck); if (r) insertBlock({ type: 'button', ...r }, at); return; }
  if (v === 'embed') { const r = await editEmbed(); if (r) insertBlock({ type: 'embed', ...r, size: 'l' }, at); return; }
  if (v === 'sources') { const r = await editSources(); if (r?.length) insertBlock({ type: 'sources', items: r }, at); return; }
  if (v === 'toggle') return insertBlock(newToggle(), at);
  if (v === 'tabs') return insertBlock(newTabs(), at);
  if (v === 'card') return insertBlock(newCard(), at);
}
// Edit a placed block in its own dialog (double-tap, Enter, or Edit in the toolbar)
async function editBlock(id) {
  const b = slide().blocks.find(x => x.id === id);
  if (!b) return;
  let r = null;
  if (b.type === 'chart') r = await editChart(deck, b);
  else if (b.type === 'diagram') r = await editDiagram(deck, b);
  else if (b.type === 'drawing') { const strokes = await editDrawing(b, drawColor); if (strokes) r = { strokes }; }
  else if (b.type === 'icon') { const x = await pickIcon(); if (x) r = { name: x.name, svg: x.svg }; }
  else if (b.type === 'embed') r = await editEmbed(b);
  else if (b.type === 'button') r = await editButton(deck, b);
  else if (b.type === 'sources') { const items = await editSources(b); if (items) r = { items }; }
  else if (b.type === 'timer') r = await editTimer(b);
  else if (b.type === 'picker') r = await editPicker(b);
  else if (b.type === 'seating') r = await editSeating(b);
  else if (b.type === 'tally') r = await editTally(b);
  else if (b.type === 'gameboard') r = await editGame(b);
  else if (b.type === 'flashcards') r = await editCards(b);
  if (!r) return;
  touch(false);
  Object.assign(b, r);
  renderSlide(); changed();
  select({ kind: 'obj', id });
}
// Every link in the deck, collected on one Sources slide at the end
const docsOf = b => (b.type === 'tabs' ? b.tabs.map(x => x.doc) : b.doc ? [b.doc] : []);
function sourcesSlide() {
  const items = [], seen = new Set();
  const add = (url, title = '') => { if (!/^https?:\/\//i.test(url) || seen.has(url)) return; seen.add(url); items.push({ url, title: title === url ? '' : title }); };
  const walk = n => {
    const link = n.marks?.find(m => m.type === 'link');
    if (n.type === 'text' && link) add(link.attrs.href, n.text);
    (n.content || []).forEach(walk);
  };
  for (const s of deck.slides) for (const b of s.blocks) {
    if (b.type === 'sources') b.items.forEach(i => add(i.url, i.title));
    if (b.type === 'embed') add(b.url, providerName(b));
    if (b.type === 'button' && b.href) add(b.href, b.label);
    docsOf(b).forEach(walk);
  }
  if (!items.length) { toast(t('There are no links in this deck yet. Add some with the link button or a Sources block.')); return; }
  const title = textBlock({ type: 'doc', content: [{ type: 'heading', attrs: { level: 2, align: null }, content: [{ type: 'text', text: t('Sources') }] }] });
  addSlide({ id: uid(), notes: '', blocks: [title, { id: uid(), type: 'sources', title: '', items }] }, deck.slides.length);
  toast(tn(items.length, 'Collected {} source', 'Collected {} sources'));
}
// The reading-level meter for the slide being edited
function paintReading() {
  const chip = $('.sl-reading', root);
  if (!chip || !deck) return;
  const lvl = readingLevel(slide().blocks.map(b => proseWords(b, docText)).filter(Boolean).join('\n'), getLang());
  chip.hidden = !lvl;
  if (!lvl) return;
  chip.textContent = lvl.grade ? t('Reading level: grade {}', lvl.grade) : t('Reading level: {}', t(lvl.band).toLowerCase());
  chip.dataset.band = lvl.band;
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
    ...insertItems().filter(x => x.value !== 'text'),
    { label: t('New slide'), value: 'slide', group: gI, hidden: !!fmt().single },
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
  if (insertItems().some(x => x.value === v)) runInsert(v, { after: b.id });
  if (v === 'slide') addSlide();
  if (v.startsWith('layout:')) setLayout(v.slice(7));
  if (v === 'theme') chooseTheme();
  if (v === 'setup') setupPage();
  if (v === 'free') toggleFree();
}

// ── Deck-level actions from the top bar ──
// ── The AI helper (optional, off by default; aipanel.js) ──
// Accepted changes are applied together: one Undo step takes all of them back
let applyOnOpen = null;
async function paintAIButton() {
  const b = $('.sl-ai-btn', root);
  if (b) b.hidden = !(await helperUsable());
}
function paintAIFlag() {
  const f = $('.sl-ai-flag', root);
  if (f && deck) f.hidden = !slide()?.ai;
}
function applyAI(changes) {
  if (!deck || !changes?.length) return;
  if (burst) endBurst();
  touch(false);
  const touched = applyChanges(deck, changes);
  const i = deck.slides.findIndex(s => s.id === touched[0]);
  if (i >= 0) cur = i;
  selected = null;
  renderStrip(); renderSlide(); changed();
  ensureFonts(deck).then(() => { if (deck) { renderStrip(); refit(); } });
  toast(tn(changes.length, 'Made {} change. Undo takes it back.', 'Made {} changes. Undo takes them back.'), 4000);
}
// The student version: a copy of the deck opens, then the changes go in (so Undo works there too)
async function applyAICopy(changes) {
  await flush();
  const copy = { ...structuredClone(deck), id: uid(), title: t('{} (student version)', deck.title || t('Untitled deck')), createdAt: Date.now(), updatedAt: Date.now() };
  delete copy.template;
  copy.slides.forEach(s => { delete s.comments; delete s.reactions; });
  try { await saveDeck(copy); } catch { toast(t("Couldn't save: this browser is blocking storage")); return; }
  applyOnOpen = { id: copy.id, changes };
  history.pushState(null, '', '#/deck/' + copy.id);
  dispatchEvent(new PopStateEvent('popstate'));
}
const aiCtx = anchor => {
  const s = slide();
  return {
    deck, slide: s, block: s.blocks.find(b => b.id === selected?.id) || null, after: s.id, anchor,
    apply: applyAI, applyCopy: applyAICopy, goTo: id => { const i = deck.slides.findIndex(x => x.id === id); if (i >= 0) goTo(i); },
  };
};
async function openAI(btn) {
  if (!deck) return;
  if (burst) endBurst();
  await aiMenu(aiCtx(btn));
}
// +++ at the end of a line: the helper keeps writing (shown first, like every change)
async function keepWriting(b) {
  if (!(await helperUsable())) return;
  const p = await run(t('Writing more…'), () => continueWriting(deck, slide(), b));
  if (!p) return;
  const picked = await previewChanges(deck, p);
  if (picked?.length) applyAI(picked);
}
function plusPlus(view, b) {
  const { $from, empty } = view.state.selection;
  if (!empty || !$from.parent.isTextblock || !aiSettings().on || !$from.parent.textBetween(0, $from.parentOffset).endsWith('+++')) return;
  setTimeout(() => {
    if (view.isDestroyed) return;
    const at = view.state.selection.$from;
    if (at.parent.textBetween(0, at.parentOffset).endsWith('+++')) view.dispatch(view.state.tr.delete(at.pos - 3, at.pos));
    keepWriting(b);
  }, 0);
}

export async function deckMenu(btn) {
  const v = await menu(btn, [
    { label: t('Page setup…'), value: 'setup' },
    { label: t('Theme…'), value: 'theme' },
    { label: t('Make a Sources slide'), value: 'sources' },
    { label: t('Add slides from text…'), value: 'paste' },
    { label: t('AI helper…'), value: 'ai' },
    { label: t('Deck check…'), value: 'check' },
    { label: t('Keyboard shortcuts'), value: 'keys' },
    { sep: true },
    { label: t('Share or download…'), value: 'share' },
    { label: t('Version history…'), value: 'history' },
    { sep: true },
    { label: t('Make a copy as…'), value: 'remix' },
    { label: t('Save as a template'), value: 'template', hidden: !!deck.template },
    { label: t('Copy all slides'), value: 'copy-all' },
    { sep: true },
    { label: t('Delete deck'), value: 'delete', danger: true },
  ]);
  if (v === 'share') shareDeck();
  if (v === 'history') {
    flush();
    const r = await historyDialog(deck);
    if (r?.restore) {
      // the version now becomes a snapshot first, so restoring can itself be undone
      await snapshot(deck, { force: true, why: 'before-restore' }).catch(() => {});
      const id = deck.id, keep = { folder: deck.folder, tags: deck.tags, createdAt: deck.createdAt };
      const back = { ...structuredClone(r.restore), id, ...keep, updatedAt: Date.now() };
      touch(false);
      deck.slides = back.slides; deck.title = back.title; deck.format = back.format; deck.theme = back.theme; deck.customTheme = back.customTheme; deck.setup = back.setup;
      if (!deck.customTheme) delete deck.customTheme;
      $('.sl-deck-title').value = deck.title;
      cur = Math.min(cur, deck.slides.length - 1);
      renderStrip(); renderSlide(); changed();
      toast(t('Restored the version from {}', r.when));
    }
    if (r?.copy) {
      const copy = { ...structuredClone(r.copy), id: uid(), title: t('{} (copy)', r.copy.title || t('Untitled deck')), createdAt: Date.now(), updatedAt: Date.now() };
      try { await saveDeck(copy); } catch { toast(t("Couldn't save: this browser is blocking storage")); return; }
      toast(t('Made “{}”', copy.title));
      history.pushState(null, '', '#/deck/' + copy.id);
      dispatchEvent(new PopStateEvent('popstate'));
    }
  }
  if (v === 'setup') setupPage();
  if (v === 'ai') aiSettingsDialog();
  if (v === 'check') deckCheck();
  if (v === 'keys') shortcutsDialog();
  if (v === 'theme') chooseTheme();
  if (v === 'copy-all') copySlides(deck.slides.map((_, i) => i));
  if (v === 'sources') sourcesSlide();
  if (v === 'paste') {
    const r = await pasteDialog();
    if (r?.slides.length) {
      touch(false);
      if (fmt().single) { toast(t('A graphic is one card. Change the size in Page setup to add slides.')); return; }
      deck.slides.splice(cur + 1, 0, ...r.slides);
      cur += 1;
      renderStrip(); renderSlide(); changed();
      toast(tn(r.slides.length, 'Added {} slide', 'Added {} slides'));
    }
  }
  if (v === 'remix') {
    const kind = await remixDialog();
    if (!kind) return;
    flush();
    const copy = remixDeck(deck, kind);
    try { await saveDeck(copy); } catch { toast(t("Couldn't save: this browser is blocking storage")); return; }
    toast(t('Made “{}”', copy.title));
    history.pushState(null, '', '#/deck/' + copy.id);
    dispatchEvent(new PopStateEvent('popstate'));
  }
  if (v === 'template') {
    flush();
    try { await saveDeck(asTemplate(deck)); toast(t('Saved to My templates. Find it in Your decks.')); } catch { toast(t("Couldn't save: this browser is blocking storage")); }
  }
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
  ['graphic', 'Graphic', 'One card: a poster, a sign, an infographic'],
  ['square', 'Square (social)', 'A square post'],
  ['story', 'Story (social)', 'A tall phone story'],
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
// Share: every way the deck can leave this device (sharedlg.js); Send & receive and Drive plug in here
export function shareDeck() {
  if (!deck) return;
  if (burst) endBurst();
  return shareDialog(deck, { cur, flush: () => flushSave(), send: shareHooks.send && (() => shareHooks.send(deck)), drive: shareHooks.drive?.() || null });
}
export const shareHooks = { send: null, drive: null };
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
  else if (e.key === 'Escape' && selected && !typing && !e.target.closest?.('.sl-toolbar')) select(null);
  // Alt+F10: to the toolbar (as in Google Docs and Word); Escape there goes back to the slide
  else if (e.altKey && e.key === 'F10') { e.preventDefault(); toolbarFrom = document.activeElement; [...$$('.sl-toolbar button, .sl-toolbar select', root)].find(x => x.offsetParent && !x.disabled)?.focus(); }
  else if (e.key === 'Escape' && e.target.closest?.('.sl-toolbar')) { e.preventDefault(); (toolbarFrom?.isConnected ? toolbarFrom : $('.sl-stage .ProseMirror, .sl-stage .sl-objblock', root))?.focus(); }
  else if (!typing && !mod && e.key === '?') { e.preventDefault(); shortcutsDialog(); }
}
let toolbarFrom = null;
// Every keyboard shortcut, on one sheet (? or the deck menu)
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export function shortcutsDialog() {
  const C = MAC ? '⌘' : 'Ctrl';
  const groups = [
    ['Slides list', [['↑ ↓', 'Move between slides'], ['Alt + ↑ ↓', 'Move the slide up or down'], [`${C} + D`, 'Duplicate the slide'], [`${C} + C, ${C} + V`, 'Copy and paste slides'], ['Delete', 'Delete the slide']]],
    ['Editing', [[`${C} + Z`, 'Undo'], [`${C} + Y`, 'Redo'], [`${C} + B, I, U`, 'Bold, italic, underline'], ['/', 'Insert anything (on an empty line)'], ['Enter, Space', 'Select a picture or block; again to edit it'], ['Delete', 'Delete the selected picture or block'], ['← → ↑ ↓', 'Nudge a block in Freeform (Shift: further)'], ['Alt + F10', 'Go to the toolbar'], ['Esc', 'Back to the slide, or let go of the selection'], ['?', 'This list']]],
    ['Presenting', [[`F5, ${C} + Enter`, 'Present'], ['→, Space', 'Next'], ['←', 'Back'], ['B, W', 'Black or white screen'], ['F', 'Full screen'], ['Esc', 'Stop presenting']]],
  ];
  const body = el('div', { class: 'sl-dialog-col sl-keys' });
  body.innerHTML = groups.map(([g, rows]) => `<section><h3>${esc(t(g))}</h3><dl>${rows.map(([k, d]) => `<div><dt><kbd>${esc(k)}</kbd></dt><dd>${esc(t(d))}</dd></div>`).join('')}</dl></section>`).join('');
  return openDialog({ title: t('Keyboard shortcuts'), body, className: 'sl-wide-dialog sl-keys-dialog', actions: [{ label: t('Close'), kind: 'primary', value: null }] });
}

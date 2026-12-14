// ═══════════════════════════════════════════════
//  ClassMap Slides: the editor. Slide strip (or list) on the left, the slide in the middle,
//  speaker notes underneath, and one toolbar that changes with what's selected:
//  text formatting for a text box, size and alt text for a picture. Layout, Theme and Freeform
//  sit at the right of the toolbar (and in the / menu).
//  Undo and redo cover the whole deck; everything saves itself on this device.
// ═══════════════════════════════════════════════
import { TextSelection, Selection } from 'prosemirror-state';
import { t, tn } from './i18n.js';
import { $, $$, el, esc, ICONS, menu, palette, openDialog, pickFile, toast, isTouch, confirmBox, promptBox } from './ui.js';
import { FORMATS, fmtOf, fixDeck, contentSlide, textBlock, imageBlock, cloneSlide, slideTitle, textDoc, uid } from './model.js';
import { getAsset, loadDeck } from './store.js';
import { sendTo, toParcel } from '../site/catalog.js';
import { pickerBlock, namesText, pictureSlide, namesSlide, bookSlide } from './parcel.js';
import { saveDeck, putAsset, deleteDeck, snapshot } from './store.js';
import { paintComments, wireComments, openComments } from './comments.js';
import { shareDialog } from './sharedlg.js';
import { historyDialog } from './history.js';
import { brandFromPptx } from './pptx.js';
import { slideShell, imageEl, hydrate, thumb, fillSlide, placeFree, fitText, overflowing, ensureFonts } from './render.js';
import { LAYOUTS, LIST_LAYOUTS, layoutOf, slotFor, applyLayout } from './layouts.js';
import { getTheme } from './themes.js';
import { enterFree, backToGrid, newBox, drawFrame } from './freeform.js';
import { renderBlock, shapeEl, strokePath } from './blocks.js';
import { applyStyle, layoutSlide } from './style.js';
import { isVisual, newTable, newToggle, newTabs, newCard, proseWords, STICKY } from './blockdata.js';
import { providerName } from './embeds.js';
import { sampleChart, chartSVG } from './charts.js';
import { shownRows, isFormula, cellName, autoSum, FUNCTION_NAMES, hasFormulas, shiftTable } from './formulas.js';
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
import { pasteDialog, itemsToSlides } from './textimport.js';
import { remixDialog, remixDeck, asTemplate } from './remix.js';
import { aiSettings } from './ai.js';
import { aiMenu, aiSettingsDialog, helperUsable, previewChanges, run, SPARK, CHECK_FACTS } from './aipanel.js';
import { applyChanges, continueWriting } from './aitasks.js';
import { deckCheckDialog } from './deckcheck.js';
import { paintMotion, wireMotion, paintBadges, blockLabel } from './motionpanel.js';
import { paintStyle, wireStyle } from './stylepanel.js';
import { photoState } from './photopanel.js';
import { pickPicture } from './picturesdlg.js';
import { enlarge } from './photo.js';
import { paintLayers, wireLayers, layerState } from './layers.js';
import { reorder, moveTo, group as groupBlocks, ungroup as ungroupBlocks, align as alignBlocks, alignGroup, distribute, cloneBlocks, members } from './arrange.js';
import { zoomStep, paintRulers, removeRulers, paintMinimap, removeMinimap } from './view.js';
import { pickSize, resizeDeck, resizedCopy, sizeText } from './sizes.js';
import { recordDialog } from './record.js';
import { readingOrder, visualOrder } from './readorder.js';
import { brandKitsDialog, applyKit } from './brandkits.js';
import { mergeDialog } from './merge.js';
import { hasMotion } from './motion.js';
import { initPhone, closePhoneSheets, isPhone } from './phone.js';

const CLIP = 'slides:clipboard';
let root, onClose;
let deck = null, cur = 0, views = new Map(), activeView = null, selected = null;   // selected = { kind: 'text'|'image', id }
let undoStack = [], redoStack = [], base = '', burst = false, burstT = 0, saveT = 0, thumbT = 0;
let stripMode = 'thumbs';
let formatting = false;     // a toolbar change (bold, colour, list…) is its own Undo step, apart from typing
try { stripMode = localStorage.getItem('slides:strip') === 'list' ? 'list' : 'thumbs'; } catch { /* default */ }

const MOTION_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 4l7 8-7 8"/><path d="M4 12h9" opacity=".55"/><path d="M4 7h5M4 17h5" opacity=".35"/></svg>';
const BOARD_ICON = {
  pen: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/></svg>',
  hl: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 15l-4 4h5l2-2"/><path d="M9 15l8-8 3 3-8 8z"/><path d="M4 21h16" opacity=".5"/></svg>',
  eraser: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 20h12M5 16l9-9 5 5-8 8H8z"/></svg>',
};
const LAYERS_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>';
const STYLE_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l4-1 9.5-9.5a2.1 2.1 0 0 0-3-3L5 16l-1 4z"/><path d="M13 7l3 3"/><circle cx="18.5" cy="18.5" r="2.5" fill="currentColor" stroke="none"/></svg>';
const slide = () => deck.slides[cur];
const fmt = () => fmtOf(deck);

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
      <div class="sl-tb-group sl-tb-board" role="group" aria-label="${esc(t('Board tools'))}" hidden>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="bt-sticky" title="${esc(t('Sticky note (N), or double-click the board'))}"><span class="sl-bt-note" aria-hidden="true"></span><span>${esc(t('Note'))}</span></button>
        <button type="button" class="sl-tb-btn sl-bt-color" data-a="bt-color" aria-label="${esc(t('Note colour'))}" title="${esc(t('Note colour'))}"></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="bt-pen" aria-pressed="false" title="${esc(t('Pen (P): draw on the board'))}">${BOARD_ICON.pen}<span>${esc(t('Pen'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="bt-hl" aria-pressed="false" title="${esc(t('Highlighter (H)'))}">${BOARD_ICON.hl}<span>${esc(t('Highlighter'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="bt-eraser" aria-pressed="false" title="${esc(t('Eraser (E): tap or drag over drawing to remove it'))}">${BOARD_ICON.eraser}<span>${esc(t('Eraser'))}</span></button>
        <button type="button" class="sl-tb-btn sl-bt-ink" data-a="bt-ink" aria-label="${esc(t('Pen colour'))}" title="${esc(t('Pen colour'))}"></button>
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
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="photo" title="${esc(t('Crop, shape, filters and photo tools'))}">${esc(t('Photo'))}</button>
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
        <span class="sl-tb-cell" aria-live="polite" title="${esc(t('The cell you are in. Use names like B2 in formulas.'))}"></span>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="table-sum" title="${esc(t('Add up the numbers above this cell'))}">Σ ${esc(t('Sum'))}</button>
        <button type="button" class="sl-tb-btn" data-a="table-fx" aria-label="${esc(t('Formulas'))}" title="${esc(t('How formulas work'))}"><i class="sl-fx-i">fx</i></button>
        <button type="button" class="sl-tb-btn" data-a="block-menu" aria-label="${esc(t('More options'))}" title="${esc(t('More options'))}">${ICONS.more}</button>
      </div>
      <div class="sl-tb-spacer"></div>
      <div class="sl-tb-group sl-tb-design">
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="layout" title="${esc(t('Layout'))}">${ICONS.layout}<span>${esc(t('Layout'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="theme" title="${esc(t('Theme'))}">${ICONS.palette}<span>${esc(t('Theme'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="style" aria-pressed="false" title="${esc(t('Fonts, colours, borders, shadows and text effects'))}">${STYLE_ICON}<span>${esc(t('Style'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="motion" aria-pressed="false" title="${esc(t('Animations, transitions and sound'))}">${MOTION_ICON}<span>${esc(t('Animate'))}</span></button>
        <button type="button" class="sl-tb-btn sl-tb-wide" data-a="layers" aria-pressed="false" title="${esc(t('Everything on the slide: order, names, hide, lock, groups'))}">${LAYERS_ICON}<span>${esc(t('Layers'))}</span></button>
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
        <div class="sl-stage-box">
        <div class="sl-stage" role="region"><p class="sl-sr" aria-live="polite"></p><div class="sl-stage-inner"></div><button type="button" class="sl-reading" hidden></button><p class="sl-ai-flag" role="note" hidden><span>${esc(t('The AI helper wrote some of this slide.'))} ${esc(CHECK_FACTS())}</span><button type="button" class="sl-btn sl-btn-ghost sl-ai-checked">${esc(t('I checked it'))}</button></p><p class="sl-overflow" hidden>${esc(t('Text runs off the slide. Move some to a new slide, or make it shorter.'))}</p></div>
          <div class="sl-viewbar" role="group" aria-label="${esc(t('Zoom'))}">
            <button type="button" class="sl-vb-btn" data-v="out" aria-label="${esc(t('Zoom out'))}" title="${esc(t('Zoom out'))}">−</button>
            <button type="button" class="sl-vb-btn sl-vb-pct" data-v="fit" title="${esc(t('Fit the slide in the window'))}">100%</button>
            <button type="button" class="sl-vb-btn" data-v="in" aria-label="${esc(t('Zoom in'))}" title="${esc(t('Zoom in'))}">+</button>
            <button type="button" class="sl-vb-btn sl-vb-rulers" data-v="rulers" aria-pressed="false" title="${esc(t('Rulers'))}">${esc(t('Rulers'))}</button>
            <button type="button" class="sl-vb-btn sl-vb-ro" data-v="order" aria-pressed="false" title="${esc(t('Show the order screen readers read things in'))}">${esc(t('Reading order'))}</button>
            <button type="button" class="sl-vb-btn sl-vb-hc" data-v="hc" aria-pressed="false" title="${esc(t('See the slides in high contrast, as they look when presenting with high contrast on'))}">${esc(t('High contrast'))}</button>
          </div>
        </div>
        <div class="sl-notes" hidden>
          <label><span>${esc(t('Speaker notes'))}</span><textarea class="sl-notes-text" rows="3" placeholder="${esc(t('What to say on this slide (only you see these)'))}"></textarea></label>
        </div>
        <div class="sl-comments" role="region" aria-label="${esc(t('Comments'))}" hidden></div>
      </div>
      <aside class="sl-motion" role="region" aria-label="${esc(t('Animate'))}" hidden></aside>
      <aside class="sl-style-panel" role="region" aria-label="${esc(t('Style'))}" hidden></aside>
      <aside class="sl-layers" role="region" aria-label="${esc(t('Layers'))}" hidden></aside>
    </div>`;
  const tb = $('.sl-toolbar', root);
  // keep the text cursor where it is while using the toolbar
  tb.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  tb.addEventListener('click', onToolbar);
  initPhone(root);    // phones: Slides, Add, Style and Notes at the bottom (src/slides/phone.js)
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
  wireStyle($('.sl-style-panel', root), {
    getDeck: () => deck, getSlide: () => slide(), getSel: () => selected?.id,
    change: (fn, live = false, commit = false) => {
      if (commit) { endBurst(); styleLive = false; paintStylePanel(); return; }
      const b = slide().blocks.find(x => x.id === selected?.id);
      if (!b) return;
      const keep = selected;
      touch(live); fn(b); styleLive = live;
      renderSlide(); selected = keep; markSelected(); paintToolbar();
      changed(live);
      if (!live) paintStylePanel();
    },
    changeDeck: (fn, msg) => { touch(false); fn(deck); renderStrip(); renderSlide(); changed(); paintStylePanel(); if (msg) toast(msg); },
    pickPicture: async () => { const [f] = await pickFile({ accept: 'image/*' }); if (!f) return ''; try { return await putAsset(f); } catch { toast(t("Couldn't add that picture: this browser is blocking storage")); return ''; } },
    photoTool,
  });
  wireLayers($('.sl-layers', root), {
    getSlide: () => slide(),
    pick: (id, { quiet } = {}) => pickBlock(id, quiet),
    repaint: () => paintLayersPanel(),
    act: (name, payload, opts) => layerAct(name, payload, opts),
  });
  initStrip();
  const stage = $('.sl-stage', root);
  // Slides 12: zoom, rulers, minimap
  $('.sl-viewbar', root).addEventListener('click', e => {
    const v = e.target.closest('[data-v]')?.dataset.v;
    if (v === 'in' || v === 'out') setZoom(zoomStep(zoom, v === 'in' ? 1 : -1));
    if (v === 'fit') setZoom(1);
    if (v === 'order') { showOrder = !showOrder; e.target.closest('[data-v]').setAttribute('aria-pressed', String(showOrder)); paintOrder(); if (showOrder && isFree()) readingOrderDialog(); }
    if (v === 'hc') { const on = !$('.sl-stage', root).classList.contains('sl-hc'); $('.sl-stage', root).classList.toggle('sl-hc', on); e.target.closest('[data-v]').setAttribute('aria-pressed', String(on)); }
    if (v === 'rulers') { rulers = !rulers; try { localStorage.setItem('slides:rulers', rulers ? '1' : ''); } catch { /* */ } fitStage(); }
  });
  stage.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    setZoom(zoomStep(zoom, e.deltaY < 0 ? 1 : -1), e);
  }, { passive: false });
  let viewRaf = 0;
  stage.addEventListener('scroll', () => { cancelAnimationFrame(viewRaf); viewRaf = requestAnimationFrame(paintView); });
  stage.addEventListener('contextmenu', onContextMenu);
  // Slides 17: board tools take the pointer first; a double-click on an empty part of a board adds a note
  stage.addEventListener('pointerdown', boardPointer, true);
  // Slides 19: others' changes wait while you drag or draw
  stage.addEventListener('pointerdown', () => { stageDown = true; }, true);
  // (then the whole shared deck is read again, with what was just dragged in it)
  const letGo = () => { if (!stageDown) return; stageDown = false; if (held) setTimeout(() => { if (held && !stageDown) { held = null; co?.refresh(); } }, 0); };
  addEventListener('pointerup', letGo, true);
  addEventListener('pointercancel', letGo, true);
  stage.addEventListener('dblclick', e => {
    if (!deck || !fmt().board || boardTool) return;
    if (!(e.target.classList.contains('sl-slide') || e.target.classList.contains('sl-free-layer') || e.target.classList.contains('sl-stage-inner'))) return;
    e.preventDefault();
    addSticky(slidePoint(e.clientX, e.clientY));
  });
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
  document.addEventListener('paste', onPaste);
  $('.sl-ai-checked', root).addEventListener('click', () => { touch(false); delete slide().ai; changed(); paintAIFlag(); });
  addEventListener('slides:ai', paintAIButton);
}
// Text colours are stored by name; each theme has its own five shades (so the names describe the role)
const COLOR_NAMES = { default: 'Default colour', ink: 'Main text colour', teal: 'Accent 1', coral: 'Accent 2', amber: 'Accent 3', green: 'Accent 4' };

// ── Opening and closing a deck ──
const AT = id => 'slides:at:' + id;
export function openDeck(d, at = null) {
  checkPixelArt();          // Pixel art made since Slides started is offered too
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
const refit = () => { checkOverflow(); fitStage(); drawFree(); layoutSlide($('.sl-stage .sl-slide', root)); };
export async function closeDeck() {
  if (!deck) return;
  if (co) { co.stop(); co = null; paintPeople(); }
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
  co?.local();
  scheduleSave();
  clearTimeout(thumbT);
  thumbT = setTimeout(() => { refreshThumb(cur); checkOverflow(); layoutSlide($('.sl-stage .sl-slide', root)); }, typing ? 300 : 0);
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
export function undo() { if (co) { if (burst) endBurst(); co.undo(); return; } step(undoStack, redoStack); }
export function redo() { if (co) { if (burst) endBurst(); co.redo(); return; } step(redoStack, undoStack); }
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
const thumbW = () => (innerWidth < 760 ? 150 : 172);    // phones: two columns of slides in the Slides sheet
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
  const f = fmtOf(deck);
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
  if (co) paintDots();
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
  if (co) paintPresence();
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
  layoutSlide(shell);
  $('.sl-notes-text', root).value = s.notes || '';
  if (!$('.sl-comments', root).hidden) paintComments($('.sl-comments', root), s);
  paintMotionPanel();
  if (!styleLive) paintStylePanel();
  paintLayersPanel();
  paintToolbar();
  checkOverflow();
  paintAIFlag();
  if (co) { paintPresence(); coHere(); }
  if (showOrder) paintOrder();
}
const isFree = () => !!(slide()?.free && fmt().fixed);
// The Style panel (not while a slider is being dragged: that would drop the slider)
let styleLive = false;
function paintStylePanel() {
  const box = $('.sl-style-panel', root);
  if (box && !box.hidden && deck) paintStyle(box, deck, slide(), selected?.id || '');
}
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
  const e = applyStyle(blockEl0(b), b);
  e.classList.toggle('sl-is-hidden', !!b.hide);   // Slides 12: hidden blocks show faintly while editing
  e.classList.toggle('sl-is-locked', !!b.lock);
  return e;
}
function blockEl0(b) {
  if (b.type === 'text') return textEl(b);
  if (b.type === 'table') return tableEl(b);
  if (b.type === 'card' || b.type === 'sticky' || b.type === 'toggle' || b.type === 'tabs' || (b.type === 'shape' && b.shape !== 'line')) return boxEl(b);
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
    if (!isFree() || e.button > 0 || b.type === 'connector' || e.target.closest('video, iframe, .sl-embed-load')) return;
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
const TYPE_NAMES = { sticky: 'Sticky note', connector: 'Connector', timer: 'Timer', picker: 'Name picker', seating: 'Seating chart', tally: 'Hands-up tally', gameboard: 'Review game board', flashcards: 'Flashcards', shape: 'Shape', image: 'Picture', video: 'Video', chart: 'Chart', diagram: 'Diagram', drawing: 'Drawing', icon: 'Icon', embed: 'Embed', button: 'Button', sources: 'Sources', table: 'Table', card: 'Box', toggle: 'Toggle', tabs: 'Tabs' };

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
  if (b.type === 'sticky') {   // Slides 17
    box.classList.add('sl-sticky', 'c-' + (b.color || 'yellow'));
    editorIn(box, b, b.id, () => b.doc, d => { b.doc = d; }, { placeholder: t('Write an idea') });
    return box;
  }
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
  const shown = shownRows(b.rows);
  b.rows.forEach((r, i) => {
    const tr = el('tr');
    r.forEach((c, j) => {
      const td = el(i === 0 && b.header ? 'th' : 'td');
      td.contentEditable = 'plaintext-only';
      if (td.contentEditable !== 'plaintext-only') td.contentEditable = 'true';
      td.textContent = shown[i][j];
      td.dataset.r = i; td.dataset.c = j;
      td.setAttribute('aria-label', t('Row {}, column {}', i + 1, j + 1) + ' (' + cellName(i, j) + ')');
      if (isFormula(c)) { td.classList.add('sl-fx'); td.title = c; }
      td.addEventListener('focus', () => {
        activeView = null; selected = { kind: 'table', id: b.id, r: i, c: j }; markSelected(); paintToolbar();
        // Slides 18: a formula shows itself while you're in its cell
        if (isFormula(b.rows[i][j]) && td.textContent !== b.rows[i][j]) { td.textContent = b.rows[i][j]; caretEnd(td); }
      });
      td.addEventListener('blur', () => { if (isFormula(b.rows[i][j])) td.textContent = shownRows(b.rows)[i]?.[j] ?? ''; });
      td.addEventListener('input', () => { touch(true); b.rows[i][j] = td.innerText.replace(/\n$/, ''); refreshTable(b, td); changed(true); });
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
  caretEnd(td);
}
function caretEnd(td) {
  const sel = getSelection(), rg = document.createRange();
  rg.selectNodeContents(td); rg.collapse(false); sel.removeAllRanges(); sel.addRange(rg);
}
// After a cell changes: the other cells' answers, and any chart that follows this table
function refreshTable(b, typing) {
  const wrap = $(`.sl-stage .sl-block[data-id="${CSS.escape(b.id)}"]`, root);
  if (wrap) {
    const shown = shownRows(b.rows);
    for (const td of wrap.querySelectorAll('[data-r]')) {
      const raw = b.rows[+td.dataset.r]?.[+td.dataset.c] ?? '', fx = isFormula(raw);
      td.classList.toggle('sl-fx', fx);
      if (fx) td.title = raw; else td.removeAttribute('title');
      if (td !== typing && fx) td.textContent = shown[+td.dataset.r][+td.dataset.c];
    }
  }
  syncCharts(b, true);
}
// Charts made with "Make a chart" follow their table: new numbers redraw them
function tableData(b) {
  const rows = shownRows(b.rows).map(r => r.slice());
  return b.header ? { head: rows[0], rows: rows.slice(1) } : { head: ['', ...rows[0].slice(1).map((_, i) => t('Series {}', i + 1))], rows };
}
function syncCharts(b, live) {
  for (const c of slide().blocks) {
    if (c.type !== 'chart' || c.from !== b.id) continue;
    Object.assign(c, tableData(b));
    const svg = live && $(`.sl-stage [data-id="${CSS.escape(c.id)}"] .sl-chart-svg`, root);
    if (svg) svg.outerHTML = chartSVG(c);
  }
}
function formulaHelp() {
  const ex = [['=B2+B3', t('Adds two cells')], ['=SUM(B2:B6)', t('Adds a column, from B2 down to B6')], ['=AVERAGE(B2:B6)', t('The average')], ['=MAX(B2:B6)', t('The biggest (MIN for the smallest)')],
    ['=ROUND(B2/C2*100, 1)', t('A percent, to one decimal place')], ['=IF(D2>=70, "Pass", "Try again")', t('Words that depend on a number')], ['=COUNT(B2:B30)', t('How many numbers there are')]];
  const body = el('div', { class: 'sl-fx-help' });
  body.innerHTML = `<p>${esc(t('Start a cell with = to work something out. Columns are A, B, C… and rows are 1, 2, 3… The cell you are in shows its name in the toolbar.'))}</p>
    <table class="sl-fx-table">${ex.map(([f, w]) => `<tr><td><code>${esc(f)}</code></td><td>${esc(w)}</td></tr>`).join('')}</table>
    <p class="sl-hint-line">${esc(t('All of them:'))} ${FUNCTION_NAMES.join(', ')}. ${esc(t('Spanish names work too, like SUMA, PROMEDIO and SI.'))}</p>`;
  openDialog({ title: t('Formulas'), body, actions: [{ label: t('Done'), kind: 'primary', value: true }] });
}
function tableOp(op, id = selected?.id, r = selected?.r ?? 0, c = selected?.c ?? 0) {
  const b = slide().blocks.find(x => x.id === id);
  if (!b || b.type !== 'table') return;
  touch(false);
  const cols = b.rows[0].length;
  // Slides 18: formulas keep pointing at the same cells
  const shift = { 'row-add': ['row', r + 1, 1], 'col-add': ['col', c + 1, 1], 'row-del': ['row', r, -1], 'col-del': ['col', c, -1] }[op];
  if (shift && hasFormulas(b.rows) && !(op === 'row-del' && b.rows.length < 2) && !(op === 'col-del' && cols < 2) && !(op === 'col-add' && cols >= 20)) b.rows = shiftTable(b.rows, ...shift);
  if (op === 'row-add') b.rows.splice(r + 1, 0, Array(cols).fill(''));
  if (op === 'col-add' && cols < 20) b.rows.forEach(row => row.splice(c + 1, 0, ''));
  if (op === 'row-del' && b.rows.length > 1) b.rows.splice(r, 1);
  if (op === 'col-del' && cols > 1) b.rows.forEach(row => row.splice(c, 1));
  if (op === 'header') b.header = !b.header;
  syncCharts(b, false);
  renderSlide(); changed();
  const r2 = op === 'row-add' ? r + 1 : Math.min(r, b.rows.length - 1), c2 = op === 'col-add' ? c + 1 : Math.min(c, b.rows[0].length - 1);
  if (op !== 'header') focusCell(id, r2, c2); else focusCell(id, r, c);
}
function chartFromTable(id = selected?.id) {
  const b = slide().blocks.find(x => x.id === id);
  if (!b) return;
  insertBlock({ type: 'chart', kind: 'bar', ...tableData(b), from: b.id, size: 'l' }, { after: id });
}
function tableSum() {
  const b = selected?.kind === 'table' && slide().blocks.find(x => x.id === selected.id);
  if (!b) return;
  const { r, c } = selected;
  touch(false);
  b.rows[r][c] = autoSum(b.rows, r, c);
  syncCharts(b, false);
  renderSlide(); changed();
  focusCell(b.id, r, c);
}

// Scale the slide to fit the space (fixed slides fit both ways; fluid ones fit the width)
function fitStage() {
  const stage = $('.sl-stage', root), inner = $('.sl-stage-inner', root), shell = $('.sl-slide', inner);
  if (!shell || !deck) return;
  const f = fmt();
  const pad = innerWidth < 760 ? 16 : 40;
  const w = stage.clientWidth - pad * 2, h = stage.clientHeight - pad * 2;
  const k = Math.max(0.15, f.fixed ? Math.min(w / f.w, h / f.h) : Math.min(1, w / f.w)) * zoom;
  shell.style.transform = `scale(${k})`;
  inner.style.width = f.w * k + 'px';
  inner.style.height = (f.fixed ? f.h : shell.offsetHeight) * k + 'px';
  stage.classList.toggle('zoomed', zoom > 1);
  stageK = k;
  $('.sl-vb-pct', root).textContent = Math.round(k * 100) + '%';
  $('.sl-vb-rulers', root).setAttribute('aria-pressed', String(rulers));
  $('.sl-stage-box', root).classList.toggle('with-rulers', rulers);
  if (frame) drawFree();
  paintView({ fresh: true });
}
// ── Zoom, rulers, minimap (Slides 12) ──
let zoom = 1, stageK = 1, rulers = (() => { try { return !!localStorage.getItem('slides:rulers'); } catch { return false; } })();
function setZoom(z, at) {
  const stage = $('.sl-stage', root), inner = $('.sl-stage-inner', root);
  if (!stage || z === zoom) return;
  // keep the spot under the pointer (or the middle) where it is
  const sr = stage.getBoundingClientRect(), ir = inner.getBoundingClientRect();
  const px = at ? at.clientX : sr.left + sr.width / 2, py = at ? at.clientY : sr.top + sr.height / 2;
  const fx = (px - ir.left) / ir.width, fy = (py - ir.top) / ir.height;
  zoom = z;
  fitStage();
  const nr = inner.getBoundingClientRect();
  stage.scrollLeft += nr.left + fx * nr.width - px;
  stage.scrollTop += nr.top + fy * nr.height - py;
  paintView();
}
function paintView({ fresh = false } = {}) {
  const box = $('.sl-stage-box', root), stage = $('.sl-stage', root), inner = $('.sl-stage-inner', root);
  if (!box || !deck || !inner) return;
  if (rulers) {
    const b = selected && slide().blocks.find(x => x.id === selected.id);
    const e = b && $(`.sl-stage .sl-slide [data-id="${CSS.escape(b.id)}"]`, root);
    const shell = $('.sl-stage .sl-slide', root);
    let mark = null;
    if (e && shell) { const er = e.getBoundingClientRect(), sr = shell.getBoundingClientRect(); mark = { x: (er.left - sr.left) / stageK, w: er.width / stageK, y: (er.top - sr.top) / stageK, h: er.height / stageK }; }
    paintRulers(box, inner, { k: stageK, mark, dark: document.documentElement.classList.contains('dark') || matchMedia('(prefers-color-scheme: dark)').matches && !document.documentElement.classList.contains('light') });
  } else removeRulers(box);
  if (zoom > 1) paintMinimap(box, stage, inner, deck, slide(), { fresh }); else removeMinimap(box);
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
const EDITABLE = new Set(['video', 'connector', 'chart', 'diagram', 'drawing', 'icon', 'embed', 'button', 'sources', 'timer', 'picker', 'seating', 'tally', 'gameboard', 'flashcards']);
function select(s) {
  selected = s;
  const mo = $('.sl-motion', root);
  if (s?.id && mo && !mo.hidden && mo.dataset.pick !== s.id) { mo.dataset.pick = s.id; paintMotionPanel(); }
  const sp = $('.sl-style-panel', root);
  if (sp && !sp.hidden && sp.dataset.sel !== (s?.id || '')) { sp.dataset.sel = s?.id || ''; paintStylePanel(); }
  const ly = $('.sl-layers', root);
  if (ly && !ly.hidden && ly.dataset.sel !== (s?.id || '')) { ly.dataset.sel = s?.id || ''; paintLayersPanel(); }
  if (!s || s.kind !== 'text') { activeView = null; if (document.activeElement?.closest?.('.sl-textbox, .sl-boxblock') && s?.kind !== 'obj' && s?.kind !== 'table') document.activeElement.blur(); }
  markSelected();
  paintToolbar();
  if (s?.kind === 'image' || (s?.kind === 'obj' && !document.activeElement?.closest?.(`.sl-block[data-id="${s.id}"]`))) $(`.sl-stage .sl-block[data-id="${s.id}"]`, root)?.focus();
}
function markSelected() {
  $$('.sl-stage .sl-block', root).forEach(e => e.classList.toggle('selected', (selected?.kind === 'image' || selected?.kind === 'obj' || isFree()) && e.dataset.id === selected?.id));
  coHere();
}
// Freeform: the frame and handles around the chosen block
let frame = null;
function drawFree() {
  const layer = $('.sl-free-layer', root);
  if (!layer || !deck) return;
  if (rulers) requestAnimationFrame(() => paintView());   // the picked block, marked on the rulers
  const s = slide(), b = isFree() && selected && s.blocks.find(x => x.id === selected.id && x.type !== 'connector');
  if (!b) { layer.innerHTML = ''; frame = null; return; }
  const shell = $('.sl-stage .sl-slide', root);
  const k = shell.getBoundingClientRect().width / shell.offsetWidth || 1;
  if (b.lock) { layer.innerHTML = ''; frame = null; return; }   // locked: it stays where it is
  const group = members(s, b).filter(x => x !== b && x.box && !x.lock);
  const others = s.blocks.filter(x => x !== b && x.box && !group.includes(x) && !x.hide).map(x => ({ box: x.box, h: $(`[data-id="${x.id}"]`, shell)?.offsetHeight || 0 }));
  const followers = group.map(x => ({ block: x, el: $(`.sl-free[data-id="${CSS.escape(x.id)}"]`, shell) })).filter(f => f.el);
  frame = drawFrame({ layer, shell, k, block: b, others, followers, onBegin: () => touch(false), onLive: () => { if (rulers) paintView(); }, onEnd: () => { changed(); layoutSlide(shell); paintLayersPanel(); } });
  if (followers.length) {   // a dashed box around the whole group
    const r = [b, ...group].map(x => $(`.sl-free[data-id="${CSS.escape(x.id)}"]`, shell)?.getBoundingClientRect()).filter(Boolean);
    const lr = layer.getBoundingClientRect();
    const g = el('div', { class: 'sl-group-box' });
    Object.assign(g.style, { left: Math.min(...r.map(q => q.left)) - lr.left - 6 + 'px', top: Math.min(...r.map(q => q.top)) - lr.top - 6 + 'px', width: Math.max(...r.map(q => q.right)) - Math.min(...r.map(q => q.left)) + 12 + 'px', height: Math.max(...r.map(q => q.bottom)) - Math.min(...r.map(q => q.top)) + 12 + 'px' });
    layer.prepend(g);
  }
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
    $('.sl-tb-cell', root).textContent = cellName(selected.r ?? 0, selected.c ?? 0);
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
  $('[data-a="style"]', root).setAttribute('aria-pressed', String(!$('.sl-style-panel', root).hidden));
  $('[data-a="layers"]', root).setAttribute('aria-pressed', String(!$('.sl-layers', root).hidden));
  const lyp = $('.sl-layers', root);
  if (lyp && !lyp.hidden && lyp.dataset.sel !== (selected?.id || '')) { lyp.dataset.sel = selected?.id || ''; paintLayersPanel(); }
  const nc = slide() ? openComments(slide()) : 0;
  $('.sl-cm-count', root).textContent = nc ? String(nc) : '';
  const fb = $('[data-a="free"]', root);
  fb.hidden = !fmt().fixed || !!fmt().board;   // a board is always freeform
  paintBoardBar();
  fb.setAttribute('aria-pressed', String(isFree()));
  $('.sl-free-label', fb).textContent = isFree() ? t('Back to grid') : t('Freeform');
  const sp = $('.sl-style-panel', root);
  if (sp && !sp.hidden && !styleLive && sp.dataset.sel !== (selected?.id || '')) { sp.dataset.sel = selected?.id || ''; paintStylePanel(); }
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
  if (b.dataset.a?.startsWith('bt-')) { boardBar(b.dataset.a, b); return; }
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
    case 'table-sum': tableSum(); break;
    case 'table-fx': formulaHelp(); break;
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
    case 'photo': {   // Slides 11: the Style panel, which starts with the photo tools for a picture
      const p = $('.sl-style-panel', root);
      if (p.hidden) { p.hidden = false; $('.sl-motion', root).hidden = true; $('.sl-layers', root).hidden = true; paintMotionPanel(); paintStylePanel(); paintToolbar(); fitStage(); }
      $('.sl-ph', p)?.scrollIntoView({ block: 'start' });
      $('.sl-ph button', p)?.focus();
      break;
    }
    case 'layers': {
      const p = $('.sl-layers', root);
      p.hidden = !p.hidden;
      if (!p.hidden) { $('.sl-motion', root).hidden = true; $('.sl-style-panel', root).hidden = true; paintMotionPanel(); }
      paintLayersPanel(); paintToolbar(); fitStage();
      if (!p.hidden) $('.sl-ly-name', p)?.focus();
      break;
    }
    case 'style': {
      const p = $('.sl-style-panel', root);
      p.hidden = !p.hidden;
      if (!p.hidden) { $('.sl-motion', root).hidden = true; $('.sl-layers', root).hidden = true; paintMotionPanel(); }
      paintStylePanel(); paintToolbar(); fitStage();
      break;
    }
    case 'motion': {
      const m = $('.sl-motion', root);
      m.hidden = !m.hidden;
      if (!m.hidden) { $('.sl-style-panel', root).hidden = true; $('.sl-layers', root).hidden = true; }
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
    { label: t('Colour…'), value: 'color', hidden: blk.type !== 'icon' && blk.type !== 'shape' && blk.type !== 'sticky' },
    { label: t('Size…'), value: 'size', hidden: blk.type !== 'shape' || isFree() },
    { sep: true },
    { label: blk.type === 'image' ? t('Delete picture') : blk.type === 'text' ? t('Delete text box') : t('Delete'), value: 'del', danger: true },
  ]);
  if (v === 'tone') { touch(false); blk.tone = blk.tone === 'accent' ? 'plain' : 'accent'; renderSlide(); changed(); }
  if (v === 'open') { touch(false); blk.open = !blk.open; renderSlide(); changed(); toast(blk.open ? t('Starts open when presenting') : t('Starts closed when presenting')); }
  if (v === 'deltab') { touch(false); const at = tabAt.get(blk.id) || 0; blk.tabs.splice(at, 1); tabAt.set(blk.id, Math.max(0, at - 1)); renderSlide(); changed(); }
  if (v === 'alt') editAlt();
  if (v === 'color' && blk.type === 'sticky') {
    const c = await menu(btn, STICKY.map(x => ({ label: t(STICKY_NAMES[x]), value: x })));
    if (c) { touch(false); blk.color = c; renderSlide(); changed(); }
    return;
  }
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
// ── Boards (Slides 17): sticky notes, a pen and a highlighter on the board, an eraser ──
const STICKY_NAMES = { yellow: 'Yellow', pink: 'Pink', blue: 'Blue', green: 'Green', orange: 'Orange', purple: 'Purple' };
const INKS = [['ink', 'Main text colour'], ['teal', 'Accent 1'], ['coral', 'Accent 2'], ['amber', 'Accent 3'], ['green', 'Accent 4'], ['black', 'Black']];
let boardTool = '', lastInk = null;
const pref = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
let noteColor = pref('slides:note', 'yellow'), inkColor = pref('slides:ink', 'ink');
if (!STICKY.includes(noteColor)) noteColor = 'yellow';
function paintBoardBar() {
  const bar = $('.sl-tb-board', root);
  if (!bar) return;
  const on = !!(deck && fmt().board);
  bar.hidden = !on;
  if (!on && boardTool) setBoardTool('');
  $('.sl-bt-color', bar).dataset.c = noteColor;
  $('.sl-bt-note', bar).dataset.c = noteColor;
  $('.sl-bt-ink', bar).style.setProperty('--ink', drawColor(inkColor));
  for (const k of ['pen', 'hl', 'eraser']) $(`[data-a="bt-${k}"]`, bar).setAttribute('aria-pressed', String(boardTool === k));
}
function setBoardTool(k) {
  boardTool = boardTool === k ? '' : k;
  const st = $('.sl-stage', root);
  st.classList.remove('tool-pen', 'tool-hl', 'tool-eraser');
  if (boardTool) { st.classList.add('tool-' + boardTool); select(null); }
  paintBoardBar();
}
// where a point on the screen is on the slide (slide pixels)
const slidePoint = (x, y) => { const r = $('.sl-stage .sl-slide', root).getBoundingClientRect(); return [Math.round((x - r.left) / stageK), Math.round((y - r.top) / stageK)]; };
// a sticky note at a spot (or in the middle of what you can see), ready to type in
function addSticky(at = null) {
  if (!deck) return;
  const s = slide();
  const W = 260;
  if (!at) { const sr = $('.sl-stage', root).getBoundingClientRect(); at = slidePoint(sr.left + sr.width / 2, sr.top + sr.height / 2); }
  touch(false);
  const b = { id: uid(), type: 'sticky', color: noteColor, doc: { type: 'doc', content: [{ type: 'paragraph' }] } };
  if (isFree()) {
    // a little to the side when another note is already there
    const { w: SW, h: SH } = fmtOf(deck);
    const keep = (v, max) => Math.max(10, Math.min(max - W - 10, v));
    let x = keep(Math.round(at[0] - W / 2), SW), y = keep(Math.round(at[1] - W / 2), SH);
    while (s.blocks.some(o => o.box && Math.abs(o.box.x - x) < 12 && Math.abs(o.box.y - y) < 12)) { x += 24; y += 24; }
    b.box = { x, y, w: W, r: 0 };
  }
  s.blocks.push(b);
  renderSlide(); changed();
  // focus once the click (or double-click) that made it is over, so typing goes straight in
  const go = () => { const v = views.get(b.id); if (v) focusEnd(v); };
  go(); requestAnimationFrame(go);
  return b;
}
// One pen stroke → a drawing on the board. Strokes made one after another (within 1.5 s) join the
// same drawing, so a word or a sketch stays one thing in Layers.
function inkStroke(e) {
  const shell = $('.sl-stage .sl-slide', root);
  const hl = boardTool === 'hl';
  const NS = 'http://www.w3.org/2000/svg';
  const live = document.createElementNS(NS, 'svg');
  live.setAttribute('class', 'sl-ink-live');
  live.setAttribute('viewBox', `0 0 ${shell.offsetWidth} ${shell.offsetHeight}`);
  const path = document.createElementNS(NS, 'path');
  const width = hl ? 14 : 5;
  // a highlighter in dark ink just looks grey, so it turns yellow-gold
  const c = hl && (inkColor === 'ink' || inkColor === 'black') ? 'amber' : inkColor;
  path.setAttribute('fill', 'none'); path.setAttribute('stroke', drawColor(c)); path.setAttribute('stroke-width', String(hl ? width * 2.4 : width));
  path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
  if (hl) path.setAttribute('stroke-opacity', '0.35');
  live.append(path); shell.append(live);
  const pr = x => Math.round((x.pointerType === 'mouse' ? 0.5 : x.pressure || 0.5) * 100);
  const pts = [...slidePoint(e.clientX, e.clientY), pr(e)];
  const draw = () => { path.setAttribute('d', strokePath(pts)); };
  draw();
  const stage = $('.sl-stage', root);
  try { stage.setPointerCapture(e.pointerId); } catch { /* */ }
  const move = m => {
    if (m.pointerId !== e.pointerId) return;
    for (const x of m.getCoalescedEvents?.() || [m]) { const p = slidePoint(x.clientX, x.clientY), n = pts.length; if (Math.hypot(p[0] - pts[n - 3], p[1] - pts[n - 2]) >= 2) pts.push(...p, pr(x)); }
    draw();
  };
  const up = u => {
    if (u.pointerId !== e.pointerId) return;
    stage.removeEventListener('pointermove', move); stage.removeEventListener('pointerup', up); stage.removeEventListener('pointercancel', up);
    live.remove();
    const stroke = { c, s: width, hl, pts };
    const s = slide();
    const prev = lastInk && Date.now() - lastInk.at < 1500 && s.blocks.find(b => b.id === lastInk.id && b.type === 'drawing' && b.box);
    // absolute points of everything in the drawing, then the box around them
    const all = [...(prev ? prev.strokes.map(st => ({ ...st, pts: st.pts.map((v, i) => (i % 3 === 0 ? v * prev.box.w / prev.w + prev.box.x : i % 3 === 1 ? v * prev.box.w / prev.w + prev.box.y : v)) })) : []), stroke];
    const pad = (hl ? width * 2.4 : width) + 4;
    const xs = all.flatMap(st => st.pts.filter((_, i) => i % 3 === 0)), ys = all.flatMap(st => st.pts.filter((_, i) => i % 3 === 1));
    const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.max(8, Math.max(...xs) + pad - x0), h = Math.max(8, Math.max(...ys) + pad - y0);
    const strokes = all.map(st => ({ ...st, pts: st.pts.map((v, i) => Math.round(i % 3 === 0 ? v - x0 : i % 3 === 1 ? v - y0 : v)) }));
    touch(false);
    if (prev) Object.assign(prev, { w: Math.round(w), h: Math.round(h), strokes, box: { ...prev.box, x: Math.round(x0), y: Math.round(y0), w: Math.round(w) } });
    else { const b = { id: uid(), type: 'drawing', w: Math.round(w), h: Math.round(h), strokes, size: 'l', alt: '', box: { x: Math.round(x0), y: Math.round(y0), w: Math.round(w), r: 0 } }; s.blocks.push(b); lastInk = { id: b.id }; }
    lastInk.at = Date.now();
    renderSlide(); changed();
  };
  stage.addEventListener('pointermove', move); stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
}
// The eraser takes away the pen strokes it touches (a drawing with none left goes too)
// the eraser takes away any stroke that passes near the pointer (a circle about the size of a fingertip)
function eraseAt(x, y, began) {
  const [px, py] = slidePoint(x, y);
  const R = Math.max(14, 12 / stageK);
  const s = slide();
  let hit = false;
  for (const b of [...s.blocks]) {
    if (b.type !== 'drawing' || !b.box || !b.strokes?.length || b.hide || b.lock) continue;
    const k = b.box.w / (b.w || b.box.w);
    const keep = b.strokes.filter(st => {
      const p = st.pts, near = (st.hl ? (st.s || 14) * 1.2 : (st.s || 5) / 2) * k + R;
      for (let i = 0; i < p.length; i += 3) {
        const ax = p[i] * k + b.box.x, ay = p[i + 1] * k + b.box.y;
        const bx = i + 3 < p.length ? p[i + 3] * k + b.box.x : ax, by = i + 3 < p.length ? p[i + 4] * k + b.box.y : ay;
        // distance from the pointer to this bit of the line
        const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
        const u = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
        if (Math.hypot(px - (ax + u * dx), py - (ay + u * dy)) <= near) return false;
      }
      return true;
    });
    if (keep.length === b.strokes.length) continue;
    if (!began.v) { touch(false); began.v = true; }
    hit = true;
    if (keep.length) b.strokes = keep; else s.blocks = s.blocks.filter(o => o !== b);
  }
  if (hit) { renderSlide(); changed(true); }
  return hit;
}
function boardPointer(e) {
  if (!boardTool || !deck || !fmt().board || e.button > 0) return;
  if (!e.target.closest('.sl-stage-inner') || e.target.closest('.sl-viewbar, .sl-minimap')) return;
  e.preventDefault(); e.stopPropagation();
  if (boardTool === 'pen' || boardTool === 'hl') { inkStroke(e); return; }
  if (boardTool === 'eraser') {
    const began = { v: false };
    eraseAt(e.clientX, e.clientY, began);
    const stage = $('.sl-stage', root);
    const move = m => eraseAt(m.clientX, m.clientY, began);
    const up = () => { stage.removeEventListener('pointermove', move); removeEventListener('pointerup', up); if (began.v) changed(); };
    stage.addEventListener('pointermove', move); addEventListener('pointerup', up);
  }
}
async function boardBar(a, btn) {
  if (a === 'bt-sticky') { addSticky(); return; }
  if (a === 'bt-pen') setBoardTool('pen');
  if (a === 'bt-hl') setBoardTool('hl');
  if (a === 'bt-eraser') setBoardTool('eraser');
  if (a === 'bt-color') {
    const c = await menu(btn, STICKY.map(x => ({ label: t(STICKY_NAMES[x]), value: x })));
    if (c) { noteColor = c; try { localStorage.setItem('slides:note', c); } catch { /* */ } paintBoardBar(); }
  }
  if (a === 'bt-ink') {
    const c = await menu(btn, INKS.map(([v, l]) => ({ label: t(l), value: v })));
    if (c) { inkColor = c; try { localStorage.setItem('slides:ink', c); } catch { /* */ } if (!boardTool || boardTool === 'eraser') setBoardTool('pen'); paintBoardBar(); }
  }
}

// ── Layers, arranging, copy and paste, the right-click menu (Slides 12) ──
function paintLayersPanel() {
  const box = $('.sl-layers', root);
  if (box && !box.hidden && deck) paintLayers(box, slide(), { selectedId: selected?.id || '', free: isFree() });
}
// pick a block from Layers or the menu: text gets the cursor, everything else is selected
function pickBlock(id, quiet = false) {
  const b = slide().blocks.find(x => x.id === id);
  if (!b) return;
  const v = views.get(id);
  // a text box gets the cursor; a shape, box or picture is picked as a whole (so it can be moved, copied…)
  if (v && !quiet && b.type === 'text') { focusEnd(v); selected = { kind: 'text', id }; markSelected(); paintToolbar(); drawFree(); paintLayersPanel(); return; }
  if (document.activeElement?.closest?.('.ProseMirror')) document.activeElement.blur();
  select({ kind: b.type === 'image' ? 'image' : b.type === 'table' ? 'table' : b.type === 'text' ? 'text' : 'obj', id });
  drawFree(); paintLayersPanel();
  if (!quiet) $(`.sl-layers [data-pick="${CSS.escape(id)}"]`, root)?.focus();
}
const heightsOf = () => {
  const shell = $('.sl-stage .sl-slide', root), m = new Map();
  for (const b of slide().blocks) m.set(b.id, $(`[data-id="${CSS.escape(b.id)}"]`, shell)?.offsetHeight || 0);
  return m;
};
const slideArea = () => ({ x: 0, y: 0, w: fmt().w, h: fmt().h });
// one change from Layers or the menu, as one Undo step
function layerAct(name, p, { focus } = {}) {
  const s = slide();
  const keep = selected;
  const sel = s.blocks.find(b => b.id === selected?.id);
  const done = msg => { renderSlide(); changed(); renderStrip(); selected = keep; markSelected(); drawFree(); paintLayersPanel(); paintToolbar(); if (msg) toast(msg); if (focus) $(`.sl-layers [data-pick="${CSS.escape(focus)}"]`, root)?.focus(); };
  if (name === 'hide' || name === 'lock') {
    const list = s.blocks.filter(b => p.includes(b.id));
    if (!list.length) return;
    const on = !list.every(b => b[name]);
    touch(false);
    for (const b of list) { if (on) b[name] = true; else delete b[name]; }
    if (name === 'hide' && on) toast(t('Hidden: it won\'t show when presenting or in downloads.'));
    return done();
  }
  if (name === 'rename') { const b = s.blocks.find(x => x.id === p.id); if (!b) return paintLayersPanel(); touch(false); const n = p.name.trim().slice(0, 60); if (n) b.name = n; else delete b.name; return done(); }
  if (name === 'group') { if (!isFree() || p.length < 2) return; touch(false); groupBlocks(s, p); layerState.checked.clear(); return done(t('Grouped: they move together.')); }
  if (name === 'ungroup') { touch(false); ungroupBlocks(s, p); layerState.checked.clear(); return done(t('Ungrouped.')); }
  if (name === 'align') { const bs = s.blocks.filter(b => p.ids.includes(b.id)); touch(false); alignBlocks(bs, p.how, heightsOf()); return done(); }
  if (name === 'spread') { const bs = s.blocks.filter(b => p.ids.includes(b.id)); touch(false); distribute(bs, p.dir, heightsOf()); return done(); }
  if (name === 'slide-align') {
    if (!sel?.box || sel.lock) return;
    touch(false);
    const g = members(s, sel).filter(b => b.box);
    if (g.length > 1) alignGroup(g, p, heightsOf(), slideArea()); else alignBlocks([sel], p, heightsOf(), slideArea());
    return done();
  }
  if (name === 'pos') {
    if (!sel?.box || sel.lock) return;
    touch(false);
    const v = Math.round(p.v);
    if (p.k === 'x' || p.k === 'y') { const d = v - sel.box[p.k]; for (const b of members(s, sel)) if (b.box) b.box[p.k] += d; }
    if (p.k === 'w') sel.box.w = Math.max(40, v);
    if (p.k === 'r') sel.box.r = Math.max(-180, Math.min(180, v));
    return done();
  }
  if (name === 'order') {
    if (!sel) return;
    const trial = { blocks: [...s.blocks] };
    if (!reorder(trial, members(s, sel).map(b => b.id), p)) return paintLayersPanel();   // already there
    touch(false);
    s.blocks = trial.blocks;
    return done();
  }
  if (name === 'drop') {
    // rows are front-to-back: "above" a row means in front of it
    const target = s.blocks.find(b => b.id === p.target), moving = s.blocks.find(b => b.id === p.id);
    if (!target || !moving) return;
    touch(false);
    const ids = members(s, moving).map(b => b.id);
    if (p.above) { const after = s.blocks.slice(s.blocks.indexOf(target) + 1).find(b => !ids.includes(b.id)); moveTo(s, ids, after?.id || null); }
    else moveTo(s, ids, target.id);
    // a block dropped among a group's members joins it; dropped outside, it leaves its group
    if (!moving.group || target.group !== moving.group) { if (target.group && members(s, target).length > 1 && isFree()) { for (const id of ids) s.blocks.find(b => b.id === id).group = target.group; } else if (moving.group && !ids.some(id => id !== moving.id)) delete moving.group; }
    return done();
  }
}
// ── Copy, cut, paste and duplicate blocks (this browser; works between decks on this device) ──
const BLOCK_CLIP = 'slides:blocks';
let blockClip = null, blockMark = '';
function copyBlocks(cut = false) {
  const s = slide(), b = s.blocks.find(x => x.id === selected?.id);
  if (!b) return false;
  const list = members(s, b);
  blockClip = JSON.parse(JSON.stringify(list));
  try { localStorage.setItem(BLOCK_CLIP, JSON.stringify(list)); } catch { /* too big: this tab only */ }
  // a marker on the system clipboard, so a paste knows these blocks are still the last thing copied
  blockMark = 'ClassMap Slides: ' + (list.length > 1 ? list.length + ' blocks' : nameOfBlock(list[0])) + ' · ' + Date.now().toString(36);
  navigator.clipboard?.writeText(blockMark).catch(() => { blockMark = ''; });
  if (cut) { touch(false); for (const x of list) deleteBlockQuiet(x.id); selected = null; renderSlide(); changed(); toast(t('Cut. Paste it with {}.', MOD_KEY + ' + V')); }
  else toast(list.length > 1 ? t('Group copied') : t('Copied'));
  return true;
}
const nameOfBlock = b => b.name || blockLabel(b);
function deleteBlockQuiet(id) {
  const s = slide();
  const gone = new Set([id, ...s.blocks.filter(b => b.type === 'connector' && (b.from === id || b.to === id)).map(b => b.id)]);
  s.blocks = s.blocks.filter(b => !gone.has(b.id));
  if (s.anims) { s.anims = s.anims.filter(x => !gone.has(x.block)); if (!s.anims.length) delete s.anims; }
}
function pasteBlocks(list = null, { shift = 24 } = {}) {
  let src = list || blockClip;
  if (!src) { try { src = JSON.parse(localStorage.getItem(BLOCK_CLIP) || 'null'); } catch { src = null; } }
  if (!Array.isArray(src) || !src.length) return false;
  const fresh = cloneBlocks(src, { shift: isFree() ? shift : 0 });
  if (!fresh.length) return false;
  touch(false);
  const s = slide();
  for (const b of fresh) {
    if (isFree()) b.box ||= newBox(s, isVisual(b));
    else { delete b.box; const L = layoutOf(s); if (b.slot && !L.slots.some(x => x.id === b.slot)) delete b.slot; }
  }
  const at = isFree() ? s.blocks.length : insertAt();
  s.blocks.splice(at, 0, ...fresh);
  const last = fresh.filter(b => b.type !== 'connector').at(-1) || fresh.at(-1);
  renderSlide(); changed(); renderStrip();
  pickBlock(last.id, true);
  return true;
}
const MOD_KEY = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl';
function duplicateBlocks() {
  const s = slide(), b = s.blocks.find(x => x.id === selected?.id);
  if (!b) return;
  pasteBlocks(JSON.parse(JSON.stringify(members(s, b))));
}
// Right-click (or long-press, or the Menu key) on the slide
async function onContextMenu(e) {
  // the browser's own menu with Shift, in a form field, or over chosen words (to copy them or fix spelling)
  if (!deck || e.shiftKey || e.target.closest('input, textarea, select')) return;
  if (e.target.closest('.ProseMirror') && !(getSelection()?.isCollapsed ?? true)) return;
  e.preventDefault();
  const s = slide();
  const hit = e.target.closest('.sl-stage .sl-slide [data-id]');
  const b = hit && s.blocks.find(x => x.id === hit.dataset.id);
  const at = { getBoundingClientRect: () => ({ left: e.clientX, right: e.clientX - 6, top: e.clientY, bottom: e.clientY }), focus: () => {} };
  const free = isFree();
  let clip = !!blockClip;
  if (!clip) { try { clip = !!localStorage.getItem(BLOCK_CLIP); } catch { /* */ } }
  if (!b) {
    select(null);
    const v = await menu(at, [
      { label: t('Paste'), value: 'paste', hidden: !clip },
      { label: t('Add text'), value: 'text' },
      { label: t('Add a picture'), value: 'picture' },
      { label: t('Insert…'), value: 'insert' },
      { sep: true },
      { label: t('Layout…'), value: 'layout', hidden: free },
      { label: free ? t('Back to grid') : t('Freeform'), value: 'free', hidden: !fmt().fixed },
      { label: t('Layers'), value: 'layers' },
      { label: rulers ? t('Hide rulers') : t('Show rulers'), value: 'rulers' },
    ], { side: 'right' });
    if (v === 'paste') pasteBlocks();
    if (v === 'text') addText();
    if (v === 'picture') addImages(await pickFile({ accept: 'image/*', multiple: true }));
    if (v === 'insert') onToolbar({ target: $('[data-a="insert"]', root) });
    if (v === 'layout') chooseLayout();
    if (v === 'free') onToolbar({ target: $('[data-a="free"]', root) });
    if (v === 'layers') onToolbar({ target: $('[data-a="layers"]', root) });
    if (v === 'rulers') $('.sl-vb-rulers', root).click();
    return;
  }
  pickBlock(b.id, true);
  const g = members(s, b), i = s.blocks.indexOf(b);
  const v = await menu(at, [
    { label: t('Cut'), value: 'cut' }, { label: t('Copy'), value: 'copy' }, { label: t('Paste'), value: 'paste', hidden: !clip },
    { label: t('Duplicate'), value: 'dup' }, { label: g.length > 1 ? t('Delete group') : t('Delete'), value: 'del', danger: true },
    { sep: true },
    { label: t('Bring to front'), value: 'front', hidden: !free || i === s.blocks.length - 1 }, { label: t('Bring forward'), value: 'forward', hidden: !free || i === s.blocks.length - 1 },
    { label: t('Send backward'), value: 'backward', hidden: !free || i === 0 }, { label: t('Send to back'), value: 'back', hidden: !free || i === 0 },
    { label: t('Ungroup'), value: 'ungroup', hidden: g.length < 2 },
    { label: b.lock ? t('Unlock') : t('Lock'), value: 'lock' }, { label: b.hide ? t('Show') : t('Hide'), value: 'hide' },
    { sep: true },
    { label: t('Photo…'), value: 'photo', hidden: b.type !== 'image' }, { label: t('Alt text'), value: 'alt', hidden: b.type !== 'image' },
    { label: t('Edit…'), value: 'edit', hidden: !EDITABLE.has(b.type) },
    { label: t('Style…'), value: 'style' }, { label: t('Animate…'), value: 'motion' }, { label: t('Layers'), value: 'layers' },
  ], { side: 'right' });
  if (v === 'cut') copyBlocks(true);
  if (v === 'copy') copyBlocks();
  if (v === 'paste') pasteBlocks();
  if (v === 'dup') duplicateBlocks();
  if (v === 'del') { touch(false); for (const x of g) deleteBlockQuiet(x.id); selected = null; renderSlide(); changed(); }
  if (['front', 'forward', 'backward', 'back'].includes(v)) layerAct('order', v);
  if (v === 'ungroup') layerAct('ungroup', b.group);
  if (v === 'lock' || v === 'hide') layerAct(v, [b.id]);
  if (v === 'alt') editAlt(b.id);
  if (v === 'edit') editBlock(b.id);
  if (['photo', 'style', 'motion', 'layers'].includes(v)) {
    const panel = { photo: '.sl-style-panel', style: '.sl-style-panel', motion: '.sl-motion', layers: '.sl-layers' }[v];
    if (v === 'photo' || $(panel, root).hidden) onToolbar({ target: $(`[data-a="${v}"]`, root) });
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
// Brand kits (Slides 16): make and change kits; "Use on this deck" dresses it in one step
async function brandKits() {
  const kit = await brandKitsDialog({ deck, getTheme });
  if (!kit || !deck) return;
  touch(false);
  applyKit(deck, kit);
  renderStrip(); renderSlide(); changed();
  toast(t('Using “{}”', kit.name));
}
// One slide per row (Slides 16): the current slide's {{fields}} filled from a spreadsheet
async function mergeRows() {
  const pattern = slide();
  const r = await mergeDialog(pattern);
  if (!r || !deck) return;
  if (r.where === 'new') {
    flush();
    const d = fixDeck(structuredClone(deck));
    d.id = uid(); d.createdAt = d.updatedAt = Date.now(); delete d.template;
    d.slides = r.keep ? [cloneSlide(pattern), ...r.slides] : r.slides;
    d.title = t('{} (one per row)', deck.title || t('Untitled deck'));
    try { await saveDeck(d); } catch { toast(t("Couldn't save: this browser is blocking storage")); return; }
    toast(tn(r.slides.length, 'Made a deck with {} slide', 'Made a deck with {} slides'));
    history.pushState(null, '', '#/deck/' + d.id);
    dispatchEvent(new PopStateEvent('popstate'));
    return;
  }
  touch(false);
  deck.slides.splice(cur + 1, 0, ...r.slides);
  if (!r.keep) { deck.slides.splice(cur, 1); } else cur += 1;
  renderStrip(); renderSlide(); changed();
  toast(tn(r.slides.length, 'Made {} slide', 'Made {} slides'));
}
// Magic Resize (Slides 13): a resized copy (opened next), or this deck at a new size
async function magicResize() {
  const r = await pickSize({ current: deck, resize: true, title: t('Resize') });
  if (!r) return;
  const target = { format: r.format, size: r.size };
  if (r.how === 'this') {
    touch(false);
    resizeDeck(deck, target, r.mode);
    renderStrip(); renderSlide(); changed();
    toast(t('Resized to {}', sizeText(deck)));
    return;
  }
  flush();
  const copy = resizedCopy(deck, target, r.mode);
  try { await saveDeck(copy); } catch { toast(t("Couldn't save: this browser is blocking storage")); return; }
  toast(t('Made “{}”', copy.title));
  history.pushState(null, '', '#/deck/' + copy.id);
  dispatchEvent(new PopStateEvent('popstate'));
}
async function setupPage() {
  const r = await pageSetup(deck);
  if (!r) return;
  touch(false);
  // a new size: freeform slides move and scale with it (Slides 13)
  if (r.format !== deck.format || (r.format === 'custom' && JSON.stringify(r.size) !== JSON.stringify(deck.size))) resizeDeck(deck, { format: r.format, size: r.size }, 'fit');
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
      // Slides 21: words that are hard to read get black or white; a freeform slide reads top to bottom
      if (f.kind === 'contrast') { const b = slide().blocks.find(x => x.id === f.block); if (!b) return false; touch(false); b.style = { ...(b.style || {}), tc: f.color }; renderSlide(); changed(); return true; }
      if (f.kind === 'order') { readTopToBottom(); return true; }
      return false;
    },
  });
}
// A picture from the Pictures window (Your pictures, Free photos): a new picture block
async function addPicture(r, after, slot) {
  const a = await getAsset(r.asset).catch(() => null);
  if (!a?.blob) return;
  await addImages([new File([a.blob], 'picture', { type: a.type || a.blob.type })], after, slot, { alt: r.alt || '' });
  const b = slide().blocks.find(x => x.id === selected?.id);
  if (b && r.credit) { b.credit = r.credit; changed(); }
}
// Slides 11: the photo tools in the Style panel. A new picture replaces the old one; the first
// one is kept (block.orig) so "Put the original back" can undo it any time, even after saving.
async function photoTool(kind) {
  const b = slide().blocks.find(x => x.id === selected?.id && x.type === 'image');
  if (!b || photoState.busy) return;
  const swap = asset => {
    touch(false);
    if (!b.orig) b.orig = b.asset;
    b.asset = asset;
    if (b.orig === b.asset) delete b.orig;
    renderSlide(); changed(); paintStylePanel();
  };
  if (kind === 'orig') { if (!b.orig) return; touch(false); b.asset = b.orig; delete b.orig; renderSlide(); changed(); paintStylePanel(); toast(t('The original picture is back.')); return; }
  if (kind === 'replace') {
    const r = await pickPicture({ tab: 'mine' });
    if (!r) return;
    touch(false); b.asset = r.asset; delete b.orig;
    if (r.credit) b.credit = r.credit; else delete b.credit;
    if (r.alt && !b.alt) b.alt = r.alt;
    renderSlide(); changed(); paintStylePanel();
    return;
  }
  const a = await getAsset(b.asset).catch(() => null);
  if (!a?.blob) return;
  photoState.busy = kind; paintStylePanel();
  try {
    if (kind === 'bg') {
      const { removeBackground } = await import('./bgremove.js');
      swap(await putAsset(await removeBackground(a.blob)));
      toast(t('Background removed. "Put the original back" undoes it.'));
    }
    if (kind === 'big') {
      const out = await enlarge(a.blob, { pixel: !!b.pixel });
      if (!out) toast(t('This picture is already as big as it can be.'));
      else { swap(await putAsset(out)); toast(t('The picture is now twice as big and a little sharper.')); }
    }
  } catch {
    toast(kind === 'bg' ? t("The background couldn't be removed on this device. Try again, or try a smaller picture.") : t("That didn't work on this device. Try a smaller picture."));
  } finally {
    photoState.busy = ''; paintStylePanel();
  }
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
  const gone = new Set([id, ...s.blocks.filter(b => b.type === 'connector' && (b.from === id || b.to === id)).map(b => b.id)]);   // a connector goes with what it joins
  s.blocks = s.blocks.filter(b => !gone.has(b.id));
  if (s.anims) { s.anims = s.anims.filter(x => !gone.has(x.block)); if (!s.anims.length) delete s.anims; }
  selected = null;
  renderSlide(); changed();
  const prev = s.blocks[Math.max(0, i - 1)];
  if (prev?.type === 'text') { const v = views.get(prev.id); if (v) focusEnd(v); }
}

// ── Inserting blocks ──
const INSERT = [
  ['From ClassMap', [['grab', 'From ClassMap…']]],
  ['Board', [['sticky', 'Sticky note']]],
  ['Pictures', [['picture', 'Picture'], ['mine', 'Your pictures'], ['free', 'Free photos'], ['camera', 'Camera'], ['video', 'Video'], ['illustration', 'ClassMap pictures'], ['pixel', 'Pixel art'], ['icon', 'Icon'], ['drawing', 'Drawing']]],
  ['Data', [['table', 'Table'], ['chart', 'Chart']]],
  ['Diagrams', DIAGRAM_KINDS.map(([k, l]) => ['diagram:' + k, l])],
  ['Classroom', [['timer', 'Timer'], ['picker', 'Name picker'], ['seating', 'Seating chart'], ['tally', 'Hands-up tally'], ['gameboard', 'Review game board'], ['flashcards', 'Flashcards'], ['slide:bell', 'Bell ringer slide'], ['slide:exit', 'Exit ticket slide']]],
  ['Shapes', [['shape:rect', 'Rectangle'], ['shape:roundRect', 'Rounded rectangle'], ['shape:ellipse', 'Circle'], ['shape:triangle', 'Triangle'], ['shape:diamond', 'Diamond'],
    ['shape:pentagon', 'Pentagon'], ['shape:hexagon', 'Hexagon'], ['shape:octagon', 'Octagon'], ['shape:parallelogram', 'Parallelogram'], ['shape:trapezoid', 'Trapezoid'],
    ['shape:star5', 'Star'], ['shape:star4', 'Four-point star'], ['shape:star6', 'Six-point star'], ['shape:burst', 'Burst'], ['shape:heart', 'Heart'], ['shape:plus', 'Plus'],
    ['shape:ring', 'Ring'], ['shape:frame', 'Frame'], ['shape:speech', 'Speech bubble'], ['shape:thought', 'Thought bubble'], ['shape:cloud', 'Cloud'], ['shape:banner', 'Banner'], ['shape:tag', 'Tag'],
    ['shape:rightArrow', 'Arrow'], ['shape:leftArrow', 'Arrow left'], ['shape:upArrow', 'Arrow up'], ['shape:downArrow', 'Arrow down'], ['shape:doubleArrow', 'Two-way arrow'], ['shape:chevron', 'Chevron'],
    ['shape:line', 'Line'], ['shape:line-arrow', 'Line with an arrow'], ['shape:line-both', 'Line with two arrows'], ['shape:line-dash', 'Dashed line'], ['connector', 'Connector between two things']]],
  ['Interactive', [['button', 'Button'], ['embed', 'Embed'], ['toggle', 'Toggle'], ['tabs', 'Tabs'], ['card', 'Box']]],
  ['More', [['sources', 'Sources'], ['text', 'Text']]],
];
// Pixel is retiring (Dec 2026): "Pixel art" is offered only on a device that already has some
let hasPixelArt = false;
const checkPixelArt = () => import('../site/catalog.js').then(c => c.shownApps(['pixel'])).then(a => { hasPixelArt = a.length > 0; }).catch(() => {});
checkPixelArt();
const insertItems = () => INSERT.flatMap(([g, items]) => items.map(([v, l]) => ({ label: t(l), value: v, group: t(g), keys: v + ' ' + l, hidden: (v === 'camera' && !isTouch()) || (v === 'pixel' && !hasPixelArt) })));
async function insertMenu(anchor, opts = {}) {
  checkPixelArt();          // for next time (the menu opens at once, so typing straight away isn't lost)
  const v = await palette(anchor, insertItems(), { placeholder: t('Type to search') });
  if (v) runInsert(v, opts);
}
// What came from another ClassMap app (Grab from here, or Send to from there; see parcel.js).
// In place: a picture or name picker where the cursor is; a book is a slide of its own; another
// deck's slides go after this one. end: everything goes on new slides at the end (Send to).
export async function applyParcel(p, { as = '', after, slot, end = false } = {}) {
  if (!deck || !p) return false;
  if (end) cur = deck.slides.length - 1;
  if (p.type === 'slides' || p.type === 'outline') {
    if (fmt().single) { toast(t('A graphic is one card. Change the size in Page setup to add slides.')); return false; }
    let src;
    if (p.type === 'outline') src = { title: p.title, slides: itemsToSlides(p.items || [], { title: p.title }) };
    else try { src = await loadDeck(p.id); } catch { toast(t('That deck is no longer on this device.')); return false; }
    const copies = src.slides.map(cloneSlide);
    touch(false);
    deck.slides.splice(cur + 1, 0, ...copies);
    cur += 1;
    renderStrip(); renderSlide(); changed();
    toast(copies.length === 1 ? t('Added 1 slide from “{}”', src.title || t('Untitled deck')) : t('Added {} slides from “{}”', copies.length, src.title || t('Untitled deck')));
    return true;
  }
  if (p.type === 'picture' && !end) {
    await addImages([new File([p.blob], 'picture', { type: p.blob.type || 'image/png' })], after, slot, { pixel: !!p.pixel, alt: p.alt || '' });
    return true;
  }
  const blob = p.type === 'picture' ? p.blob : p.type === 'book' ? p.cover : null;
  let asset = null;
  if (blob) { try { asset = await putAsset(blob); } catch { toast(t("Couldn't add that picture: this browser is blocking storage")); return false; } }
  if (p.type === 'book') { addSlide(bookSlide(p, asset)); return true; }
  if (end) {
    if (p.type === 'picture') addSlide(pictureSlide(p, asset));
    else if (p.type === 'names') addSlide(namesSlide(p, p.as || as));
    return true;
  }
  if (p.type === 'names') { insertBlock(as === 'text' ? namesText(p) : pickerBlock(p), { after, slot }); return true; }
  return false;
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
  if (v === 'sticky') { addSticky(); return; }
  if (v === 'mine' || v === 'free') { const r = await pickPicture({ tab: v }); if (r) await addPicture(r, after, slot); return; }
  if (v === 'camera') return addImages(await pickFile({ accept: 'image/*', capture: 'environment' }), after, slot);
  if (v === 'video') {
    const [f] = await pickFile({ accept: 'video/*' });
    if (!f) return;
    if (f.size > 200 * 1024 * 1024) { toast(t('That video is too big (200 MB at most). Try a shorter clip.')); return; }
    try { insertBlock({ type: 'video', asset: await putAsset(f), size: 'l', alt: '' }, at); } catch { toast(t("Couldn't add that video: this browser is blocking storage")); }
    return;
  }
  if (v === 'illustration') { const r = await pickIllustration(); if (r) addImages([r.blob], after, slot, { alt: r.alt }); return; }
  if (v === 'pixel') { const r = await pickPixel(); if (r) addImages([r.blob], after, slot, { pixel: r.pixel !== false, alt: r.alt }); return; }
  if (v === 'grab') {
    // Grab from: work from the other ClassMap apps on this device (src/site/grab.js)
    const { grabFrom } = await import('../site/grab.js');
    const r = await grabFrom({ exclude: { app: 'slides', id: deck.id }, drawDeck: (m, w, h) => thumb({ format: m.format, theme: m.theme || 'paper', customTheme: m.customTheme, setup: m.setup }, m.first, w, h) });
    if (r) await applyParcel(r.parcel, { as: r.as, after, slot });
    return;
  }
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
  if (v === 'connector') {
    const r = await connectorDialog();
    if (r) insertBlock({ type: 'connector', ...r }, at);
    return;
  }
  if (v.startsWith('shape:line-')) {
    const k = v.slice(11);
    return insertBlock({ type: 'shape', shape: 'line', fill: null, line: 'ink', lw: 4, ar: 40, flat: 'h', size: 'l', head: k === 'arrow' || k === 'both' ? 'triangle' : 'none', tail: k === 'both' ? 'triangle' : 'none', ...(k === 'dash' ? { dash: 'dashed' } : {}) }, at);
  }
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
// A connector: which two things it joins, and how it runs between them
async function connectorDialog(c0 = {}) {
  const s = slide(), parts = s.blocks.filter(b => b.type !== 'connector');
  if (parts.length < 2) { toast(t('Add two things to the slide first, then join them with a connector.')); return null; }
  const label = b => blockLabel(b);
  const opt = (sel) => parts.map(b => `<option value="${esc(b.id)}"${b.id === sel ? ' selected' : ''}>${esc(label(b))}</option>`).join('');
  const body = el('div', { class: 'sl-dialog-col' });
  body.innerHTML = `<label class="sl-field"><span>${esc(t('From'))}</span><select class="cn-from">${opt(c0.from || selected?.id || parts[0].id)}</select></label>
    <label class="sl-field"><span>${esc(t('To'))}</span><select class="cn-to">${opt(c0.to || parts.find(b => b.id !== (c0.from || selected?.id || parts[0].id))?.id)}</select></label>
    <label class="sl-field"><span>${esc(t('Route'))}</span><select class="cn-route"><option value="straight">${esc(t('Straight'))}</option><option value="elbow">${esc(t('Elbow'))}</option><option value="curve">${esc(t('Curve'))}</option></select></label>`;
  $('.cn-route', body).value = c0.route || 'straight';
  let out = null;
  await openDialog({ title: t('Connector'), body, actions: [{ label: t('Cancel'), value: null }, { label: t('Done'), kind: 'primary', onClick: () => {
    const from = $('.cn-from', body).value, to = $('.cn-to', body).value;
    if (from === to) { toast(t('Pick two different things')); return false; }
    out = { from, to, route: $('.cn-route', body).value, head: c0.head || 'arrow', tail: c0.tail || 'none', line: c0.line || 'ink', lw: c0.lw || 4 };
  } }] });
  return out;
}
// Edit a placed block in its own dialog (double-tap, Enter, or Edit in the toolbar)
async function editBlock(id) {
  const b = slide().blocks.find(x => x.id === id);
  if (!b) return;
  let r = null;
  if (b.type === 'video') r = await editVideoBlock(b);
  else if (b.type === 'chart') r = await editChart(deck, b, { linked: !!(b.from && slide().blocks.some(x => x.id === b.from && x.type === 'table')) });
  else if (b.type === 'diagram') r = await editDiagram(deck, b);
  else if (b.type === 'drawing') { const strokes = await editDrawing(b, drawColor); if (strokes) r = { strokes }; }
  else if (b.type === 'icon') { const x = await pickIcon(); if (x) r = { name: x.name, svg: x.svg }; }
  else if (b.type === 'embed') r = await editEmbed(b);
  else if (b.type === 'button') r = await editButton(deck, b);
  else if (b.type === 'connector') r = await connectorDialog(b);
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
    { label: t('Redo'), value: 'redo', hidden: !isPhone() },    // phones: Redo lives here, not in the top bar
    { label: t('Page setup…'), value: 'setup' },
    { label: t('Resize…'), value: 'resize' },
    { label: t('Record yourself presenting…'), value: 'record' },
    { label: t('Rehearse timings…'), value: 'rehearse' },
    { label: t('Play by itself…'), value: 'kiosk' },
    { label: t('Theme…'), value: 'theme' },
    { label: t('Brand kits…'), value: 'kits' },
    { label: t('One slide per row…'), value: 'merge' },
    { label: t('Make a Sources slide'), value: 'sources' },
    { label: t('Add slides from text…'), value: 'paste' },
    { label: t('AI helper…'), value: 'ai' },
    { label: t('Deck check…'), value: 'check' },
    { label: t('Reading order…'), value: 'order' },
    { label: t('Keyboard shortcuts'), value: 'keys' },
    { sep: true },
    { label: t('Share or download…'), value: 'share' },
    { label: t('Edit together…'), value: 'together', hidden: !!deck.template },
    { label: t('Version history…'), value: 'history' },
    { sep: true },
    { label: t('Make a copy as…'), value: 'remix' },
    { label: t('Save as a template'), value: 'template', hidden: !!deck.template },
    { label: t('Copy all slides'), value: 'copy-all' },
    { label: t('Send to Notes (as an outline)'), value: 'to-notes' },
    { sep: true },
    { label: t('Delete deck'), value: 'delete', danger: true },
  ]);
  if (v === 'redo') redo();
  if (v === 'share') shareDeck();
  // Send to Notes (src/site/catalog.js): the deck's titles and lines go on a new Notes page
  if (v === 'to-notes') {
    flush();
    sendTo('notes', async () => { await flush(); return toParcel({ kind: 'deck', id: deck.id, title: deck.title }, 'outline'); }).catch(() => toast(t("Couldn't send it. Try again.")));
  }
  if (v === 'together') startTogether();
  if (v === 'order') readingOrderDialog();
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
  if (v === 'resize') magicResize();
  if (v === 'kits') brandKits();
  if (v === 'merge') mergeRows();
  if (v === 'record') recordPresenting();
  if (v === 'rehearse') rehearse();
  if (v === 'kiosk') playByItself();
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
  ['board', 'Board', 'A big space for sticky notes, drawing and ideas'],   // Slides 17
];
// current: the deck, when it has its own size (Slides 13: "Any size…" opens the size window)
export function formatPicker(value, current = null) {
  const wrap = el('div', { class: 'sl-formats', role: 'radiogroup', 'aria-label': t('Slide size') });
  const own = current?.format === 'custom' ? { format: 'custom', size: current.size } : null;
  wrap.innerHTML = FORMAT_CHOICES.map(([v, name, sub]) => `<button type="button" role="radio" class="sl-format" data-f="${v}" aria-checked="${v === value}">
    <span class="sl-format-pic f-${v}"></span><b>${esc(t(name))}</b><small>${esc(t(sub))}</small></button>`).join('')
    + `<button type="button" role="radio" class="sl-format sl-format-any" data-f="custom" aria-checked="${value === 'custom'}"><span class="sl-format-pic f-any">+</span><b>${esc(t('Any size…'))}</b><small class="sl-any-sub">${esc(own ? sizeText(current) : t('Posters, cards, bookmarks, A4… or your own'))}</small></button>`;
  if (own) wrap.dataset.size = JSON.stringify(own.size);
  wrap.addEventListener('click', async e => {
    const b = e.target.closest('[data-f]');
    if (!b) return;
    if (b.dataset.f === 'custom') {
      const r = await pickSize({ current: own || (wrap.dataset.size ? { format: 'custom', size: JSON.parse(wrap.dataset.size) } : null) });
      if (!r) return;
      if (r.format !== 'custom') { const x = $(`[data-f="${r.format}"]`, wrap); if (x) { $$('[data-f]', wrap).forEach(y => y.setAttribute('aria-checked', String(y === x))); return; } }
      wrap.dataset.size = JSON.stringify(r.size);
      $('.sl-any-sub', b).textContent = sizeText({ format: 'custom', size: r.size });
    }
    $$('[data-f]', wrap).forEach(x => x.setAttribute('aria-checked', String(x === b)));
  });
  return wrap;
}
// What a formatPicker has chosen: { format, size }
export function pickedFormat(wrap, fallback = 'slides16') {
  const f = $('[aria-checked="true"]', wrap)?.dataset.f || fallback;
  if (f === 'custom') { try { const size = JSON.parse(wrap.dataset.size || 'null'); if (size) return { format: 'custom', size }; } catch { /* */ } return { format: fallback }; }
  return { format: f };
}
// Share: every way the deck can leave this device (sharedlg.js); Send & receive and Drive plug in here
export function shareDeck() {
  if (!deck) return;
  if (burst) endBurst();
  return shareDialog(deck, { cur, flush: () => flushSave(), record: () => recordPresenting(), together: () => startTogether(), send: shareHooks.send && (() => shareHooks.send(deck)), drive: shareHooks.drive?.() || null });
}
export const shareHooks = { send: null, drive: null };
export function startPresenting() {
  if (!deck) return;
  if (burst) endBurst();
  flushSave();
  present(deck, cur, i => { if (deck) goTo(i); });
}
// Rehearse timings (Slides 15): present with a timer; at the end, keep each slide's time so the
// slides move on by themselves
export function rehearse() {
  if (!deck) return;
  if (burst) endBurst();
  flushSave();
  present(deck, 0, i => { if (deck) goTo(i); }, { rehearse: true, onRehearsed: (ms, total) => rehearsed(ms, total) });
}
async function rehearsed(ms, total) {
  if (!deck || total < 1500) return;
  const mm = x => { const v = Math.round(x / 1000); return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };
  const body = el('div', { class: 'sl-dialog-col sl-rh-done' });
  body.innerHTML = `<p>${esc(t('You took {} in all.', mm(total)))}</p>
    <table class="sl-rh-table"><tr><th>${esc(t('Slide'))}</th><th>${esc(t('Time'))}</th></tr>${deck.slides.map((sl, n) => `<tr><td>${n + 1}. ${esc((slideTitle(sl) || '').slice(0, 50))}</td><td>${ms[n] >= 500 ? mm(ms[n]) : '—'}</td></tr>`).join('')}</table>
    <p class="sl-st-note">${esc(t('Keep these timings and each slide moves on by itself after its time. Slides you skipped keep moving on with a click. Change any of them in Animate.'))}</p>`;
  let keep = false;
  await openDialog({ title: t('Rehearsal'), body, actions: [{ label: t('Don\'t keep'), value: null }, { label: t('Keep these timings'), kind: 'primary', onClick: () => { keep = true; } }] });
  if (!keep) return;
  touch(false);
  deck.slides.forEach((sl, n) => { if (ms[n] >= 500) sl.advance = Math.max(1, Math.min(600, Math.round(ms[n] / 1000))); });
  renderStrip(); renderSlide(); changed();
  toast(t('Timings kept. Present to see the slides move on by themselves.'));
}
// Play by itself (Slides 15): a self-running show for a hallway screen or an open house
export async function playByItself() {
  if (!deck) return;
  const body = el('div', { class: 'sl-dialog-col' });
  body.innerHTML = `<p>${esc(t('The slides move on by themselves. Slides with their own time (Animate → Next slide) keep it.'))}</p>
    <label class="sl-field"><span>${esc(t('Each slide'))}</span><select class="kz-s">${[3, 5, 8, 10, 15, 20, 30].map(n => `<option value="${n}" ${n === 8 ? 'selected' : ''}>${esc(t('{} seconds', n))}</option>`).join('')}</select></label>
    <label class="sl-check"><input type="checkbox" class="kz-loop" checked> ${esc(t('Start again after the last slide'))}</label>
    <p class="sl-st-note">${esc(t('Press Escape to stop.'))}</p>`;
  let r = null;
  await openDialog({ title: t('Play by itself'), body, actions: [{ label: t('Cancel'), value: null }, { label: t('Start'), kind: 'primary', onClick: () => { r = { seconds: +$('.kz-s', body).value, loop: $('.kz-loop', body).checked }; } }] });
  if (!r) return;
  if (burst) endBurst();
  flushSave();
  present(deck, 0, i => { if (deck) goTo(i); }, { auto: r });
}
// Present and record (Slides 14): a lesson video, saved on this device
export async function recordPresenting() {
  if (!deck) return;
  if (burst) endBurst();
  const r = await recordDialog();
  if (!r) return;
  flushSave();
  present(deck, cur, i => { if (deck) goTo(i); }, { record: r, onRecordFail: () => toast(t("Recording didn't start: sharing this tab wasn't allowed."), 5000) });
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
  else if (!typing && !e.target.closest?.('.sl-strip, .sl-toolbar, .sl-style-panel, .sl-layers, .sl-motion') && boardKeys(e)) e.preventDefault();
  // Slides 12: zoom (instead of the browser's), blocks, groups, order
  else if (mod && (e.key === '=' || e.key === '+') && !e.target.closest?.('.sl-strip')) { e.preventDefault(); setZoom(zoomStep(zoom, 1)); }
  else if (mod && e.key === '-') { e.preventDefault(); setZoom(zoomStep(zoom, -1)); }
  else if (mod && e.key === '0') { e.preventDefault(); setZoom(1); }
  else if (selected && (!typing || caretOnly(e)) && !e.target.closest?.('.sl-strip, .sl-toolbar, .sl-style-panel, .sl-motion') && blockKeys(e, mod)) e.preventDefault();
}
// Paste on the slide (not in text): blocks copied in ClassMap, or a picture from another app
function onPaste(e) {
  if (!deck || root.hidden || document.querySelector('.sl-overlay, .sl-present')) return;
  if (e.target.closest?.('.ProseMirror, input, textarea, select, .sl-strip')) return;
  const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
  if (files.length) { e.preventDefault(); addImages(files); return; }
  const txt = e.clipboardData?.getData('text/plain') || '';
  if (txt && txt === blockMark) { if (pasteBlocks()) e.preventDefault(); return; }
  // copied in another tab or deck on this device (or the clipboard is empty): the last blocks copied here
  if (!txt || txt.startsWith('ClassMap Slides: ')) { let list = null; try { list = JSON.parse(localStorage.getItem(BLOCK_CLIP) || 'null'); } catch { /* */ } if (pasteBlocks(list)) e.preventDefault(); }
}
// In a shape's or box's words with nothing chosen, Copy, Cut, Duplicate, Group and order act on the block
// (they'd do nothing to the words). With words chosen, or in a text box, they're for the words.
function caretOnly(e) {
  const pm = e.target.closest?.('.ProseMirror');
  if (!pm || !(getSelection()?.isCollapsed ?? false)) return false;
  const b = slide().blocks.find(x => x.id === selected?.id);
  return !!b && b.type !== 'text' && ['c', 'x', 'd', 'g', ']', '[', '}', '{'].includes(e.key.toLowerCase());
}
// Slides 17: board keys (not while typing): N a note, P pen, H highlighter, E eraser, V or Esc back to picking
function boardKeys(e) {
  if (!deck || !fmt().board || e.metaKey || e.ctrlKey || e.altKey) return false;
  const k = e.key.toLowerCase();
  if (k === 'n') { addSticky(); return true; }
  if (k === 'p') { setBoardTool('pen'); return true; }
  if (k === 'h') { setBoardTool('hl'); return true; }
  if (k === 'e') { setBoardTool('eraser'); return true; }
  if ((k === 'v' || k === 'escape') && boardTool) { setBoardTool(''); return true; }
  return false;
}
// keys for a picked block (not while typing in it)
function blockKeys(e, mod) {
  const k = e.key.toLowerCase();
  if (mod && k === 'c') return copyBlocks();
  if (mod && k === 'x') return copyBlocks(true);
  if (mod && k === 'd') { duplicateBlocks(); return true; }
  if (mod && k === 'g' && !e.shiftKey) { const ids = layerState.checked.size >= 2 ? [...layerState.checked] : []; if (ids.length) { layerAct('group', ids); return true; } toast(t('Tick two or more things in Layers, then group them.')); return true; }
  if (mod && k === 'g' && e.shiftKey) { const b = slide().blocks.find(x => x.id === selected.id); if (b?.group) layerAct('ungroup', b.group); return true; }
  if (mod && (e.key === ']' || e.key === '}')) { layerAct('order', e.shiftKey ? 'front' : 'forward'); return true; }
  if (mod && (e.key === '[' || e.key === '{')) { layerAct('order', e.shiftKey ? 'back' : 'backward'); return true; }
  return false;
}
let toolbarFrom = null;
// Every keyboard shortcut, on one sheet (? or the deck menu)
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export function shortcutsDialog() {
  const C = MAC ? '⌘' : 'Ctrl';
  const groups = [
    ['Slides list', [['↑ ↓', 'Move between slides'], ['Alt + ↑ ↓', 'Move the slide up or down'], [`${C} + D`, 'Duplicate the slide'], [`${C} + C, ${C} + V`, 'Copy and paste slides'], ['Delete', 'Delete the slide']]],
    ['Boards', [['N', 'A sticky note (or double-click the board)'], ['P', 'Pen'], ['H', 'Highlighter'], ['E', 'Eraser'], ['V, Esc', 'Back to picking things']]],
    ['Arranging', [[`${C} + C, X, V`, 'Copy, cut and paste a block'], [`${C} + D`, 'Duplicate a block'], [`${C} + G`, 'Group what is ticked in Layers'], [`${C} + Shift + G`, 'Ungroup'], [`${C} + ] [`, 'Forward or backward'], [`${C} + Shift + ] [`, 'To the front or the back'], [`${C} + = − 0`, 'Zoom in, out, fit'], [`${C} + wheel`, 'Zoom'], ['Shift + right-click', "The browser's own menu"]]],
    ['Editing', [[`${C} + Z`, 'Undo'], [`${C} + Y`, 'Redo'], [`${C} + B, I, U`, 'Bold, italic, underline'], ['/', 'Insert anything (on an empty line)'], ['Enter, Space', 'Select a picture or block; again to edit it'], ['Delete', 'Delete the selected picture or block'], ['← → ↑ ↓', 'Nudge a block in Freeform (Shift: further)'], ['Alt + F10', 'Go to the toolbar'], ['Esc', 'Back to the slide, or let go of the selection'], ['?', 'This list']]],
    ['Presenting', [[`F5, ${C} + Enter`, 'Present'], ['→, Space', 'Next'], ['←', 'Back'], ['B, W', 'Black or white screen'], ['F', 'Full screen'], ['Esc', 'Stop presenting']]],
  ];
  const body = el('div', { class: 'sl-dialog-col sl-keys' });
  body.innerHTML = groups.map(([g, rows]) => `<section><h3>${esc(t(g))}</h3><dl>${rows.map(([k, d]) => `<div><dt><kbd>${esc(k)}</kbd></dt><dd>${esc(t(d))}</dd></div>`).join('')}</dl></section>`).join('');
  return openDialog({ title: t('Keyboard shortcuts'), body, className: 'sl-wide-dialog sl-keys-dialog', actions: [{ label: t('Close'), kind: 'primary', value: null }] });
}

// ═══════════════════════════════════════════════
//  Edit together (Slides 19): this deck, live with other teachers (coedit.js does the sharing)
// ═══════════════════════════════════════════════
let co = null, coStatus = '', coLib = null;
export const coSession = () => co;
const coName = () => { try { return localStorage.getItem('slides:co-name') || ''; } catch { return ''; } };
async function askName() {
  const v = await promptBox(t('Edit together'), coName(), { label: t('Your name, so the others know who is who'), ok: t('Go'), placeholder: t('For example: Ms. Rivera') });
  if (v == null) return null;
  try { localStorage.setItem('slides:co-name', v); } catch { /* */ }
  return v || t('A teacher');
}
// The teacher who starts it
export async function startTogether() {
  if (!deck) return;
  if (co) return togetherPanel();
  const name = await askName();
  if (name == null || !deck) return;
  if (burst) endBurst();
  await flushSave();
  coLib = await import('./coedit.js');
  attachTogether(coLib.hostSession(deck, { name }));
  togetherPanel();
}
// Someone who opened the link: their copy of the deck is already open here
export async function attachTogether(session) {
  coLib ||= await import('./coedit.js');
  co = session;
  coStatus = session.role === 'host' || session.synced ? 'ok' : 'joining';
  Object.assign(session.hooks, {
    getDeck: () => deck,
    onDeck: next => applyRemote(next),
    onPeople: () => { paintPeople(); paintPresence(); },
    onStatus: st => { coStatus = st; paintPeople(); },
    onAsset: () => { clearTimeout(assetT); assetT = setTimeout(() => { if (deck) { thumbCache.clear(); renderStrip(); keepFocus(renderSlide); } }, 250); },
    onEnd: why => {
      const msg = { ended: t('Editing together has ended. Your copy is saved on this device.'), missing: t("That link isn't open right now. Ask the teacher who sent it to start Edit together again."),
        full: t('Too many people are editing this deck already.'), expired: t('Edit together lasts 2 hours. Start it again to keep going.'), offline: t("Couldn't reach ClassMap's relay. Check the internet connection."),
        busy: t("Couldn't start Edit together. Try again.") }[why] || '';
      co = null; coStatus = '';
      paintPeople(); paintPresence();
      if (msg) toast(msg, 7000);
    },
  });
  if (session.synced) { session.refresh(); coHere(); }
  paintPeople();
}
let assetT = 0;
// what someone else changed, on this screen, without losing your place or your cursor
let held = null, stageDown = false;
function applyRemote(next) {
  if (!deck || next.id !== deck.id) return;
  // while something is being dragged or drawn, wait until it's let go
  if (stageDown) { held = next; return; }
  held = null;
  const { canon } = coLib;
  const curId = slide()?.id, before = canon(slide());
  // keep the very same objects for what didn't change, so text boxes being typed in stay joined to the deck
  const olds = new Map(deck.slides.map(x => [x.id, x]));
  next.slides = next.slides.map(ns => {
    const os = olds.get(ns.id);
    if (!os) return ns;
    if (canon(os) === canon(ns)) return os;
    const ob = new Map(os.blocks.map(b => [b.id, b]));
    ns.blocks = ns.blocks.map(nb => { const o = ob.get(nb.id); return o && canon(o) === canon(nb) ? o : nb; });
    return ns;
  });
  Object.keys(deck).forEach(k => delete deck[k]);
  Object.assign(deck, next);
  base = JSON.stringify(deck);
  const i = deck.slides.findIndex(x => x.id === curId);
  cur = i >= 0 ? i : Math.max(0, Math.min(cur, deck.slides.length - 1));
  const title = $('.sl-deck-title');
  if (title && document.activeElement !== title && title.value !== deck.title) title.value = deck.title;
  renderStrip();
  if (i < 0 || canon(slide()) !== before) keepFocus(renderSlide);
  else paintPresence();
  clearTimeout(saveT);
  saveT = setTimeout(flushSave, 600);
}
// redraw the slide, then put the cursor back where it was
function keepFocus(fn) {
  const keepSel = selected;
  let key = null, sel = null, cell = null;
  for (const [k, v] of views) if (v === activeView && v.hasFocus()) { key = k; sel = activeView.state.selection.toJSON(); }
  const notes = document.activeElement === $('.sl-notes-text', root) ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  const td = document.activeElement?.closest?.('.sl-stage .sl-table [data-r]');
  if (td) cell = { id: td.closest('.sl-block')?.dataset.id, r: +td.dataset.r, c: +td.dataset.c };
  fn();
  if (keepSel && slide().blocks.some(b => b.id === keepSel.id)) { selected = keepSel; markSelected(); }
  else if (keepSel) selected = null;
  if (key && views.get(key)) {
    const v = views.get(key);
    v.focus();
    try { v.dispatch(v.state.tr.setSelection(Selection.fromJSON(v.state.doc, sel))); } catch { /* the text changed under it */ }
  } else if (cell?.id) focusCell(cell.id, cell.r, cell.c);
  else if (notes) { const n = $('.sl-notes-text', root); n.focus(); n.setSelectionRange(...notes); }
  if (isFree()) drawFree();
  paintToolbar();
}
// tell the others where I am (which slide, which block)
function coHere() {
  if (!co || !deck) return;
  co.here({ slide: slide()?.id || '', block: selected?.id || '' });
}
// the others: a mark on the blocks they're in (theirs until they leave them), and dots on their slides
function paintPresence() {
  if (!root) return;
  $$('.sl-co-tag', root).forEach(x => x.remove());
  $$('.sl-co-locked', root).forEach(x => { x.classList.remove('sl-co-locked'); x.style.removeProperty('--co'); x.removeAttribute('aria-disabled'); });
  paintDots();
  if (!co || !deck) return;
  const others = co.people.filter(p => p.id !== co.me);
  const sid = slide()?.id;
  for (const p of others) {
    if (p.slide !== sid || !p.block) continue;
    const e = $(`.sl-stage .sl-slide [data-id="${CSS.escape(p.block)}"]`, root);
    if (!e) continue;
    e.classList.add('sl-co-locked');
    e.style.setProperty('--co', p.color);
    e.setAttribute('aria-disabled', 'true');
    e.append(el('span', { class: 'sl-co-tag', 'aria-hidden': 'true' }, esc(p.name)));
    if (selected?.id === p.block) { if (document.activeElement?.closest?.(`[data-id="${CSS.escape(p.block)}"]`)) document.activeElement.blur(); select(null); }
  }
}
// dots on the slide strip: where the others are
function paintDots() {
  $$('.sl-co-dots', root).forEach(x => x.remove());
  if (!co || !deck) return;
  const others = co.people.filter(p => p.id !== co.me);
  $$('.sl-strip-item', root).forEach(item => {
    const s = deck.slides[+item.dataset.i];
    const here = s && others.filter(p => p.slide === s.id);
    if (!here?.length) return;
    item.append(el('span', { class: 'sl-co-dots', title: here.map(p => p.name).join(', ') }, here.map(p => `<i style="background:${esc(p.color)}"></i>`).join('')));
  });
}
// the faces at the top: who's here; tap for the link and Stop
function paintPeople() {
  const share = $('.sl-share-top');
  if (!share) return;
  let box = $('.sl-co-people');
  if (!co) { box?.remove(); return; }
  if (!box) { box = el('button', { type: 'button', class: 'sl-co-people' }); share.before(box); box.addEventListener('click', togetherPanel); }
  const ps = co.people;
  const word = coStatus === 'offline' ? t('Reconnecting…') : coStatus === 'away' ? t('Waiting for the host…') : coStatus === 'joining' ? t('Joining…') : '';
  box.title = t('Editing together: {}', ps.map(p => p.name).join(', '));
  box.setAttribute('aria-label', box.title);
  box.innerHTML = ps.slice(0, 5).map(p => `<i class="sl-co-face" style="background:${esc(p.color)}">${esc((p.name || '?').trim().charAt(0).toUpperCase())}</i>`).join('')
    + (ps.length > 5 ? `<i class="sl-co-face more">+${ps.length - 5}</i>` : '') + (word ? `<span class="sl-co-word">${esc(word)}</span>` : '');
}
async function togetherPanel() {
  if (!co) return;
  const { qrSVG } = await import('./clicker.js');
  const host = co.role === 'host';
  const body = el('div', { class: 'sl-co-panel' });
  const paint = () => {
    body.innerHTML = `${host ? `<p>${esc(t('Send this link to the teachers you want to edit with. Anyone with the link can edit this deck until you stop.'))}</p>
      <div class="sl-co-link"><input type="text" readonly class="sl-co-url" value="${esc(co.link)}" aria-label="${esc(t('Link'))}"><button type="button" class="sl-btn sl-btn-primary sl-co-copy">${esc(t('Copy link'))}</button></div>
      <div class="sl-co-qr">${qrSVG(co.link, 140)}</div>` : ''}
      <h3>${esc(t('Who’s here'))}</h3>
      <ul class="sl-co-list">${co.people.map(p => `<li><i class="sl-co-face" style="background:${esc(p.color)}">${esc((p.name || '?').charAt(0).toUpperCase())}</i>${esc(p.name)}${p.id === co.me ? ` <small>(${esc(t('you'))})</small>` : ''}${p.host ? ` <small>· ${esc(t('started it'))}</small>` : ''}</li>`).join('')}</ul>
      <p class="sl-hint-line">${esc(t('Changes go straight to everyone. Each person keeps a copy on their own device. Name lists and seating charts stay on each computer. Links work for 2 hours.'))}</p>`;
  };
  paint();
  body.addEventListener('click', async e => {
    if (!e.target.closest('.sl-co-copy')) return;
    try { await navigator.clipboard.writeText(co.link); toast(t('Link copied')); } catch { $('.sl-co-url', body).select(); }
  });
  const v = await openDialog({ title: t('Edit together'), body, className: 'sl-co-dialog', actions: [{ label: host ? t('Stop editing together') : t('Leave'), value: 'stop' }, { label: t('Done'), kind: 'primary', value: true }] });
  if (v === 'stop' && co) {
    co.stop(); co = null; coStatus = '';
    paintPeople(); paintPresence();
    toast(host ? t('Editing together has stopped. The others keep their copies.') : t('You left. Your copy is saved on this device.'));
  }
}

// ── Video (Slides 20): cut, trim, join, speed, words, on a timeline ──
async function editVideoBlock(b) {
  const { editVideo, fixEdit } = await import('./videoedit.js');
  const keys = b.vedit?.sources?.length ? b.vedit.sources : [b.asset];
  const sources = [];
  for (const k of keys) {
    const a = await getAsset(k).catch(() => null);
    if (!a) { toast(t('The original video is no longer on this device.')); return null; }
    sources.push({ key: k, blob: a.blob });
  }
  const r = await editVideo({
    sources, edit: b.vedit ? fixEdit(b.vedit, sources.length) : null, title: t('Edit video'),
    addSource: async f => { try { return { key: await putAsset(f), blob: f, name: f.name }; } catch { toast(t("Couldn't add that video: this browser is blocking storage")); return null; } },
  });
  if (!r) return null;
  try { return { asset: await putAsset(r.blob), vedit: { sources: r.keys, clips: r.edit.clips } }; }
  catch { toast(t("Couldn't add that video: this browser is blocking storage")); return null; }
}

// ═══════════════════════════════════════════════
//  Reading order (Slides 21): the order screen readers and the Tab key go through a slide
// ═══════════════════════════════════════════════
let showOrder = false;
// numbers on the slide, in reading order
function paintOrder() {
  $$('.sl-ro-badge', root).forEach(x => x.remove());
  if (!showOrder || !deck) return;
  const shell = $('.sl-stage .sl-slide', root);
  if (!shell) return;
  const els = isFree() ? readingOrder(slide()).map(b => $(`.sl-free[data-id="${CSS.escape(b.id)}"]`, shell)).filter(Boolean)
    : $$('.sl-block[data-id]', shell).filter(e => !e.parentElement.closest('.sl-block[data-id]'));
  els.forEach((e, i) => e.append(el('span', { class: 'sl-ro-badge', 'aria-hidden': 'true' }, String(i + 1))));
}
function readTopToBottom() {
  const s = slide();
  const shell = $('.sl-stage .sl-slide', root);
  const heights = new Map([...(shell?.querySelectorAll('[data-id]') || [])].map(e => [e.dataset.id, e.offsetHeight]));
  touch(false);
  s.read = visualOrder(s, heights).map(b => b.id);
  renderSlide(); changed();
}
async function readingOrderDialog() {
  if (!deck) return;
  if (!isFree()) { toast(t('This slide reads from its layout: title first, then down the slide. Reading order is for freeform slides.'), 5000); return; }
  const body = el('div', { class: 'sl-ro' });
  const was = !showOrder;
  showOrder = true; paintOrder();
  $('.sl-vb-ro', root)?.setAttribute('aria-pressed', 'true');
  const paint = (focus = -1) => {
    const list = readingOrder(slide());
    body.innerHTML = `<p>${esc(t('Screen readers, and the Tab key, go through the slide in this order. Put it in the order you would read it aloud.'))}</p>
      <ol class="sl-ro-list">${list.map((b, i) => `<li data-id="${esc(b.id)}"><span class="sl-ro-n">${i + 1}</span><span class="sl-ro-name">${esc(blockLabel(b))}</span>
        <button type="button" class="sl-icon-btn" data-ro="up" aria-label="${esc(t('Read it earlier'))}" title="${esc(t('Read it earlier'))}" ${i ? '' : 'disabled'}>↑</button>
        <button type="button" class="sl-icon-btn" data-ro="down" aria-label="${esc(t('Read it later'))}" title="${esc(t('Read it later'))}" ${i < list.length - 1 ? '' : 'disabled'}>↓</button></li>`).join('')}</ol>
      <div class="sl-ro-acts"><button type="button" class="sl-btn sl-btn-ghost" data-ro="tb">${esc(t('Top to bottom'))}</button><button type="button" class="sl-btn sl-btn-ghost" data-ro="layers" ${slide().read?.length ? '' : 'disabled'}>${esc(t('Same as the layers'))}</button></div>`;
    if (focus >= 0) body.querySelectorAll('.sl-ro-list li')[focus]?.querySelector(`[data-ro="${focus === 0 ? 'down' : 'up'}"]:not([disabled])`)?.focus();
  };
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-ro]');
    if (!b) return;
    const s = slide(), list = readingOrder(s).map(x => x.id);
    if (b.dataset.ro === 'tb') readTopToBottom();
    else if (b.dataset.ro === 'layers') { touch(false); delete s.read; renderSlide(); changed(); }
    else {
      const id = b.closest('li').dataset.id, i = list.indexOf(id), j = i + (b.dataset.ro === 'up' ? -1 : 1);
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      touch(false); s.read = list; renderSlide(); changed();
      paint(j);
      return;
    }
    paint();
  });
  paint();
  await openDialog({ title: t('Reading order'), body, actions: [{ label: t('Done'), kind: 'primary', value: true }] });
  if (was) { showOrder = false; paintOrder(); $('.sl-vb-ro', root)?.setAttribute('aria-pressed', 'false'); }
}

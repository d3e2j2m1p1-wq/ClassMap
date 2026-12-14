// ═══════════════════════════════════════════════
//  ClassMap Slides: drawing a slide. Used by the editor (with editable blocks), the slide strip,
//  Your decks and present mode (read-only). A slide is laid out at its format's design size
//  (1280 × 720 for 16:9…) and scaled to fit, so text wraps the same way everywhere.
//  The theme arrives as CSS variables; the layout as a grid of slots; freeform slides place
//  each block where it was put. Text on fixed slides shrinks a little (to 72%) before it would
//  run off the slide.
// ═══════════════════════════════════════════════
import { readingOrder } from './readorder.js';
import { FORMATS, fmtOf } from './model.js';
import { assetURL, getAsset } from './store.js';
import { getTheme, themeVars } from './themes.js';
import { layoutOf, slotFor } from './layouts.js';
import { renderBlock } from './blocks.js';
import { layoutSlide } from './style.js';
import { applyPhoto } from './photo.js';

export const isTitleSlide = slide => {
  const L = layoutOf(slide).id;
  if (L === 'title' || L === 'section') return true;
  if (L !== 'stack') return false;
  const first = slide.blocks[0];
  return first?.type === 'text' && first.doc.content?.[0]?.type === 'heading' && first.doc.content[0].attrs?.level === 1;
};

export function slideShell(deck, slide) {
  const f = fmtOf(deck);
  const th = getTheme(deck);
  const L = layoutOf(slide);
  const free = !!slide.free && f.fixed;
  const s = document.createElement('div');
  s.className = [
    'sl-slide', `fmt-${deck.format}`, f.fixed ? 'fixed' : 'fluid', `lay-${L.id}`, free ? 'free' : '',
    isTitleSlide(slide) ? 'is-title' : '', `m-${deck.setup?.margins || 'normal'}`, th.rule ? 'ruled' : '', `theme-${th.id}`,
  ].filter(Boolean).join(' ');
  s.setAttribute('style', themeVars(th));
  s.style.width = f.w + 'px';
  if (f.fixed) s.style.height = f.h + 'px'; else s.style.minHeight = f.h + 'px';
  return s;
}

export function imageEl(block) {
  const fig = document.createElement('figure');
  fig.className = `sl-img size-${block.size || 'm'}${block.pixel ? ' pixel' : ''}`;
  const img = document.createElement('img');
  img.alt = block.alt || '';
  img.draggable = false;
  img.dataset.asset = block.asset || '';
  fig.append(img);
  applyPhoto(fig, img, block.photo);   // Slides 11: crop, shape, filters
  return fig;
}
const staticBlock = b => renderBlock(b, { imageEl });

// Put a slide's blocks into its shell: into the layout's slots, or where they were placed (freeform).
// `make` draws one block; `empty(slotEl, slot)` can fill an empty slot (the editor's "add" buttons).
export function fillSlide(shell, deck, slide, make = staticBlock, empty = null) {
  const f = fmtOf(deck);
  // Slides 12: a hidden block shows (faintly) only while editing
  const shown = b => !b.hide || shell.classList.contains('editing');
  if (slide.free && f.fixed) {
    // Slides 21: in the page in reading order (what screen readers and the Tab key follow), stacked by layer
    const layer = new Map(slide.blocks.map((b, i) => [b.id, i]));
    readingOrder(slide).forEach(b => {
      if (!shown(b)) return;
      const e = make(b);
      placeFree(e, b, layer.get(b.id));
      shell.append(e);
    });
  } else {
    const L = layoutOf(slide);
    const slots = new Map();
    for (const s of L.slots) {
      const d = document.createElement('div');
      d.className = `sl-slot slot-${s.id}`;
      d.dataset.slot = s.id;
      shell.append(d);
      slots.set(s.id, d);
    }
    for (const b of slide.blocks) if (shown(b)) slots.get(slotFor(L, b)).append(make(b));
    if (empty) for (const s of L.slots) if (!slots.get(s.id).childElementCount) empty(slots.get(s.id), s);
  }
  chrome(shell, deck, slide);
}
export function placeFree(e, b, i = 0) {
  const box = b.box || { x: 100, y: 100, w: 600, r: 0 };
  e.classList.add('sl-free');
  e.style.left = box.x + 'px';
  e.style.top = box.y + 'px';
  e.style.width = box.w + 'px';
  e.style.transform = box.r ? `rotate(${box.r}deg)` : '';
  e.style.zIndex = String(i + 1);
  // text sized as in the PowerPoint it came from
  if (b.fs) [e, ...e.querySelectorAll('.sl-text')].forEach(t => { if (t.classList.contains('sl-text') || t === e) t.style.fontSize = 30 * b.fs + 'px'; });
}

// Header, footer, slide number and logo (from Page setup and the theme)
function chrome(shell, deck, slide) {
  const st = deck.setup || {};
  const th = getTheme(deck);
  const onTitle = st.onTitle || !isTitleSlide(slide);
  const add = (cls, text) => { const d = document.createElement('div'); d.className = 'sl-chrome ' + cls; d.textContent = text; shell.append(d); };
  if (onTitle && st.header) add('ch-header', st.header);
  if (onTitle && st.footer) add('ch-footer', st.footer);
  if (onTitle && st.numbers) {
    const i = deck.slides ? deck.slides.indexOf(slide) : -1;
    if (i >= 0) add('ch-number', String(i + 1));
  }
  if (th.logo && th.logoPos && th.logoPos !== 'none') {
    const img = document.createElement('img');
    img.className = 'sl-logo pos-' + th.logoPos;
    img.alt = '';
    img.dataset.asset = th.logo;
    shell.append(img);
  }
}

export function renderSlide(deck, slide) {
  const s = slideShell(deck, slide);
  fillSlide(s, deck, slide);
  hydrate(s);
  return s;
}

// Pictures load from the device's storage after the slide is drawn
export function hydrate(root) {
  root.querySelectorAll('video[data-asset]').forEach(async v => {
    if (v.getAttribute('src') || !v.dataset.asset) return;
    const u = await assetURL(v.dataset.asset);
    if (u) v.src = u;
  });
  // Slides 10: picture fills (a shape filled with a photo; a box with a photo behind it)
  root.querySelectorAll('image[data-asset]').forEach(async im => {
    if (im.getAttribute('href')) return;
    const u = await assetURL(im.dataset.asset);
    if (u) im.setAttribute('href', u);
  });
  root.querySelectorAll('[data-fill-asset]').forEach(async e => {
    const u = await assetURL(e.dataset.fillAsset);
    if (u) e.style.backgroundImage = `url("${u}")`;
  });
  root.querySelectorAll('img[data-asset]').forEach(async img => {
    if (img.getAttribute('src') || !img.dataset.asset) return;
    const u = await assetURL(img.dataset.asset);
    if (u) {
      img.src = u;
      img.addEventListener('load', () => { const s = img.closest('.sl-slide'); if (s) fitText(s); }, { once: true });
    } else img.dataset.missing = '1';      // its file isn't on this device: nothing to wait for
  });
}

// Shrink the text a little, in steps, when a fixed slide is too full (never below 72%).
// Slots that grow with their content (title, caption) can't run over, so only the others count.
const tooFull = (shell, slack) => shell.scrollHeight > shell.clientHeight + slack
  || [...shell.querySelectorAll('.sl-slot:not(.slot-title):not(.slot-cap)')].some(s => s.scrollHeight > s.clientHeight + slack);
export function fitText(shell) {
  layoutSlide(shell);          // text on an arc, connectors: they need the slide on the page
  if (!shell.classList.contains('fixed') || shell.classList.contains('free') || !shell.isConnected) return 1;
  let fit = 1;
  shell.style.setProperty('--fit', '1');
  while (fit > 0.72 && tooFull(shell, 2)) { fit = Math.round((fit - 0.04) * 100) / 100; shell.style.setProperty('--fit', String(fit)); }
  return fit;
}
export const overflowing = shell => shell.classList.contains('fixed') && !shell.classList.contains('free') && tooFull(shell, 4);

// A slide shrunk to `width` pixels wide (fluid formats are cut at their design height).
// With `height` too, the slide fits inside that box, centred (Your decks shows every format alike).
export function thumb(deck, slide, width, height) {
  const f = fmtOf(deck);
  const k = height ? Math.min(width / f.w, height / f.h) : width / f.w;
  const box = document.createElement('div');
  box.className = 'sl-thumb';
  box.style.width = width + 'px';
  box.style.height = (height || Math.round(f.h * k)) + 'px';
  const s = renderSlide(deck, slide);
  const dx = height ? (width - f.w * k) / 2 : 0, dy = height && f.fixed ? (height - f.h * k) / 2 : 0;
  s.style.transform = `translate(${dx}px, ${dy}px) scale(${k})`;
  s.setAttribute('aria-hidden', 'true');
  s.inert = true;
  box.append(s);
  requestAnimationFrame(() => fitText(s));
  return box;
}

// Custom fonts a deck's theme uses: loaded from this device into the page
const loaded = new Set();
export async function ensureFonts(deck) {
  const fonts = deck?.theme === 'custom' ? deck.customTheme?.fonts || [] : [];
  for (const f of fonts) {
    const key = f.family + ':' + f.asset;
    if (loaded.has(key) || !f.asset) continue;
    loaded.add(key);
    try {
      const a = await getAsset(f.asset);
      if (!a) continue;
      const face = new FontFace(f.family, await a.blob.arrayBuffer());
      await face.load();
      document.fonts.add(face);
    } catch { loaded.delete(key); }
  }
}

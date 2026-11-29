// ═══════════════════════════════════════════════
//  ClassMap Slides: drawing a slide (read-only) for the slide strip, Your decks and present mode.
//  A slide is laid out at its format's design size (1280 × 720 for 16:9…) and scaled to fit,
//  so text wraps the same way everywhere.
// ═══════════════════════════════════════════════
import { FORMATS } from './model.js';
import { renderDoc } from './pm.js';
import { assetURL } from './store.js';

export const isTitleSlide = slide => {
  const first = slide.blocks[0];
  return first?.type === 'text' && first.doc.content?.[0]?.type === 'heading' && first.doc.content[0].attrs?.level === 1;
};

export function slideShell(deck, slide) {
  const f = FORMATS[deck.format];
  const s = document.createElement('div');
  s.className = `sl-slide theme-${deck.theme || 'paper'} fmt-${deck.format}${f.fixed ? ' fixed' : ' fluid'}${isTitleSlide(slide) ? ' is-title' : ''}`;
  s.style.width = f.w + 'px';
  if (f.fixed) s.style.height = f.h + 'px'; else s.style.minHeight = f.h + 'px';
  return s;
}

export function imageEl(block) {
  const fig = document.createElement('figure');
  fig.className = `sl-img size-${block.size || 'm'}`;
  const img = document.createElement('img');
  img.alt = block.alt || '';
  img.draggable = false;
  img.dataset.asset = block.asset || '';
  fig.append(img);
  return fig;
}

export function renderSlide(deck, slide) {
  const s = slideShell(deck, slide);
  for (const b of slide.blocks) {
    if (b.type === 'text') s.append(renderDoc(b.doc));
    else if (b.type === 'image') s.append(imageEl(b));
  }
  hydrate(s);
  return s;
}

// Pictures load from the device's storage after the slide is drawn
export function hydrate(root) {
  root.querySelectorAll('img[data-asset]').forEach(async img => {
    if (img.getAttribute('src') || !img.dataset.asset) return;
    const u = await assetURL(img.dataset.asset);
    if (u) img.src = u;
  });
}

// A slide shrunk to `width` pixels wide (fluid formats are cut at their design height).
// With `height` too, the slide fits inside that box, centred (Your decks shows every format alike).
export function thumb(deck, slide, width, height) {
  const f = FORMATS[deck.format];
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
  return box;
}

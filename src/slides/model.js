// ═══════════════════════════════════════════════
//  ClassMap Slides: what a deck is.
//    deck  { id, v, title, format, theme, folder, tags, createdAt, updatedAt, slides }
//    slide { id, blocks, notes }
//    block { id, type: 'text', doc }                 doc = the text as ProseMirror JSON
//          { id, type: 'image', asset, alt, size }   asset = a picture's fingerprint in the asset store
//  Phase 1 stacks a slide's blocks top to bottom; later phases add grids and freeform blocks
//  without changing these shapes.
// ═══════════════════════════════════════════════
export const VERSION = 1;

// Each format: the size slides are designed at (CSS px). Fluid formats grow downward.
export const FORMATS = {
  slides16: { w: 1280, h: 720, fixed: true },
  slides4: { w: 1024, h: 768, fixed: true },
  cards: { w: 960, h: 540, fixed: false },
  page: { w: 816, h: 1056, fixed: false },      // Letter at 96 px per inch
};
export const IMAGE_SIZES = ['s', 'm', 'l', 'full'];

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 16);

const para = (text, attrs) => ({ type: 'paragraph', ...(attrs ? { attrs } : {}), ...(text ? { content: [{ type: 'text', text }] } : {}) });
const heading = (level, text) => ({ type: 'heading', attrs: { level, align: null }, ...(text ? { content: [{ type: 'text', text }] } : {}) });
export const textDoc = (...nodes) => ({ type: 'doc', content: nodes.length ? nodes : [para()] });

export const textBlock = doc => ({ id: uid(), type: 'text', doc: doc || textDoc() });
export const imageBlock = (asset, alt = '', size = 'm') => ({ id: uid(), type: 'image', asset, alt, size });

export function titleSlide(title = '') {
  return { id: uid(), notes: '', blocks: [textBlock(textDoc(heading(1, title), para()))] };
}
export function contentSlide() {
  return { id: uid(), notes: '', blocks: [textBlock(textDoc(heading(2), para()))] };
}

export function newDeck({ title = '', format = 'slides16' } = {}) {
  const now = Date.now();
  return { id: uid(), v: VERSION, title: title || '', format: FORMATS[format] ? format : 'slides16', theme: 'paper', folder: '', tags: [], createdAt: now, updatedAt: now, slides: [titleSlide(title)] };
}

// A copy with new ids (duplicating, pasting from another deck)
export function cloneSlide(slide) {
  const s = structuredClone(slide);
  s.id = uid();
  s.blocks.forEach(b => { b.id = uid(); });
  return s;
}

// ── Text inside a deck (search, titles, the gallery) ──
export function docText(doc) {
  const out = [];
  const walk = n => {
    if (!n) return;
    if (n.type === 'text') out.push(n.text);
    (n.content || []).forEach(walk);
    if (n.type === 'paragraph' || n.type === 'heading') out.push('\n');
  };
  walk(doc);
  return out.join('').replace(/\n+/g, '\n').trim();
}
export function slideTitle(slide) {
  for (const b of slide.blocks) {
    if (b.type !== 'text') continue;
    const first = (b.doc.content || []).find(n => n.type === 'heading') || (b.doc.content || [])[0];
    const t = docText({ type: 'doc', content: first ? [first] : [] });
    if (t) return t.split('\n')[0];
  }
  return '';
}
export const deckText = deck => deck.slides.map(s => s.blocks.filter(b => b.type === 'text').map(b => docText(b.doc)).join('\n') + '\n' + (s.notes || '')).join('\n');
export const deckAssets = deck => [...new Set(deck.slides.flatMap(s => s.blocks.filter(b => b.type === 'image' && b.asset).map(b => b.asset)))];

// What the gallery lists (kept apart from the slides so the list loads fast)
export function metaOf(deck) {
  return {
    id: deck.id, title: deck.title, format: deck.format, folder: deck.folder || '', tags: deck.tags || [],
    createdAt: deck.createdAt, updatedAt: deck.updatedAt, slides: deck.slides.length,
    first: deck.slides[0] || null,                                     // drawn as the deck's picture
    text: deckText(deck).slice(0, 4000).toLowerCase(),                 // for search
  };
}

// Anything opened from storage, a backup or another device: fill gaps, drop what we don't know
export function fixDeck(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.slides)) throw new Error('bad deck');
  d.v ||= VERSION;
  d.id ||= uid();
  d.title = String(d.title || '');
  if (!FORMATS[d.format]) d.format = 'slides16';
  d.theme ||= 'paper';
  d.folder = String(d.folder || '');
  d.tags = Array.isArray(d.tags) ? d.tags.map(String).filter(Boolean) : [];
  d.createdAt ||= Date.now();
  d.updatedAt ||= d.createdAt;
  d.slides = d.slides.filter(s => s && Array.isArray(s.blocks)).map(s => ({
    id: s.id || uid(), notes: String(s.notes || ''),
    blocks: s.blocks.filter(b => b && (b.type === 'text' ? b.doc?.type === 'doc' : b.type === 'image')).map(b => ({ ...b, id: b.id || uid() })),
  }));
  if (!d.slides.length) d.slides.push(titleSlide(d.title));
  return d;
}

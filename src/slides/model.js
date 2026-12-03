// ═══════════════════════════════════════════════
//  ClassMap Slides: what a deck is.
//    deck  { id, v, title, format, theme, folder, tags, createdAt, updatedAt, slides }
//    slide { id, blocks, notes }
//    block { id, type: 'text', doc }                 doc = the text as ProseMirror JSON
//          { id, type: 'image', asset, alt, size }   asset = a picture's fingerprint in the asset store
//  Phase 2 adds: slide.layout (a layout id) and slide.free (freeform), block.slot (which part of
//  the layout it sits in) and block.box {x, y, w, r} (where it sits on a freeform slide),
//  deck.setup {margins, header, footer, numbers, onTitle} and deck.customTheme (when theme = 'custom').
//  Slides 9 adds: slide.anims, slide.transition, slide.advance, slide.music (motion.js), and
//  block.mm: the block a copied block came from, so Magic Move knows they are the same thing.
// ═══════════════════════════════════════════════
import { fixBlock, blockWords, blockAssets } from './blockdata.js';
import { fixMotion, remapAnims } from './motion.js';

export const VERSION = 1;

// Each format: the size slides are designed at (CSS px). Fluid formats grow downward.
export const FORMATS = {
  slides16: { w: 1280, h: 720, fixed: true },
  slides4: { w: 1024, h: 768, fixed: true },
  cards: { w: 960, h: 540, fixed: false },
  page: { w: 816, h: 1056, fixed: false },      // Letter at 96 px per inch
  graphic: { w: 1080, h: 1350, fixed: true, single: true },   // one card: a poster, a sign, an infographic
  square: { w: 1080, h: 1080, fixed: true },     // social posts
  story: { w: 1080, h: 1920, fixed: true },      // phone-shaped stories
};
export const IMAGE_SIZES = ['s', 'm', 'l', 'full'];
export const REACTIONS = ['👍', '❤️', '🎉', '😮', '🤔', '👏'];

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
  return { id: uid(), v: VERSION, title: title || '', format: FORMATS[format] ? format : 'slides16', theme: 'paper', folder: '', tags: [], createdAt: now, updatedAt: now, slides: [titleSlide(title)],
    setup: { margins: 'normal', header: '', footer: '', numbers: false, onTitle: false } };
}

// A copy with new ids (duplicating, pasting from another deck)
export function cloneSlide(slide) {
  const s = structuredClone(slide);
  s.id = uid();
  const ids = new Map();
  s.blocks.forEach(b => { b.mm ||= b.id; const n = uid(); ids.set(b.id, n); b.id = n; });
  remapAnims(s, ids);
  delete s.comments; delete s.reactions;     // a copy starts without the original's comments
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
export const slideText = s => s.blocks.map(b => blockWords(b, docText)).filter(Boolean).join('\n');
export const deckText = deck => deck.slides.map(s => slideText(s) + '\n' + (s.notes || '')).join('\n');
export const deckAssets = deck => [...new Set([
  ...deck.slides.flatMap(s => s.blocks.flatMap(blockAssets)),
  ...(deck.theme === 'custom' && deck.customTheme ? [deck.customTheme.logo, ...(deck.customTheme.fonts || []).map(f => f.asset)].filter(Boolean) : []),
])];

// What the gallery lists (kept apart from the slides so the list loads fast)
export function metaOf(deck) {
  return {
    id: deck.id, title: deck.title, format: deck.format, template: !!deck.template, theme: deck.theme, customTheme: deck.customTheme, setup: deck.setup, folder: deck.folder || '', tags: deck.tags || [],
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
  const num = (x, dflt) => (Number.isFinite(+x) ? +x : dflt);
  d.slides = d.slides.filter(s => s && Array.isArray(s.blocks)).map(s => {
    const out = {
      id: s.id || uid(), notes: String(s.notes || ''),
      blocks: s.blocks.map(fixBlock).filter(Boolean).map(b => {
        const nb = { ...b, id: b.id || uid() };
        if (nb.slot != null) nb.slot = String(nb.slot); else delete nb.slot;
        if (nb.box && typeof nb.box === 'object') nb.box = { x: num(nb.box.x, 80), y: num(nb.box.y, 80), w: Math.max(40, num(nb.box.w, 500)), r: num(nb.box.r, 0) };
        else delete nb.box;
        return nb;
      }),
    };
    if (typeof s.layout === 'string' && s.layout) out.layout = s.layout;
    if (s.free) out.free = true;
    if (s.ai) out.ai = true;
    fixMotion(out, s);                 // animations, transition, auto-advance, music           // the AI helper wrote some of it: the editor asks the teacher to check the facts
    // comments and reactions travel with the deck (in copies sent or saved)
    if (Array.isArray(s.comments)) {
      const c = s.comments.filter(x => x && String(x.text || '').trim()).slice(0, 200).map(x => ({ id: String(x.id || uid()), by: String(x.by || '').slice(0, 60), text: String(x.text).slice(0, 2000), at: num(x.at, Date.now()), ...(x.done ? { done: true } : {}), ...(x.re ? { re: String(x.re) } : {}) }));
      if (c.length) out.comments = c;
    }
    if (Array.isArray(s.reactions)) {
      const r = s.reactions.filter(x => x && REACTIONS.includes(x.e)).slice(0, 500).map(x => ({ e: x.e, by: String(x.by || '').slice(0, 60) }));
      if (r.length) out.reactions = r;
    }
    return out;
  });
  const st = d.setup && typeof d.setup === 'object' ? d.setup : {};
  d.setup = {
    margins: ['narrow', 'normal', 'wide'].includes(st.margins) ? st.margins : 'normal',
    header: String(st.header || ''), footer: String(st.footer || ''), numbers: !!st.numbers, onTitle: !!st.onTitle,
  };
  if (d.customTheme && typeof d.customTheme !== 'object') delete d.customTheme;
  if (d.theme === 'custom' && !d.customTheme) d.theme = 'paper';
  if (!d.slides.length) d.slides.push(titleSlide(d.title));
  return d;
}

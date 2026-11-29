// ═══════════════════════════════════════════════
//  ClassMap Slides: layouts. A layout is a grid of named slots; each block on a slide sits in a
//  slot (block.slot). Changing layout moves blocks between slots and may split a text box into
//  two (a title and the rest, or a long list into columns) — it never drops or changes a word.
//  Steps, timeline, agenda, quote and big number are the same text, shown a different way.
// ═══════════════════════════════════════════════
import { uid } from './model.js';
import { isVisual } from './blockdata.js';

const S = (id, kind = 'any', label = '') => ({ id, kind, label });
export const LAYOUTS = [
  { id: 'stack', name: 'Text', slots: [S('body')] },
  { id: 'title', name: 'Title', slots: [S('body')] },
  { id: 'section', name: 'Section', slots: [S('body')] },
  { id: 'two', name: 'Two columns', slots: [S('title', 'title'), S('a', 'any', 'Left column'), S('b', 'any', 'Right column')] },
  { id: 'three', name: 'Three columns', slots: [S('title', 'title'), S('a', 'any', 'Left column'), S('b', 'any', 'Middle column'), S('c', 'any', 'Right column')] },
  { id: 'image-left', name: 'Picture and text', slots: [S('m', 'media', 'Picture'), S('t', 'any', 'Text')] },
  { id: 'image-right', name: 'Text and picture', slots: [S('t', 'any', 'Text'), S('m', 'media', 'Picture')] },
  { id: 'gallery', name: 'Gallery', slots: [S('title', 'title'), S('g', 'media', 'Pictures'), S('cap', 'any', 'Caption')] },
  { id: 'comparison', name: 'Comparison', slots: [S('title', 'title'), S('a', 'any', 'Left box'), S('b', 'any', 'Right box')] },
  { id: 'steps', name: 'Steps', slots: [S('title', 'title'), S('body')] },
  { id: 'timeline', name: 'Timeline', slots: [S('title', 'title'), S('body')] },
  { id: 'agenda', name: 'Agenda', slots: [S('title', 'title'), S('body')] },
  { id: 'quote', name: 'Quote', slots: [S('body')] },
  { id: 'big', name: 'Big number', slots: [S('body')] },
];
export const layoutOf = slide => LAYOUTS.find(l => l.id === slide.layout) || LAYOUTS[0];
// Layouts that show a list a special way: a hint when there's no list to show
export const LIST_LAYOUTS = ['steps', 'timeline', 'agenda'];

const isEmptyPara = n => n?.type === 'paragraph' && !(n.content || []).length;
const textOnly = b => b.type === 'text';

// Which slot each block sits in, for drawing (blocks with no slot, or a slot this layout lacks,
// go to the last slot that takes them)
export function slotFor(layout, block) {
  if (layout.slots.some(s => s.id === block.slot)) return block.slot;
  const kinds = isVisual(block) ? ['media', 'any'] : ['any', 'title'];
  for (const k of kinds) { const s = layout.slots.filter(x => x.kind === k).at(-1); if (s) return s.id; }
  return layout.slots.at(-1).id;
}

// Split a text block's top-level content into n parts of about the same length
function splitDoc(doc, n) {
  const nodes = (doc.content || []).filter(x => !isEmptyPara(x));
  if (nodes.length === 1 && /_list$/.test(nodes[0].type) && (nodes[0].content || []).length >= n) {
    const items = nodes[0].content, size = Math.ceil(items.length / n);
    return Array.from({ length: n }, (_, i) => items.slice(i * size, (i + 1) * size)).filter(x => x.length)
      .map((part, i) => ({ type: 'doc', content: [{ ...nodes[0], attrs: { ...(nodes[0].attrs || {}), ...(nodes[0].type === 'ordered_list' ? { order: 1 + i * size } : {}) }, content: part }] }));
  }
  if (nodes.length < n) return [doc];
  const size = Math.ceil(nodes.length / n);
  return Array.from({ length: n }, (_, i) => nodes.slice(i * size, (i + 1) * size)).filter(x => x.length).map(content => ({ type: 'doc', content }));
}

// Text boxes a layout split apart (marked with `from`) join back up before the next layout
// splits them its own way, so switching back and forth doesn't leave a slide in pieces.
function rejoin(blocks) {
  const out = [];
  for (const b of blocks) {
    const last = out.at(-1);
    if (b.type === 'text' && b.from && last?.type === 'text' && (last.id === b.from || last.from === b.from)) {
      const a = last.doc.content || [], c = b.doc.content || [];
      const end = a.at(-1), first = c[0];
      if (end && first && /_list$/.test(end.type) && end.type === first.type)
        last.doc = { type: 'doc', content: [...a.slice(0, -1), { ...end, content: [...(end.content || []), ...(first.content || [])] }, ...c.slice(1)] };
      else last.doc = { type: 'doc', content: [...a, ...c] };
      continue;
    }
    out.push(b);
  }
  return out;
}

export function applyLayout(slide, id) {
  const L = LAYOUTS.find(l => l.id === id) || LAYOUTS[0];
  slide.layout = L.id;
  delete slide.free;
  let blocks = rejoin(slide.blocks.slice());
  const titleSlot = L.slots.find(s => s.kind === 'title');
  const anySlots = L.slots.filter(s => s.kind === 'any');
  const mediaSlots = L.slots.filter(s => s.kind === 'media');

  // a title slot takes the heading at the top of the first text box; the rest stays together
  if (titleSlot) {
    const i = blocks.findIndex(textOnly);
    if (i >= 0) {
      const c = blocks[i].doc.content || [];
      const rest = c.slice(1).filter(x => !isEmptyPara(x));
      if (c[0]?.type === 'heading' && rest.length) {
        const head = { ...blocks[i], doc: { type: 'doc', content: [c[0]] } };
        const tail = { id: uid(), type: 'text', from: blocks[i].from || blocks[i].id, doc: { type: 'doc', content: rest } };
        blocks.splice(i, 1, head, tail);
      }
    }
  }
  blocks.forEach(b => { delete b.slot; });
  if (titleSlot) {
    const t = blocks.find(b => textOnly(b) && b.doc.content?.[0]?.type === 'heading' && b.doc.content.filter(x => !isEmptyPara(x)).length === 1);
    if (t) t.slot = titleSlot.id;
  }
  // pictures to picture slots (several can share the last one)
  const pics = blocks.filter(isVisual);
  if (mediaSlots.length) pics.forEach((b, i) => { b.slot = (mediaSlots[i] || mediaSlots.at(-1)).id; });
  // everything else, in order, across the other slots; one long text box spreads over the columns
  let rest = blocks.filter(b => !b.slot);
  if (anySlots.length > 1 && rest.length === 1 && textOnly(rest[0])) {
    const parts = splitDoc(rest[0].doc, anySlots.length);
    if (parts.length > 1) {
      const at = blocks.indexOf(rest[0]);
      const made = parts.map((doc, i) => (i ? { id: uid(), type: 'text', from: rest[0].from || rest[0].id, doc } : { ...rest[0], doc }));
      blocks.splice(at, 1, ...made);
      rest = made;
    }
  }
  const targets = anySlots.length ? anySlots : L.slots;
  rest.forEach((b, i) => { b.slot = (targets[i] || targets.at(-1)).id; });
  slide.blocks = blocks;
  return slide;
}

// A small picture of each layout for the picker (boxes on a 64 × 36 slide)
const R = (x, y, w, h, c = 't') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" class="${c}"/>`;
export const LAYOUT_PICS = {
  stack: R(6, 5, 30, 5, 'h') + R(6, 13, 46, 3) + R(6, 19, 40, 3) + R(6, 25, 44, 3),
  title: R(12, 13, 40, 6, 'h') + R(12, 22, 26, 3),
  section: R(0, 0, 64, 36, 'band') + R(8, 15, 40, 6, 'hl'),
  two: R(6, 5, 30, 5, 'h') + R(6, 13, 24, 3) + R(6, 19, 22, 3) + R(34, 13, 24, 3) + R(34, 19, 20, 3),
  three: R(6, 5, 30, 5, 'h') + R(6, 13, 15, 3) + R(25, 13, 15, 3) + R(44, 13, 14, 3) + R(6, 19, 13, 3) + R(25, 19, 14, 3) + R(44, 19, 12, 3),
  'image-left': R(5, 5, 26, 26, 'p') + R(35, 9, 22, 5, 'h') + R(35, 17, 24, 3) + R(35, 23, 20, 3),
  'image-right': R(6, 9, 22, 5, 'h') + R(6, 17, 24, 3) + R(6, 23, 20, 3) + R(34, 5, 26, 26, 'p'),
  gallery: R(6, 4, 30, 5, 'h') + R(6, 12, 16, 12, 'p') + R(24, 12, 16, 12, 'p') + R(42, 12, 16, 12, 'p') + R(6, 27, 30, 3),
  comparison: R(6, 4, 30, 5, 'h') + R(6, 12, 24, 19, 'c') + R(34, 12, 24, 19, 'c') + R(9, 16, 16, 3) + R(37, 16, 16, 3),
  steps: R(6, 4, 30, 5, 'h') + R(6, 13, 15, 16, 'c') + R(24, 13, 15, 16, 'c') + R(42, 13, 15, 16, 'c'),
  timeline: R(6, 4, 30, 5, 'h') + R(6, 20, 52, 1.5, 'h') + `<circle cx="12" cy="20.7" r="2.5" class="a"/><circle cx="32" cy="20.7" r="2.5" class="a"/><circle cx="52" cy="20.7" r="2.5" class="a"/>` + R(6, 25, 12, 3) + R(26, 25, 12, 3) + R(46, 25, 12, 3),
  agenda: R(6, 4, 30, 5, 'h') + R(6, 12, 5, 5, 'a') + R(14, 13, 30, 3) + R(6, 19, 5, 5, 'a') + R(14, 20, 26, 3) + R(6, 26, 5, 5, 'a') + R(14, 27, 28, 3),
  quote: `<text x="8" y="20" class="q">“</text>` + R(16, 12, 38, 4) + R(16, 19, 30, 4) + R(28, 27, 18, 2.5),
  big: `<text x="32" y="22" text-anchor="middle" class="big">42</text>` + R(20, 27, 24, 3),
};

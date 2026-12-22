// ═══════════════════════════════════════════════
//  The new ClassMap Notes, boards: what is inside a board's Yjs document, and the changes made to
//  it. No browser parts here, so the unit tests (unit/notes) run all of it in Node.
//
//  A board is one Y.Map 'board' in the note's document: item id → Y.Map of that item's fields.
//  One map per item means two people moving two different notes (live boards, N5) never clash.
//  The board is one fixed page, 2560 × 1440 like Slides' boards, so it prints on one sheet.
//    sticky   { x, y, w, h, color: yellow|pink|blue|green|orange|purple, text }
//    text     { x, y, w, text, size: 'h1'|'h2'|'p', align: 'left'|'center' }
//    shape    { x, y, w, h, shape: 'rect'|'ellipse'|'line'|'arrow', color, fill (bool), op, dash }
//             (a line or arrow runs from (x, y) to (x + w, y + h))
//    stroke   { pts, c, s, hl }   the pen, as in ink.js
//    image    { x, y, w, h, file }   a picture kept with the note (store.js, 'files')
//  Every item also has id, type and z (its place in the stack: higher is on top).
// ═══════════════════════════════════════════════
import * as Y from 'yjs';
import { strokeBox } from './ink.js';

export const FIELD = 'board';
export const W = 2560, H = 1440;
export const STICKY = 260;
export const STICKY_COLORS = ['yellow', 'pink', 'blue', 'green', 'orange', 'purple'];
export const INK_COLORS = ['ink', 'teal', 'coral', 'amber', 'green', 'white'];
const TYPES = ['sticky', 'text', 'shape', 'stroke', 'image'];
const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const itemsOf = doc => doc.getMap(FIELD);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const toPlain = m => Object.fromEntries(m.entries());

// The items as plain objects, bottom first
export function read(doc) {
  return [...itemsOf(doc).values()].map(toPlain).filter(i => TYPES.includes(i.type)).sort((a, b) => (a.z || 0) - (b.z || 0) || String(a.id).localeCompare(String(b.id)));
}
const topZ = doc => read(doc).reduce((m, i) => Math.max(m, i.z || 0), 0);

// Adds an item; returns its id. Positions are kept on the board.
export function add(doc, item, origin = null) {
  if (!TYPES.includes(item?.type)) return null;
  const id = item.id || rid();
  const m = new Y.Map();
  doc.transact(() => {
    const it = { ...item, id, z: item.z ?? topZ(doc) + 1 };
    if (it.type !== 'stroke') { it.x = clamp(Math.round(it.x || 0), -it.w || 0, W); it.y = clamp(Math.round(it.y || 0), -(it.h || 0), H); }
    for (const [k, v] of Object.entries(it)) if (v !== undefined) m.set(k, v);
    itemsOf(doc).set(id, m);
  }, origin);
  return id;
}
export function addMany(doc, items, origin = null) { const ids = []; doc.transact(() => { for (const i of items) ids.push(add(doc, i, origin)); }, origin); return ids; }

export function update(doc, id, patch, origin = null) {
  const m = itemsOf(doc).get(id);
  if (!m) return false;
  doc.transact(() => { for (const [k, v] of Object.entries(patch)) if (k !== 'id' && k !== 'type' && m.get(k) !== v) m.set(k, v); }, origin);
  return true;
}
export const remove = (doc, ids, origin = null) => doc.transact(() => { for (const id of [].concat(ids)) itemsOf(doc).delete(id); }, origin);
export const toFront = (doc, id, origin = null) => update(doc, id, { z: topZ(doc) + 1 }, origin);

// Moves items by (dx, dy); a stroke's points move with it
export function move(doc, ids, dx, dy, origin = null) {
  doc.transact(() => {
    for (const id of ids) {
      const m = itemsOf(doc).get(id);
      if (!m) continue;
      if (m.get('type') === 'stroke') m.set('pts', m.get('pts').map((v, i) => (i % 3 === 0 ? Math.round(v + dx) : i % 3 === 1 ? Math.round(v + dy) : v)));
      else { m.set('x', Math.round(m.get('x') + dx)); m.set('y', Math.round(m.get('y') + dy)); }
    }
  }, origin);
}

// The box an item takes on the board
export function boxOf(i) {
  if (i.type === 'stroke') return strokeBox(i);
  if (i.type === 'shape' && (i.shape === 'line' || i.shape === 'arrow')) return { x: Math.min(i.x, i.x + i.w), y: Math.min(i.y, i.y + i.h), w: Math.abs(i.w), h: Math.abs(i.h) };
  return { x: i.x, y: i.y, w: i.w || 0, h: i.h || (i.type === 'text' ? textHeight(i) : 0) };
}
export const textHeight = i => ({ h1: 110, h2: 80, p: 56 }[i.size] || 56) * Math.max(1, String(i.text || '').split('\n').length);

// How a board looks from outside (as summary() for lists): the words on it, for the cards and search
export function boardSummary(doc) {
  const words = read(doc).filter(i => (i.type === 'sticky' || i.type === 'text') && String(i.text || '').trim())
    .sort((a, b) => a.y - b.y || a.x - b.x).map(i => String(i.text).replace(/\s+/g, ' ').trim());
  return { preview: words.slice(0, 3).map(w => w.slice(0, 120)), text: words.join(' · ').slice(0, 4000), total: 0, left: 0 };
}
export const boardIsEmpty = doc => itemsOf(doc).size === 0;

// ── the five templates (as Slides' board templates, src/slides/templates.js) ──
// tr: the words in the reader's language. Returns items for an empty board.
const note = (color, x, y, text) => ({ type: 'sticky', color, x, y, w: STICKY, h: STICKY, text });
const head = (text, x, y, w, more = {}) => ({ type: 'text', text, x, y, w, size: 'h2', align: 'center', ...more });
const title = (text, x, y, w, align = 'left') => ({ type: 'text', text, x, y, w, size: 'h1', align });
const shape = (kind, color, x, y, w, h, more = {}) => ({ type: 'shape', shape: kind, color, x, y, w, h, fill: true, op: 1, ...more });
export const TEMPLATES = [
  { id: 'blank', name: 'Blank board', sub: 'An empty board', items: () => [] },
  { id: 'brainstorm', name: 'Brainstorm', sub: 'A big idea in the middle, notes all around', items: tr => [
    title(tr('Brainstorm'), 80, 60, 1400),
    shape('ellipse', 'teal', 1030, 520, 500, 400, { op: 0.9 }),
    head(tr('Our big question'), 1060, 680, 440, { color: 'white' }),
    note('yellow', 560, 300, tr('An idea')), note('pink', 1700, 280, tr('Another idea')), note('blue', 520, 900, tr('A question')), note('green', 1760, 920, tr('Something we know')),
  ] },
  { id: 'kwl', name: 'KWL chart', sub: 'What we Know, Want to know, and Learned', items: tr => [
    title(tr('KWL chart: …'), 80, 50, 1400),
    ...[['Know', 'teal', 'yellow'], ['Want to know', 'coral', 'pink'], ['Learned', 'green', 'green']].flatMap(([h, c, n], i) => [
      shape('rect', c, 80 + i * 810, 200, 780, 1160, { op: 0.18, round: true }),
      head(tr(h), 100 + i * 810, 230, 740),
      note(n, 140 + i * 810, 380, tr('Add a note')),
    ]),
  ] },
  { id: 'venn', name: 'Venn diagram', sub: 'Two circles: different, and the same', items: tr => [
    title(tr('Compare: … and …'), 80, 50, 2400, 'center'),
    shape('ellipse', 'teal', 380, 220, 1100, 1100, { op: 0.25 }),
    shape('ellipse', 'coral', 1080, 220, 1100, 1100, { op: 0.25 }),
    head(tr('Only …'), 500, 300, 460), head(tr('Both'), 1050, 300, 460), head(tr('Only …'), 1600, 300, 460),
    note('blue', 600, 600, tr('A difference')), note('yellow', 1150, 600, tr('Something they share')), note('pink', 1700, 600, tr('A difference')),
  ] },
  { id: 'tchart', name: 'T-chart', sub: 'Two sides: for and against, before and after…', items: tr => [
    title(tr('T-chart: …'), 80, 50, 2400, 'center'),
    head(tr('One side'), 200, 230, 1000), head(tr('The other side'), 1360, 230, 1000),
    shape('line', 'ink', 160, 360, 2240, 0, { fill: false, s: 8 }), shape('line', 'ink', 1280, 360, 0, 1000, { fill: false, s: 8 }),
    note('green', 300, 450, tr('A reason')), note('orange', 1500, 450, tr('A reason')),
  ] },
  { id: 'parking', name: 'Question parking lot', sub: 'A place for questions during a lesson', items: tr => [
    title(tr('Question parking lot'), 80, 50, 2000),
    { type: 'text', text: tr('Park a question here. We’ll answer them before the end of class.'), x: 84, y: 170, w: 2000, size: 'p', align: 'left' },
    ...[0, 1, 2, 3].map(i => shape('rect', 'ink', 120 + i * 600, 340, 540, 900, { fill: false, dash: true, s: 6 })),
    note('yellow', 260, 480, tr('My question…')),
  ] },
];
export const templateItems = (id, tr = s => s) => (TEMPLATES.find(x => x.id === id)?.items(tr) || []);

// ── flipping a page to a board: headings become labels, the rest become sticky notes ──
// json: the page as Tiptap JSON. Laid out in rows under each heading.
export function boardFromPage(json, pageTitle = '') {
  const text = n => (n.text || '') + (n.content || []).map(text).join('');
  const blocks = [];
  const walk = n => {
    if (!n) return;
    if (n.type === 'heading') { const s = text(n).trim(); if (s) blocks.push({ kind: 'head', text: s }); return; }
    if (n.type === 'paragraph') { const s = text(n).trim(); if (s) blocks.push({ kind: 'note', text: s }); return; }
    if (['listItem', 'taskItem'].includes(n.type)) {
      const first = (n.content || []).find(c => c.type === 'paragraph');
      const s = first ? text(first).trim() : '';
      if (s) blocks.push({ kind: 'note', text: s, done: !!n.attrs?.checked });
      (n.content || []).filter(c => c !== first).forEach(walk);
      return;
    }
    if (n.type === 'tableCell' || n.type === 'tableHeader') { const s = text(n).trim(); if (s) blocks.push({ kind: 'note', text: s }); return; }
    (n.content || []).forEach(walk);
  };
  walk(json);
  const items = [];
  let x = 80, y = 60, colors = 0;
  if (pageTitle) { items.push(title(pageTitle, 80, y, 2400)); y += 150; }
  const PER_ROW = 8, GAP = 40;
  for (const b of blocks) {
    if (b.kind === 'head') {
      if (x > 80) { x = 80; y += STICKY + GAP; }
      items.push(head(b.text, 80, y, 2400, { align: 'left' }));
      y += 100; colors++;
      continue;
    }
    if (y + STICKY > H - 20) break;       // what doesn't fit stays in the page
    items.push(note(STICKY_COLORS[colors % STICKY_COLORS.length], x, y, b.text));
    x += STICKY + GAP;
    if ((x - 80) / (STICKY + GAP) >= PER_ROW) { x = 80; y += STICKY + GAP; }
  }
  return items;
}

// ── flipping a board to a page: the words, top to bottom, as a bulleted list under the labels ──
export function pageFromBoard(items) {
  const content = [];
  let list = null;
  for (const i of [...items].filter(i => (i.type === 'sticky' || i.type === 'text') && String(i.text || '').trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (i.type === 'text') {
      list = null;
      content.push({ type: 'heading', attrs: { level: i.size === 'h1' ? 1 : i.size === 'h2' ? 2 : 3 }, content: [{ type: 'text', text: String(i.text).trim() }] });
    } else {
      if (!list) { list = { type: 'bulletList', content: [] }; content.push(list); }
      list.content.push({ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: String(i.text).trim() }] }] });
    }
  }
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}

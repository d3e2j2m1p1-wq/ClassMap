// ═══════════════════════════════════════════════
//  The new ClassMap Notes, moving over (N7): reading the notes the old Notes (the AFFiNE fork at
//  /notes) kept in this browser. No browser parts here: moveover.js reads IndexedDB and passes the
//  Yjs documents in; unit/notes/affine.test.js runs all of this in Node.
//  What the old Notes keeps (AFFiNE's web storage, MIT):
//    • a notebook's root document: Map 'meta' → 'name', and 'pages': [{ id, title, createDate, updatedDate, trash, trashDate }]
//    • each page: Map 'blocks' → { id: Map { 'sys:flavour', 'sys:children', 'prop:…' } } (BlockSuite):
//      affine:page → affine:note (its writing, or a note on the whiteboard) → paragraphs, lists,
//      tables, pictures…; affine:surface holds the whiteboard's drawings in 'prop:elements'
//    • its tables (folders, doc properties, favorites): one Map per row, '$$DELETED' when deleted
//  What comes out: a page for the new page editor (its JSON), and the whiteboard as board items
//  (board.js), fitted to the board's 2560 × 1440.
// ═══════════════════════════════════════════════
import * as Y from 'yjs';
import { W, H, STICKY_COLORS, INK_COLORS } from './board.js';

// ── a notebook ──
export function workspaceInfo(root) {
  const meta = root.getMap('meta');
  const pages = meta.get('pages');
  const list = (pages instanceof Y.Array ? pages.toArray() : []).map(p => (p instanceof Y.Map ? p.toJSON() : p)).filter(p => p && typeof p.id === 'string');
  return { name: String(meta.get('name') || ''), pages: list };
}
// the rows of one of its tables
export function tableRows(doc) {
  const out = [];
  for (const key of [...doc.share.keys()]) {
    const row = doc.getMap(key).toJSON();
    if (!row.$$DELETED) out.push({ ...row, $key: key });
  }
  return out;
}
// each page's top folder (the new Notes has one level of folders)
export function topFolders(rows) {
  const byId = new Map(rows.map(r => [r.id || r.$key, r]));
  const out = new Map();
  for (const r of rows) {
    if (r.type !== 'doc' || !r.data) continue;
    let f = byId.get(r.parentId), top = null, guard = 0;
    while (f && guard++ < 50) { if (f.type === 'folder') top = f; f = byId.get(f.parentId); }
    if (top && String(top.data || '').trim() && !out.has(r.data)) out.set(r.data, String(top.data).trim().slice(0, 40));
  }
  return out;
}
export const favoriteIds = rows => new Set(rows.map(r => String(r.key || r.$key || '')).filter(k => k.startsWith('doc:')).map(k => k.slice(4)));
export const docProps = rows => new Map(rows.map(r => [r.id || r.$key, r]));

// ── a page's blocks ──
const flav = b => b?.get('sys:flavour');
const kids = (blocks, b) => { const c = b?.get('sys:children'); return (c instanceof Y.Array ? c.toArray() : Array.isArray(c) ? c : []).map(id => blocks.get(id)).filter(Boolean); };
const prop = (b, k) => b.get('prop:' + k);
const plain = v => (v instanceof Y.Text ? v.toString() : v == null ? '' : typeof v === 'string' ? v : String(v));
const xywh = b => { if (typeof b !== 'string') return null; try { const a = JSON.parse(b); return Array.isArray(a) && a.length === 4 && a.every(Number.isFinite) ? { x: a[0], y: a[1], w: a[2], h: a[3] } : null; } catch { return null; } };

// text with its marks (bold, italic, underline, strikethrough, links; links to other pages become
// links to them in the new Notes)
function inline(v, ctx) {
  if (!(v instanceof Y.Text)) { const s = plain(v); return s ? [{ type: 'text', text: s }] : []; }
  const out = [];
  for (const d of v.toDelta()) {
    if (typeof d.insert !== 'string') continue;
    const a = d.attributes || {};
    let text = d.insert;
    const marks = [];
    if (a.bold) marks.push({ type: 'bold' });
    if (a.italic) marks.push({ type: 'italic' });
    if (a.underline) marks.push({ type: 'underline' });
    if (a.strike) marks.push({ type: 'strike' });
    if (a.reference?.pageId) {
      const href = ctx.link?.(a.reference.pageId);
      const name = ctx.title?.(a.reference.pageId) || text.trim() || 'Untitled';
      text = name;
      if (href) marks.push({ type: 'link', attrs: { href } });
    } else if (typeof a.link === 'string' && /^(https?:|mailto:)/i.test(a.link)) marks.push({ type: 'link', attrs: { href: a.link } });
    if (a.latex) text = a.latex;
    text.split('\n').forEach((part, i) => {
      if (i) out.push({ type: 'hardBreak' });
      if (part) out.push({ type: 'text', text: part, ...(marks.length ? { marks } : {}) });
    });
  }
  return out;
}
const para = content => ({ type: 'paragraph', ...(content?.length ? { content } : {}) });

// one block (and what's under it) → page blocks
function blockNodes(blocks, b, ctx) {
  const f = flav(b), under = () => kids(blocks, b).flatMap(k => blockNodes(blocks, k, ctx));
  switch (f) {
    case 'affine:paragraph': {
      const t = prop(b, 'type') || 'text', content = inline(prop(b, 'text'), ctx);
      let node;
      if (/^h[1-6]$/.test(t)) node = { type: 'heading', attrs: { level: Math.min(3, Number(t[1])) }, ...(content.length ? { content } : {}) };
      else if (t === 'quote') node = { type: 'blockquote', content: [para(content)] };
      else node = para(content);
      return [node, ...groupLists(kids(blocks, b), blocks, ctx)];
    }
    case 'affine:list': return groupLists([b], blocks, ctx);
    case 'affine:code': return plain(prop(b, 'text')).split('\n').map(l => para(l ? [{ type: 'text', text: l }] : []));
    case 'affine:divider': return [{ type: 'horizontalRule' }];
    case 'affine:image': {
      const file = ctx.file?.(prop(b, 'sourceId'));
      const cap = plain(prop(b, 'caption'));
      return [...(file ? [{ type: 'image', attrs: { file, alt: cap } }] : []), ...(cap ? [para([{ type: 'text', text: cap, marks: [{ type: 'italic' }] }])] : [])];
    }
    case 'affine:table': return [tableNode(b, ctx)].filter(Boolean);
    case 'affine:callout': {
      const icon = prop(b, 'icon')?.unicode || '';
      const first = inline(prop(b, 'text'), ctx);
      const inside = [...(first.length || icon ? [para([...(icon ? [{ type: 'text', text: icon + ' ' }] : []), ...first])] : []), ...groupLists(kids(blocks, b), blocks, ctx)];
      return inside.length ? [{ type: 'blockquote', content: inside }] : [];
    }
    case 'affine:latex': { const s = plain(prop(b, 'latex')); return s ? [para([{ type: 'text', text: s }])] : []; }
    case 'affine:attachment': { const n = plain(prop(b, 'name')); return n ? [para([{ type: 'text', text: '📎 ' + n }])] : []; }
    case 'affine:bookmark': case 'affine:embed-youtube': case 'affine:embed-figma': case 'affine:embed-github': case 'affine:embed-loom': case 'affine:embed-iframe': {
      const url = plain(prop(b, 'url')), title = plain(prop(b, 'title')) || url;
      return url ? [para([{ type: 'text', text: title, marks: [{ type: 'link', attrs: { href: url } }] }])] : [];
    }
    case 'affine:embed-linked-doc': case 'affine:embed-synced-doc': {
      const id = prop(b, 'pageId'), href = ctx.link?.(id), name = ctx.title?.(id) || 'Untitled';
      return [para([{ type: 'text', text: name, ...(href ? { marks: [{ type: 'link', attrs: { href } }] } : {}) }])];
    }
    case 'affine:database': {
      const title = plain(prop(b, 'title'));
      const rows = kids(blocks, b).map(r => plain(prop(r, 'text'))).filter(Boolean);
      return [...(title ? [{ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: title }] }] : []), ...(rows.length ? [{ type: 'bulletList', content: rows.map(r => ({ type: 'listItem', content: [para([{ type: 'text', text: r }])] })) }] : [])];
    }
    case 'affine:surface-ref': case 'affine:surface': return [];
    default: return under();
  }
}
// list blocks side by side become one list (a checklist, numbered or bulleted); what's under an item nests
function groupLists(list, blocks, ctx) {
  const out = [];
  let cur = null, curType = '';
  for (const b of list) {
    if (flav(b) !== 'affine:list') { cur = null; out.push(...blockNodes(blocks, b, ctx)); continue; }
    const t = prop(b, 'type') || 'bulleted';
    const kind = t === 'todo' ? 'taskList' : t === 'numbered' ? 'orderedList' : 'bulletList';
    if (!cur || curType !== kind) { cur = { type: kind, content: [] }; curType = kind; out.push(cur); }
    const content = [para(inline(prop(b, 'text'), ctx)), ...groupLists(kids(blocks, b), blocks, ctx)];
    cur.content.push(kind === 'taskList' ? { type: 'taskItem', attrs: { checked: !!prop(b, 'checked') }, content } : { type: 'listItem', content });
  }
  return out;
}
// a table (kept flat: 'prop:rows.<id>.order', 'prop:columns.<id>.order', 'prop:cells.<row>:<col>.text')
function tableNode(b, ctx) {
  const rows = new Map(), cols = new Map(), cells = new Map();
  for (const [k, v] of b.entries()) {
    let m;
    if ((m = /^prop:rows\.([^.]+)\.order$/.exec(k))) rows.set(m[1], String(v));
    else if ((m = /^prop:columns\.([^.]+)\.order$/.exec(k))) cols.set(m[1], String(v));
    else if ((m = /^prop:cells\.([^.]+)\.text$/.exec(k))) cells.set(m[1], v);
  }
  // (an older table keeps them as one object)
  const obj = (name) => { const v = prop(b, name); return v instanceof Y.Map ? v.toJSON() : v && typeof v === 'object' ? v : null; };
  for (const [id, r] of Object.entries(obj('rows') || {})) if (!rows.has(id)) rows.set(id, String(r?.order ?? ''));
  for (const [id, c] of Object.entries(obj('columns') || {})) if (!cols.has(id)) cols.set(id, String(c?.order ?? ''));
  const cellObj = prop(b, 'cells');
  if (cellObj instanceof Y.Map) for (const [id, c] of cellObj.entries()) if (!cells.has(id)) cells.set(id, c instanceof Y.Map ? c.get('text') : c?.text);
  const byOrder = m => [...m.entries()].sort((a, z) => (a[1] < z[1] ? -1 : a[1] > z[1] ? 1 : 0)).map(e => e[0]);
  const R = byOrder(rows), C = byOrder(cols);
  if (!R.length || !C.length) return null;
  return { type: 'table', content: R.map((r, ri) => ({ type: 'tableRow', content: C.map(c => ({ type: ri === 0 ? 'tableHeader' : 'tableCell', content: [para(inline(cells.get(`${r}:${c}`), ctx))] })) })) };
}

// The pictures a page uses (their blob keys), to copy them first
export function pictureKeys(doc) {
  const keys = new Set();
  for (const [, b] of doc.getMap('blocks')) if (flav(b) === 'affine:image' && prop(b, 'sourceId')) keys.add(String(prop(b, 'sourceId')));
  return keys;
}
export const pageTitle = doc => { for (const [, b] of doc.getMap('blocks')) if (flav(b) === 'affine:page') return plain(prop(b, 'title')).trim(); return ''; };

// ── the page's writing (its notes shown as a document) → the page editor's JSON ──
export function pageContent(doc, ctx = {}) {
  const blocks = doc.getMap('blocks');
  const root = [...blocks.values()].find(b => flav(b) === 'affine:page');
  if (!root) return [];
  const out = [];
  for (const n of kids(blocks, root)) {
    if (flav(n) !== 'affine:note' || prop(n, 'displayMode') === 'edgeless') continue;
    out.push(...groupLists(kids(blocks, n), blocks, ctx));
  }
  // nothing but empty lines: nothing
  return out.some(n => n.type !== 'paragraph' || n.content?.length) ? out : [];
}

// ── the whiteboard → board items ──
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/i;
function colorOf(c) {
  if (c && typeof c === 'object') c = c.normal || c.light || c.dark || '';
  return String(c || '').trim();
}
function hue(c) {
  c = colorOf(c).toLowerCase();
  const words = [['yellow', 'yellow'], ['orange', 'orange'], ['red', 'red'], ['magenta', 'pink'], ['pink', 'pink'], ['purple', 'purple'], ['violet', 'purple'], ['blue', 'blue'], ['teal', 'teal'], ['green', 'green'], ['grey', 'grey'], ['gray', 'grey'], ['black', 'black'], ['white', 'white'], ['transparent', 'none']];
  for (const [w, k] of words) if (c.includes(w)) return k;
  const m = HEX.exec(c);
  if (!m) return '';
  let h = m[1]; if (h.length === 3) h = h.split('').map(x => x + x).join('');
  if (m[2] && parseInt(m[2], 16) < 40) return 'none';
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d < 0.08) return l > 0.85 ? 'white' : l < 0.25 ? 'black' : 'grey';
  let hh = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hh = (hh * 60 + 360) % 360;
  return hh < 15 || hh >= 340 ? 'red' : hh < 40 ? 'orange' : hh < 70 ? 'yellow' : hh < 160 ? 'green' : hh < 195 ? 'teal' : hh < 255 ? 'blue' : hh < 300 ? 'purple' : 'pink';
}
const STICKY = { yellow: 'yellow', orange: 'orange', red: 'pink', pink: 'pink', purple: 'purple', blue: 'blue', teal: 'green', green: 'green' };
const INK = { red: 'coral', pink: 'coral', orange: 'amber', yellow: 'amber', green: 'green', teal: 'teal', blue: 'teal', purple: 'teal', white: 'white', black: 'ink', grey: 'ink' };
const ink = c => INK[hue(c)] || 'ink';
const noteText = (blocks, n) => kids(blocks, n).flatMap(function lines(b) { const t = plain(prop(b, 'text') ?? prop(b, 'title')); return [...(t ? [t] : []), ...kids(blocks, b).flatMap(lines)]; }).join('\n');

export function boardItems(doc, ctx = {}) {
  const blocks = doc.getMap('blocks');
  const items = [];
  for (const [, b] of blocks) {
    const f = flav(b), box = xywh(prop(b, 'xywh'));
    if (!box) continue;
    // (a note shown both ways is the page's own writing: it stays on the page side)
    if (f === 'affine:note' && prop(b, 'displayMode') === 'edgeless') {
      const text = noteText(blocks, b);
      const bg = hue(prop(b, 'background'));
      if (STICKY[bg]) items.push({ type: 'sticky', color: STICKY[bg], ...box, text });
      else if (text.trim()) items.push({ type: 'text', ...box, text, size: 'p', align: 'left', _fs: 24 });
    } else if (f === 'affine:image') {
      const file = ctx.file?.(prop(b, 'sourceId'));
      if (file) items.push({ type: 'image', file, ...box });
    } else if (f === 'affine:frame') {
      items.push({ type: 'shape', shape: 'rect', color: 'ink', ...box, fill: false, op: 1, s: 4, dash: true });
      const title = plain(prop(b, 'title')).trim();
      if (title) items.push({ type: 'text', x: box.x, y: box.y - 60, w: Math.max(200, box.w), text: title, size: 'h2', align: 'left', _fs: 32 });
    } else if (f === 'affine:edgeless-text') {
      const text = noteText(blocks, b);
      if (text.trim()) items.push({ type: 'text', ...box, text, size: 'p', align: 'left', _fs: 24 });
    }
  }
  // the drawings
  const surface = [...blocks.values()].find(b => flav(b) === 'affine:surface');
  const boxed = surface && prop(surface, 'elements');
  const els = boxed instanceof Y.Map ? (boxed.get('value') instanceof Y.Map ? boxed.get('value') : boxed) : null;
  const all = els ? [...els.entries()].map(([id, m]) => ({ id, m: m instanceof Y.Map ? m : null })).filter(e => e.m) : [];
  const boxes = new Map(all.map(e => [e.id, xywh(e.m.get('xywh'))]));
  for (const { m } of all) {
    const type = m.get('type'), box = xywh(m.get('xywh'));
    if (!box) continue;
    if (type === 'shape') {
      const st = m.get('shapeType'), fill = !!m.get('filled') && hue(m.get('fillColor')) !== 'none';
      const strokeNone = m.get('strokeStyle') === 'none' || !(Number(m.get('strokeWidth')) > 0);
      if (!(fill || !strokeNone)) { /* nothing to see but its words */ } else
        items.push({ type: 'shape', shape: st === 'ellipse' ? 'ellipse' : 'rect', color: ink(fill ? m.get('fillColor') : m.get('strokeColor')), ...box, fill, op: fill ? 0.8 : 1, s: Math.max(2, Number(m.get('strokeWidth')) || 4) });
      const words = plain(m.get('text')).trim();
      if (words) items.push({ type: 'text', ...box, text: words, size: 'p', align: 'center', _fs: Number(m.get('fontSize')) || 20, _mid: true });
    } else if (type === 'brush' || type === 'highlighter') {
      const pts = [];
      for (const p of m.get('points') || []) if (Array.isArray(p) && Number.isFinite(p[0])) pts.push(box.x + p[0], box.y + p[1], Number.isFinite(p[2]) ? Math.round(Math.max(0, Math.min(1, p[2])) * 100) : 50);
      if (pts.length >= 3) items.push({ type: 'stroke', pts, c: ink(m.get('color')), s: Number(m.get('lineWidth')) || 4, hl: type === 'highlighter' });
    } else if (type === 'connector') {
      const end = e => {
        if (!e || typeof e !== 'object') return null;
        const pos = Array.isArray(e.position) ? e.position : null, b2 = e.id ? boxes.get(e.id) : null;
        if (b2) return [b2.x + (pos ? pos[0] : 0.5) * b2.w, b2.y + (pos ? pos[1] : 0.5) * b2.h];
        return pos;
      };
      const src = end(m.get('source')), tgt = end(m.get('target'));
      if (src && tgt) items.push({ type: 'shape', shape: m.get('rearEndpointStyle') === 'None' ? 'line' : 'arrow', color: ink(m.get('stroke')), x: src[0], y: src[1], w: tgt[0] - src[0], h: tgt[1] - src[1], fill: false, op: 1, s: Math.max(2, Number(m.get('strokeWidth')) || 4) });
    } else if (type === 'text') {
      const words = plain(m.get('text')).trim();
      if (words) items.push({ type: 'text', ...box, text: words, size: 'p', align: m.get('textAlign') === 'center' ? 'center' : 'left', _fs: Number(m.get('fontSize')) || 24 });
    }
  }
  return fit(items);
}

// everything moved and sized together to fill the board (never bigger than three times)
export function fit(items) {
  if (!items.length) return [];
  const bx = items.map(i => {
    if (i.type === 'stroke') { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let k = 0; k < i.pts.length; k += 3) { x0 = Math.min(x0, i.pts[k]); y0 = Math.min(y0, i.pts[k + 1]); x1 = Math.max(x1, i.pts[k]); y1 = Math.max(y1, i.pts[k + 1]); } return [x0, y0, x1, y1]; }
    if (i.type === 'shape' && (i.shape === 'line' || i.shape === 'arrow')) return [Math.min(i.x, i.x + i.w), Math.min(i.y, i.y + i.h), Math.max(i.x, i.x + i.w), Math.max(i.y, i.y + i.h)];
    return [i.x, i.y, i.x + (i.w || 0), i.y + (i.h || 0)];
  });
  const x0 = Math.min(...bx.map(b => b[0])), y0 = Math.min(...bx.map(b => b[1]));
  const x1 = Math.max(...bx.map(b => b[2])), y1 = Math.max(...bx.map(b => b[3]));
  const PAD = 80, k = Math.min((W - 2 * PAD) / Math.max(1, x1 - x0), (H - 2 * PAD) / Math.max(1, y1 - y0), 3);
  const ox = (W - (x1 - x0) * k) / 2 - x0 * k, oy = (H - (y1 - y0) * k) / 2 - y0 * k;
  const X = v => Math.round(v * k + ox), Y2 = v => Math.round(v * k + oy), S = v => Math.round(v * k);
  return items.map(i => {
    if (i.type === 'stroke') {
      const pts = i.pts.slice();
      for (let n = 0; n < pts.length; n += 3) { pts[n] = X(pts[n]); pts[n + 1] = Y2(pts[n + 1]); }
      return { type: 'stroke', pts, c: INK_COLORS.includes(i.c) ? i.c : 'ink', s: Math.max(2, Math.round(i.s * k)), hl: !!i.hl };
    }
    const o = { ...i, x: X(i.x), y: Y2(i.y), w: S(i.w || 0), h: S(i.h || 0) };
    if (o.type === 'shape') o.s = Math.max(2, Math.round((i.s || 4) * k));
    if (o.type === 'sticky') { o.w = Math.max(160, o.w); o.h = Math.max(160, o.h); if (!STICKY_COLORS.includes(o.color)) o.color = 'yellow'; }
    if (o.type === 'text') {
      const fs = (i._fs || 24) * k;
      o.size = fs >= 70 ? 'h1' : fs >= 48 ? 'h2' : 'p';
      o.w = Math.max(160, o.w);
      if (i._mid) o.y = Math.round(o.y + o.h / 2 - ({ h1: 88, h2: 60, p: 40 }[o.size] * 0.7));
      delete o.h;
    }
    delete o._fs; delete o._mid;
    return o;
  });
}

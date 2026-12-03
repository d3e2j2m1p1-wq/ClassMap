// ═══════════════════════════════════════════════
//  ClassMap Slides: every kind of block, as data (no drawing here, so tests can use it too).
//    text     { doc }                                  image   { asset, alt, size, pixel? }
//    video    { asset, size, alt }                     table   { rows: [[text]], header }
//    chart    { kind, head, rows, size }               diagram { kind, text, size }
//    drawing  { w, h, strokes: [{ c, s, hl, pts }] }   icon    { name, svg, color, size }
//    embed    { url, provider, src, host, size }       button  { label, href | slide, look }
//    sources  { items: [{ url, title }] }              toggle  { title, doc, open }
//    tabs     { tabs: [{ label, doc }] }               card    { doc, tone }
//    shape    { shape, fill, line, lw, ar, flip, flat, doc? }   (ar = width ÷ height)
//  Text and shapes from a PowerPoint kept as laid out also carry fs: their text size (1 = ClassMap's own).
//  Pictures, video, charts, diagrams, drawings, icons and embeds are "visual": layouts put them
//  in picture spaces. The rest sit with the text.
// ═══════════════════════════════════════════════
import { outlineWords } from './diagrams.js';

export const VISUAL = new Set(['image', 'video', 'chart', 'diagram', 'drawing', 'icon', 'embed', 'shape', 'timer', 'picker', 'seating', 'tally', 'gameboard', 'flashcards']);
export const isVisual = b => VISUAL.has(b?.type);
export const SIZES = ['s', 'm', 'l', 'full'];
const str = (x, max = 4000) => String(x ?? '').slice(0, max);
const isDoc = d => d && d.type === 'doc';
const emptyDoc = () => ({ type: 'doc', content: [{ type: 'paragraph' }] });
const size = (x, d = 'm') => (SIZES.includes(x) ? x : d);
const grid = rows => (Array.isArray(rows) ? rows : []).filter(Array.isArray).slice(0, 60).map(r => r.slice(0, 20).map(c => str(c, 400)));

// Fill gaps in a block from storage, a backup or another device; null when it can't be used
export function fixBlock(b) {
  if (!b || typeof b !== 'object') return null;
  switch (b.type) {
    case 'text': return isDoc(b.doc) ? b : null;
    case 'image': return b;
    case 'video': return b.asset ? { ...b, size: size(b.size, 'l'), alt: str(b.alt) } : null;
    case 'table': { const rows = grid(b.rows); return rows.length ? { ...b, rows, header: b.header !== false } : null; }
    case 'chart': return { ...b, kind: ['bar', 'line', 'pie', 'number'].includes(b.kind) ? b.kind : 'bar', head: (Array.isArray(b.head) ? b.head : ['']).map(x => str(x, 80)), rows: grid(b.rows), size: size(b.size, 'l') };
    case 'diagram': return { ...b, kind: ['flow', 'steps', 'cycle', 'org', 'mind', 'venn'].includes(b.kind) ? b.kind : 'flow', text: str(b.text, 6000), size: size(b.size, 'l') };
    case 'drawing': return { ...b, w: +b.w || 1200, h: +b.h || 675, strokes: (Array.isArray(b.strokes) ? b.strokes : []).filter(s => s && Array.isArray(s.pts)), size: size(b.size, 'l') };
    case 'icon': return b.svg ? { ...b, name: str(b.name, 80), svg: str(b.svg, 6000), color: str(b.color || 'accent', 20), size: size(b.size, 's') } : null;
    case 'embed': return b.src && /^https:\/\//.test(b.src) ? { ...b, url: str(b.url, 2000), size: size(b.size, 'l') } : null;
    case 'button': return { ...b, label: str(b.label, 120) || 'Button', look: b.look === 'outline' ? 'outline' : 'solid', href: b.href && /^(https?:|mailto:)/i.test(b.href) ? str(b.href, 2000) : '', slide: str(b.slide, 40), sound: str(b.sound, 60) };
    case 'sources': return { ...b, ...(b.title != null ? { title: str(b.title, 120) } : {}), items: (Array.isArray(b.items) ? b.items : []).filter(i => i && i.url).slice(0, 80).map(i => ({ url: str(i.url, 2000), title: str(i.title, 300) })) };
    case 'toggle': return { ...b, title: str(b.title, 300), doc: isDoc(b.doc) ? b.doc : emptyDoc(), open: !!b.open };
    case 'tabs': { const tabs = (Array.isArray(b.tabs) ? b.tabs : []).filter(Boolean).slice(0, 8).map(x => ({ label: str(x.label, 60), doc: isDoc(x.doc) ? x.doc : emptyDoc() })); return tabs.length ? { ...b, tabs } : null; }
    case 'card': return { ...b, doc: isDoc(b.doc) ? b.doc : emptyDoc(), tone: b.tone === 'accent' ? 'accent' : 'plain' };
    case 'shape': return { ...b, shape: str(b.shape || 'rect', 20), fill: b.fill ? str(b.fill, 20) : null, line: b.line ? str(b.line, 20) : null, lw: Math.max(0, +b.lw || 2), ar: Math.min(200, Math.max(0.005, +b.ar || 1.6)), ...(b.doc && !isDoc(b.doc) ? { doc: undefined } : {}), size: size(b.size, 'm') };
    // classroom blocks
    case 'timer': return { ...b, seconds: Math.min(5940, Math.max(5, Math.round(+b.seconds || 300))), label: str(b.label, 120) };
    case 'picker': return { ...b, classId: str(b.classId, 80), names: str(b.names, 6000) };
    case 'seating': return { ...b, classId: str(b.classId, 80) };
    case 'tally': return { ...b, options: (Array.isArray(b.options) ? b.options : []).map(x => str(x, 60)).filter(Boolean).slice(0, 8) };
    case 'gameboard': return { ...b, step: Math.max(1, +b.step || 100), cats: (Array.isArray(b.cats) ? b.cats : []).slice(0, 6).map(c => ({ name: str(c?.name, 60), items: (Array.isArray(c?.items) ? c.items : []).slice(0, 8).map(i => ({ q: str(i?.q, 400), a: str(i?.a, 400) })) })) };
    case 'flashcards': return { ...b, cards: (Array.isArray(b.cards) ? b.cards : []).slice(0, 200).map(c => ({ front: str(c?.front, 400), back: str(c?.back, 400) })) };
    default: return null;
  }
}

// The words in a block (search, the gallery, the reading-level meter)
export function blockWords(b, docText) {
  switch (b.type) {
    case 'text': case 'card': return docText(b.doc);
    case 'shape': return b.doc ? docText(b.doc) : '';
    case 'table': return b.rows.map(r => r.join(' ')).join('\n');
    case 'chart': return [b.head.join(' '), ...b.rows.map(r => r.join(' '))].join('\n');
    case 'diagram': return outlineWords(b.text).join('\n');
    case 'button': return b.label;
    case 'sources': return b.items.map(i => i.title || i.url).join('\n');
    case 'toggle': return b.title + '\n' + docText(b.doc);
    case 'tabs': return b.tabs.map(x => x.label + '\n' + docText(x.doc)).join('\n');
    case 'image': case 'video': return b.alt || '';
    case 'timer': return b.label || '';
    case 'tally': return b.options.join('\n');
    case 'gameboard': return b.cats.flatMap(c => [c.name, ...c.items.flatMap(i => [i.q, i.a])]).join('\n');
    case 'flashcards': return b.cards.flatMap(c => [c.front, c.back]).join('\n');
    default: return '';
  }
}
// Words a teacher wrote as sentences (for the reading level: not table cells or labels)
export function proseWords(b, docText) {
  return ['text', 'card', 'toggle', 'tabs', 'shape'].includes(b.type) ? blockWords(b, docText) : '';
}
export const blockAssets = b => (b.type === 'image' || b.type === 'video') && b.asset ? [b.asset] : [];

// Fresh blocks
export const newTable = () => ({ type: 'table', header: true, rows: [['', '', ''], ['', '', ''], ['', '', '']] });
export const newToggle = () => ({ type: 'toggle', title: '', doc: emptyDoc(), open: false });
export const newTabs = () => ({ type: 'tabs', tabs: [{ label: '', doc: emptyDoc() }, { label: '', doc: emptyDoc() }] });
export const newCard = () => ({ type: 'card', doc: emptyDoc(), tone: 'plain' });

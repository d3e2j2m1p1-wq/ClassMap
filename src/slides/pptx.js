// ═══════════════════════════════════════════════
//  ClassMap Slides: open a PowerPoint file (.pptx), read entirely in the browser. Nothing is uploaded.
//  Two ways:
//   • Keep layout — every text box, picture, shape, table and chart where it was, at its size and
//     angle (freeform slides), with the deck's own colours and text sizes;
//   • Restyle — the same content poured into ClassMap's layouts and your theme.
//  Tables become tables, charts become ClassMap charts, SmartArt becomes a ClassMap diagram.
//  Animations, video and embedded objects are left out; the report says what.
// ═══════════════════════════════════════════════
import JSZip from 'jszip';
import { newDeck, uid, FORMATS } from './model.js';
import { putAsset } from './store.js';
import { buildTheme, luminance } from './themes.js';
import { FONTS } from './themes.js';

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp' };
const kids = (n, name) => [...(n?.children || [])].filter(c => c.nodeName === name);
const kid = (n, name) => kids(n, name)[0] || null;
const all = (n, name) => (n ? [...n.getElementsByTagName(name)] : []);
const parse = s => new DOMParser().parseFromString(s, 'application/xml');
const dirOf = p => p.slice(0, p.lastIndexOf('/') + 1);
const num = (n, a, d = 0) => { const v = n?.getAttribute(a); return v == null || v === '' ? d : Number(v); };
function resolvePath(base, target) {
  if (target.startsWith('/')) return target.slice(1);
  const out = [];
  for (const p of (dirOf(base) + target).split('/')) { if (p === '..') out.pop(); else if (p !== '.') out.push(p); }
  return out.join('/');
}
async function readXML(zip, path) {
  const f = path && zip.file(path);
  return f ? parse(await f.async('string')) : null;
}
async function relsOf(zip, path) {
  const doc = await readXML(zip, dirOf(path) + '_rels/' + path.slice(path.lastIndexOf('/') + 1) + '.rels');
  const map = new Map();
  for (const r of all(doc, 'Relationship')) map.set(r.getAttribute('Id'), { target: r.getAttribute('TargetMode') === 'External' ? r.getAttribute('Target') : resolvePath(path, r.getAttribute('Target') || ''), type: r.getAttribute('Type') || '', external: r.getAttribute('TargetMode') === 'External' });
  return map;
}
const relOfType = (rels, end) => [...rels.values()].find(r => r.type.endsWith(end));

// ── Colours ──
function hexMix(hex, { lumMod = 1, lumOff = 0, tint = null, shade = null } = {}) {
  let [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min; s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6;
  }
  l = Math.max(0, Math.min(1, l * lumMod + lumOff));
  if (tint != null) l = l + (1 - l) * (1 - tint);
  if (shade != null) l = l * shade;
  const f = (p, q, t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  if (!s) r = g = b = l;
  else { const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; r = f(p, q, h + 1 / 3); g = f(p, q, h); b = f(p, q, h - 1 / 3); }
  return '#' + [r, g, b].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}
// a:solidFill (or anything holding a colour) → '#RRGGBB'
function colorOf(n, scheme) {
  if (!n) return null;
  const c = [...n.children].find(x => /^a:(srgbClr|schemeClr|sysClr|prstClr)$/.test(x.nodeName));
  if (!c) return null;
  let hex = null;
  if (c.nodeName === 'a:srgbClr') hex = c.getAttribute('val');
  else if (c.nodeName === 'a:sysClr') hex = c.getAttribute('lastClr') || (c.getAttribute('val') === 'window' ? 'FFFFFF' : '000000');
  else if (c.nodeName === 'a:prstClr') hex = { black: '000000', white: 'FFFFFF', red: 'FF0000', blue: '0000FF', green: '008000', yellow: 'FFFF00' }[c.getAttribute('val')] || '000000';
  else {
    const v = c.getAttribute('val');
    hex = scheme[{ tx1: 'dk1', tx2: 'dk2', bg1: 'lt1', bg2: 'lt2', phClr: 'accent1' }[v] || v] || null;
  }
  if (!hex || hex.length < 6) return null;
  const mod = x => { const k = kid(c, 'a:' + x); return k ? num(k, 'val') / 100000 : null; };
  return hexMix(hex.slice(0, 6).toUpperCase(), { lumMod: mod('lumMod') ?? 1, lumOff: mod('lumOff') ?? 0, tint: mod('tint'), shade: mod('shade') });
}

// ── Text: PowerPoint paragraphs → ClassMap text (bold, italic, underline, links, levels, alignment) ──
function runsOf(p, rels) {
  const out = [];
  for (const n of p.children) {
    if (n.nodeName === 'a:r' || n.nodeName === 'a:fld') {
      const text = all(n, 'a:t').map(x => x.textContent).join('');
      if (!text) continue;
      const pr = kid(n, 'a:rPr');
      const marks = [];
      if (pr?.getAttribute('b') === '1') marks.push({ type: 'strong' });
      if (pr?.getAttribute('i') === '1') marks.push({ type: 'em' });
      if (pr?.getAttribute('u') && pr.getAttribute('u') !== 'none') marks.push({ type: 'underline' });
      const link = pr && kid(pr, 'a:hlinkClick');
      const href = link && rels.get(link.getAttribute('r:id'))?.target;
      if (href && /^(https?:|mailto:)/i.test(href)) marks.push({ type: 'link', attrs: { href } });
      out.push({ text, marks, sz: pr ? num(pr, 'sz', 0) / 100 : 0 });
    } else if (n.nodeName === 'a:br') out.push({ br: true });
  }
  return out;
}
const plain = runs => runs.map(r => (r.br ? ' ' : r.text)).join('').replace(/\s+/g, ' ').trim();
function inline(runs) {
  const out = [];
  for (const r of runs) {
    if (r.br) { out.push({ type: 'hard_break' }); continue; }
    const t = { type: 'text', text: r.text.replace(/[\u000b]/g, ' ') };
    if (r.marks.length) t.marks = r.marks;
    out.push(t);
  }
  while (out[0]?.type === 'hard_break') out.shift();
  return out.filter(n => n.type !== 'text' || n.text);
}
// lines [{ kind: 'h1'|'h2'|'h3'|'p'|'li', level, ordered, content, align }] → a ProseMirror doc
function buildList(lines, i, level) {
  const ordered = !!lines[i].ordered;
  const node = { type: ordered ? 'ordered_list' : 'bullet_list', content: [] };
  while (i < lines.length && lines[i].kind === 'li' && lines[i].level >= level) {
    const l = lines[i];
    if (l.level > level) {
      const [sub, j] = buildList(lines, i, l.level);
      let last = node.content.at(-1);
      if (!last) { last = { type: 'list_item', content: [{ type: 'paragraph' }] }; node.content.push(last); }
      last.content.push(sub);
      i = j;
      continue;
    }
    if (!!l.ordered !== ordered && node.content.length) break;
    const para = { type: 'paragraph' };
    if (l.content?.length) para.content = l.content;
    node.content.push({ type: 'list_item', content: [para] });
    i++;
  }
  return [node, i];
}
export function docFromLines(lines) {
  const content = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (l.kind === 'li') { const [node, j] = buildList(lines, i, l.level || 0); content.push(node); i = j; continue; }
    const attrs = { align: l.align || null };
    const node = /^h[123]$/.test(l.kind) ? { type: 'heading', attrs: { ...attrs, level: +l.kind[1] } } : { type: 'paragraph', attrs };
    if (l.content?.length) node.content = l.content;
    content.push(node);
    i++;
  }
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}
// plain text → inline content
export const textContent = s => (s ? [{ type: 'text', text: s }] : []);
const ALIGN = { ctr: 'center', r: 'right', just: null, l: null };

// ── Geometry: shapes ClassMap can draw ──
export const SHAPES = ['rect', 'roundRect', 'ellipse', 'triangle', 'rtTriangle', 'diamond', 'rightArrow', 'leftArrow', 'upArrow', 'downArrow', 'chevron', 'homePlate', 'star5', 'hexagon', 'line'];
const shapeKind = prst => (SHAPES.includes(prst) ? prst : /^(flowChartTerminator|roundRect|round\w*Rect|snip\w*Rect)$/.test(prst) ? 'roundRect' : /^(ellipse|flowChartConnector|donut|pie|arc|chord)$/.test(prst) ? 'ellipse' : /star/.test(prst) ? 'star5' : /Arrow/.test(prst) ? 'rightArrow' : prst === 'flowChartDecision' ? 'diamond' : 'rect');

// ── Charts ──
async function readChart(zip, path) {
  const x = await readXML(zip, path);
  if (!x) return null;
  const plot = all(x, 'c:plotArea')[0];
  if (!plot) return null;
  const types = [...plot.children].map(c => c.nodeName).filter(n => /Chart$/.test(n));
  const type = types[0] || '';
  // Slides 18: more kinds come through as themselves
  const first = [...plot.children].find(c => c.nodeName === type);
  const dir = first && all(first, 'c:barDir')[0]?.getAttribute('val'), group = first && all(first, 'c:grouping')[0]?.getAttribute('val');
  const kind = /doughnut/i.test(type) ? 'donut' : /pie|ofPie/i.test(type) ? 'pie' : /area/i.test(type) ? 'area' : /scatter|bubble/i.test(type) ? 'scatter' : /line|radar/i.test(type) ? 'line'
    : /stacked/i.test(group || '') ? 'stacked' : dir === 'bar' ? 'hbar' : 'bar';
  const series = all(plot, 'c:ser');
  const strPts = n => { const pts = all(n, 'c:pt'); const out = []; pts.forEach(p => { out[num(p, 'idx')] = kid(p, 'c:v')?.textContent ?? ''; }); return out; };
  const cats = series[0] ? strPts(kid(series[0], 'c:cat') || kid(series[0], 'c:xVal')) : [];
  const head = [''], cols = [];
  for (const s of series.slice(0, 6)) {
    const tx = kid(s, 'c:tx');
    head.push(tx ? (all(tx, 'c:v')[0]?.textContent || '') : '');
    cols.push(strPts(kid(s, 'c:val') || kid(s, 'c:yVal')));
  }
  const n = Math.max(cats.length, ...cols.map(c => c.length), 0);
  const rows = Array.from({ length: Math.min(n, 40) }, (_, i) => [String(cats[i] ?? i + 1), ...cols.map(c => String(c[i] ?? ''))]);
  if (!rows.length) return null;
  return { type: 'chart', kind, head, rows, size: 'l' };
}
// ── SmartArt → a diagram, from its data model ──
async function readSmartArt(zip, rels, frame) {
  const ids = all(frame, 'dgm:relIds')[0];
  if (!ids) return null;
  const dm = rels.get(ids.getAttribute('r:dm')), lo = rels.get(ids.getAttribute('r:lo'));
  const x = await readXML(zip, dm?.target);
  if (!x) return null;
  const pts = new Map();
  let root = null;
  for (const p of all(x, 'dgm:pt')) {
    const type = p.getAttribute('type') || 'node';
    const id = p.getAttribute('modelId');
    if (type === 'doc') root = id;
    if (type === 'node' || type === 'doc') pts.set(id, { id, text: all(p, 'a:p').map(q => plain(runsOf(q, new Map()))).filter(Boolean).join(' '), kids: [] });
  }
  for (const c of all(x, 'dgm:cxn')) {
    if ((c.getAttribute('type') || 'parOf') !== 'parOf') continue;
    const a = pts.get(c.getAttribute('srcId')), b = pts.get(c.getAttribute('destId'));
    if (a && b) a.kids.push({ ord: num(c, 'srcOrd'), node: b });
  }
  const lines = [];
  const walk = (n, depth) => { n.kids.sort((p, q) => p.ord - q.ord).forEach(k => { if (k.node.text) lines.push('  '.repeat(depth) + k.node.text); walk(k.node, k.node.text ? depth + 1 : depth); }); };
  if (root && pts.get(root)) walk(pts.get(root), 0);
  if (!lines.length) return null;
  let loId = '';
  const lx = await readXML(zip, lo?.target);
  if (lx) loId = (all(lx, 'dgm:layoutDef')[0]?.getAttribute('uniqueId') || '').toLowerCase();
  const kind = /cycle|circle/.test(loId) ? 'cycle' : /hierarchy|orgchart/.test(loId) ? 'org' : /venn/.test(loId) ? 'venn' : /radial/.test(loId) ? 'mind' : /step|stairs|ascending/.test(loId) ? 'steps' : 'flow';
  return { type: 'diagram', kind, text: lines.join('\n'), size: 'l' };
}

// ── The theme, master and layout behind each slide ──
async function themeOf(zip, masterPath) {
  const mrels = await relsOf(zip, masterPath);
  const th = await readXML(zip, relOfType(mrels, '/theme')?.target);
  const scheme = {};
  const cs = all(th, 'a:clrScheme')[0];
  if (cs) for (const c of cs.children) { const v = c.firstElementChild; scheme[c.nodeName.replace('a:', '')] = v?.getAttribute('val') && v.nodeName === 'a:srgbClr' ? v.getAttribute('val') : v?.getAttribute('lastClr') || (v?.getAttribute('val') === 'window' ? 'FFFFFF' : v?.getAttribute('val') === 'windowText' ? '000000' : null); }
  const font = n => all(th, n)[0] ? kid(all(th, n)[0], 'a:latin')?.getAttribute('typeface') || '' : '';
  return { scheme, major: font('a:majorFont'), minor: font('a:minorFont') };
}
function phKey(sp) {
  const ph = all(kid(sp, 'p:nvSpPr') || kid(sp, 'p:nvPicPr') || kid(sp, 'p:nvGraphicFramePr'), 'p:ph')[0];
  return ph ? { type: ph.getAttribute('type') || 'body', idx: ph.getAttribute('idx') || '' } : null;
}
// placeholders on a layout or master, by idx and by type, with their position and default text size
function phMap(xml) {
  const m = new Map();
  for (const sp of all(xml, 'p:sp')) {
    const k = phKey(sp);
    if (!k) continue;
    const xf = all(kid(sp, 'p:spPr'), 'a:xfrm')[0];
    const lvl1 = all(sp, 'a:lvl1pPr')[0], dr = lvl1 && kid(lvl1, 'a:defRPr');
    const v = { xf, sz: dr ? num(dr, 'sz', 0) / 100 : 0 };
    if (k.idx) m.set('i' + k.idx, v);
    if (!m.has('t' + k.type)) m.set('t' + k.type, v);
  }
  return m;
}
function bgOf(xml, scheme) {
  const bg = all(xml, 'p:bg')[0];
  if (!bg) return null;
  const pr = kid(bg, 'p:bgPr');
  if (pr) { const f = kid(pr, 'a:solidFill'); if (f) return colorOf(f, scheme); if (kid(pr, 'a:gradFill')) return colorOf(all(pr, 'a:gs')[0], scheme); if (kid(pr, 'a:blipFill')) return 'picture'; }
  const ref = kid(bg, 'p:bgRef');
  if (ref) return colorOf(ref, scheme);
  return null;
}
const ourFont = name => { const f = FONTS.find(([n]) => n.toLowerCase() === String(name).toLowerCase()); return f ? f[1] : null; };

// ════ Brand import: a PowerPoint's (or Google Slides') theme colours and fonts, for the theme builder ════
// Returns { name, src: { bg, fg, h, accent, fontH, fontB }, missing: [font names we don't have] }
export async function brandFromPptx(file) {
  let zip;
  try { zip = await JSZip.loadAsync(file); } catch { throw new Error('not-pptx'); }
  const pres = await readXML(zip, 'ppt/presentation.xml');
  if (!pres) throw new Error('not-pptx');
  const prels = await relsOf(zip, 'ppt/presentation.xml');
  const master = relOfType(prels, '/slideMaster')?.target;
  if (!master) throw new Error('not-pptx');
  const th = await themeOf(zip, master);
  const s = th.scheme, hex = v => (v ? '#' + v.slice(0, 6).toUpperCase() : null);
  const bg = hex(s.lt1) || '#FFFFFF';
  const dark = luminance(bg) < 0.4;
  const missing = [th.major, th.minor].filter(f => f && !ourFont(f));
  return {
    name: (file.name || '').replace(/\.[^.]+$/, '') || 'PowerPoint',
    src: { bg, fg: hex(dark ? s.lt1 : s.dk1) || '#000000', h: (dark ? hex(s.lt2) || hex(s.lt1) : hex(s.dk2) || hex(s.dk1)) || (dark ? '#FFFFFF' : '#000000'), accent: hex(s.accent1) || '#F25F6B', fontH: ourFont(th.major) || FONTS[0][1], fontB: ourFont(th.minor) || FONTS[0][1] },
    missing: [...new Set(missing)],
  };
}

// ════ The reader ════
export async function importPptx(file, { mode = 'keep' } = {}) {
  const report = { slides: 0, pictures: 0, tables: 0, charts: 0, diagrams: 0, shapes: 0, left: { media: 0, animations: 0, objects: 0, backgrounds: 0, ink: 0 } };
  let zip;
  try { zip = await JSZip.loadAsync(file); } catch { throw new Error('not-pptx'); }
  const pres = await readXML(zip, 'ppt/presentation.xml');
  if (!pres) throw new Error('not-pptx');
  const presRels = await relsOf(zip, 'ppt/presentation.xml');
  const sz = all(pres, 'p:sldSz')[0];
  const CX = num(sz, 'cx', 12192000), CY = num(sz, 'cy', 6858000);
  const ratio = CX / CY;
  const format = Math.abs(ratio - 4 / 3) < 0.08 ? 'slides4' : 'slides16';
  const F = FORMATS[format];
  const k = Math.min(F.w / CX, F.h / CY), ox = (F.w - CX * k) / 2, oy = (F.h - CY * k) / 2;
  const pxPerPt = 12700 * k;            // design pixels for 1 pt
  const core = await readXML(zip, 'docProps/core.xml');
  const title = (all(core, 'dc:title')[0]?.textContent || '').trim() || file.name.replace(/\.pptx$/i, '');
  const deck = newDeck({ title, format });
  deck.slides = [];
  const assetCache = new Map();
  const picture = async target => {
    const ext = (target.split('.').pop() || '').toLowerCase();
    if (!MIME[ext] || !zip.file(target)) return null;
    if (!assetCache.has(target)) assetCache.set(target, await putAsset(new Blob([await zip.file(target).async('uint8array')], { type: MIME[ext] })));
    return assetCache.get(target);
  };
  const masters = new Map();
  let deckTheme = null;

  const ids = all(pres, 'p:sldId').map(n => n.getAttribute('r:id'));
  for (const rid of ids) {
    const rel = presRels.get(rid);
    const xml = await readXML(zip, rel?.target);
    if (!xml) continue;
    const rels = await relsOf(zip, rel.target);
    const layoutPath = relOfType(rels, '/slideLayout')?.target;
    const layout = await readXML(zip, layoutPath);
    const masterPath = layoutPath && relOfType(await relsOf(zip, layoutPath), '/slideMaster')?.target;
    if (masterPath && !masters.has(masterPath)) {
      const mx = await readXML(zip, masterPath);
      masters.set(masterPath, { xml: mx, ph: phMap(mx), theme: await themeOf(zip, masterPath) });
    }
    const M = masters.get(masterPath) || { ph: new Map(), theme: { scheme: {} } };
    const L = layout ? phMap(layout) : new Map();
    const scheme = M.theme.scheme;
    if (!deckTheme) deckTheme = { ...M.theme, bg: bgOf(xml, scheme) || bgOf(layout, scheme) || bgOf(M.xml, scheme) };
    const slideBg = bgOf(xml, scheme) || bgOf(layout, scheme) || bgOf(M.xml, scheme);
    if (slideBg === 'picture') report.left.backgrounds++;
    if (all(xml, 'p:timing').some(t => all(t, 'p:par').length)) report.left.animations++;

    const items = [];   // { block, box, y, x, role }
    // group transforms: a child's coordinates → slide coordinates
    const walk = async (tree, T) => {
      for (const n of tree.children) {
        const name = n.nodeName;
        const spPr = kid(n, 'p:spPr') || kid(n, 'p:grpSpPr');
        let xf = name === 'p:graphicFrame' ? kid(n, 'p:xfrm') : spPr && kid(spPr, 'a:xfrm');
        const ph = phKey(n);
        // a placeholder without its own position takes it from the layout, then the master
        let phDef = null;
        if (ph) {
          const keys = [ph.idx && 'i' + ph.idx, 't' + ph.type, ph.type === 'ctrTitle' && 'ttitle', ph.type === 'subTitle' && 'tbody', ph.type === 'obj' && 'tbody'].filter(Boolean);
          const found = [L, M.ph].flatMap(m => keys.map(k => m.get(k))).filter(Boolean);
          phDef = { xf: found.find(f => f.xf)?.xf || null, sz: found.find(f => f.sz)?.sz || 0 };
        }
        if (!xf && phDef?.xf) xf = phDef.xf;
        const off = xf && kid(xf, 'a:off'), ext = xf && kid(xf, 'a:ext');
        const raw = { x: num(off, 'x'), y: num(off, 'y'), w: num(ext, 'cx'), h: num(ext, 'cy') };
        const at = T(raw);
        const box = { x: Math.round(ox + at.x * k), y: Math.round(oy + at.y * k), w: Math.max(20, Math.round(at.w * k)), r: Math.round(num(xf, 'rot') / 60000) };
        const h = Math.max(4, at.h * k);
        if (name === 'p:grpSp') {
          const chOff = xf && kid(xf, 'a:chOff'), chExt = xf && kid(xf, 'a:chExt');
          const c = { x: num(chOff, 'x'), y: num(chOff, 'y'), w: num(chExt, 'cx') || raw.w || 1, h: num(chExt, 'cy') || raw.h || 1 };
          const sx = raw.w / c.w || 1, sy = raw.h / c.h || 1;
          await walk(n, q => T({ x: raw.x + (q.x - c.x) * sx, y: raw.y + (q.y - c.y) * sy, w: q.w * sx, h: q.h * sy }));
          continue;
        }
        if (name === 'p:sp' || name === 'p:cxnSp') {
          if (ph && ['dt', 'ftr', 'sldNum', 'hdr'].includes(ph.type)) continue;
          const isTitle = ph && (ph.type === 'title' || ph.type === 'ctrTitle');
          const body = kid(n, 'p:txBody');
          const lines = [];
          let biggest = 0;
          if (body) for (const p of kids(body, 'a:p')) {
            const runs = runsOf(p, rels);
            const text = plain(runs);
            if (!text) continue;
            const pPr = kid(p, 'a:pPr');
            const level = num(pPr, 'lvl');
            // title slides are centred unless the paragraph says otherwise
            const align = pPr?.getAttribute('algn') ? ALIGN[pPr.getAttribute('algn')] || null : ph && (ph.type === 'ctrTitle' || ph.type === 'subTitle') ? 'center' : null;
            const s = Math.max(0, ...runs.map(r => r.sz || 0));
            biggest = Math.max(biggest, s);
            const content = inline(runs);
            if (isTitle) { lines.push({ kind: ph.type === 'ctrTitle' ? 'h1' : 'h2', content, align }); continue; }
            if (ph?.type === 'subTitle') { lines.push({ kind: 'p', content, align }); continue; }
            const none = pPr && kid(pPr, 'a:buNone'), auto = pPr && kid(pPr, 'a:buAutoNum'), char = pPr && kid(pPr, 'a:buChar');
            const bulletsByDefault = ph && (ph.type === 'body' || ph.type === 'obj');
            if (!none && (auto || char || bulletsByDefault)) lines.push({ kind: 'li', level, ordered: !!auto, content, align });
            else lines.push({ kind: 'p', content, align });
          }
          // what it looks like
          const geom = spPr && kid(spPr, 'a:prstGeom');
          const prst = geom?.getAttribute('prst') || (name === 'p:cxnSp' ? 'line' : 'rect');
          const style = kid(n, 'p:style');
          let fill = null, line = null;
          if (spPr) {
            if (kid(spPr, 'a:solidFill')) fill = colorOf(kid(spPr, 'a:solidFill'), scheme);
            else if (kid(spPr, 'a:gradFill')) fill = colorOf(all(spPr, 'a:gs')[0], scheme);
            else if (!kid(spPr, 'a:noFill') && !kid(spPr, 'a:blipFill') && style && !ph) fill = colorOf(kid(style, 'a:fillRef'), scheme);
            const ln = kid(spPr, 'a:ln');
            if (ln && kid(ln, 'a:solidFill')) line = colorOf(kid(ln, 'a:solidFill'), scheme);
            else if (!(ln && kid(ln, 'a:noFill')) && style && !ph && name === 'p:cxnSp') line = colorOf(kid(style, 'a:lnRef'), scheme);
          }
          const isBox = all(kid(n, 'p:nvSpPr'), 'p:cNvSpPr')[0]?.getAttribute('txBox') === '1';
          const drawn = (fill || line) && !isBox && !ph;
          if (!lines.length && !drawn) continue;
          // text size, relative to ClassMap's 30 px text (headings are 1.67× that)
          const defSz = biggest || phDef?.sz || (isTitle ? 44 : ph ? 24 : 18);
          const px = defSz * pxPerPt;
          const fs = Math.round((px / (isTitle ? 30 * (ph.type === 'ctrTitle' ? 2.53 : 1.67) : 30)) * 100) / 100;
          const doc = lines.length ? docFromLines(lines) : null;
          if (drawn) {
            const ln = spPr && kid(spPr, 'a:ln');
            const kindS = shapeKind(prst), wPx = at.w * k, hPx = at.h * k;
            const flat = kindS === 'line' ? (hPx < 6 ? 'h' : wPx < 6 ? 'v' : '') : '';
            const ar = flat === 'h' ? Math.max(1, wPx) / 8 : flat === 'v' ? 8 / Math.max(1, hPx) : Math.max(1, wPx) / Math.max(1, hPx);
            if (flat === 'h') box.y -= 4;
            if (flat === 'v') { box.x -= 4; box.w = 8; }
            items.push({ block: { type: 'shape', shape: kindS, fill: kindS === 'line' ? null : fill, line: line || (kindS === 'line' ? fill || '#000000' : null), lw: ln ? Math.max(1, Math.round(num(ln, 'w', 12700) * k)) : 2, ar: Math.round(ar * 1000) / 1000, ...(flat ? { flat } : {}), flip: (xf?.getAttribute('flipH') === '1' ? 'h' : '') + (xf?.getAttribute('flipV') === '1' ? 'v' : ''), ...(doc ? { doc, fs: Math.min(3, Math.max(0.3, fs)) } : {}) }, box, y: at.y, x: at.x, role: 'shape' });
            report.shapes++;
          } else items.push({ block: { type: 'text', doc, fs: Math.min(4, Math.max(0.3, fs)) }, box, y: isTitle ? -2e9 : ph?.type === 'subTitle' ? -1e9 : at.y, x: at.x, role: isTitle ? 'title' : 'text', h });
        } else if (name === 'p:pic') {
          const blip = all(n, 'a:blip')[0];
          const r = rels.get(blip?.getAttribute('r:embed'));
          if (all(n, 'a:videoFile').length || all(n, 'a:audioFile').length || all(n, 'p14:media').length) report.left.media++;
          const asset = r && await picture(r.target);
          if (!asset) { report.left.media++; continue; }
          const alt = all(n, 'p:cNvPr')[0]?.getAttribute('descr') || '';
          items.push({ block: { type: 'image', asset, alt, size: 'm' }, box, y: at.y, x: at.x, role: 'image', h });
          report.pictures++;
        } else if (name === 'p:graphicFrame') {
          const tbl = all(n, 'a:tbl')[0];
          if (tbl) {
            const rows = all(tbl, 'a:tr').map(tr => kids(tr, 'a:tc').map(tc => (tc.getAttribute('hMerge') === '1' || tc.getAttribute('vMerge') === '1' ? '' : all(tc, 'a:p').map(p => plain(runsOf(p, rels))).filter(Boolean).join('\n'))));
            if (rows.length && rows.some(r => r.some(Boolean))) {
              const header = all(tbl, 'a:tblPr')[0]?.getAttribute('firstRow') === '1';
              items.push({ block: { type: 'table', rows, header }, box, y: at.y, x: at.x, role: 'table', h });
              report.tables++;
            }
            continue;
          }
          const ch = all(n, 'c:chart')[0];
          if (ch) {
            const c = await readChart(zip, rels.get(ch.getAttribute('r:id'))?.target);
            if (c) { items.push({ block: c, box, y: at.y, x: at.x, role: 'chart', h }); report.charts++; } else report.left.objects++;
            continue;
          }
          if (all(n, 'dgm:relIds').length) {
            const d = await readSmartArt(zip, rels, n);
            if (d) { items.push({ block: d, box, y: at.y, x: at.x, role: 'diagram', h }); report.diagrams++; } else report.left.objects++;
            continue;
          }
          report.left.objects++;
        } else if (name === 'p:contentPart' || name === 'mc:AlternateContent') {
          if (all(n, 'p:contentPart').length || name === 'p:contentPart') report.left.ink++;
          else { const ch = all(n, 'mc:Choice')[0] || all(n, 'mc:Fallback')[0]; if (ch) await walk(ch, T); }
        }
      }
    };
    const tree = all(xml, 'p:spTree')[0];
    if (tree) await walk(tree, q => q);

    let blocks;
    const slide = { id: uid(), notes: '' };
    if (mode === 'keep') {
      blocks = items.map(it => ({ id: uid(), ...it.block, box: it.box }));
      blocks.forEach(b => { if (b.type !== 'text' && b.type !== 'shape') delete b.fs; });
      slide.free = true;
    } else {
      // Restyle: reading order; text boxes in a row join up; ClassMap sizes and layouts
      items.sort((a, b) => (a.y - b.y) || (a.x - b.x));
      blocks = [];
      for (const it of items) {
        const b = { id: uid(), ...it.block };
        delete b.fs;
        if (b.type === 'shape') { if (!b.doc) continue; blocks.push({ id: b.id, type: 'text', doc: b.doc }); continue; }
        const prev = blocks.at(-1);
        if (b.type === 'text' && prev?.type === 'text' && it.role !== 'title') prev.doc = { type: 'doc', content: [...prev.doc.content, ...b.doc.content] };
        else blocks.push(b);
      }
      const visual = blocks.filter(b => b.type !== 'text' && b.type !== 'table');
      if (visual.length === 1 && blocks.length === 1 && visual[0].type === 'image') visual[0].size = 'full';
      else if (visual.length > 2) visual.forEach(p => { if (p.type === 'image') p.size = 's'; });
      const texts = blocks.filter(b => b.type === 'text');
      if (visual.length === 1 && texts.length >= 1 && texts.length <= 2 && blocks.length <= 3 && visual[0].type === 'image') {
        slide.layout = 'image-right';
        visual[0].slot = 'm';
        texts.forEach(t => { t.slot = 't'; });
      }
    }
    slide.blocks = blocks;
    // speaker notes
    for (const r of rels.values()) {
      if (!/notesSlide$/.test(r.type)) continue;
      const nx = await readXML(zip, r.target);
      for (const sp of all(nx, 'p:sp')) if (all(sp, 'p:ph')[0]?.getAttribute('type') === 'body') slide.notes = all(sp, 'a:p').map(p => plain(runsOf(p, rels))).filter(Boolean).join('\n');
    }
    deck.slides.push(slide);
    report.slides++;
  }
  if (!deck.slides.length) throw new Error('empty');
  // The first slide's title is the deck's title slide
  const first = deck.slides[0].blocks.find(b => b.type === 'text');
  if (mode !== 'keep' && first?.doc.content?.[0]?.type === 'heading') first.doc.content[0].attrs.level = 1;
  // Keep layout keeps the deck's own colours and fonts (made readable)
  if (mode === 'keep' && deckTheme) {
    const s = deckTheme.scheme, hex = v => (v ? '#' + v.slice(0, 6) : null);
    const bg = deckTheme.bg && deckTheme.bg !== 'picture' ? deckTheme.bg : hex(s.lt1) || '#FFFFFF';
    const dark = luminance(bg) < 0.4;
    const th = buildTheme({
      name: title, bg, fg: hex(dark ? s.lt1 : s.dk1) || (dark ? '#FFFFFF' : '#000000'), h: hex(dark ? s.lt2 || s.lt1 : s.dk2 || s.dk1) || (dark ? '#FFFFFF' : '#000000'),
      accent: hex(s.accent1) || '#F25F6B', fontH: ourFont(deckTheme.major) || FONTS[0][1], fontB: ourFont(deckTheme.minor) || FONTS[0][1],
    });
    th.palette = { ink: th.fg, teal: th.palette.teal, coral: th.palette.coral, amber: th.palette.amber, green: th.palette.green };
    th.key = 'pptx-' + uid().slice(0, 8);
    th.src = { name: title, bg, fg: th.fg, h: th.h, accent: th.accent, fontH: th.fontH, fontB: th.fontB, logo: '', logoPos: 'none' };
    th.hWeight = 700; th.bodyWeight = 400;
    deck.theme = 'custom';
    deck.customTheme = th;
  }
  return { deck, report };
}

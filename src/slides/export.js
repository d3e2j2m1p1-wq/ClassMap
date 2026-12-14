// ═══════════════════════════════════════════════
//  ClassMap Slides: export, made on the device (nothing is uploaded).
//    • Pictures (PNG): each slide exactly as it looks, at 2× for sharp text.
//    • PDF: each slide as a picture with its words laid invisibly on top, so the PDF can be
//      searched, copied from, read aloud and brought back into Slides. Optionally with notes.
//    • PowerPoint: real text boxes, tables, charts and shapes, measured from the slide as drawn
//      (see pptxout.js). Pictures, diagrams, drawings and classroom blocks go in as pictures.
//  Every export lays the deck out off-screen at its design size, waits for pictures and fonts,
//  then reads positions from the page, so what comes out matches what's on screen.
// ═══════════════════════════════════════════════
import { domToBlob } from 'modern-screenshot';
import { FORMATS, fmtOf, physicalPx } from './model.js';
import { renderSlide, fitText, ensureFonts } from './render.js';
import { getAsset } from './store.js';
import { getTheme } from './themes.js';
import { chartLabel } from './charts.js';
import { outlineWords } from './diagrams.js';
import { writePptx } from './pptxout.js';
import { styled } from './style.js';
import { hasPhoto } from './photo.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const frame = () => new Promise(r => requestAnimationFrame(() => r()));
export const safeName = (s, ext) => ((String(s || '').replace(/[\\/:*?"<>|#%]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'deck') + '.' + ext);

// ── Colours read from the page ──
export function toHex(c) {
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/.exec(c || '');
  if (!m) return /^#[0-9a-f]{6}$/i.test(c || '') ? c.toUpperCase() : null;
  const a = m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  if (a < 0.05) return null;
  return '#' + [m[1], m[2], m[3]].map(v => Math.round(+v).toString(16).padStart(2, '0')).join('').toUpperCase();
}
const firstFont = f => String(f || '').split(',')[0].replace(/["']/g, '').trim() || 'Arial';
const px = v => parseFloat(v) || 0;

// ── Laying slides out off-screen ──
// Resolves to { host, shells: [{ slide, shell, index }], done() }. Call done() when finished.
export async function stage(deck, indexes = null) {
  const host = document.createElement('div');
  host.className = 'sl-export-host sl-exporting';
  host.inert = true;
  document.body.append(host);
  await ensureFonts(deck);
  const list = (indexes || deck.slides.map((_, i) => i)).map(i => ({ slide: deck.slides[i], index: i }));
  for (const it of list) {
    it.shell = renderSlide(deck, it.slide);
    it.shell.querySelectorAll('details').forEach(d => { d.open = true; });
    host.append(it.shell);
  }
  await settle(host);
  for (const it of list) fitText(it.shell);
  await frame();
  return { host, shells: list, done: () => host.remove() };
}
// Wait until the pictures have arrived from storage and decoded, and the fonts are in
async function settle(root) {
  const t0 = Date.now();
  while (Date.now() - t0 < 4000 && [...root.querySelectorAll('img[data-asset]')].some(i => i.dataset.asset && !i.getAttribute('src') && !i.dataset.missing)) await sleep(40);
  await Promise.all([...root.querySelectorAll('img')].map(i => (i.complete ? (i.decode?.() || Promise.resolve()) : new Promise(r => { i.onload = i.onerror = r; })).catch(() => {})));
  await document.fonts.ready;
  await frame(); await sleep(60);      // classroom blocks fill in after their data loads
}

// A picture of one element (a slide, or a block on it).
// List bullets are drawn by ::marker, which the picture-taker doesn't copy: their colours go in as a style.
export async function snap(node, { scale = 2, bg = null, type = 'image/png', quality = 0.92 } = {}) {
  const lis = [...node.querySelectorAll('li')];
  const rules = lis.map((li, i) => {
    const cs = getComputedStyle(li);
    const type = cs.listStyleType;
    if (!type || type === 'none' || cs.listStylePosition === 'inside' || cs.display !== 'list-item') return '';
    const m = getComputedStyle(li, '::marker');
    const text = markerText(li, type);
    return `li[data-mk="${i}"]{list-style-type:none!important;position:relative}li[data-mk="${i}"]::before{${[`content:${cssString(text)}`, 'display:inline', 'position:absolute', 'right:100%', 'left:auto', 'top:0', 'margin:0', `padding:0 ${/\.$/.test(text) ? 0.35 : 0.5}em 0 0`, `color:${m.color}`, `-webkit-text-fill-color:${m.color}`, `font-weight:${m.fontWeight}`, `font-size:${cs.fontSize}`, `line-height:${cs.lineHeight}`, `font-family:${cs.fontFamily.replace(/[{};!]/g, '')}`, 'white-space:nowrap', 'background:none', 'width:auto', 'height:auto'].map(d => d + '!important').join(';')}}`;
  }).filter(Boolean);
  return domToBlob(node, {
    scale, backgroundColor: bg, type, quality, timeout: 8000, font: {}, fetch: { bypassingCache: false },
    onCloneNode: rules.length ? c => { c.querySelectorAll('li').forEach((li, i) => li.setAttribute('data-mk', i)); } : null,
    onCreateForeignObjectSvg: rules.length ? svg => {
      const st = document.createElementNS('http://www.w3.org/2000/svg', 'style');
      st.textContent = rules.join('');
      svg.prepend(st);
    } : null,
  });
}
// CSS string with non-ASCII characters escaped (raw ones break the style inside the picture's SVG)
const cssString = s => '"' + [...s].map(ch => (ch.codePointAt(0) > 126 || ch === '"' || ch === '\\' ? '\\' + ch.codePointAt(0).toString(16) + ' ' : ch)).join('') + '"';
function markerText(li, type) {
  const list = li.parentElement;
  const n = (list?.tagName === 'OL' ? list.start || 1 : 1) + [...(list?.children || [])].filter(c => c.tagName === 'LI').indexOf(li);
  const roman = v => [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']].reduce((s, [k, r]) => { while (v >= k) { s += r; v -= k; } return s; }, '');
  const alpha = v => { let s = ''; while (v > 0) { v--; s = String.fromCharCode(97 + (v % 26)) + s; v = Math.floor(v / 26); } return s; };
  switch (type) {
    case 'disc': return '•';
    case 'circle': return '◦';
    case 'square': return '▪';
    case 'decimal': return n + '.';
    case 'decimal-leading-zero': return String(n).padStart(2, '0') + '.';
    case 'lower-alpha': case 'lower-latin': return alpha(n) + '.';
    case 'upper-alpha': case 'upper-latin': return alpha(n).toUpperCase() + '.';
    case 'lower-roman': return roman(n) + '.';
    case 'upper-roman': return roman(n).toUpperCase() + '.';
    default: return /^["']/.test(type) ? type.slice(1, -1) : '•';
  }
}
const shellSize = shell => ({ w: shell.offsetWidth, h: Math.max(shell.offsetHeight, shell.scrollHeight) });

// ── Pictures ──
export async function slidePNGs(deck, indexes, { scale = 0, onProgress } = {}) {
  // a size in screen pixels comes out at exactly that many pixels; a board at its own size; anything else at twice the design size
  scale ||= deck.format === 'custom' && deck.size?.unit === 'px' ? deck.size.pw / fmtOf(deck).w : fmtOf(deck).board ? 1 : 2;   // a board is big already
  const st = await stage(deck, indexes);
  try {
    const out = [];
    for (const [n, it] of st.shells.entries()) {
      onProgress?.(n, st.shells.length);
      const { w, h } = shellSize(it.shell);
      out.push({ index: it.index, blob: await snap(it.shell, { scale }), w, h });
    }
    return out;
  } finally { st.done(); }
}

// ── Words on a slide, line by line, where they're drawn (for the PDF's invisible text) ──
function textLines(shell) {
  const base = shell.getBoundingClientRect();
  const lines = [];
  const walker = document.createTreeWalker(shell, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!n.data.trim() || !el || el.closest('button, .sl-embed-cover small, style, title') || (el.closest('[aria-hidden="true"]') && shell.contains(el.closest('[aria-hidden="true"]'))) || !el.getClientRects().length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
    const size = px(cs.fontSize);
    const inSvg = !!el.closest('svg');
    // one word at a time, joined into lines by their tops
    const re = /\S+/g;
    let m, cur = null;
    while ((m = re.exec(n.data))) {
      range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
      const r = range.getClientRects()[0];
      if (!r) continue;
      const word = cs.textTransform === 'uppercase' ? m[0].toUpperCase() : m[0];
      const sz = inSvg ? r.height * 0.8 : size;
      if (cur && Math.abs(r.top - cur.top) < sz * 0.5) { cur.text += ' ' + word; cur.right = r.right; }
      else { cur = { text: word, left: r.left - base.left, top: r.top - base.top - (inSvg ? 0 : 0), right: r.right, bottom: r.bottom - base.top, size: sz }; lines.push(cur); }
      cur.right = r.right;
    }
  }
  return lines.map(l => ({ ...l, width: l.right - base.left - l.left }));
}

// ── PDF ──
// Slides 13: for a print shop, each page gets 1/8 inch (3 mm) of bleed and crop marks. The slide is
// drawn at 300 dots per inch and its edges are mirrored into the bleed, so a trim that's a little off
// never leaves a white line. TrimBox and BleedBox tell the printer where to cut.
const BLEED = 9, SLUG = 27;   // points: 1/8 in of bleed; 3/8 in from the cut to the edge of the sheet
async function withBleed(jpeg, b) {
  const bmp = await createImageBitmap(jpeg);
  const W = bmp.width, H = bmp.height;
  const c = document.createElement('canvas');
  c.width = W + 2 * b; c.height = H + 2 * b;
  const g = c.getContext('2d');
  g.drawImage(bmp, b, b);
  // mirror each edge (and corner) outwards
  const strip = (sx, sy, sw, sh, dx, dy, fx, fy) => { g.save(); g.translate(dx + (fx < 0 ? sw : 0), dy + (fy < 0 ? sh : 0)); g.scale(fx, fy); g.drawImage(bmp, sx, sy, sw, sh, 0, 0, sw, sh); g.restore(); };
  strip(0, 0, b, H, 0, b, -1, 1);                 // left
  strip(W - b, 0, b, H, W + b, b, -1, 1);         // right
  strip(0, 0, W, b, b, 0, 1, -1);                 // top
  strip(0, H - b, W, b, b, H + b, 1, -1);         // bottom
  strip(0, 0, b, b, 0, 0, -1, -1);                // corners
  strip(W - b, 0, b, b, W + b, 0, -1, -1);
  strip(0, H - b, b, b, 0, H + b, -1, -1);
  strip(W - b, H - b, b, b, W + b, H + b, -1, -1);
  bmp.close?.();
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
}
function cropMarks(page, x, y, w, h, rgb) {
  const len = SLUG - BLEED - 4, th = 0.5, black = rgb(0, 0, 0);
  for (const cx of [x, x + w]) for (const cy of [y, y + h]) {
    const ox = cx === x ? -1 : 1, oy = cy === y ? -1 : 1;
    page.drawLine({ start: { x: cx + ox * (BLEED + 4), y: cy }, end: { x: cx + ox * (BLEED + 4 + len), y: cy }, thickness: th, color: black });
    page.drawLine({ start: { x: cx, y: cy + oy * (BLEED + 4) }, end: { x: cx, y: cy + oy * (BLEED + 4 + len) }, thickness: th, color: black });
  }
}
// opts = { notes: false, print: false (bleed and crop marks), scale, onProgress }
export async function deckPDF(deck, indexes, opts = {}) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  pdf.setTitle(deck.title || 'Slides');
  pdf.setCreator('ClassMap Slides');
  pdf.setProducer('ClassMap Slides (classmap.dev/slides)');
  pdf.setLanguage(document.documentElement.lang || 'en');
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  // only characters the built-in font can write (Latin, with accents)
  const ok = new Map();
  const clean = s => [...s].filter(ch => { if (!ok.has(ch)) { try { font.encodeText(ch); ok.set(ch, true); } catch { ok.set(ch, false); } } return ok.get(ch); }).join('');
  const st = await stage(deck, indexes);
  try {
    for (const [n, it] of st.shells.entries()) {
      opts.onProgress?.(n, st.shells.length);
      const { w, h } = shellSize(it.shell);
      // the real size: points = real px × 0.75 (a deck with its own size prints at that size)
      const P = 0.75 * physicalPx(deck).w / fmtOf(deck).w;
      // a deck with its own size: the page is exactly that size (the design's rounding stretches by a hair)
      const real = deck.format === 'custom' ? physicalPx(deck) : null;
      const PW = real ? real.w * 0.75 : w * P, PH = real ? real.h * 0.75 : h * P, PY = PH / h;
      const dpi = opts.print ? 300 : 150;
      const scale = opts.scale || Math.min(8000 / Math.max(w, h), Math.max(2, (w * P / 72) * dpi / w));
      let png = await snap(it.shell, { scale, type: 'image/jpeg', quality: 0.9, bg: '#FFFFFF' });
      const lines = textLines(it.shell);
      if (opts.print) {
        const bPx = Math.max(1, Math.round(BLEED / (P / scale)));
        png = await withBleed(png, bPx);
        const img = await pdf.embedJpg(await png.arrayBuffer());
        const tw = PW, th = PH;
        const page = pdf.addPage([tw + 2 * SLUG, th + 2 * SLUG]);
        page.drawImage(img, { x: SLUG - BLEED, y: SLUG - BLEED, width: tw + 2 * BLEED, height: th + 2 * BLEED });
        page.setTrimBox(SLUG, SLUG, tw, th);
        page.setBleedBox(SLUG - BLEED, SLUG - BLEED, tw + 2 * BLEED, th + 2 * BLEED);
        page.drawRectangle({ x: 0, y: 0, width: tw + 2 * SLUG, height: SLUG - BLEED, color: rgb(1, 1, 1) });   // keep the sheet's edge clean outside the bleed
        page.drawRectangle({ x: 0, y: th + SLUG + BLEED, width: tw + 2 * SLUG, height: SLUG - BLEED, color: rgb(1, 1, 1) });
        page.drawRectangle({ x: 0, y: 0, width: SLUG - BLEED, height: th + 2 * SLUG, color: rgb(1, 1, 1) });
        page.drawRectangle({ x: tw + SLUG + BLEED, y: 0, width: SLUG - BLEED, height: th + 2 * SLUG, color: rgb(1, 1, 1) });
        cropMarks(page, SLUG, SLUG, tw, th, rgb);
        for (const l of lines) {
          const text = clean(l.text);
          if (!text.trim()) continue;
          const size = Math.max(2, l.size * P * 0.95);
          page.drawText(text, { x: SLUG + l.left * P, y: SLUG + th - l.bottom * PY + size * 0.22, size, font, opacity: 0 });
        }
        continue;
      }
      const img = await pdf.embedJpg(await png.arrayBuffer());
      const notes = opts.notes ? String(it.slide.notes || '').trim() : '';
      // With notes: the slide on top of a Letter page, the notes under it.
      const layout = notes
        ? (() => { const pw = 612, ph = 792, m = 40, sw = pw - 2 * m, sh = sw * (h / w); return { pw, ph, sx: m, sy: ph - m - Math.min(sh, ph * 0.55), sw, sh: Math.min(sh, ph * 0.55), k: Math.min(sw, (ph * 0.55) * (w / h)) / w }; })()
        : { pw: PW, ph: PH, sx: 0, sy: 0, sw: PW, sh: PH, k: P };
      const page = pdf.addPage([layout.pw, layout.ph]);
      const dw = w * layout.k, dh = h * layout.k;
      page.drawImage(img, { x: layout.sx + (layout.sw - dw) / 2, y: layout.sy + (layout.sh - dh) / 2, width: dw, height: dh });
      // the words, invisible, over where they're drawn
      for (const l of lines) {
        const text = clean(l.text);
        if (!text.trim()) continue;
        const size = Math.max(2, l.size * layout.k * 0.95);
        const lx = layout.sx + (layout.sw - dw) / 2 + l.left * layout.k;
        const ly = layout.sy + (layout.sh - dh) / 2 + dh - l.bottom * layout.k + size * 0.22;
        page.drawText(text, { x: lx, y: ly, size, font, opacity: 0 });
      }
      if (notes) {
        const size = 12, lh = 16, m = 40;
        let y = layout.sy - 28;
        page.drawText(clean(t_notes()), { x: m, y, size: 10, font, color: rgb(0.45, 0.4, 0.38) });
        y -= lh + 4;
        for (const para of notes.split(/\r?\n/)) {
          for (const line of wrapText(clean(para), font, size, 612 - 2 * m)) {
            if (y < 40) break;
            page.drawText(line, { x: m, y, size, font, color: rgb(0.12, 0.1, 0.1) });
            y -= lh;
          }
          y -= 4;
        }
      }
    }
    return new Blob([await pdf.save()], { type: 'application/pdf' });
  } finally { st.done(); }
}
let t_notes = () => 'Speaker notes';
export const setNotesLabel = s => { t_notes = () => s; };
function wrapText(s, font, size, width) {
  const words = s.split(/\s+/), out = [];
  let line = '';
  for (const w of words) {
    const next = line ? line + ' ' + w : w;
    if (font.widthOfTextAtSize(next, size) > width && line) { out.push(line); line = w; } else line = next;
  }
  if (line) out.push(line);
  return out.length ? out : [''];
}

// ═══════════ PowerPoint: measuring a slide into a scene ═══════════
// The nearest box that isn't inline: the paragraph a piece of text belongs to
const isInline = el => { const d = getComputedStyle(el).display; return d === 'inline' || d === 'contents'; };
function paraOf(node, stop) {
  let e = node.nodeType === 1 ? node : node.parentElement;
  while (e && e !== stop && isInline(e)) e = e.parentElement;
  return e || stop;
}
const BULLETS = { disc: '•', circle: '◦', square: '▪', '"–"': '–', '"-"': '–' };
const NUMS = { decimal: 'arabicPeriod', 'decimal-leading-zero': 'arabicPeriod', 'lower-alpha': 'alphaLcPeriod', 'lower-latin': 'alphaLcPeriod', 'upper-alpha': 'alphaUcPeriod', 'upper-latin': 'alphaUcPeriod', 'lower-roman': 'romanLcPeriod', 'upper-roman': 'romanUcPeriod' };

// Paragraphs (with styled runs, bullets and spacing) inside a container, measured from the page
export function paragraphs(container, skip = null) {
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const order = [], runsOf = new Map();
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: n => {
      if (n.nodeType === 1) {
        if (n.matches('svg, script, style, [aria-hidden="true"], .sl-export-skip') || (skip && n.matches(skip))) return NodeFilter.FILTER_REJECT;
        if (!visible(n) && n.tagName !== 'BR') return NodeFilter.FILTER_REJECT;
        return n.tagName === 'BR' ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
      return n.data.length ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const p = paraOf(n.nodeType === 1 ? n.parentElement : n, container);
    if (!runsOf.has(p)) { runsOf.set(p, []); order.push(p); }
    const el = n.nodeType === 1 ? n : n.parentElement;
    const cs = getComputedStyle(el);
    const size = px(cs.fontSize);
    if (n.nodeType === 1) { runsOf.get(p).push({ br: true, size, color: toHex(cs.color) }); continue; }
    const pre = /^pre/.test(cs.whiteSpace);
    let t = pre ? n.data : n.data.replace(/\s+/g, ' ');
    if (!t) continue;
    const a = el.closest('a');
    const href = a && container.contains(a) ? (a.dataset.goto ? '#slide=' + a.dataset.goto : a.getAttribute('href')) : null;
    const deco = (e2, what) => { for (let q = e2; q && q !== container.parentElement; q = q.parentElement) if (getComputedStyle(q).textDecorationLine.includes(what)) return true; return false; };
    runsOf.get(p).push({
      t, size, b: (parseInt(cs.fontWeight, 10) || 400) >= 700, i: cs.fontStyle === 'italic' || cs.fontStyle === 'oblique',
      u: !!el.closest('u') || (href && deco(el, 'underline')), s: !!el.closest('s, del, strike'), caps: cs.textTransform === 'uppercase',
      color: toHex(cs.color), font: firstFont(cs.fontFamily), href: href && href !== '#' ? href : null,
    });
  }
  const box = container.getBoundingClientRect();
  const ccs = getComputedStyle(container);
  const left0 = box.left + px(ccs.paddingLeft) + px(ccs.borderLeftWidth);
  const top0 = box.top + px(ccs.paddingTop) + px(ccs.borderTopWidth);
  let prevBottom = null, firstTop = null;
  const out = [];
  for (const p of order) {
    const runs = runsOf.get(p);
    // trim the paragraph's outer spaces, merge runs that look the same
    while (runs.length && !runs[0].br && !runs[0].t.trim()) runs.shift();
    while (runs.length && !runs[runs.length - 1].br && !runs[runs.length - 1].t.trim()) runs.pop();
    if (!runs.length) continue;
    if (!runs[0].br) runs[0].t = runs[0].t.replace(/^\s+/, '');
    const last = runs[runs.length - 1];
    if (!last.br) last.t = last.t.replace(/\s+$/, '');
    const merged = [];
    for (const r of runs) {
      const q = merged[merged.length - 1];
      if (q && !q.br && !r.br && ['size', 'b', 'i', 'u', 's', 'caps', 'color', 'font', 'href'].every(k => q[k] === r[k])) q.t += r.t;
      else merged.push({ ...r });
    }
    const pcs = getComputedStyle(p);
    const rect = p.getBoundingClientRect();
    const size = px(pcs.fontSize);
    const lh = pcs.lineHeight === 'normal' ? size * 1.2 : px(pcs.lineHeight);
    const para = { runs: merged, size, align: pcs.textAlign === 'start' ? 'left' : pcs.textAlign, lnPct: lh / size / 1.2, spcBef: 0, marL: 0, indent: 0, bullet: null };
    if (firstTop == null) firstTop = rect.top - top0;
    else para.spcBef = Math.max(0, rect.top - prevBottom);
    prevBottom = rect.bottom;
    // lists: the first paragraph of each item gets the bullet or number
    const li = p.tagName === 'LI' ? p : p.parentElement?.tagName === 'LI' && p === p.parentElement.firstElementChild ? p.parentElement : null;
    const inLi = p.closest('li');
    if (inLi && container.contains(inLi)) {
      para.marL = Math.max(0, rect.left - left0);
      if (li) {
        const list = li.parentElement;
        const type = getComputedStyle(li).listStyleType || getComputedStyle(list).listStyleType;
        if (NUMS[type]) {
          const start = list.tagName === 'OL' ? (list.start || 1) : 1;
          para.bullet = { num: NUMS[type], start };
        } else if (type !== 'none') para.bullet = { char: BULLETS[type] || '•' };
        if (para.bullet) {
          para.bulletColor = toHex(getComputedStyle(li, '::marker').color);
          para.indent = -Math.min(para.marL, Math.max(18, size * 1.15));
          if (para.marL < 18) { para.marL = Math.max(18, size * 1.15); para.indent = -para.marL; }
        }
      }
    }
    out.push(para);
  }
  return { paras: out, firstTop: firstTop || 0 };
}

// The words in a picture-like block, for its alt text (and so nothing is lost on the way back in)
function altOf(b, e) {
  if (b.type === 'diagram') return outlineWords(b.text || '').join(' · ') || b.alt || '';
  if (b.type === 'chart') return chartLabel(b);
  if (b.type === 'embed') return [b.title, b.url].filter(Boolean).join(' — ');
  const svg = e.querySelector('svg[aria-label], [role="img"][aria-label]');
  return b.alt || svg?.getAttribute('aria-label') || e.textContent.replace(/\s+/g, ' ').trim().slice(0, 500);
}

// A picture from the device's storage as PNG or JPEG (PowerPoint and Google Slides can't read WebP)
async function pictureBlob(asset, { pixel = false, maxSide = 2400 } = {}) {
  const a = await getAsset(asset).catch(() => null);
  if (!a) return null;
  const type = a.type || a.blob.type;
  if (!pixel && /image\/(png|jpeg)/.test(type)) return { blob: a.blob, ext: type.includes('png') ? 'png' : 'jpeg' };
  const bmp = await createImageBitmap(a.blob).catch(() => null);
  if (!bmp) return null;
  const up = pixel ? Math.max(1, Math.floor(1024 / Math.max(bmp.width, bmp.height))) : 1;
  const k = Math.min(up, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = !pixel;
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return { blob: await new Promise(r => c.toBlob(r, 'image/png')), ext: 'png' };
}

// Where an <img> is drawn inside its box (object-fit), as a box and a crop
function imageGeometry(img, rel) {
  const r = rel(img);
  const cs = getComputedStyle(img);
  const nw = img.naturalWidth || r.w, nh = img.naturalHeight || r.h;
  const fit = cs.objectFit;
  if (fit === 'contain' || fit === 'scale-down') {
    const k = Math.min(r.w / nw, r.h / nh), w = nw * k, h = nh * k;
    return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h, crop: null };
  }
  if (fit === 'cover') {
    const k = Math.max(r.w / nw, r.h / nh), cw = (nw * k - r.w) / (nw * k) / 2, ch = (nh * k - r.h) / (nh * k) / 2;
    return { ...r, crop: { l: cw, r: cw, t: ch, b: ch } };
  }
  return { ...r, crop: null };
}

// One slide → a scene for pptxout.js
async function sceneOf(deck, it, info) {
  const { shell, slide } = it;
  const base = shell.getBoundingClientRect();
  const rel = el => { const r = el.getBoundingClientRect(); return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height }; };
  const objects = [];
  const blocks = new Map(slide.blocks.map(b => [b.id, b]));
  const free = shell.classList.contains('free');

  const textObject = (e, b, extra = {}) => {
    const { paras, firstTop } = paragraphs(e, extra.skip);
    if (!paras.length && !extra.fill && !extra.line) return null;
    const cs = getComputedStyle(e);
    const r = rel(e);
    const ins = [px(cs.paddingLeft) + px(cs.borderLeftWidth), px(cs.paddingTop) + px(cs.borderTopWidth) + firstTop, px(cs.paddingRight) + px(cs.borderRightWidth), 0];
    const o = { kind: 'text', ...r, paras, ins, anchor: 't', ...extra };
    // a little room so PowerPoint's fonts don't wrap a line early
    if (!o.fill && !o.line && !o.geom) {
      const slack = Math.min(24, Math.max(6, r.w * 0.03));
      const align = paras[0]?.align;
      o.x -= align === 'center' ? slack / 2 : align === 'right' ? slack : 0;
      o.w += slack;
    }
    return o;
  };
  const boxStyle = e => {
    const cs = getComputedStyle(e);
    const fill = toHex(cs.backgroundColor);
    const bw = px(cs.borderTopWidth);
    const line = bw > 0 && cs.borderTopStyle !== 'none' ? toHex(cs.borderTopColor) : null;
    return { fill, line, lineW: bw, radius: px(cs.borderTopLeftRadius) };
  };
  // Blocks that go in as pictures are pictured in place (in one pass over the whole slide, with
  // everything else hidden), so they keep the size and look they have on the slide
  const jobs = [];
  const rasterize = async (e, b, link) => {
    const r = rel(e);
    if (r.w < 2 || r.h < 2) return;
    const o = { kind: 'pic', ...r, png: null, alt: b ? altOf(b, e) : '', link };
    if (b?.type === 'video') o.png = await videoPoster(r.w, r.h, b.alt || info.t('Video'));
    else jobs.push({ e, o });
    objects.push(o);
  };
  // freeform blocks are measured upright; PowerPoint turns them
  const turned = free ? slide.blocks.filter(b => b.box?.r) : [];
  const turnEls = turned.map(b => shell.querySelector(`[data-id="${CSS.escape(b.id)}"]`)).filter(Boolean);
  turnEls.forEach(e => { e.style.transform = 'none'; });

  for (const e of [...shell.querySelectorAll('[data-id]')].filter(e => blocks.has(e.dataset.id))) {
    const b = blocks.get(e.dataset.id);
    const rot = free && b.box?.r ? b.box.r : 0;
    const before = objects.length;
    // a look PowerPoint can't draw itself (gradients, patterns, text effects, curves, see-through,
    // shadows) or a connector: a picture of it, as it is on the slide
    switch (b.type === 'connector' || styled(b) ? '' : b.type) {
      case 'text': case 'sources': { const o = textObject(e, b); if (o) objects.push(o); break; }
      case 'card': case 'sticky': case 'toggle': case 'tabs': {
        const st = boxStyle(e);
        const o = textObject(e, b, { ...(st.fill || st.line ? { fill: st.fill, line: st.line, lineW: st.lineW, radius: st.radius, geom: st.radius ? 'roundRect' : 'rect' } : {}) });
        if (o) objects.push(o);
        break;
      }
      case 'button': {
        const a = e.querySelector('a') || e;
        const st = boxStyle(a);
        const o = textObject(a, b, { fill: st.fill, line: st.line, lineW: st.lineW, radius: st.radius, geom: 'roundRect', anchor: 'ctr', link: b.slide ? '#slide=' + b.slide : b.href || null });
        if (o) { o.ins[1] = 0; o.paras.forEach(p => { p.runs.forEach(r => { r.href = null; }); }); objects.push(o); }
        break;
      }
      case 'shape': {
        if (b.shape === 'line') { await rasterize(e, b); break; }
        const g = e.querySelector('svg :is(rect, ellipse, path, polygon, circle)');
        const gs = g ? getComputedStyle(g) : null;
        const tx = e.querySelector('.sl-shape-text');
        const { paras } = tx ? paragraphs(tx) : { paras: [] };
        const r = rel(e);
        objects.push({ kind: 'text', ...r, paras, geom: b.shape || 'rect', fill: toHex(gs?.fill), line: b.line ? toHex(gs?.stroke) : null, lineW: b.line ? (b.lw || 2) : 0, anchor: 'ctr', ins: [8, 6, 8, 6], radius: b.shape === 'roundRect' ? Math.min(r.w, r.h) * 0.16 : 0 });
        break;
      }
      case 'image': {
        const img = e.querySelector('img');
        if (hasPhoto(b.photo)) { await rasterize(e, b); break; }   // Slides 11: cropped, shaped or filtered, as it is on the slide
        const pic = img && b.asset ? await pictureBlob(b.asset, { pixel: !!b.pixel }) : null;
        if (!pic) { await rasterize(e, b); break; }
        const gm = imageGeometry(img, rel);
        objects.push({ kind: 'pic', ...gm, png: pic.blob, ext: pic.ext, alt: b.alt || '', radius: px(getComputedStyle(img).borderTopLeftRadius) });
        break;
      }
      case 'table': {
        const tb = e.querySelector('table');
        if (!tb || !tb.rows.length) break;
        const r = rel(tb);
        const first = [...tb.rows[0].cells];
        const cols = first.map(c => c.getBoundingClientRect().width);
        const rows = [...tb.rows].map(tr => ({
          h: tr.getBoundingClientRect().height,
          cells: [...tr.cells].map(td => {
            const cs = getComputedStyle(td);
            const side = s => ({ w: px(cs[`border${s}Width`]), c: cs[`border${s}Style`] === 'none' ? null : toHex(cs[`border${s}Color`]) });
            return { paras: paragraphs(td).paras, fill: toHex(cs.backgroundColor) || toHex(getComputedStyle(tr).backgroundColor), ins: [px(cs.paddingLeft), px(cs.paddingTop), px(cs.paddingRight), px(cs.paddingBottom)], borders: { l: side('Left'), r: side('Right'), t: side('Top'), b: side('Bottom') }, anchor: cs.verticalAlign === 'top' ? 't' : cs.verticalAlign === 'bottom' ? 'b' : 'ctr' };
          }),
        }));
        objects.push({ kind: 'table', ...r, cols, rows, header: !!b.header });
        break;
      }
      case 'chart': {
        const svg = e.querySelector('svg');
        if (!svg || b.kind === 'number' || b.kind === 'scatter' || !(b.rows || []).length) { await rasterize(e, b); break; }   // a scatter goes as a picture
        const r = rel(svg);
        const v = n => toHex(getComputedStyle(shell).getPropertyValue(n).trim()) || toHex(getComputedStyle(shell).getPropertyValue(n));
        objects.push({ kind: 'chart', ...r, chart: { kind: b.kind, head: b.head, rows: b.rows }, alt: chartLabel(b), colors: info.colors, fg: info.fg, bg: info.bg, grid: v('--s-rule') || '#DDDDDD', font: info.fontB, size: 22 * (r.w / 800) });
        break;
      }
      case 'embed': await rasterize(e, b, b.url); break;
      default: await rasterize(e, b);
    }
    if (rot) for (let i = before; i < objects.length; i++) objects[i].rot = rot;
  }
  if (jobs.length) await rasterPass(shell, jobs);
  turned.forEach((b, i) => { if (turnEls[i]) turnEls[i].style.transform = `rotate(${b.box.r}deg)`; });
  for (let i = objects.length - 1; i >= 0; i--) if (objects[i].kind === 'pic' && !objects[i].png) objects.splice(i, 1);
  // header, footer, slide number, logo
  for (const c of shell.querySelectorAll(':scope > .sl-chrome')) { const o = textObject(c, null); if (o) objects.push(o); }
  for (const l of shell.querySelectorAll(':scope > .sl-logo')) {
    const pic = l.dataset.asset ? await pictureBlob(l.dataset.asset) : null;
    if (pic) objects.push({ kind: 'pic', ...rel(l), png: pic.blob, ext: pic.ext, alt: '' });
  }
  return { w: base.width, h: shell.offsetHeight, bg: await backdrop(shell), objects, notes: String(slide.notes || '').trim(), transition: slide.transition || null, advance: slide.advance || 0 };
}

const RS = 2;
async function rasterPass(shell, jobs) {
  const base = shell.getBoundingClientRect();
  shell.classList.add('sl-rasterpass');
  jobs.forEach(j => j.e.setAttribute('data-raster', ''));
  try {
    const whole = await createImageBitmap(await snap(shell, { scale: RS }));
    for (const { e, o } of jobs) {
      const r = e.getBoundingClientRect();
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(r.width * RS)); c.height = Math.max(1, Math.round(r.height * RS));
      c.getContext('2d').drawImage(whole, Math.round((r.left - base.left) * RS), Math.round((r.top - base.top) * RS), c.width, c.height, 0, 0, c.width, c.height);
      o.png = await new Promise(res => c.toBlob(res, 'image/png'));
    }
  } catch { /* the pictures are left out */ } finally {
    shell.classList.remove('sl-rasterpass');
    jobs.forEach(j => j.e.removeAttribute('data-raster'));
  }
}

// The slide behind its content: one colour, or a picture when the theme draws something there
async function backdrop(shell) {
  shell.classList.add('sl-backdrop');
  try {
    const small = await snap(shell, { scale: 0.2 });
    const bmp = await createImageBitmap(small);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let same = true;
    for (let i = 4; i < d.length && same; i += 4) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 12) same = false;
    if (same) return { color: '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase() };
    return { png: await snap(shell, { scale: 1.5 }) };
  } finally { shell.classList.remove('sl-backdrop'); }
}
async function videoPoster(w, h, label) {
  const c = document.createElement('canvas');
  c.width = Math.round(w); c.height = Math.round(h);
  const g = c.getContext('2d');
  g.fillStyle = '#1F1A17'; g.fillRect(0, 0, c.width, c.height);
  const r = Math.min(w, h) * 0.12;
  g.fillStyle = '#FFFFFF';
  g.beginPath(); g.moveTo(w / 2 - r * 0.6, h / 2 - r); g.lineTo(w / 2 + r, h / 2); g.lineTo(w / 2 - r * 0.6, h / 2 + r); g.closePath(); g.fill();
  g.font = `700 ${Math.max(12, Math.round(h * 0.06))}px system-ui, sans-serif`; g.textAlign = 'center';
  g.fillText(String(label).slice(0, 60), w / 2, h / 2 + r * 2);
  return new Promise(res => c.toBlob(res, 'image/png'));
}

// The deck as a PowerPoint file. opts = { t, onProgress }
export async function deckPPTX(deck, opts = {}) {
  const f = fmtOf(deck);
  const th = getTheme(deck);
  const st = await stage(deck);
  try {
    const cs = getComputedStyle(st.shells[0]?.shell || document.body);
    const v = n => toHex(cs.getPropertyValue(n).trim());
    const info = {
      t: opts.t || (s => s),
      colors: ['--s-c-teal', '--s-c-coral', '--s-c-amber', '--s-c-green', '--s-accent', '--s-c-ink'].map(v).map((c, i) => c || ['#0B7D90', '#C93644', '#9A5B06', '#2E7D3A', '#F25F6B', '#2B1D1A'][i]),
      fg: v('--s-fg') || '#222222', bg: v('--s-bg') || '#FFFFFF', fontB: firstFont(th.fontB),
    };
    // fluid formats (cards, page) use their design width and a page tall enough for the longest one
    const heights = st.shells.map(it => it.shell.offsetHeight);
    const page = f.fixed ? { w: f.w, h: f.h } : deck.format === 'page' ? { w: f.w, h: f.h } : { w: f.w, h: f.h };
    const scenes = [];
    for (const [n, it] of st.shells.entries()) {
      opts.onProgress?.(n, st.shells.length);
      const sc = await sceneOf(deck, it, info);
      // a card or page that runs longer than the PowerPoint page is shrunk to fit it
      sc.k = f.fixed ? 1 : Math.min(1, page.h / heights[n]);
      scenes.push(sc);
    }
    const ids = deck.slides.map(s => s.id);
    return await writePptx(scenes, {
      title: deck.title || '', lang: document.documentElement.lang === 'es' ? 'es-ES' : 'en-US', page, slideIndex: id => ids.indexOf(id),
      theme: { name: th.name || 'ClassMap', fg: th.fg, bg: th.bg, h: th.h, card: th.card || th.bg, link: th.link || th.accent, fontH: firstFont(th.fontH), fontB: firstFont(th.fontB), accents: info.colors },
    });
  } finally { st.done(); }
}

// ── Print: the slides on paper (or "Save as PDF"), vector text, one slide per page ──
// Fixed slides print at their own size (16:9 → 13.33 × 7.5 in), which printers scale to the paper;
// a Page deck flows onto Letter pages; cards each start a new page.
export async function printDeck(deck) {
  const f = fmtOf(deck);
  const st = await stage(deck);
  st.host.classList.add('sl-print-host');
  st.host.inert = false;
  const page = document.createElement('style');
  const inch = v => (v / 96).toFixed(3) + 'in';
  // a deck with its own size prints at its real size (the design is scaled to it)
  const real = physicalPx(deck), zoom = real.w / f.w;
  page.textContent = f.fixed ? `@page { size: ${inch(real.w)} ${inch(real.h)}; margin: 0; }${Math.abs(zoom - 1) > 0.001 ? ` .sl-print-host .sl-slide { zoom: ${zoom.toFixed(5)}; }` : ''}`
    : deck.format === 'page' ? '@page { size: letter; margin: 0; }' : `@page { size: ${inch(f.w)} ${inch(f.h)}; margin: 0; }`;
  document.head.append(page);
  document.documentElement.classList.add('sl-printing');
  const cleanup = () => { st.done(); page.remove(); document.documentElement.classList.remove('sl-printing'); removeEventListener('afterprint', cleanup); };
  addEventListener('afterprint', cleanup);
  await frame();
  window.print();
  // Safari and some tablets don't send afterprint: tidy up a little later anyway
  setTimeout(() => { if (document.documentElement.classList.contains('sl-printing')) cleanup(); }, 60000);
}

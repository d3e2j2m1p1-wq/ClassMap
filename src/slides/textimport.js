// ═══════════════════════════════════════════════
//  ClassMap Slides: slides from text — pasted text, a Word file, a text or Markdown file, a PDF,
//  and a page from ClassMap Notes. All read in the browser; nothing is uploaded.
//  Two ways:
//   • Keep wording — every word as written: each heading starts a slide, the text under it follows
//     (a long section carries on onto a second slide rather than shrinking);
//   • Short points — rules, no AI: the first sentence of each paragraph, filler words out,
//     at most 5 points a slide.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { $, el, esc, openDialog } from './ui.js';
import { uid, textBlock } from './model.js';
import { docFromLines } from './pptx.js';
import { putAsset } from './store.js';
import { helperUsable, run, CHECK_FACTS } from './aipanel.js';
import { summarise } from './aitasks.js';

// ── Reading structure: lines { kind: 'h1'|'h2'|'h3'|'p'|'li', level, ordered, text, inline? } and blocks (tables, pictures) ──
// **bold**, *italic*, [text](https://…) → inline content
export function inlineMd(s) {
  const out = [];
  const re = /(\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\))/g;
  let last = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ type: 'text', text: s.slice(last, m.index) });
    if (m[2] || m[3]) out.push({ type: 'text', text: m[2] || m[3], marks: [{ type: 'strong' }] });
    else if (m[4] || m[5]) out.push({ type: 'text', text: m[4] || m[5], marks: [{ type: 'em' }] });
    else out.push({ type: 'text', text: m[6], marks: [{ type: 'link', attrs: { href: m[7] } }] });
    last = re.lastIndex;
  }
  if (last < s.length) out.push({ type: 'text', text: s.slice(last) });
  return out.filter(n => n.text);
}
const plainOf = c => (c || []).map(n => n.text || '').join('');
// A line on its own that reads like a title: short, no full stop, more text after it
const titleLike = s => s.length >= 2 && s.length <= 70 && !/[.,;!?…:]$/.test(s) && s.split(/\s+/).length <= 10;
// Plain or Markdown text → items
export function parseText(text) {
  const src = String(text || '').replace(/\r\n?/g, '\n').replace(/\t/g, '  ');
  const lines = src.split('\n');
  const items = [];
  let para = [];
  const flush = (last = false) => {
    if (!para.length) return;
    const s = para.join(' ').replace(/\s+/g, ' ').trim();
    const prev = items.at(-1);
    // a one-line paragraph that reads like a title is a heading (right under the deck title, it's its subtitle)
    if (para.length === 1 && titleLike(s) && !last && !(prev?.kind === 'h1' && prev.subtitleOk)) items.push({ kind: items.some(x => /^h/.test(x.kind)) || items.length ? 'h2' : 'h1', text: s, subtitleOk: true });
    else items.push({ kind: 'p', text: s });
    para = [];
  };
  const restHasText = i => lines.slice(i + 1).some(l => l.trim());
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], s = raw.trim();
    if (!s) { flush(!restHasText(i)); continue; }
    const md = s.match(/^(#{1,6})\s+(.*)$/);
    if (md) { flush(); items.push({ kind: md[1].length === 1 ? 'h1' : md[1].length === 2 ? 'h2' : 'h3', text: md[2].trim(), subtitleOk: md[1].length === 1 }); continue; }
    const li = raw.match(/^(\s*)([-*•+▪◦‣]|\d+[.)])\s+(.*)$/);
    if (li) {
      flush();
      items.push({ kind: 'li', level: Math.min(4, Math.floor(li[1].length / 2)), ordered: /^\d/.test(li[2]), text: li[3].trim() });
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(s)) { flush(); items.push({ kind: 'break' }); continue; }
    para.push(s);
  }
  flush(true);
  return items.map(({ subtitleOk, ...x }) => x);
}
// HTML (from Word) → items, with tables and pictures
export async function parseHTML(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const items = [];
  const inl = node => {
    const out = [];
    const walk = (n, marks) => {
      if (n.nodeType === 3) { const tx = n.textContent.replace(/\s+/g, ' '); if (tx) out.push(marks.length ? { type: 'text', text: tx, marks } : { type: 'text', text: tx }); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      let m = marks;
      if (tag === 'STRONG' || tag === 'B') m = [...m, { type: 'strong' }];
      else if (tag === 'EM' || tag === 'I') m = [...m, { type: 'em' }];
      else if (tag === 'U') m = [...m, { type: 'underline' }];
      else if (tag === 'A' && /^(https?:|mailto:)/i.test(n.getAttribute('href') || '')) m = [...m, { type: 'link', attrs: { href: n.getAttribute('href') } }];
      if (tag === 'BR') { out.push({ type: 'hard_break' }); return; }
      if (tag === 'IMG' || tag === 'UL' || tag === 'OL' || tag === 'TABLE') return;
      n.childNodes.forEach(c => walk(c, m));
    };
    node.childNodes.forEach(c => walk(c, []));
    while (out[0]?.type === 'text' && !out[0].text.trim()) out.shift();
    if (out[0]?.type === 'text') out[0] = { ...out[0], text: out[0].text.replace(/^\s+/, '') };
    const last = out.at(-1);
    if (last?.type === 'text') out[out.length - 1] = { ...last, text: last.text.replace(/\s+$/, '') };
    return out.filter(n => n.type !== 'text' || n.text);
  };
  const pics = async root => {
    for (const img of root.querySelectorAll('img')) {
      const src = img.getAttribute('src') || '';
      if (!src.startsWith('data:')) continue;
      try { items.push({ kind: 'image', asset: await putAsset(await (await fetch(src)).blob()), alt: img.getAttribute('alt') || '' }); } catch { /* skip */ }
    }
  };
  const list = async (ul, level) => {
    for (const li of ul.children) {
      if (li.tagName !== 'LI') continue;
      const c = inl(li);
      if (plainOf(c).trim()) items.push({ kind: 'li', level, ordered: ul.tagName === 'OL', text: plainOf(c), inline: c });
      for (const sub of li.children) if (sub.tagName === 'UL' || sub.tagName === 'OL') await list(sub, level + 1);
      await pics(li);
    }
  };
  for (const n of doc.body.children) {
    const tag = n.tagName;
    if (/^H[1-6]$/.test(tag)) { const c = inl(n); if (plainOf(c).trim()) items.push({ kind: tag === 'H1' ? 'h1' : tag === 'H2' ? 'h2' : 'h3', text: plainOf(c), inline: c }); }
    else if (tag === 'UL' || tag === 'OL') await list(n, 0);
    else if (tag === 'TABLE') {
      const rows = [...n.querySelectorAll('tr')].map(tr => [...tr.children].map(td => td.textContent.replace(/\s+/g, ' ').trim()));
      if (rows.some(r => r.some(Boolean))) items.push({ kind: 'table', rows, header: !!n.querySelector('th') || true });
    } else {
      const c = inl(n);
      if (plainOf(c).trim()) items.push({ kind: 'p', text: plainOf(c), inline: c });
      await pics(n);
    }
  }
  return items;
}

// ── Short points: rules only ──
const FILLER = /\b(basically|actually|really|very|just|quite|simply|literally|of course|in fact|you know|kind of|sort of|básicamente|realmente|simplemente|literalmente|de hecho|en realidad|muy)\b\s*/gi;
const firstSentence = s => { const m = String(s).match(/^(.+?[.!?])(\s|$)/); return (m ? m[1] : s).trim(); };
function shorten(s) {
  let x = firstSentence(s).replace(FILLER, '').replace(/\bin order to\b/gi, 'to').replace(/\bpara poder\b/gi, 'para').replace(/\s{2,}/g, ' ').trim();
  const words = x.split(' ');
  if (words.length > 16) {
    const cut = x.search(/[,;:—–]\s/);
    x = cut > 20 && cut < 110 ? x.slice(0, cut) : words.slice(0, 14).join(' ') + '…';
  }
  x = x.replace(/[.]$/, '');
  return x.charAt(0).toUpperCase() + x.slice(1);
}

// ── Items → slides ──
const KEEP_MAX = 650, SHORT_MAX = 5;
const textLen = l => (l.text || '').length + 40;
const lineOf = l => ({ kind: l.kind, level: l.level || 0, ordered: l.ordered, content: l.inline || inlineMd(l.text || '') });
// sections: [{ title, lines, blocks }]
function sections(items) {
  const out = [];
  let cur = null;
  const start = (title, level) => { cur = { title, level, lines: [], extra: [] }; out.push(cur); };
  for (const it of items) {
    if (it.kind === 'h1' || it.kind === 'h2') { start(it, it.kind === 'h1' ? 1 : 2); continue; }
    if (it.kind === 'break') { if (cur && (cur.lines.length || cur.extra.length)) cur = null; continue; }
    if (!cur) start(null, 2);
    if (it.kind === 'table' || it.kind === 'image') cur.extra.push(it);
    else cur.lines.push(it);
  }
  return out.filter(s => s.title || s.lines.length || s.extra.length);
}
export function itemsToSlides(items, { mode = 'keep', title = '' } = {}) {
  const secs = sections(items);
  const slides = [];
  const cont = t('(continued)');
  const make = (head, level, lines, extra = []) => {
    const blocks = [];
    const all = [];
    if (head) all.push({ kind: level === 1 ? 'h1' : 'h2', content: head.inline || inlineMd(head.text) });
    all.push(...lines.map(lineOf));
    if (all.length) blocks.push(textBlock(docFromLines(all)));
    for (const x of extra) {
      if (x.kind === 'table') blocks.push({ id: uid(), type: 'table', rows: x.rows, header: x.header !== false });
      else blocks.push({ id: uid(), type: 'image', asset: x.asset, alt: x.alt || '', size: extra.length > 2 ? 's' : 'm' });
    }
    slides.push({ id: uid(), notes: '', blocks: blocks.length ? blocks : [textBlock(docFromLines([{ kind: 'h2', content: [] }]))] });
  };
  secs.forEach((s, si) => {
    const titleSlide = si === 0 && (s.level === 1 || (s.title && !secs.slice(1).length && !s.lines.length));
    let lines = s.lines;
    if (mode === 'short') {
      lines = lines.filter(l => l.kind !== 'h3' || true).map(l => (l.kind === 'p' || l.kind === 'li') ? { kind: l.kind === 'p' ? 'li' : 'li', level: l.kind === 'li' ? Math.min(1, l.level || 0) : 0, ordered: l.ordered, text: shorten(l.text) } : l).filter(l => (l.text || '').trim());
    }
    // a title slide: the heading and a short line under it
    if (titleSlide && mode === 'keep' && lines.length <= 2 && lines.every(l => l.kind === 'p' && l.text.length < 160)) { make(s.title, 1, lines, s.extra); return; }
    const chunks = [];
    let cur = [], size = 0;
    for (const l of lines) {
      const full = mode === 'short' ? cur.filter(x => x.kind === 'li').length >= SHORT_MAX : size + textLen(l) > KEEP_MAX && cur.length;
      if (full) { chunks.push(cur); cur = []; size = 0; }
      cur.push(l); size += textLen(l);
    }
    if (cur.length || !chunks.length) chunks.push(cur);
    chunks.forEach((c, i) => {
      const head = s.title ? (i ? { text: s.title.text + ' ' + cont } : s.title) : null;
      make(head, titleSlide && i === 0 && !c.length ? 1 : 2, c, i === chunks.length - 1 ? s.extra : []);
    });
  });
  if (!slides.length) slides.push({ id: uid(), notes: '', blocks: [textBlock(docFromLines([{ kind: 'h1', content: inlineMd(title) }]))] });
  return slides;
}

// ── The Paste in text dialog (also used for Word and text files) ──
// → { slides, title } or null
export async function pasteDialog({ text = '', items = null, title = '', from = '' } = {}) {
  const helper = await helperUsable();
  const body = el('div', { class: 'sl-dialog-col sl-paste' });
  body.innerHTML = `${items ? `<p class="sl-paste-from">${esc(t('From {}', from))}</p>` : `<label class="sl-field"><span>${esc(t('Paste an outline, notes or an essay. Headings (or # lines) start new slides.'))}</span><textarea class="ps-text" rows="12" autofocus spellcheck="true"></textarea></label>`}
    <div class="sl-seg" role="radiogroup">
      <button type="button" data-mode="keep" aria-pressed="true">${esc(t('Keep wording'))}</button>
      <button type="button" data-mode="short" aria-pressed="false">${esc(t('Short points'))}</button>
      ${helper ? `<button type="button" data-mode="ai" aria-pressed="false">${esc(t('Summarise (AI helper)'))}</button>` : ''}
    </div>
    <p class="sl-hint-line ps-hint"></p><p class="ps-count"></p><div class="ps-ai" hidden></div>`;
  const ta = $('.ps-text', body);
  if (ta) ta.value = text;
  let mode = 'keep', summary = null;     // summary: the AI helper's slides, shown before they're made
  const current = () => items || parseText(ta.value);
  const plainText = () => (items ? items.map(x => x.text || '').filter(Boolean).join('\n') : ta.value);
  const draw = () => {
    const ai = $('.ps-ai', body);
    ai.hidden = !(mode === 'ai' && summary);
    if (mode === 'ai') {
      $('.ps-hint', body).textContent = t('The AI helper picks out the main ideas and writes short points. You see the slides before they’re made.');
      $('.ps-count', body).textContent = summary ? t('Makes {} slides', itemsToSlides(summary.items, { mode: 'keep' }).length) : '';
      if (summary) ai.innerHTML = `<ol class="ps-ai-list">${sections(summary.items).map(s => `<li><b>${esc(s.title?.text || '')}</b>${s.lines.map(l => `<span>${esc(l.text)}</span>`).join('')}</li>`).join('')}</ol><p class="sl-ai-check" role="note">${esc(CHECK_FACTS())}</p>`;
      syncBtn();
      return;
    }
    $('.ps-hint', body).textContent = mode === 'keep' ? t('Every word as written. Each heading starts a slide.') : t('The first sentence of each paragraph, filler words out, 5 points a slide.');
    const n = current().length ? itemsToSlides(current(), { mode }).length : 0;
    $('.ps-count', body).textContent = n ? t('Makes {} slides', n) : '';
    syncBtn();
  };
  let ov = null;
  const syncBtn = () => { const b = ov && $('.ps-make', ov); if (b) b.textContent = mode === 'ai' && !summary ? t('Summarise') : t('Make slides'); };
  ta?.addEventListener('input', () => { summary = null; draw(); });
  body.addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) { mode = b.dataset.mode; body.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw(); } });
  draw();
  let out = null;
  await openDialog({ title: t('Make slides from text'), body, className: 'sl-wide-dialog', onOpen: o => { ov = o; syncBtn(); }, actions: [{ label: t('Cancel'), value: null }, { label: t('Make slides'), kind: 'primary', className: 'ps-make', onClick: async () => {
    const its = current();
    if (!its.length) { ta?.focus(); return false; }
    if (mode === 'ai') {
      if (!summary) {
        summary = await run(t('Summarising…'), () => summarise(plainText()));
        draw();
        return false;
      }
      const slides = itemsToSlides(summary.items, { mode: 'keep', title });
      slides.forEach(s => { s.ai = true; });
      out = { slides, title: title || summary.title || '' };
      return;
    }
    const first = its.find(x => /^h/.test(x.kind));
    out = { slides: itemsToSlides(its, { mode, title }), title: title || first?.text || its[0].text?.slice(0, 60) || '' };
  } }] });
  return out;
}

// ── Word (.docx), with mammoth (BSD licence) ──
export async function docxItems(file) {
  const mammoth = (await import('mammoth/mammoth.browser.js')).default;
  const r = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, { styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => p:fresh"] });
  return parseHTML(r.value);
}

// ── PDF, with PDF.js (Apache licence): each page as a picture, or its text ──
// The "legacy" build: the plain one needs the very newest browsers (Map.getOrInsertComputed);
// this one also works in older Chrome and in Safari on iPads.
async function pdfjs() {
  const lib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const worker = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
  lib.GlobalWorkerOptions.workerSrc = worker;
  return lib;
}
export async function importPdf(file, { mode = 'keep', onPage } = {}) {
  const lib = await pdfjs();
  const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, useSystemFonts: true }).promise;
  const slides = [];
  let format = 'slides16';
  const p1 = await pdf.getPage(1);
  const v1 = p1.getViewport({ scale: 1 });
  const ratio = v1.width / v1.height;
  format = ratio < 1 ? 'page' : Math.abs(ratio - 4 / 3) < 0.1 ? 'slides4' : 'slides16';
  // the usual text size across the whole file: anything clearly bigger is a heading
  let bodySize = 0;
  if (mode !== 'keep') {
    const hs = [];
    for (let i = 1; i <= pdf.numPages; i++) { const tc = await (await pdf.getPage(i)).getTextContent(); tc.items.forEach(it => { if (it.str?.trim()) for (let k = 0; k < Math.max(1, Math.round(it.str.length / 20)); k++) hs.push(Math.abs(it.transform[3]) || it.height || 10); }); }
    hs.sort((x, y) => x - y);
    bodySize = hs[Math.floor(hs.length / 2)] || 10;
  }
  for (let i = 1; i <= pdf.numPages; i++) {
    onPage?.(i, pdf.numPages);
    const page = i === 1 ? p1 : await pdf.getPage(i);
    if (mode === 'keep') {
      const vp0 = page.getViewport({ scale: 1 });
      const scale = Math.min(3, 1600 / vp0.width);
      const vp = page.getViewport({ scale });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: vp }).promise;
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
      const tc = await page.getTextContent();
      const words = tc.items.map(x => x.str).join(' ').replace(/\s+/g, ' ').trim();
      slides.push({ id: uid(), notes: '', blocks: [{ id: uid(), type: 'image', asset: await putAsset(blob), alt: words.slice(0, 600), size: 'full' }], layout: 'stack', pdfPage: true });
    } else {
      const tc = await page.getTextContent();
      // group pieces into lines (by height on the page), then the biggest lines are headings
      const rows = [];
      for (const it of tc.items) {
        if (!it.str?.trim() && !it.hasEOL) continue;
        const y = Math.round(it.transform[5]), h = Math.abs(it.transform[3]) || it.height || 10;
        let row = rows.find(r => Math.abs(r.y - y) <= h * 0.4);
        if (!row) { row = { y, h, parts: [] }; rows.push(row); }
        row.parts.push({ x: it.transform[4], s: it.str });
        row.h = Math.max(row.h, h);
      }
      rows.sort((a, b) => b.y - a.y);
      const body = bodySize;
      const items = [];
      let prev = null;
      for (const r of rows) {
        const s = r.parts.sort((a, b) => a.x - b.x).map(p => p.s).join(' ').replace(/\s+/g, ' ').trim();
        if (!s) continue;
        const big = r.h >= body * 1.3;
        const bullet = s.match(/^([•▪◦‣\-*]|\d+[.)])\s*(.*)$/);
        if (big) items.push({ kind: items.some(x => x.kind === 'h2') || i > 1 ? 'h2' : 'h1', text: s });
        else if (bullet) items.push({ kind: 'li', level: 0, ordered: /\d/.test(bullet[1]), text: bullet[2] });
        else if (prev && prev.kind === 'p' && prev.gapOk && r.h <= body * 1.05 && prev.y - r.y < body * 1.8) prev.text += ' ' + s;
        else items.push({ kind: 'p', text: s });
        const last = items.at(-1); last.y = r.y; last.gapOk = last.kind === 'p';
        prev = last;
      }
      const its = items.map(({ y, gapOk, ...x }) => x);
      const made = itemsToSlides(its.length ? its : [{ kind: 'p', text: '' }], { mode: 'keep' });
      // one PDF page, one slide (a long page carries on)
      slides.push(...made);
    }
  }
  return { slides, format, pages: pdf.numPages };
}

// ── A page from ClassMap Notes (the same .zip Notes uses for Send and backups) ──
const deltaText = t0 => (t0?.delta || []).map(d => (typeof d.insert === 'string' ? d.insert : '')).join('');
const deltaInline = t0 => (t0?.delta || []).filter(d => typeof d.insert === 'string' && d.insert).map(d => {
  const n = { type: 'text', text: d.insert.replace(/\n/g, ' ') };
  const a = d.attributes || {}, marks = [];
  if (a.bold) marks.push({ type: 'strong' });
  if (a.italic) marks.push({ type: 'em' });
  if (a.underline) marks.push({ type: 'underline' });
  if (a.link && /^(https?:|mailto:)/i.test(a.link)) marks.push({ type: 'link', attrs: { href: a.link } });
  if (marks.length) n.marks = marks;
  return n;
});
export async function notesItems(zipBlob) {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(zipBlob);
  const snaps = Object.values(zip.files).filter(f => f.name.endsWith('.snapshot.json'));
  if (!snaps.length) throw new Error('not-notes');
  const snap = JSON.parse(await snaps[0].async('string'));
  const assets = new Map();
  for (const f of Object.values(zip.files)) if (/^assets\//.test(f.name) && !f.dir) assets.set(f.name.slice(7).replace(/\.[^.]+$/, ''), f);
  const root = snap.blocks;
  const title = deltaText(root?.props?.title) || snap.meta?.title || '';
  const items = [];
  const walk = async (b, depth) => {
    const p = b.props || {};
    switch (b.flavour) {
      case 'affine:paragraph': {
        const ty = p.type || 'text', inl = deltaInline(p.text), text = deltaText(p.text);
        if (/^h[1-6]$/.test(ty)) items.push({ kind: ty === 'h1' ? 'h1' : ty === 'h2' ? 'h2' : 'h3', text, inline: inl });
        else if (text.trim()) items.push({ kind: 'p', text, inline: inl });
        break;
      }
      case 'affine:list': {
        const text = deltaText(p.text);
        const prefix = p.type === 'todo' ? (p.checked ? '☑ ' : '☐ ') : '';
        if (text.trim() || p.type === 'todo') items.push({ kind: 'li', level: depth, ordered: p.type === 'numbered', text: prefix + text, inline: prefix ? [{ type: 'text', text: prefix }, ...deltaInline(p.text)] : deltaInline(p.text) });
        for (const c of b.children || []) await walk(c, depth + 1);
        return;
      }
      case 'affine:code': { const text = deltaText(p.text); if (text.trim()) items.push({ kind: 'p', text, inline: [{ type: 'text', text }] }); break; }
      case 'affine:image': {
        const f = assets.get(p.sourceId);
        if (f) { const blob = await f.async('blob'); items.push({ kind: 'image', asset: await putAsset(blob), alt: p.caption || '' }); }
        break;
      }
      case 'affine:table': {
        const rows = Object.values(p.rows || {}).sort((a, b) => (a.order > b.order ? 1 : -1));
        const cols = Object.values(p.columns || {}).sort((a, b) => (a.order > b.order ? 1 : -1));
        const cells = p.cells || {};
        const grid = rows.map(r => cols.map(c => deltaText(cells[`${r.rowId}:${c.columnId}`]?.text).trim()));
        if (grid.some(r => r.some(Boolean))) items.push({ kind: 'table', rows: grid, header: true });
        break;
      }
      case 'affine:bookmark': case 'affine:embed-youtube': case 'affine:embed-linked-doc':
        if (p.url) items.push({ kind: 'p', text: p.title || p.url, inline: [{ type: 'text', text: p.title || p.url, marks: [{ type: 'link', attrs: { href: p.url } }] }] });
        break;
      case 'affine:divider': items.push({ kind: 'break' }); break;
      case 'affine:surface': return;
      default: break;
    }
    for (const c of b.children || []) await walk(c, depth);
  };
  for (const c of root?.children || []) await walk(c, 0);
  // the page's title starts the deck
  if (title && !items.some(x => x.kind === 'h1')) items.unshift({ kind: 'h1', text: title });
  return { items, title };
}
// What the Notes button left for Slides on this device (same site, so it never leaves it)
export async function takeHandoff() {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('classmap-handoff', 1); r.onupgradeneeded = () => r.result.createObjectStore('items'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const get = () => new Promise(res => { const q = db.transaction('items').objectStore('items').get('notes-page'); q.onsuccess = () => res(q.result); q.onerror = () => res(null); });
  // Notes opens this tab first and leaves the page a moment later; anything over 10 minutes old is stale
  let v = null;
  for (let i = 0; i < 150 && !v; i++) { v = await get(); if (v && Date.now() - (v.at || 0) > 6e5) v = null; if (!v) await new Promise(r => setTimeout(r, 200)); }
  if (v) await new Promise(res => { const tx = db.transaction('items', 'readwrite'); tx.objectStore('items').delete('notes-page'); tx.oncomplete = res; tx.onerror = res; });
  db.close();
  return v;
}

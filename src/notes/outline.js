// ═══════════════════════════════════════════════
//  The new ClassMap Notes, connected (N6): notes as outlines and outlines as notes. No browser parts
//  here, so the unit tests (unit/notes/outline.test.js) run all of it in Node.
//  An outline is what the other ClassMap apps read and send (src/site/catalog.js):
//    [{ kind: 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'table', text, level, ordered, rows }]
//  (a checklist line starts with ☐ or ☑, as the Notes fork writes them)
// ═══════════════════════════════════════════════
import * as Y from 'yjs';
import { FIELD } from './page.js';

const clean = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// the words in a block, a line break for each hard break
function textOf(node) {
  if (node instanceof Y.XmlText) return clean(node.toString());
  if (!(node instanceof Y.XmlElement || node instanceof Y.XmlFragment)) return '';
  if (node instanceof Y.XmlElement && node.nodeName === 'hardBreak') return '\n';
  return node.toArray().map(textOf).join('');
}

// ── a page → an outline ──
export function pageOutline(doc) {
  const out = [];
  const list = (el, level, ordered, task) => {
    for (const item of el.toArray()) {
      if (!(item instanceof Y.XmlElement)) continue;
      const kids = item.toArray().filter(k => k instanceof Y.XmlElement);
      const first = kids.find(k => k.nodeName === 'paragraph' || k.nodeName === 'heading');
      const text = first ? textOf(first).trim() : '';
      const box = task ? (item.getAttribute('checked') === true || item.getAttribute('checked') === 'true' ? '☑ ' : '☐ ') : '';
      if (text || task) out.push({ kind: 'li', level, ordered: !!ordered, text: box + text });
      for (const k of kids) if (/^(bulletList|orderedList|taskList)$/.test(k.nodeName)) list(k, level + 1, k.nodeName === 'orderedList', k.nodeName === 'taskList');
    }
  };
  const block = el => {
    if (!(el instanceof Y.XmlElement)) return;
    const n = el.nodeName;
    if (n === 'paragraph' || n === 'codeBlock') { const text = textOf(el).trim(); if (text) out.push({ kind: 'p', text }); }
    else if (n === 'heading') { const text = textOf(el).trim(); if (text) out.push({ kind: 'h' + Math.min(3, Math.max(1, Number(el.getAttribute('level')) || 1)), text }); }
    else if (n === 'bulletList' || n === 'orderedList' || n === 'taskList') list(el, 0, n === 'orderedList', n === 'taskList');
    else if (n === 'blockquote') el.toArray().forEach(block);
    else if (n === 'table') {
      const rows = el.toArray().filter(r => r instanceof Y.XmlElement).map(r => r.toArray().filter(c => c instanceof Y.XmlElement).map(c => textOf(c).trim()));
      if (rows.length) out.push({ kind: 'table', rows });
    }
  };
  doc.getXmlFragment(FIELD).toArray().forEach(block);
  return out;
}

// ── a list → an outline (entries as list.js reads them) ──
export const listOutline = entries => entries.filter(e => String(e.text || '').trim()).map(e => (e.kind === 'heading' ? { kind: 'h2', text: e.text } : { kind: 'li', level: 0, ordered: false, text: (e.done ? '☑ ' : '☐ ') + e.text }));

// ── an outline → a page (the editor's JSON) ──
const txt = s => (s ? [{ type: 'text', text: s }] : []);
const para = s => ({ type: 'paragraph', ...(s ? { content: txt(s) } : {}) });
const heading = (level, s) => ({ type: 'heading', attrs: { level }, content: txt(s) });
const BOX = /^([☐☑])\s*/;

export function outlineToContent(items) {
  const out = [];
  let i = 0;
  // consecutive lines of a list, nested by level
  const lines = (level) => {
    const first = items[i], task = BOX.test(first.text || ''), ordered = !!first.ordered;
    const node = { type: task ? 'taskList' : ordered ? 'orderedList' : 'bulletList', content: [] };
    while (i < items.length && items[i].kind === 'li' && (items[i].level || 0) >= level) {
      const it = items[i];
      if ((it.level || 0) > level) { const last = node.content[node.content.length - 1]; if (last) last.content.push(lines(it.level || 0)); else { i++; } continue; }
      if (BOX.test(it.text || '') !== task || !!it.ordered !== ordered) break;
      const m = BOX.exec(it.text || '');
      const text = String(it.text || '').replace(BOX, '');
      node.content.push(task ? { type: 'taskItem', attrs: { checked: m?.[1] === '☑' }, content: [para(text)] } : { type: 'listItem', content: [para(text)] });
      i++;
    }
    return node;
  };
  while (i < items.length) {
    const it = items[i];
    if (it.kind === 'li') { out.push(lines(it.level || 0)); continue; }
    if (/^h[1-3]$/.test(it.kind)) out.push(heading(Number(it.kind[1]), it.text || ''));
    else if (it.kind === 'table' && it.rows?.length) {
      const width = Math.max(...it.rows.map(r => r.length), 1);
      out.push({ type: 'table', content: it.rows.map((r, ri) => ({ type: 'tableRow', content: Array.from({ length: width }, (_, ci) => ({ type: ri === 0 ? 'tableHeader' : 'tableCell', content: [para(String(r[ci] ?? ''))] })) })) });
    } else String(it.text || '').split('\n').forEach(l => out.push(para(l)));
    i++;
  }
  return out;
}
export const outlineToPage = items => ({ type: 'doc', content: outlineToContent(items).length ? outlineToContent(items) : [para('')] });

// ── what other apps send or are grabbed from, as page blocks ──
// names: a checklist ('todo') or a bulleted list ('text'), under the list's name
export function namesContent({ title, names }, as = 'text') {
  const items = names.filter(n => String(n).trim());
  return [
    ...(title ? [heading(3, title)] : []),
    as === 'todo' ? { type: 'taskList', content: items.map(n => ({ type: 'taskItem', attrs: { checked: false }, content: [para(n)] })) }
      : { type: 'bulletList', content: items.map(n => ({ type: 'listItem', content: [para(n)] })) },
  ];
}
// a book: its name, who wrote it, its cover (a picture already saved), the facts
export function bookContent(p, file, words = {}) {
  const by = p.authors?.length ? (words.by || 'by {}').replace('{}', p.authors.join(', ')) : '';
  const facts = [p.level && (words.level || 'Level: {}').replace('{}', p.level), p.pages && (words.pages || 'Pages: {}').replace('{}', p.pages), p.year && (words.year || 'Published: {}').replace('{}', p.year)].filter(Boolean);
  return [
    heading(2, p.title || ''),
    ...(p.subtitle ? [para(p.subtitle)] : []),
    ...(by ? [para(by)] : []),
    ...(file ? [{ type: 'image', attrs: { file, alt: p.title || '' } }] : []),
    ...facts.map(para),
  ];
}
export const pictureContent = (file, alt = '') => [{ type: 'image', attrs: { file, alt } }];

// ── an outline as plain text (backups: a page as Markdown, a list as text) ──
export function outlineMarkdown(title, items) {
  const lines = title ? ['# ' + title, ''] : [];
  for (const it of items) {
    if (/^h[1-3]$/.test(it.kind)) lines.push('', '#'.repeat(Number(it.kind[1]) + (title ? 1 : 0)) + ' ' + it.text, '');
    else if (it.kind === 'li') {
      const m = BOX.exec(it.text || ''), text = String(it.text || '').replace(BOX, '');
      lines.push('  '.repeat(it.level || 0) + (m ? `- [${m[1] === '☑' ? 'x' : ' '}] ` : it.ordered ? '1. ' : '- ') + text);
    } else if (it.kind === 'table') {
      const rows = it.rows || [], w = Math.max(...rows.map(r => r.length), 1);
      rows.forEach((r, ri) => { lines.push('| ' + Array.from({ length: w }, (_, c) => String(r[c] ?? '').replace(/\|/g, '\\|')).join(' | ') + ' |'); if (ri === 0) lines.push('|' + ' --- |'.repeat(w)); });
      lines.push('');
    } else lines.push(it.text, '');
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

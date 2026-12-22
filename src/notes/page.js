// ═══════════════════════════════════════════════
//  The new ClassMap Notes, pages: what can be read from a page without the editor. No browser
//  parts here, so the unit tests (unit/notes) run all of it in Node.
//
//  A page is one Y.XmlFragment 'page' in the note's Yjs document, kept by the editor (Tiptap,
//  through its Yjs binding): blocks such as paragraph, heading, bulletList, taskList, table, image.
// ═══════════════════════════════════════════════
import * as Y from 'yjs';

export const FIELD = 'page';
const BLOCKS = new Set(['paragraph', 'heading', 'listItem', 'taskItem', 'tableCell', 'tableHeader', 'blockquote', 'codeBlock', 'horizontalRule', 'image']);

// The page's words, one line per block: for search, the cards on the home screen and the tests
export function pageLines(doc) {
  const lines = [];
  const walk = (node, line) => {
    if (node instanceof Y.XmlText) { line.text += node.toString().replace(/<[^>]+>/g, ''); return; }
    if (!(node instanceof Y.XmlElement || node instanceof Y.XmlFragment)) return;
    const name = node.nodeName;
    if (node instanceof Y.XmlElement && BLOCKS.has(name) && !['listItem', 'taskItem', 'tableCell', 'tableHeader', 'blockquote'].includes(name)) {
      const l = { text: '' };
      for (const c of node.toArray()) walk(c, l);
      lines.push(l.text.trim());
      return;
    }
    for (const c of node.toArray()) walk(c, line);
  };
  walk(doc.getXmlFragment(FIELD), { text: '' });
  return lines;
}

// How a page looks from outside (as summary() for lists)
export function pageSummary(doc) {
  const lines = pageLines(doc).filter(Boolean);
  return { preview: lines.slice(0, 3).map(l => l.slice(0, 120)), text: lines.join(' · ').slice(0, 4000), total: 0, left: 0 };
}

// Nothing typed and no pictures or tables: a page that was opened and left as it was
export function pageIsEmpty(doc) {
  const f = doc.getXmlFragment(FIELD);
  let found = false;
  const walk = n => {
    if (found) return;
    if (n instanceof Y.XmlText) { if (n.toString().trim()) found = true; return; }
    if (n instanceof Y.XmlElement && ['image', 'table', 'horizontalRule'].includes(n.nodeName)) { found = true; return; }
    for (const c of n.toArray?.() || []) walk(c);
  };
  walk(f);
  return !found;
}

// A checklist in a page (the editor's JSON for one taskList) → entries for a list: [{ text, done }]
export function checklistItems(json) {
  const out = [];
  const text = n => (n.text || '') + (n.content || []).map(text).join('');
  for (const item of json?.content || []) {
    if (item.type !== 'taskItem') continue;
    const first = (item.content || []).find(c => c.type === 'paragraph');
    const tx = (first ? text(first) : '').trim();
    if (tx) out.push({ text: tx, done: !!item.attrs?.checked });
    // items inside items: kept, one level down becomes the same list
    for (const sub of (item.content || []).filter(c => c.type === 'taskList')) out.push(...checklistItems(sub));
  }
  return out;
}

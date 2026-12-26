// ═══════════════════════════════════════════════
//  The new ClassMap Notes: the writing editor for pages (Tiptap, MIT, free extensions only), kept
//  in the page's Yjs document through Tiptap's Collaboration extension. So undo is Yjs's own (it
//  only undoes this person's changes), and live editing later needs no change of format.
//
//  What a page can hold: headings (three sizes), paragraphs, bold, italic, underline, strike,
//  links, bulleted and numbered lists, checklists, quotes, a divider, tables, and pictures.
//  Pictures are kept apart from the page (store.js, 'files'): the page holds only the file's id.
//
//  Typing / opens a menu of blocks (Heading, Checklist, Table, Picture…), filtered as you type.
//  Markdown-style shortcuts also work: "# " heading, "- " bullets, "1. " numbers, "[ ] " checklist.
// ═══════════════════════════════════════════════
import { Editor, Extension, getSchema } from '@tiptap/core';
import { prosemirrorJSONToYXmlFragment } from '@tiptap/y-tiptap';
import StarterKit from '@tiptap/starter-kit';
import Collaboration from '@tiptap/extension-collaboration';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import Suggestion from '@tiptap/suggestion';
import { t } from './i18n.js';
import { esc, ICONS } from './ui.js';
import { fileURL } from './store.js';
import { FIELD } from './page.js';

// ── pictures: the page holds the file's id; the picture is shown from this device's copy ──
const Picture = Image.extend({
  name: 'image',
  addAttributes() {
    return {
      ...this.parent?.(),
      file: { default: null, parseHTML: el => el.getAttribute('data-file'), renderHTML: a => (a.file ? { 'data-file': a.file } : {}) },
      src: { default: null, renderHTML: a => (a.file ? {} : { src: a.src }) },
    };
  },
  addNodeView() {
    return ({ node }) => {
      const wrap = document.createElement('figure');
      wrap.className = 'nt-pic';
      wrap.contentEditable = 'false';
      const img = document.createElement('img');
      img.alt = node.attrs.alt || '';
      img.draggable = false;
      wrap.append(img);
      const show = n => {
        img.alt = n.attrs.alt || '';
        if (n.attrs.file) fileURL(n.attrs.file).then(u => { if (u) img.src = u; else wrap.classList.add('nt-pic-missing'); });
        else if (n.attrs.src) img.src = n.attrs.src;
      };
      show(node);
      return { dom: wrap, update: n => (n.type.name === 'image' ? (show(n), true) : false) };
    };
  },
}).configure({ inline: false, allowBase64: false });

// ── the / menu ──
export const BLOCKS = [
  { key: 'text', label: 'Text', words: 'text paragraph plain', run: c => c.setParagraph() },
  { key: 'h1', label: 'Big heading', words: 'heading title h1 big', run: c => c.setHeading({ level: 1 }) },
  { key: 'h2', label: 'Heading', words: 'heading h2 section', run: c => c.setHeading({ level: 2 }) },
  { key: 'h3', label: 'Small heading', words: 'heading h3 small subheading', run: c => c.setHeading({ level: 3 }) },
  { key: 'check', label: 'Checklist', words: 'checklist todo task check box', run: c => c.toggleTaskList() },
  { key: 'bullets', label: 'Bulleted list', words: 'bullets bulleted list ul', run: c => c.toggleBulletList() },
  { key: 'numbers', label: 'Numbered list', words: 'numbers numbered list ol', run: c => c.toggleOrderedList() },
  { key: 'table', label: 'Table', words: 'table grid rows columns', run: c => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }) },
  { key: 'picture', label: 'Picture', words: 'picture image photo', run: null },
  { key: 'grab', label: 'From ClassMap…', words: 'classmap seating chart class list names deck slides book library pixel grab', run: null },
  { key: 'quote', label: 'Quote', words: 'quote blockquote', run: c => c.toggleBlockquote() },
  { key: 'divider', label: 'Divider', words: 'divider line rule hr', run: c => c.setHorizontalRule() },
];

const SlashMenu = Extension.create({
  name: 'slashMenu',
  addOptions() { return { pickPicture: () => {}, grab: () => {} }; },
  addProseMirrorPlugins() {
    const pickPicture = this.options.pickPicture, grab = this.options.grab;
    return [Suggestion({
      editor: this.editor,
      char: '/',
      startOfLine: false,
      items: ({ query }) => {
        const q = query.toLowerCase().trim();
        return BLOCKS.filter(b => !q || t(b.label).toLowerCase().includes(q) || b.words.includes(q) || t(b.words).toLowerCase().includes(q)).slice(0, 8);
      },
      command: ({ editor, range, props }) => {
        const chain = editor.chain().focus().deleteRange(range);
        if (props.key === 'picture') { chain.run(); pickPicture(); return; }
        if (props.key === 'grab') { chain.run(); grab(); return; }
        props.run(chain).run();
      },
      render: slashView,
    })];
  },
});

function slashView() {
  let el = null, items = [], sel = 0, cmd = null;
  const draw = () => {
    if (!el) return;
    el.innerHTML = items.length ? items.map((b, i) => `<button type="button" class="nt-menu-item${i === sel ? ' nt-sel' : ''}" role="option" aria-selected="${i === sel}" data-i="${i}">${ICONS['blk_' + b.key] || ''}<span>${esc(t(b.label))}</span></button>`).join('')
      : `<div class="nt-menu-title">${esc(t('Nothing called that'))}</div>`;
  };
  const place = rect => {
    if (!el || !rect) return;
    const r = rect(), h = el.offsetHeight, w = el.offsetWidth;
    const vh = window.visualViewport?.height || innerHeight;
    el.style.left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 8)) + 'px';
    el.style.top = (r.bottom + 6 + h > vh - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
  };
  return {
    onStart: p => {
      items = p.items; sel = 0; cmd = p.command;
      el = document.createElement('div');
      el.className = 'nt-menu nt-slash';
      el.setAttribute('role', 'listbox');
      el.setAttribute('aria-label', t('Add a block'));
      el.addEventListener('mousedown', e => e.preventDefault());
      el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) cmd(items[+b.dataset.i]); });
      document.body.append(el);
      draw(); place(p.clientRect);
    },
    onUpdate: p => { items = p.items; cmd = p.command; sel = Math.min(sel, Math.max(0, items.length - 1)); draw(); place(p.clientRect); },
    onKeyDown: ({ event }) => {
      if (!items.length) return false;
      if (event.key === 'ArrowDown') { sel = (sel + 1) % items.length; draw(); return true; }
      if (event.key === 'ArrowUp') { sel = (sel - 1 + items.length) % items.length; draw(); return true; }
      if (event.key === 'Enter' || event.key === 'Tab') { cmd(items[sel]); return true; }
      if (event.key === 'Escape') { el?.remove(); el = null; return true; }
      return false;
    },
    onExit: () => { el?.remove(); el = null; },
  };
}

// ── the editor ──
// What a page is made of (the same list for the editor and for writing a page without it)
function blocks() {
  return [
      StarterKit.configure({
        undoRedo: false,                       // Yjs keeps the undo (Collaboration)
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: true, autolink: true, defaultProtocol: 'https', HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } },
        codeBlock: false, code: false,
      }),
      TaskList,
      TaskItem.configure({ nested: true, a11y: { checkboxLabel: (node, checked) => (checked ? t('Untick “{}”', node.textContent) : t('Tick “{}”', node.textContent)) } }),
      Picture,
      TableKit.configure({ table: { resizable: false } }),
  ];
}

// Writes a page into a note's document without the editor (flipping a board to a page)
export function fillPage(doc, json) {
  prosemirrorJSONToYXmlFragment(getSchema(blocks()), json, doc.getXmlFragment(FIELD));
}

export function createEditor(mount, doc, { placeholder, onPicture, onGrab, onChange, onSelection } = {}) {
  return new Editor({
    element: mount,
    extensions: [
      ...blocks(),
      Placeholder.configure({ placeholder: ({ node }) => (node.type.name === 'heading' ? t('Heading') : placeholder) }),
      Collaboration.configure({ document: doc, field: FIELD }),
      SlashMenu.configure({ pickPicture: () => onPicture?.(), grab: () => onGrab?.() }),
    ],
    editorProps: {
      attributes: { class: 'nt-prose', 'aria-label': t('Page'), spellcheck: 'true' },
      handlePaste: (view, e) => {
        const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
        if (!files.length) return false;
        onPicture?.(files);
        return true;
      },
      handleDrop: (view, e) => {
        const files = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith('image/'));
        if (!files.length) return false;
        e.preventDefault();
        onPicture?.(files);
        return true;
      },
    },
    onUpdate: () => onChange?.(),
    onSelectionUpdate: () => onSelection?.(),
    onTransaction: () => onSelection?.(),
  });
}

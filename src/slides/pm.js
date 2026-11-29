// ═══════════════════════════════════════════════
//  ClassMap Slides: text on a slide, edited with ProseMirror.
//  Titles and headings, text, bulleted and numbered lists, bold, italic, underline, links,
//  alignment and the theme's colours (stored as a colour NAME, so a theme can change it later).
//  Undo is the deck's, not each text box's: Ctrl/Cmd+Z is handed back to the editor screen.
// ═══════════════════════════════════════════════
import { Schema, Node, DOMSerializer } from 'prosemirror-model';
import { EditorState, Plugin, TextSelection } from 'prosemirror-state';
import { EditorView, Decoration, DecorationSet } from 'prosemirror-view';
import { keymap } from 'prosemirror-keymap';
import { baseKeymap, toggleMark, setBlockType, chainCommands, exitCode } from 'prosemirror-commands';
import { addListNodes, wrapInList, splitListItem, liftListItem, sinkListItem } from 'prosemirror-schema-list';
import { inputRules, wrappingInputRule, textblockTypeInputRule } from 'prosemirror-inputrules';

const align = { default: null };
const alignStyle = a => (a ? `text-align:${a}` : null);
const nodes = {
  doc: { content: 'block+' },
  paragraph: {
    attrs: { align }, content: 'inline*', group: 'block',
    parseDOM: [{ tag: 'p', getAttrs: d => ({ align: d.style.textAlign || null }) }],
    toDOM: n => ['p', n.attrs.align ? { style: alignStyle(n.attrs.align) } : {}, 0],
  },
  heading: {
    attrs: { level: { default: 2 }, align }, content: 'inline*', group: 'block', defining: true,
    parseDOM: [1, 2, 3].map(level => ({ tag: 'h' + level, getAttrs: d => ({ level, align: d.style.textAlign || null }) })),
    toDOM: n => ['h' + n.attrs.level, n.attrs.align ? { style: alignStyle(n.attrs.align) } : {}, 0],
  },
  text: { group: 'inline' },
  hard_break: { inline: true, group: 'inline', selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
};
export const COLORS = ['ink', 'teal', 'coral', 'amber', 'green'];
const marks = {
  link: {
    attrs: { href: {} }, inclusive: false,
    parseDOM: [{ tag: 'a[href]', getAttrs: d => ({ href: d.getAttribute('href') }) }],
    // a link to another slide in the deck (#slide=<id>) jumps there in present mode
    toDOM: m => (String(m.attrs.href).startsWith('#slide=') ? ['a', { href: m.attrs.href, 'data-goto': m.attrs.href.slice(7), class: 'sl-slidelink' }, 0]
      : ['a', { href: m.attrs.href, target: '_blank', rel: 'noopener noreferrer' }, 0]),
  },
  strong: { parseDOM: [{ tag: 'strong' }, { tag: 'b' }, { style: 'font-weight=bold' }], toDOM: () => ['strong', 0] },
  em: { parseDOM: [{ tag: 'em' }, { tag: 'i' }], toDOM: () => ['em', 0] },
  underline: { parseDOM: [{ tag: 'u' }], toDOM: () => ['u', 0] },
  color: {
    attrs: { c: { default: 'teal' } },
    parseDOM: [{ tag: 'span[data-c]', getAttrs: d => ({ c: d.getAttribute('data-c') }) }],
    toDOM: m => ['span', { 'data-c': m.attrs.c, class: 'c-' + m.attrs.c }, 0],
  },
};
let spec = new Schema({ nodes, marks });
export const schema = new Schema({ nodes: addListNodes(spec.spec.nodes, 'paragraph block*', 'block'), marks: spec.spec.marks });
spec = null;

const S = schema.nodes, M = schema.marks;
const serializer = DOMSerializer.fromSchema(schema);

// Static copy of a text block (slide strip, Your decks, present mode)
export function renderDoc(json) {
  const div = document.createElement('div');
  div.className = 'sl-text';
  try { div.append(serializer.serializeFragment(Node.fromJSON(schema, json).content)); } catch { /* damaged text: show nothing */ }
  return div;
}
export const docFromJSON = json => Node.fromJSON(schema, json);
// Plain text → a doc (PowerPoint import, Paste in text later)
export function docFromBlocks(blocks) {
  // blocks: [{ kind: 'h1'|'h2'|'h3'|'p'|'li', level?, text, ordered? }]
  const out = [];
  let list = null;
  const textNode = s => (s ? [schema.text(s)] : []);
  for (const b of blocks) {
    if (b.kind === 'li') {
      const item = S.list_item.create(null, S.paragraph.create(null, textNode(b.text)));
      const type = b.ordered ? S.ordered_list : S.bullet_list;
      if (!list || list.type !== type) { list = { type, items: [] }; out.push(list); }
      list.items.push({ item, level: b.level || 0 });
      continue;
    }
    list = null;
    out.push(b.kind === 'p' ? S.paragraph.create(null, textNode(b.text)) : S.heading.create({ level: Number(b.kind[1]) || 2 }, textNode(b.text)));
  }
  const build = l => {
    // nest deeper levels inside the item before them
    const root = [];
    const stack = [{ level: -1, children: root }];
    for (const { item, level } of l.items) {
      while (stack.length > 1 && stack.at(-1).level >= level) stack.pop();
      const entry = { level, node: item, kids: [] };
      stack.at(-1).children.push(entry);
      stack.push({ level, children: entry.kids });
    }
    const make = entries => l.type.create(null, entries.map(e => (e.kids.length ? S.list_item.create(null, [...e.node.content.content, make(e.kids)]) : e.node)));
    return make(root);
  };
  const content = out.map(n => (n.items ? build(n) : n));
  return S.doc.create(null, content.length ? content : [S.paragraph.create()]).toJSON();
}

// ── Commands the toolbar and / menu use ──
const inList = (state, type) => {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type === type) return d;
  return 0;
};
export function setStyle(view, style) {
  const attrs = { align: view.state.selection.$from.parent.attrs.align || null };
  const cmd = style === 'text' ? setBlockType(S.paragraph, attrs) : setBlockType(S.heading, { ...attrs, level: { title: 1, heading: 2, subheading: 3 }[style] || 2 });
  cmd(view.state, view.dispatch); view.focus();
}
export function currentStyle(state) {
  const p = state.selection.$from.parent;
  return p.type === S.heading ? ({ 1: 'title', 2: 'heading', 3: 'subheading' }[p.attrs.level] || 'heading') : 'text';
}
export function toggleList(view, ordered) {
  const type = ordered ? S.ordered_list : S.bullet_list, other = ordered ? S.bullet_list : S.ordered_list;
  const { state, dispatch } = view;
  if (inList(state, type)) liftListItem(S.list_item)(state, dispatch);
  else if (inList(state, other)) {
    const d = inList(state, other), pos = state.selection.$from.before(d);
    dispatch(state.tr.setNodeMarkup(pos, type));
  } else {
    // a heading can't sit in a list: make it text first
    if (state.selection.$from.parent.type === S.heading) setBlockType(S.paragraph)(state, dispatch);
    wrapInList(type)(view.state, view.dispatch);
  }
  view.focus();
}
export const listState = state => (inList(state, S.bullet_list) ? 'bullets' : inList(state, S.ordered_list) ? 'numbers' : '');
export function markActive(state, name) {
  const type = M[name], { from, $from, to, empty } = state.selection;
  return empty ? !!type.isInSet(state.storedMarks || $from.marks()) : state.doc.rangeHasMark(from, to, type);
}
export function toggle(view, name) { toggleMark(M[name])(view.state, view.dispatch); view.focus(); }
export function setAlign(view, a) {
  const { state } = view, tr = state.tr;
  state.doc.nodesBetween(state.selection.from, state.selection.to, (n, pos) => {
    if (n.type === S.paragraph || n.type === S.heading) tr.setNodeMarkup(pos, null, { ...n.attrs, align: a === 'left' ? null : a });
  });
  view.dispatch(tr); view.focus();
}
export const currentAlign = state => state.selection.$from.parent.attrs.align || 'left';
export function setColor(view, c) {
  const { state } = view, { from, to, empty } = state.selection;
  let tr = state.tr;
  if (empty) {
    tr = c === 'default' ? tr.removeStoredMark(M.color) : tr.addStoredMark(M.color.create({ c }));
  } else {
    tr = tr.removeMark(from, to, M.color);
    if (c !== 'default') tr = tr.addMark(from, to, M.color.create({ c }));
  }
  view.dispatch(tr); view.focus();
}
export function setLink(view, href, label = '') {
  const { state } = view, { from, to, empty } = state.selection;
  if (!href) { view.dispatch(state.tr.removeMark(from, to, M.link)); view.focus(); return; }
  if (!/^(https?:|mailto:|#slide=)/i.test(href)) href = 'https://' + href;
  if (empty) view.dispatch(state.tr.insert(from, schema.text(label || href, [M.link.create({ href })])));
  else view.dispatch(state.tr.addMark(from, to, M.link.create({ href })));
  view.focus();
}
export const linkAt = state => {
  const m = M.link.isInSet(state.selection.$from.marks());
  return m ? m.attrs.href : '';
};
export const isEmptyLine = state => state.selection.empty && state.selection.$from.parent.isTextblock && state.selection.$from.parent.content.size === 0;

// ── The editor ──
const rules = inputRules({ rules: [
  wrappingInputRule(/^\s*([-+*•])\s$/, S.bullet_list),
  wrappingInputRule(/^(\d+)\.\s$/, S.ordered_list, m => ({ order: +m[1] }), (m, n) => n.childCount + n.attrs.order === +m[1]),
  textblockTypeInputRule(/^(#{1,3})\s$/, S.heading, m => ({ level: m[1].length })),
] });

// Grey hint words in empty lines: a heading always shows its kind; text shows the hint on the line
// the cursor is on (or when the box is otherwise empty)
function placeholders(words) {
  return new Plugin({
    props: {
      decorations(state) {
        const decos = [];
        const single = state.doc.childCount === 1;
        const { $from } = state.selection;
        state.doc.descendants((n, pos) => {
          if (!n.isTextblock) return true;
          if (n.content.size) return false;
          const w = n.type === S.heading ? words.heading(n.attrs.level) : (single || $from.parent === n) ? words.text : '';
          if (w) decos.push(Decoration.node(pos, pos + n.nodeSize, { class: 'is-empty', 'data-placeholder': w }));
          return false;
        });
        return DecorationSet.create(state.doc, decos);
      },
    },
  });
}

// Enter at the end of a heading moves into an empty line right after it (a new slide's text line)
// instead of adding another one
function enterIntoEmptyNext(state, dispatch) {
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.type !== S.heading || $from.parentOffset !== $from.parent.content.size) return false;
  const after = $from.after();
  const next = state.doc.resolve(after).nodeAfter;
  if (!next || !next.isTextblock || next.content.size) return false;
  dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, after + 1)));
  return true;
}

export function createEditor(mount, json, opts) {
  const focusPlugin = new Plugin({ props: { handleDOMEvents: { focus: v => { opts.onFocus?.(v); return false; }, blur: v => { opts.onBlur?.(v); return false; } } } });
  const ph = placeholders(opts.placeholders);
  const state = EditorState.create({
    doc: Node.fromJSON(schema, json),
    plugins: [
      rules,
      keymap({
        'Mod-z': () => { opts.onUndo?.(); return true; },
        'Mod-y': () => { opts.onRedo?.(); return true; },
        'Shift-Mod-z': () => { opts.onRedo?.(); return true; },
        'Mod-b': toggleMark(M.strong), 'Mod-i': toggleMark(M.em), 'Mod-u': toggleMark(M.underline),
        Enter: chainCommands(enterIntoEmptyNext, splitListItem(S.list_item)),
        'Shift-Enter': chainCommands(exitCode, (st, dispatch) => { dispatch?.(st.tr.replaceSelectionWith(S.hard_break.create()).scrollIntoView()); return true; }),
        Tab: sinkListItem(S.list_item), 'Shift-Tab': liftListItem(S.list_item),
        'Mod-[': liftListItem(S.list_item), 'Mod-]': sinkListItem(S.list_item),
      }),
      keymap(baseKeymap),
      ph, focusPlugin,
    ],
  });
  const view = new EditorView(mount, {
    state,
    attributes: { class: 'sl-text sl-edit', spellcheck: 'true', 'aria-label': opts.label || '' },
    dispatchTransaction(tr) {
      const next = view.state.apply(tr);
      view.updateState(next);
      if (tr.docChanged) opts.onChange?.(next.doc.toJSON(), view);
      opts.onSelection?.(view);
    },
    handleKeyDown(v, e) {
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && isEmptyLine(v.state) && opts.onSlash) { e.preventDefault(); opts.onSlash(v); return true; }
      if ((e.key === 'Backspace' || e.key === 'Delete') && v.state.doc.textContent === '' && v.state.doc.childCount === 1 && opts.onEmptyDelete) return opts.onEmptyDelete(v) === true;
      return false;
    },
    handlePaste(v, e) {
      const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
      if (files.length && opts.onFiles) { opts.onFiles(files, v); return true; }
      return false;
    },
    handleDrop(v, e) {
      const files = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith('image/'));
      if (files.length && opts.onFiles) { e.preventDefault(); opts.onFiles(files, v); return true; }
      return false;
    },
  });
  return view;
}
export function focusEnd(view) {
  view.focus();
  view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
}
export function focusStart(view) {
  view.focus();
  view.dispatch(view.state.tr.setSelection(TextSelection.atStart(view.state.doc)));
}
// Put a doc back into an open editor (after Undo) without making a new one
export function replaceDoc(view, json) {
  const doc = Node.fromJSON(schema, json);
  view.updateState(EditorState.create({ doc, plugins: view.state.plugins }));
}

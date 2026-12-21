// Unit tests for the new Notes (N1): what is inside a list (src/notes/list.js) and the choices (prefs.js)
import { describe, it, expect } from '../expect.js';
import * as Y from 'yjs';
import * as L from '../../src/notes/list.js';
import { pref, setPref } from '../../src/notes/prefs.js';

const texts = doc => L.read(doc).map(e => (e.kind === 'heading' ? '# ' : '') + e.text + (e.done ? ' ✓' : ''));
function groceries() {
  const doc = new Y.Doc();
  const costco = L.add(doc, { kind: 'heading', text: 'Costco' });
  L.add(doc, { text: 'Milk', under: costco });
  const safeway = L.add(doc, { kind: 'heading', text: 'Safeway' });
  L.add(doc, { text: 'Bread', under: safeway });
  return { doc, costco, safeway };
}

describe('adding', () => {
  it('an item under a heading goes at the end of that heading’s items, not the end of the list', () => {
    const { doc, costco } = groceries();
    L.add(doc, { text: 'Eggs', under: costco });
    expect(texts(doc)).toEqual(['# Costco', 'Milk', 'Eggs', '# Safeway', 'Bread']);
  });
  it('with no heading, or one that is gone, an item goes last; a new heading always goes last', () => {
    const { doc } = groceries();
    L.add(doc, { text: 'Stamps' });
    L.add(doc, { text: 'Gum', under: 'not-there' });
    L.add(doc, { kind: 'heading', text: 'Pasta Alfredo' });
    expect(texts(doc)).toEqual(['# Costco', 'Milk', '# Safeway', 'Bread', 'Stamps', 'Gum', '# Pasta Alfredo']);
  });
  it('blank text adds nothing, and text is trimmed', () => {
    const doc = new Y.Doc();
    expect(L.add(doc, { text: '   ' })).toBe(null);
    L.add(doc, { text: '  Milk  ' });
    expect(texts(doc)).toEqual(['Milk']);
  });
});

describe('crossing off, editing, deleting', () => {
  it('toggle crosses off and back, and says which', () => {
    const doc = new Y.Doc(), id = L.add(doc, { text: 'Milk' });
    expect(L.toggle(doc, id)).toBe(true);
    expect(L.read(doc)[0].done).toBe(true);
    expect(L.read(doc)[0].doneAt > 0).toBe(true);
    expect(L.toggle(doc, id)).toBe(false);
    expect(L.read(doc)[0]).toMatchObject({ done: false, doneAt: 0 });
  });
  it('a heading can’t be crossed off', () => {
    const { doc, costco } = groceries();
    expect(L.setDone(doc, costco, true)).toBe(false);
  });
  it('renaming keeps the old text when the new one is blank', () => {
    const doc = new Y.Doc(), id = L.add(doc, { text: 'Milk' });
    expect(L.setText(doc, id, ' ')).toBe(false);
    L.setText(doc, id, 'Oat milk');
    expect(texts(doc)).toEqual(['Oat milk']);
  });
  it('deleting a heading keeps its items, under the heading before it; Undo puts it back as it was', () => {
    const { doc, safeway } = groceries();
    const at = L.read(doc).findIndex(e => e.id === safeway), was = L.read(doc)[at];
    L.remove(doc, safeway);
    expect(L.sections(L.read(doc)).map(s => [s.heading?.text, s.items.map(i => i.text)])).toEqual([['Costco', ['Milk', 'Bread']]]);
    L.insertAt(doc, at, was);
    expect(texts(doc)).toEqual(['# Costco', 'Milk', '# Safeway', 'Bread']);
    expect(L.read(doc)[at].id).toBe(safeway);
  });
  it('uncheck all', () => {
    const { doc } = groceries();
    for (const e of L.read(doc)) L.setDone(doc, e.id, true);
    L.uncheckAll(doc);
    expect(L.read(doc).some(e => e.done)).toBe(false);
  });
});

describe('sections, summary, done', () => {
  it('items before the first heading are under no heading', () => {
    const doc = new Y.Doc();
    L.add(doc, { text: 'Stamps' });
    const h = L.add(doc, { kind: 'heading', text: 'Costco' });
    L.add(doc, { text: 'Milk', under: h });
    const s = L.sections(L.read(doc));
    expect(s.map(x => x.heading?.text ?? null)).toEqual([null, 'Costco']);
  });
  it('a list is done when it had something on it and all of it is crossed off; headings don’t count', () => {
    const { doc } = groceries();
    expect(L.isDone(L.read(doc))).toBe(false);
    for (const e of L.read(doc)) if (e.kind === 'item') L.setDone(doc, e.id, true);
    expect(L.isDone(L.read(doc))).toBe(true);
    expect(L.isDone([])).toBe(false);
    expect(L.isDone(L.read(groceries().doc).filter(e => e.kind === 'heading'))).toBe(false);
  });
  it('the summary counts items, previews what is left, and holds the words for search', () => {
    const { doc } = groceries();
    L.setDone(doc, L.read(doc).find(e => e.text === 'Milk').id, true);
    expect(L.summary(L.read(doc))).toEqual({ total: 2, left: 1, preview: ['Bread'], text: 'Costco · Milk · Safeway · Bread' });
  });
  it('the usual items are the headings and items, none crossed off, and fill a new list the same way', () => {
    const { doc } = groceries();
    for (const e of L.read(doc)) L.setDone(doc, e.id, true);
    const usual = L.usualOf(L.read(doc));
    expect(usual).toEqual([{ kind: 'heading', text: 'Costco' }, { kind: 'item', text: 'Milk' }, { kind: 'heading', text: 'Safeway' }, { kind: 'item', text: 'Bread' }]);
    const next = new Y.Doc();
    expect(L.fill(next, usual)).toBe(4);
    expect(texts(next)).toEqual(['# Costco', 'Milk', '# Safeway', 'Bread']);
  });
  it('two devices editing the same list merge (the reason lists are Yjs documents)', () => {
    const { doc } = groceries();
    const other = new Y.Doc();
    Y.applyUpdate(other, Y.encodeStateAsUpdate(doc));
    L.add(doc, { text: 'Eggs' });
    L.setDone(other, L.read(other).find(e => e.text === 'Milk').id, true);
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(other));
    Y.applyUpdate(other, Y.encodeStateAsUpdate(doc));
    expect(texts(doc)).toEqual(texts(other));
    expect(texts(doc)).toEqual(['# Costco', 'Milk ✓', '# Safeway', 'Bread', 'Eggs']);
  });
});

describe('suggestions from past items', () => {
  const past = [
    { key: 'paper towels', text: 'Paper towels', count: 5, last: 1 },
    { key: 'parmesan', text: 'Parmesan', count: 2, last: 9 },
    { key: 'pasta', text: 'Pasta', count: 2, last: 3 },
    { key: 'whole milk', text: 'Whole milk', count: 9, last: 2 },
    { key: 'jalapenos', text: 'Jalapeños', count: 1, last: 1 },
  ];
  it('starts of names first, then starts of words, the most used first', () => {
    expect(L.suggest(past, 'pa').map(p => p.text)).toEqual(['Paper towels', 'Parmesan', 'Pasta']);
    expect(L.suggest(past, 'mi').map(p => p.text)).toEqual(['Whole milk']);
  });
  it('skips what is already on the list, and what was typed exactly', () => {
    expect(L.suggest(past, 'pa', ['paper TOWELS']).map(p => p.text)).toEqual(['Parmesan', 'Pasta']);
    expect(L.suggest(past, 'pasta').map(p => p.text)).toEqual([]);
  });
  it('ignores accents and case, and stops at the limit', () => {
    expect(L.suggest(past, 'JALAP').map(p => p.text)).toEqual(['Jalapeños']);
    expect(L.suggest(past, 'p', [], 2).length).toBe(2);
    expect(L.suggest(past, '   ')).toEqual([]);
  });
});

describe('prefs', () => {
  const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
  it('defaults: cross off, trash when done, usual items and suggestions on', () => {
    const s = mem();
    expect([pref('checked', s), pref('done', s), pref('usual', s), pref('suggest', s)]).toEqual(['cross', 'trash', true, true]);
  });
  it('keeps only the allowed choices', () => {
    const s = mem();
    expect(setPref('checked', 'hide', s)).toBe(true);
    expect(setPref('checked', 'explode', s)).toBe(false);
    expect(setPref('suggest', false, s)).toBe(true);
    expect([pref('checked', s), pref('suggest', s)]).toEqual(['hide', false]);
  });
});

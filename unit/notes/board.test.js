// Unit tests for the new Notes (N4): what is inside a board (src/notes/board.js) and the pen (ink.js)
import { describe, it, expect } from '../expect.js';
import * as Y from 'yjs';
import * as B from '../../src/notes/board.js';
import { strokePath, strokeWidth, touches, strokeBox } from '../../src/notes/ink.js';

const fresh = () => new Y.Doc();

describe('items on a board', () => {
  it('are added with an id and a place in the stack, read bottom first, and kept on the board', () => {
    const doc = fresh();
    const a = B.add(doc, { type: 'sticky', color: 'yellow', x: 100, y: 100, w: 260, h: 260, text: 'Plants' });
    const b = B.add(doc, { type: 'text', x: 9999, y: -5000, w: 400, text: 'Title', size: 'h1' });
    expect(B.add(doc, { type: 'rocket' })).toBe(null);
    const items = B.read(doc);
    expect(items.map(i => i.id)).toEqual([a, b]);
    expect(items[1].z > items[0].z).toBe(true);
    expect([items[1].x <= B.W, items[1].y >= -B.H]).toEqual([true, true]);
  });
  it('move, update, bring to front, remove', () => {
    const doc = fresh();
    const a = B.add(doc, { type: 'sticky', x: 100, y: 100, w: 260, h: 260 });
    const s = B.add(doc, { type: 'stroke', pts: [10, 10, 50, 20, 20, 50], c: 'ink', s: 10 });
    B.move(doc, [a, s], 50, -10);
    const [ia, is] = [B.read(doc).find(i => i.id === a), B.read(doc).find(i => i.id === s)];
    expect([ia.x, ia.y]).toEqual([150, 90]);
    expect(is.pts).toEqual([60, 0, 50, 70, 10, 50]);
    B.toFront(doc, a);
    expect(B.read(doc).at(-1).id).toBe(a);
    B.update(doc, a, { color: 'pink', id: 'nope' });
    expect(B.read(doc).find(i => i.id === a).color).toBe('pink');
    B.remove(doc, [a, s]);
    expect(B.boardIsEmpty(doc)).toBe(true);
  });
  it('two people moving two different notes at once both win (one map per item)', () => {
    const doc = fresh();
    const a = B.add(doc, { type: 'sticky', x: 0, y: 0, w: 260, h: 260 }), b = B.add(doc, { type: 'sticky', x: 500, y: 0, w: 260, h: 260 });
    const other = fresh();
    Y.applyUpdate(other, Y.encodeStateAsUpdate(doc));
    B.move(doc, [a], 100, 0);
    B.move(other, [b], 0, 100);
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(other)); Y.applyUpdate(other, Y.encodeStateAsUpdate(doc));
    const pos = d => B.read(d).map(i => [i.x, i.y]);
    expect(pos(doc)).toEqual([[100, 0], [500, 100]]);
    expect(pos(other)).toEqual(pos(doc));
  });
  it('the summary is the words on it, top to bottom', () => {
    const doc = fresh();
    B.addMany(doc, [{ type: 'sticky', x: 0, y: 500, w: 260, h: 260, text: 'Second' }, { type: 'text', x: 0, y: 50, w: 400, text: 'First\nline' }, { type: 'shape', shape: 'rect', x: 0, y: 0, w: 10, h: 10 }]);
    expect(B.boardSummary(doc)).toEqual({ preview: ['First line', 'Second'], text: 'First line · Second', total: 0, left: 0 });
  });
});

describe('templates', () => {
  it('the five from Slides, plus blank, in the reader’s words', () => {
    expect(B.TEMPLATES.map(x => x.id)).toEqual(['blank', 'brainstorm', 'kwl', 'venn', 'tchart', 'parking']);
    const kwl = B.templateItems('kwl', s => s.toUpperCase());
    expect(kwl.filter(i => i.type === 'sticky').length).toBe(3);
    expect(kwl.find(i => i.type === 'text').text).toBe('KWL CHART: …');
    for (const id of ['brainstorm', 'kwl', 'venn', 'tchart', 'parking']) for (const i of B.templateItems(id)) {
      const b = B.boxOf(i);
      expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= B.W && b.y + b.h <= B.H).toBe(true);
    }
  });
});

describe('flipping', () => {
  const page = { type: 'doc', content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Bring' }] },
    { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: true }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Permission slips' }] }] }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Lunches' }] },
    { type: 'paragraph', content: [] },
  ] };
  it('a page becomes labels and sticky notes in rows', () => {
    const items = B.boardFromPage(page, 'Field trip');
    expect(items.map(i => [i.type, i.text])).toEqual([['text', 'Field trip'], ['text', 'Bring'], ['sticky', 'Permission slips'], ['sticky', 'Lunches']]);
    expect(items[2].y).toBe(items[3].y);
  });
  it('a board becomes headings and a bulleted list, top to bottom', () => {
    const json = B.pageFromBoard([{ type: 'sticky', x: 300, y: 400, text: 'B' }, { type: 'text', x: 0, y: 10, text: 'Title', size: 'h1' }, { type: 'sticky', x: 0, y: 400, text: 'A' }]);
    expect(json.content.map(n => n.type)).toEqual(['heading', 'bulletList']);
    expect(json.content[1].content.map(li => li.content[0].content[0].text)).toEqual(['A', 'B']);
    expect(B.pageFromBoard([]).content).toEqual([{ type: 'paragraph' }]);
  });
});

describe('the pen (as in Slides)', () => {
  const s = { pts: [0, 0, 50, 100, 0, 50, 200, 0, 50], s: 10, c: 'ink' };
  it('draws a smooth path whose width follows the pressure', () => {
    expect(strokePath(s.pts)).toBe('M0,0 Q100,0 150,0 L200,0');
    expect(strokeWidth(s)).toBeCloseTo(10, 5);
    expect(strokeWidth({ ...s, pts: [0, 0, 100] })).toBeCloseTo(14.5, 5);
  });
  it('the eraser touches what it reaches; the box fits the stroke', () => {
    expect(touches(s, 100, 8, 5)).toBe(true);
    expect(touches(s, 100, 40, 5)).toBe(false);
    expect(strokeBox(s)).toEqual({ x: -5, y: -5, w: 210, h: 10 });
  });
});

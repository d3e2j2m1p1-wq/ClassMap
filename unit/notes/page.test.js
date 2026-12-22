// Unit tests for the new Notes (N2): reading a page without the editor (src/notes/page.js). The pages
// are made the way the editor keeps them: Tiptap's schema, through its Yjs binding.
import { describe, it, expect } from '../expect.js';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import { prosemirrorJSONToYDoc } from '@tiptap/y-tiptap';
import { pageLines, pageSummary, pageIsEmpty, checklistItems, FIELD } from '../../src/notes/page.js';

const schema = getSchema([StarterKit, TaskList, TaskItem.configure({ nested: true }), TableKit, Image]);
const text = s => ({ type: 'text', text: s });
const p = s => ({ type: 'paragraph', content: s ? [text(s)] : [] });
const task = (s, checked = false, sub) => ({ type: 'taskItem', attrs: { checked }, content: [p(s), ...(sub ? [sub] : [])] });
const page = (...content) => prosemirrorJSONToYDoc(schema, { type: 'doc', content }, FIELD);

const subPlan = () => page(
  { type: 'heading', attrs: { level: 2 }, content: [text('Period 2: Algebra I')] },
  { type: 'paragraph', content: [text('Systems of '), { type: 'text', marks: [{ type: 'bold' }], text: 'equations' }, text('.')] },
  { type: 'taskList', content: [task('Take attendance', true), task('Hand out 4.2')] },
  { type: 'table', content: [
    { type: 'tableRow', content: [{ type: 'tableHeader', content: [p('Time')] }, { type: 'tableHeader', content: [p('What')] }] },
    { type: 'tableRow', content: [{ type: 'tableCell', content: [p('9:05')] }, { type: 'tableCell', content: [p('Warm-up')] }] },
  ] },
);

describe('reading a page', () => {
  it('one line per block, with bold and other marks left out', () => {
    expect(pageLines(subPlan()).filter(Boolean)).toEqual(['Period 2: Algebra I', 'Systems of equations.', 'Take attendance', 'Hand out 4.2', 'Time', 'What', '9:05', 'Warm-up']);
  });
  it('the summary: the first three lines for the card, every line for search', () => {
    const s = pageSummary(subPlan());
    expect(s.preview).toEqual(['Period 2: Algebra I', 'Systems of equations.', 'Take attendance']);
    expect(s.text.includes('Warm-up')).toBe(true);
  });
  it('a page with nothing typed is empty; a picture, a table or a word is not', () => {
    expect(pageIsEmpty(page(p(''), p('')))).toBe(true);
    expect(pageIsEmpty(page(p('  ')))).toBe(true);
    expect(pageIsEmpty(page(p('Hi')))).toBe(false);
    expect(pageIsEmpty(page({ type: 'image', attrs: { file: 'abc' } }))).toBe(false);
    expect(pageIsEmpty(subPlan())).toBe(false);
  });
});

describe('a checklist becomes a list', () => {
  it('its items, with what is ticked, and items inside items one level down', () => {
    const json = { type: 'taskList', content: [task('Take attendance', true), task('Worksheets', false, { type: 'taskList', content: [task('Copy 30', true)] }), task('  ')] };
    expect(checklistItems(json)).toEqual([{ text: 'Take attendance', done: true }, { text: 'Worksheets', done: false }, { text: 'Copy 30', done: true }]);
  });
  it('nothing to make from an empty one', () => {
    expect(checklistItems({ type: 'taskList', content: [] })).toEqual([]);
    expect(checklistItems(null)).toEqual([]);
  });
});

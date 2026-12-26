// Unit tests for the new Notes (N6): pages and lists as outlines (what the other ClassMap apps read
// and send), outlines as pages, and backups' Markdown (src/notes/outline.js).
import { describe, it, expect } from '../expect.js';
import * as Y from 'yjs';
import { pageOutline, listOutline, outlineToContent, namesContent, bookContent, outlineMarkdown } from '../../src/notes/outline.js';

// a page the way the editor keeps it (Y.XmlFragment 'page')
function page(build) {
  const doc = new Y.Doc(), f = doc.getXmlFragment('page');
  const el = (name, attrs = {}, kids = []) => { const e = new Y.XmlElement(name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.insert(0, kids); return e; };
  const text = s => { const x = new Y.XmlText(); x.insert(0, s); return x; };
  f.insert(0, build(el, text));
  return doc;
}

describe('a page → an outline', () => {
  it('headings, text, lists (nested, numbered, checklists) and tables', () => {
    const doc = page((el, tx) => [
      el('heading', { level: 1 }, [tx('Sub plan')]),
      el('paragraph', {}, [tx('Period 2, room 14')]),
      el('bulletList', {}, [el('listItem', {}, [el('paragraph', {}, [tx('Warm-up')]), el('bulletList', {}, [el('listItem', {}, [el('paragraph', {}, [tx('5 minutes')])])])])]),
      el('orderedList', {}, [el('listItem', {}, [el('paragraph', {}, [tx('Read pages 4–6')])])]),
      el('taskList', {}, [el('taskItem', { checked: true }, [el('paragraph', {}, [tx('Attendance')])]), el('taskItem', { checked: false }, [el('paragraph', {}, [tx('Exit ticket')])])]),
      el('table', {}, [el('tableRow', {}, [el('tableHeader', {}, [el('paragraph', {}, [tx('Name')])]), el('tableHeader', {}, [el('paragraph', {}, [tx('Seat')])])]), el('tableRow', {}, [el('tableCell', {}, [el('paragraph', {}, [tx('Ana')])]), el('tableCell', {}, [el('paragraph', {}, [tx('B3')])])])]),
      el('paragraph', {}, []),
    ]);
    expect(pageOutline(doc)).toEqual([
      { kind: 'h1', text: 'Sub plan' },
      { kind: 'p', text: 'Period 2, room 14' },
      { kind: 'li', level: 0, ordered: false, text: 'Warm-up' },
      { kind: 'li', level: 1, ordered: false, text: '5 minutes' },
      { kind: 'li', level: 0, ordered: true, text: 'Read pages 4–6' },
      { kind: 'li', level: 0, ordered: false, text: '☑ Attendance' },
      { kind: 'li', level: 0, ordered: false, text: '☐ Exit ticket' },
      { kind: 'table', rows: [['Name', 'Seat'], ['Ana', 'B3']] },
    ]);
  });
  it('a list: headings and items, crossed off or not', () => {
    expect(listOutline([{ kind: 'heading', text: 'Costco' }, { kind: 'item', text: 'Milk', done: true }, { kind: 'item', text: 'Eggs', done: false }, { kind: 'item', text: ' ' }]))
      .toEqual([{ kind: 'h2', text: 'Costco' }, { kind: 'li', level: 0, ordered: false, text: '☑ Milk' }, { kind: 'li', level: 0, ordered: false, text: '☐ Eggs' }]);
  });
});

describe('an outline → a page', () => {
  it('back into the editor’s blocks, lists nested and checklists kept', () => {
    const c = outlineToContent([
      { kind: 'h2', text: 'Slide one' },
      { kind: 'li', level: 0, text: 'First' },
      { kind: 'li', level: 1, text: 'Inside' },
      { kind: 'li', level: 0, text: 'Second' },
      { kind: 'li', level: 0, text: '☑ Done' },
      { kind: 'p', text: 'Two\nlines' },
      { kind: 'table', rows: [['A', 'B'], ['1']] },
    ]);
    expect(c.map(n => n.type)).toEqual(['heading', 'bulletList', 'taskList', 'paragraph', 'paragraph', 'table']);
    expect(c[1].content.length).toBe(2);
    expect(c[1].content[0].content[1].type).toBe('bulletList');
    expect(c[1].content[0].content[1].content[0].content[0].content[0].text).toBe('Inside');
    expect(c[2].content[0].attrs.checked).toBe(true);
    expect(c[5].content[1].content.length).toBe(2);
    expect(c[5].content[0].content[0].type).toBe('tableHeader');
  });
  it('a class list as a checklist or a list of names; a book with its cover', () => {
    const todo = namesContent({ title: 'Period 2', names: ['Ana', 'Ben', ''] }, 'todo');
    expect([todo[0].type, todo[1].type, todo[1].content.length]).toEqual(['heading', 'taskList', 2]);
    expect(namesContent({ title: '', names: ['Ana'] }, 'text')[0].type).toBe('bulletList');
    const book = bookContent({ title: 'Frog and Toad', authors: ['Arnold Lobel'], level: 'K', pages: 64 }, 'f1', { by: 'by {}' });
    expect(book.map(n => n.type)).toEqual(['heading', 'paragraph', 'image', 'paragraph', 'paragraph']);
    expect(book[1].content[0].text).toBe('by Arnold Lobel');
    expect(book[2].attrs.file).toBe('f1');
  });
});

describe('backups: a page as Markdown', () => {
  it('headings under the name, checklists as [x], tables', () => {
    const md = outlineMarkdown('Sub plan', [{ kind: 'h2', text: 'Morning' }, { kind: 'li', level: 0, text: '☑ Attendance' }, { kind: 'li', level: 1, text: 'Ana' }, { kind: 'table', rows: [['Name', 'Seat'], ['Ana', 'B3']] }]);
    expect(md).toBe('# Sub plan\n\n### Morning\n\n- [x] Attendance\n  - Ana\n| Name | Seat |\n| --- | --- |\n| Ana | B3 |\n');
  });
});

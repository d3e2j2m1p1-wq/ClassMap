// Unit tests for the new Notes (N7): reading the old Notes' (AFFiNE's) pages, whiteboards, folders
// and favorites (src/notes/affine.js), with pretend notebooks built the way it keeps them.
import { describe, it, expect } from '../expect.js';
import * as A from '../../src/notes/affine.js';
import { W, H } from '../../src/notes/board.js';
import { sampleNotebook } from '../../tests/affine-fixture.js';

const nb = sampleNotebook();
const ctx = { file: k => (k === 'img1' ? 'f-new' : null), link: id => (id === 'p2' ? '#/open/n2' : null), title: id => (id === 'p2' ? 'Seating ideas' : '') };

describe('a notebook', () => {
  it('its pages, folders (the top one), favorites and doc properties', () => {
    const info = A.workspaceInfo(nb.docs.ws1);
    expect(info.name).toBe('My notes');
    expect(info.pages.map(p => [p.id, p.title, !!p.trash])).toEqual([['p1', 'Sub plan', false], ['p2', 'Seating ideas', false], ['p3', 'Old stuff', true], ['p4', 'Lesson plan', false]]);
    const tops = A.topFolders(A.tableRows(nb.docs.db$folders));
    expect([tops.get('p1'), tops.get('p2'), tops.get('p4'), tops.get('p3')]).toEqual(['Science', 'Science', 'Templates', undefined]);
    expect([...A.favoriteIds(A.tableRows(nb.docs['userdata$__local__$favorite']))]).toEqual(['p1']);
    expect(A.docProps(A.tableRows(nb.docs.db$docProperties)).get('p2').primaryMode).toBe('edgeless');
  });
});

describe('a page’s writing', () => {
  it('headings, marks, nested lists, checklists, numbers, quotes, tables, pictures, rules and links to pages', () => {
    const c = A.pageContent(nb.docs.p1, ctx);
    expect(c.map(n => n.type)).toEqual(['heading', 'paragraph', 'bulletList', 'taskList', 'orderedList', 'blockquote', 'table', 'image', 'paragraph', 'horizontalRule', 'paragraph']);
    expect(c[0]).toEqual({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Period 2' }] });
    expect(c[1].content).toEqual([{ type: 'text', text: 'Start with ' }, { type: 'text', text: 'the war', marks: [{ type: 'bold' }] }, { type: 'text', text: 'm-up' }]);
    expect(c[2].content.length).toBe(2);
    expect(c[2].content[0].content[1].content[0].content[0].content[0].text).toBe('5 minutes');
    expect(c[3].content.map(i => [i.attrs.checked, i.content[0].content[0].text])).toEqual([[true, 'Attendance'], [false, 'Exit ticket']]);
    expect(c[6].content.map(r => r.content.map(cell => cell.content[0].content[0].text))).toEqual([['Name', 'Seat'], ['Ana', 'B3']]);
    expect(c[6].content[0].content[0].type).toBe('tableHeader');
    expect(c[7].attrs).toEqual({ file: 'f-new', alt: 'The room' });
    expect(c[10].content[1]).toEqual({ type: 'text', text: 'Seating ideas', marks: [{ type: 'link', attrs: { href: '#/open/n2' } }] });
    expect([...A.pictureKeys(nb.docs.p1)]).toEqual(['img1']);
    expect(A.pageTitle(nb.docs.p1)).toBe('Sub plan');
  });
  it('a whiteboard’s page keeps the writing shown as a document only', () => {
    expect(A.pageContent(nb.docs.p2, ctx).map(n => n.content[0].text)).toEqual(['Notes beside the board']);
  });
});

describe('a whiteboard', () => {
  it('sticky notes, shapes with their words, pen, arrows, text and pictures, fitted to the board', () => {
    const items = A.boardItems(nb.docs.p2, ctx);
    const by = t => items.filter(i => i.type === t);
    expect(by('sticky').map(s => [s.color, s.text])).toEqual([['yellow', 'Groups of four'], ['blue', 'Quiet corner']]);
    expect(by('shape').map(s => s.shape)).toEqual(['rect', 'arrow']);
    expect(by('shape')[0].color).toBe('teal');
    expect(by('stroke').length).toBe(1);
    expect(by('stroke')[0].c).toBe('coral');
    expect(by('text').map(t => t.text).sort()).toEqual(['Front of the room', 'Library']);
    expect(by('image')[0].file).toBe('f-new');
    for (const i of items) {
      const xs = i.type === 'stroke' ? i.pts.filter((_, k) => k % 3 === 0) : [i.x, i.x + (i.w || 0)];
      const ys = i.type === 'stroke' ? i.pts.filter((_, k) => k % 3 === 1) : [i.y];
      expect(Math.min(...xs) >= 0 && Math.max(...xs) <= W && Math.min(...ys) >= 0 && Math.max(...ys) <= H).toBe(true);
    }
    // the arrow starts at the right middle of the Library box
    const box = by('shape')[0], arrow = by('shape')[1];
    expect(Math.abs(arrow.x - (box.x + box.w)) <= 1 && Math.abs(arrow.y - (box.y + box.h / 2)) <= 1).toBe(true);
  });
  it('a page with nothing on its whiteboard has no board items', () => {
    expect(A.boardItems(nb.docs.p4, ctx)).toEqual([]);
  });
});

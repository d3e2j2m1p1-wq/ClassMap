// Pretend notebooks from the old Notes (the AFFiNE fork), built the way it keeps them: BlockSuite
// pages as Yjs documents, its tables (folders, doc properties, favorites), pictures as blobs.
// Used by unit/notes/affine.test.js (in Node) and tests/notes-n7.spec.js (in the browser, which then
// writes them into IndexedDB 'local:workspace:<id>' the way AFFiNE's web storage does).
import * as Y from 'yjs';
export { Y };

// one BlockSuite page: blocks(add) gets add(id, flavour, props, children) and returns the root's id
export function bsPage(build) {
  const doc = new Y.Doc(), blocks = doc.getMap('blocks');
  const add = (id, flavour, props = {}, children = []) => {
    const m = new Y.Map();
    blocks.set(id, m);
    m.set('sys:id', id); m.set('sys:flavour', flavour); m.set('sys:version', 1);
    const kids = new Y.Array(); m.set('sys:children', kids); kids.insert(0, children);
    for (const [k, v] of Object.entries(props)) {
      if (v && typeof v === 'object' && v.text !== undefined) {           // { text: 'words', marks: [[from, to, attrs]] }
        const t = new Y.Text(); m.set('prop:' + k, t); t.insert(0, v.text);
        for (const [a, b, attrs] of v.marks || []) t.format(a, b - a, attrs);
      } else m.set('prop:' + k, v);
    }
    return m;
  };
  build(add);
  return doc;
}
// the whiteboard's drawings: elements as AFFiNE keeps them (a boxed Y.Map in 'prop:elements')
export function addSurface(add, id, elements) {
  const s = add(id, 'affine:surface', {});
  const box = new Y.Map(); s.set('prop:elements', box);
  box.set('type', '$blocksuite:internal:native$');
  const value = new Y.Map(); box.set('value', value);
  for (const [eid, props] of Object.entries(elements)) {
    const m = new Y.Map(); value.set(eid, m);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'text') { const t = new Y.Text(); m.set(k, t); t.insert(0, v); } else m.set(k, v);
    }
  }
  return s;
}
// a table of the notebook's database: one Map per row
export function table(rows) {
  const doc = new Y.Doc();
  for (const [key, row] of Object.entries(rows)) { const m = doc.getMap(key); for (const [k, v] of Object.entries(row)) m.set(k, v); }
  return doc;
}
export function root(name, pages) {
  const doc = new Y.Doc(), meta = doc.getMap('meta');
  meta.set('name', name);
  const arr = new Y.Array(); meta.set('pages', arr);
  arr.insert(0, pages.map(p => { const m = new Y.Map(); for (const [k, v] of Object.entries(p)) m.set(k, v); return m; }));
  return doc;
}
export const update = doc => Y.encodeStateAsUpdate(doc);

// The notebook the tests bring over: a sub plan (writing of every kind, a picture, a link), a
// whiteboard, a page in the trash, a starter template, and folders and a favorite
export function sampleNotebook() {
  const subPlan = bsPage(add => {
    add('pg', 'affine:page', { title: { text: 'Sub plan' } }, ['n1', 'surf']);
    add('n1', 'affine:note', { displayMode: 'both', xywh: '[0,0,800,600]', background: '--affine-note-background-white' },
      ['h', 'p1', 'l1', 'l3', 't1', 't2', 'o1', 'q', 'tb', 'img', 'hr', 'lk']);
    add('h', 'affine:paragraph', { type: 'h1', text: { text: 'Period 2' } });
    add('p1', 'affine:paragraph', { type: 'text', text: { text: 'Start with the warm-up', marks: [[11, 18, { bold: true }]] } });
    add('l1', 'affine:list', { type: 'bulleted', text: { text: 'Warm-up' } }, ['l2']);
    add('l2', 'affine:list', { type: 'bulleted', text: { text: '5 minutes' } });
    add('l3', 'affine:list', { type: 'bulleted', text: { text: 'Reading' } });
    add('t1', 'affine:list', { type: 'todo', checked: true, text: { text: 'Attendance' } });
    add('t2', 'affine:list', { type: 'todo', checked: false, text: { text: 'Exit ticket' } });
    add('o1', 'affine:list', { type: 'numbered', text: { text: 'Pages 4 to 6' } });
    add('q', 'affine:paragraph', { type: 'quote', text: { text: 'Be kind' } });
    const tb = add('tb', 'affine:table', {});
    tb.set('prop:rows.r1.rowId', 'r1'); tb.set('prop:rows.r1.order', 'a0');
    tb.set('prop:rows.r2.rowId', 'r2'); tb.set('prop:rows.r2.order', 'a1');
    tb.set('prop:columns.c1.columnId', 'c1'); tb.set('prop:columns.c1.order', 'a0');
    tb.set('prop:columns.c2.columnId', 'c2'); tb.set('prop:columns.c2.order', 'a1');
    for (const [k, v] of [['r1:c1', 'Name'], ['r1:c2', 'Seat'], ['r2:c1', 'Ana'], ['r2:c2', 'B3']]) { const t = new Y.Text(); tb.set(`prop:cells.${k}.text`, t); t.insert(0, v); }
    add('img', 'affine:image', { sourceId: 'img1', caption: 'The room' });
    add('hr', 'affine:divider', {});
    add('lk', 'affine:paragraph', { type: 'text', text: { text: 'See  for the plan', marks: [[4, 5, { reference: { type: 'LinkedPage', pageId: 'p2' } }]] } });
    addSurface(add, 'surf', {});
  });
  const board = bsPage(add => {
    add('pg', 'affine:page', { title: { text: 'Seating ideas' } }, ['s1', 's2', 'surf', 'nd']);
    add('nd', 'affine:note', { displayMode: 'doc', xywh: '[0,0,800,100]' }, ['np']);
    add('np', 'affine:paragraph', { type: 'text', text: { text: 'Notes beside the board' } });
    add('s1', 'affine:note', { displayMode: 'edgeless', xywh: '[0,0,220,92]', background: '--affine-note-background-yellow' }, ['s1p']);
    add('s1p', 'affine:paragraph', { type: 'text', text: { text: 'Groups of four' } });
    add('s2', 'affine:note', { displayMode: 'edgeless', xywh: '[300,0,220,92]', background: { light: '#84cfff', dark: '#2b6b99' } }, ['s2p']);
    add('s2p', 'affine:paragraph', { type: 'text', text: { text: 'Quiet corner' } });
    const surf = addSurface(add, 'surf', {
      e1: { type: 'shape', shapeType: 'rect', xywh: '[0,200,400,200]', filled: false, strokeColor: '--affine-palette-line-blue', strokeWidth: 4, strokeStyle: 'solid', text: 'Library', fontSize: 24 },
      e2: { type: 'brush', xywh: '[500,200,100,100]', points: [[0, 0, 0.5], [50, 50, 0.5], [100, 100, 0.5]], color: '--affine-palette-line-red', lineWidth: 6 },
      e3: { type: 'connector', xywh: '[0,0,0,0]', source: { id: 'e1', position: [1, 0.5] }, target: { position: [600, 300] }, rearEndpointStyle: 'Arrow', stroke: '--affine-palette-line-black', strokeWidth: 2 },
      e4: { type: 'text', xywh: '[0,450,300,40]', text: 'Front of the room', fontSize: 32 },
    });
    add('bimg', 'affine:image', { sourceId: 'img1', xywh: '[700,0,200,150]' });
    surf.get('sys:children').insert(0, ['bimg']);
  });
  const trashed = bsPage(add => { add('pg', 'affine:page', { title: { text: 'Old stuff' } }, ['n']); add('n', 'affine:note', { displayMode: 'both' }, ['p']); add('p', 'affine:paragraph', { type: 'text', text: { text: 'Gone soon' } }); });
  const template = bsPage(add => { add('pg', 'affine:page', { title: { text: 'Lesson plan' } }, ['n']); add('n', 'affine:note', { displayMode: 'both' }, ['p']); add('p', 'affine:paragraph', { type: 'h2', text: { text: 'Objective' } }); });
  return {
    id: 'ws1',
    docs: {
      ws1: root('My notes', [
        { id: 'p1', title: 'Sub plan', createDate: 1700000000000, updatedDate: 1700000500000 },
        { id: 'p2', title: 'Seating ideas', createDate: 1700000100000 },
        { id: 'p3', title: 'Old stuff', createDate: 1700000200000, trash: true, trashDate: 1700000300000 },
        { id: 'p4', title: 'Lesson plan', createDate: 1700000050000 },
      ]),
      p1: subPlan, p2: board, p3: trashed, p4: template,
      db$folders: table({
        f1: { id: 'f1', parentId: null, type: 'folder', data: 'Science', index: 'a0' },
        f3: { id: 'f3', parentId: 'f1', type: 'folder', data: 'Unit 2', index: 'a1' },
        f2: { id: 'f2', parentId: null, type: 'folder', data: 'Templates', index: 'a2' },
        x1: { id: 'x1', parentId: 'f1', type: 'doc', data: 'p1', index: 'a0' },
        x2: { id: 'x2', parentId: 'f3', type: 'doc', data: 'p2', index: 'a0' },
        x4: { id: 'x4', parentId: 'f2', type: 'doc', data: 'p4', index: 'a0' },
        gone: { id: 'gone', parentId: 'f1', type: 'doc', data: 'p3', index: 'a3', $$DELETED: true },
      }),
      db$docProperties: table({ p2: { id: 'p2', primaryMode: 'edgeless' }, p4: { id: 'p4', isTemplate: true } }),
      'userdata$__local__$favorite': table({ 'doc:p1': { key: 'doc:p1', index: 'a0' } }),
    },
  };
}
export function secondNotebook() {
  const page = bsPage(add => { add('pg', 'affine:page', { title: { text: 'Club ideas' } }, ['n']); add('n', 'affine:note', { displayMode: 'both' }, ['p']); add('p', 'affine:paragraph', { type: 'text', text: { text: 'Chess on Fridays' } }); });
  return { id: 'ws2', docs: { ws2: root('Club', [{ id: 'c1', title: 'Club ideas', createDate: 1700000000000 }]), c1: page } };
}

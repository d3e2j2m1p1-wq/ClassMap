// Unit tests for the new Notes (N5): live boards' rules (src/notes/live/rules.js). What guests may
// do, and the host's device putting back what a guest wasn't allowed to change.
import { describe, it, expect } from '../expect.js';
import * as Y from 'yjs';
import * as B from '../../src/notes/board.js';
import { guestMay, guestTools, stamp, Watch, guard, applyGuard, waitingGroups, approve, reject, copyBoard, mirror, keptItems } from '../../src/notes/live/rules.js';

const GUEST = { me: 'ben00000', name: 'Ben' };
const sync = (from, to, origin) => Y.applyUpdate(to, Y.encodeStateAsUpdate(from, Y.encodeStateVector(to)), origin);
// a host board, a guest's copy of it, and the host checking what the guest sends
function pair(mode = 'approve', more = {}) {
  const host = new Y.Doc(), guest = new Y.Doc();
  const sticky = B.add(host, { type: 'sticky', color: 'yellow', x: 100, y: 100, w: 260, h: 260, text: 'Teacher’s note' });
  sync(host, guest);
  const LINK = { link: true };
  const watch = new Watch(host, o => o === LINK);
  const send = (offline = false) => {
    sync(guest, host, LINK);
    const answer = guard(watch.take(), { guest: GUEST.me, name: GUEST.name, mode, locked: false, offline, ...more });
    applyGuard(host, answer, 'guard');
    sync(host, guest);
    return answer;
  };
  return { host, guest, sticky, send };
}

describe('what a guest may do', () => {
  it('in edit mode: anything; with approval: only what they added that still waits; locked: nothing', () => {
    const mine = { id: 'a', by: GUEST.me, wait: true }, theirs = { id: 'b' };
    expect([guestMay(theirs, { ...GUEST, mode: 'edit' }), guestMay(mine, { ...GUEST, mode: 'edit' })]).toEqual([true, true]);
    expect([guestMay(theirs, { ...GUEST, mode: 'approve' }), guestMay(mine, { ...GUEST, mode: 'approve' })]).toEqual([false, true]);
    expect(guestMay(theirs, { ...GUEST, mode: 'edit', offline: true })).toBe(false);
    expect(guestMay(mine, { ...GUEST, mode: 'edit', locked: true })).toBe(false);
    expect(guestTools({ mode: 'edit' })).toBe(null);
    expect(guestTools({ mode: 'stickies' })).toEqual(['select', 'sticky']);
    expect(guestTools({ mode: 'edit', locked: true })).toEqual([]);
  });
  it('stamps who added a thing, and whether it waits (and if it was added offline)', () => {
    expect(stamp({ type: 'sticky' }, { ...GUEST, mode: 'edit' })).toEqual({ type: 'sticky', by: GUEST.me, byName: 'Ben' });
    expect(stamp({ type: 'sticky' }, { ...GUEST, mode: 'approve' }).wait).toBe(true);
    expect(stamp({ type: 'sticky' }, { ...GUEST, mode: 'edit', offline: true })).toEqual({ type: 'sticky', by: GUEST.me, byName: 'Ben', wait: true, off: true });
  });
});

describe('the host checks every change a guest sends', () => {
  it('with approval: a new thing waits with their name; moving or deleting the teacher’s note is put back', () => {
    const { host, guest, sticky, send } = pair('approve');
    const added = B.add(guest, { type: 'stroke', pts: [10, 10, 50, 40, 40, 50], c: 'ink', s: 10 });
    B.move(guest, [sticky], 500, 0);
    const a = send();
    expect(a.restore.length).toBe(1);
    const items = Object.fromEntries(B.read(host).map(i => [i.id, i]));
    expect(items[sticky].x).toBe(100);
    expect([items[added].by, items[added].byName, items[added].wait]).toEqual([GUEST.me, 'Ben', true]);
    B.remove(guest, sticky);
    send();
    expect(B.read(host).some(i => i.id === sticky)).toBe(true);
    expect(B.read(guest).find(i => i.id === sticky).text).toBe('Teacher’s note');
  });
  it('a guest may change or remove their own waiting thing, but not let it in themselves', () => {
    const { host, guest, send } = pair('approve');
    const id = B.add(guest, { type: 'sticky', x: 0, y: 0, w: 260, h: 260, text: 'Mine', by: GUEST.me, byName: 'Ben', wait: true });
    send();
    B.update(guest, id, { text: 'Mine, better' });
    send();
    expect(B.read(host).find(i => i.id === id).text).toBe('Mine, better');
    B.itemsOf(guest).get(id).delete('wait');
    send();
    expect(B.read(host).find(i => i.id === id).wait).toBe(true);
    B.remove(guest, id);
    send();
    expect(B.read(host).some(i => i.id === id)).toBe(false);
  });
  it('in edit mode changes go straight in; offline additions still wait, marked as offline', () => {
    const { host, guest, sticky, send } = pair('edit');
    B.move(guest, [sticky], 40, 0);
    const now = B.add(guest, { type: 'sticky', x: 0, y: 0, w: 260, h: 260, text: 'Now' });
    send();
    const h = Object.fromEntries(B.read(host).map(i => [i.id, i]));
    expect([h[sticky].x, h[now].wait, h[now].by]).toEqual([140, undefined, GUEST.me]);
    const later = B.add(guest, { type: 'sticky', x: 0, y: 0, w: 260, h: 260, text: 'On the bus' });
    send(true);
    const l = B.read(host).find(i => i.id === later);
    expect([l.wait, l.off, l.byName]).toEqual([true, true, 'Ben']);
  });
  it('sticky notes only: a drawing doesn’t stay; a locked board takes nothing', () => {
    const p = pair('stickies');
    const pen = B.add(p.guest, { type: 'stroke', pts: [1, 1, 50, 9, 9, 50], c: 'ink', s: 5 });
    const note = B.add(p.guest, { type: 'sticky', x: 0, y: 0, w: 260, h: 260, text: 'Idea' });
    p.send();
    expect(B.read(p.host).map(i => i.id).includes(pen)).toBe(false);
    expect(B.read(p.host).find(i => i.id === note).wait).toBe(true);
    const q = pair('edit', { locked: true });
    B.add(q.guest, { type: 'sticky', x: 0, y: 0, w: 260, h: 260, text: 'No' });
    q.send();
    expect(B.read(q.host).length).toBe(1);
  });
});

describe('waiting for approval', () => {
  it('one frame per person around what they added; approve keeps the things, reject takes them away', () => {
    const doc = new Y.Doc();
    B.add(doc, { type: 'sticky', x: 100, y: 100, w: 260, h: 260, by: 'a', byName: 'Ana', wait: true });
    B.add(doc, { type: 'sticky', x: 500, y: 300, w: 260, h: 260, by: 'a', byName: 'Ana', wait: true });
    B.add(doc, { type: 'sticky', x: 900, y: 900, w: 260, h: 260, by: 'b', byName: 'Ben', wait: true, off: true });
    B.add(doc, { type: 'sticky', x: 0, y: 0, w: 260, h: 260 });
    const g = waitingGroups(B.read(doc));
    expect(g.map(x => [x.name, x.count, x.off])).toEqual([['Ana', 2, false], ['Ben', 1, true]]);
    expect(g[0].box).toEqual({ x: 100, y: 100, w: 660, h: 460 });
    approve(doc, 'a');
    expect(B.read(doc).filter(i => i.wait).length).toBe(1);
    expect(reject(doc, null)).toBe(1);
    expect(B.read(doc).length).toBe(3);
  });
});

describe('the host’s live copy', () => {
  it('holds only the board, and the note keeps up with it', () => {
    const note = new Y.Doc();
    note.getXmlFragment('page').insert(0, [new Y.XmlText('A page with names on it')]);
    const a = B.add(note, { type: 'sticky', x: 10, y: 10, w: 260, h: 260, text: 'One' });
    const live = new Y.Doc();
    copyBoard(note, live);
    expect(live.getXmlFragment('page').length).toBe(0);
    const stop = mirror(live, note, 'mirror');
    B.update(live, a, { text: 'One, changed' });
    const b = B.add(live, { type: 'text', x: 0, y: 0, w: 400, text: 'Two' });
    expect(B.read(note).map(i => i.text)).toEqual(['One, changed', 'Two']);
    B.remove(live, b);
    expect(B.read(note).length).toBe(1);
    stop();
    expect(keptItems([{ id: 'x', text: 'a', by: 'q', byName: 'Q' }, { id: 'y', wait: true }])).toEqual([{ id: 'x', text: 'a' }]);
  });
});

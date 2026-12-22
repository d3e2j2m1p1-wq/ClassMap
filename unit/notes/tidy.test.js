// Unit tests for the new Notes (N3): stacks, tidy-up and the home screen's sections (src/notes/tidy.js),
// and the choices with their rules (prefs.js)
import { describe, it, expect } from '../expect.js';
import { stacks, staleNotes, homeSections, MONTH, CAPS } from '../../src/notes/tidy.js';
import { pref, setPref, folderNames, setFolderNames, setupDone, markSetupDone } from '../../src/notes/prefs.js';

const NOW = Date.UTC(2026, 11, 21);
let n = 0;
const note = (title, kind = 'page', more = {}) => ({ id: 'n' + n++, title, kind, createdAt: NOW, updatedAt: more.openedAt || NOW, openedAt: NOW, trashedAt: 0, pinned: false, ...more });
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

describe('stacks', () => {
  it('notes of the same kind with the same name (any case or accents) are one stack, newest first', () => {
    const s = stacks([
      note('Sub plan', 'page', { openedAt: NOW - 3 }), note('sub PLAN', 'page', { openedAt: NOW - 1 }), note('Sub plan', 'list', { openedAt: NOW - 2 }),
      note('Café', 'page', { openedAt: NOW - 5 }), note('cafe', 'page', { openedAt: NOW - 4 }), note('', 'page'), note('', 'page'),
    ]);
    expect(s.map(x => [x.top.title, x.notes.length])).toEqual([['', 1], ['', 1], ['sub PLAN', 2], ['Sub plan', 1], ['cafe', 2]]);
  });
});

describe('tidy-up', () => {
  it('finds notes not opened for the months chosen, but never pinned, archived or trashed ones', () => {
    const old = { openedAt: NOW - 4 * MONTH };
    const notes = [note('Old', 'page', old), note('Pinned', 'page', { ...old, pinned: true }), note('Archived', 'page', { ...old, archivedAt: NOW - MONTH }),
      note('Trashed', 'page', { ...old, trashedAt: NOW }), note('Recent', 'page', { openedAt: NOW - 2 * MONTH }), note('Old list', 'list', old)];
    expect(staleNotes(notes, { now: NOW, months: 3 }).map(x => x.title)).toEqual(['Old', 'Old list']);
    expect(staleNotes(notes, { now: NOW, months: 1 }).map(x => x.title)).toEqual(['Old', 'Recent', 'Old list']);
    expect(staleNotes(notes, { now: NOW, months: 6 })).toEqual([]);
  });
});

describe('the home screen’s sections', () => {
  it('pinned first, lists still in progress, then everything else; archived notes leave; stacks fold', () => {
    const notes = [
      note('Groceries', 'list', { total: 3, left: 2, pinned: true }), note('Party', 'list', { total: 0, left: 0 }), note('Done list', 'list', { total: 2, left: 0 }),
      note('Sub plan', 'page'), note('Sub plan', 'page'), note('Put away', 'page', { archivedAt: NOW }),
    ];
    const s = homeSections(notes);
    expect(s.pinned.map(x => x.top.title)).toEqual(['Groceries']);
    expect(s.lists.map(x => x.top.title)).toEqual(['Party']);
    expect(s.recent.map(x => [x.top.title, x.notes.length]).sort()).toEqual([['Done list', 1], ['Sub plan', 2]]);
    expect(homeSections(notes, { useStacks: false }).recent.length).toBe(3);
  });
  it('a section that is turned off leaves; lists in progress then show with Recent', () => {
    const notes = [note('Party', 'list', { total: 1, left: 1 }), note('Page')];
    const s = homeSections(notes, { show: { pinned: true, lists: false, recent: true } });
    expect(s.lists).toEqual([]);
    expect(s.recent.length).toBe(2);
  });
  it('a folder shows only what is in it', () => {
    const notes = [note('A', 'page', { folder: 'Period 2' }), note('B', 'page', { folder: 'Period 3' }), note('C')];
    expect(homeSections(notes, { folder: 'Period 2' }).recent.map(x => x.top.title)).toEqual(['A']);
  });
  it('caps keep a long Recent short (the rest is behind Show all)', () => {
    expect(CAPS).toEqual({ lists: 8, recent: 12 });
  });
});

describe('the choices', () => {
  it('defaults follow the plan’s table', () => {
    const s = mem();
    expect(['showPinned', 'layout', 'stacks', 'checked', 'done', 'trashDays', 'tidy', 'tidyAfter', 'textSize', 'newKind', 'dash', 'folders'].map(k => pref(k, s)))
      .toEqual([true, 'cards', true, 'cross', 'trash', 7, 'ask', 3, 'medium', 'page', true, false]);
  });
  it('numbers come back as numbers, and only allowed ones', () => {
    const s = mem();
    expect(setPref('tidyAfter', 6, s)).toBe(true);
    expect(setPref('tidyAfter', 4, s)).toBe(false);
    expect(setPref('trashDays', 30, s)).toBe(true);
    expect([pref('tidyAfter', s), pref('trashDays', s)]).toEqual([6, 30]);
    expect(s.getItem('cm-notes-trash-days')).toBe('30');    // the same place N0's trash reads
  });
  it('one kind of note always stays on, and the bar never starts a kind that is off', () => {
    const s = mem();
    expect(setPref('kindBoard', false, s)).toBe(true);     // boards (N4) count too
    expect(setPref('kindPage', false, s)).toBe(true);
    expect(setPref('kindList', false, s)).toBe(false);
    expect(pref('newKind', s)).toBe('list');
    setPref('kindPage', true, s); setPref('kindList', false, s); setPref('kindBoard', true, s);
    expect([pref('newKind', s), pref('dash', s)]).toEqual(['page', false]);
  });
  it('folders: names kept once each, in order; the setup is shown once', () => {
    const s = mem();
    expect(setFolderNames(['Period 2', ' period 2 ', 'Period 3', ''], s)).toEqual(['Period 2', 'Period 3']);
    expect(folderNames(s)).toEqual(['Period 2', 'Period 3']);
    expect(setupDone(s)).toBe(false);
    markSetupDone(s);
    expect(setupDone(s)).toBe(true);
  });
});

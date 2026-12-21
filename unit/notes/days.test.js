// Unit tests for the new Notes (N0): when trashed notes are gone for good (src/notes/days.js)
import { describe, it, expect } from '../expect.js';
import { trashDays, goneAt, isExpired, daysLeft, DAY, TRASH_KEY } from '../../src/notes/days.js';

const store = v => ({ getItem: k => (k === TRASH_KEY ? v : null) });
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();

describe('trashDays', () => {
  it('is 7 unless 1, 7 or 30 was chosen', () => {
    expect(trashDays(store(null))).toBe(7);
    expect(trashDays(store('30'))).toBe(30);
    expect(trashDays(store('1'))).toBe(1);
    expect(trashDays(store('5'))).toBe(7);
    expect(trashDays(store('soon'))).toBe(7);
    expect(trashDays({ getItem() { throw new Error('blocked'); } })).toBe(7);
    expect(trashDays(undefined)).toBe(7);
  });
});

describe('the trash clock', () => {
  const note = { trashedAt: at(2026, 12, 20, 9) };
  it('a note is gone 7 days after it was trashed, not before', () => {
    expect(goneAt(note, 7)).toBe(note.trashedAt + 7 * DAY);
    expect(isExpired(note, note.trashedAt + 7 * DAY - 1, 7)).toBe(false);
    expect(isExpired(note, note.trashedAt + 7 * DAY, 7)).toBe(true);
  });
  it('a note that is not in the trash never expires', () => {
    expect(isExpired({ trashedAt: 0 }, Date.now() + 1000 * DAY, 7)).toBe(false);
    expect(daysLeft({ trashedAt: 0 }, Date.now(), 7)).toBe(Infinity);
  });
  it('days left are counted by the calendar', () => {
    expect(daysLeft(note, at(2026, 12, 20, 9), 7)).toBe(7);
    expect(daysLeft(note, at(2026, 12, 26, 8), 7)).toBe(1);   // "tomorrow" on the 26th, at any hour
    expect(daysLeft(note, at(2026, 12, 26, 23), 7)).toBe(1);
    expect(daysLeft(note, at(2026, 12, 27, 7), 7)).toBe(0);   // later today
    expect(daysLeft(note, at(2026, 12, 27, 10), 7)).toBe(0);  // already gone
    expect(daysLeft(note, at(2026, 12, 20, 18), 1)).toBe(1);
  });
});

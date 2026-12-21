// ═══════════════════════════════════════════════
//  The new ClassMap Notes: when trashed notes are gone for good. No browser parts here, so the
//  unit tests (unit/notes) run these in Node.
//    trashDays()                 how long the trash keeps things: 1, 7 or 30 days (7 unless the
//                                person changed it; Settings comes in N3 and writes 'cm-notes-trash-days')
//    goneAt(note, days)          when a trashed note is deleted for good
//    isExpired(note, now, days)  its time is up
//    daysLeft(note, now, days)   whole days left, counted the way people say it: "today" is 0,
//                                "tomorrow" is 1 (by the calendar, not by 24-hour blocks)
// ═══════════════════════════════════════════════
export const TRASH_KEY = 'cm-notes-trash-days';
export const TRASH_CHOICES = [1, 7, 30];
export const DAY = 24 * 60 * 60 * 1000;

export function trashDays(storage = globalThis.localStorage) {
  let v = NaN;
  try { v = Number(storage?.getItem(TRASH_KEY)); } catch { /* storage blocked */ }
  return TRASH_CHOICES.includes(v) ? v : 7;
}

export const goneAt = (note, days) => (note?.trashedAt || 0) + days * DAY;

export const isExpired = (note, now, days) => !!note?.trashedAt && now >= goneAt(note, days);

const midnight = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
export function daysLeft(note, now, days) {
  if (!note?.trashedAt) return Infinity;
  if (isExpired(note, now, days)) return 0;
  return Math.max(0, Math.round((midnight(goneAt(note, days)) - midnight(now)) / DAY));
}

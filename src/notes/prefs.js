// ═══════════════════════════════════════════════
//  The new ClassMap Notes: the choices that change how Notes behaves, kept in this browser.
//  The Settings screen (N3) shows them all; until then, "Checked items" is in each list's ⋯ menu.
//    checked   'cross' (cross off, in place) · 'sink' (cross off and move to the bottom) · 'hide' (vanish)
//    done      what happens when everything on a list is crossed off: 'trash' · 'keep' · 'ask'
//    usual     offer a list's usual items when it starts again: true · false
//    suggest   suggestions from past items while typing: true · false
//    newKind   what the bar on the home screen starts: 'page' · 'list' ("- " first always starts a list)
//  (The trash's days are in days.js.)
// ═══════════════════════════════════════════════
const DEFAULTS = { checked: 'cross', done: 'trash', usual: true, suggest: true, newKind: 'page' };
const CHOICES = { checked: ['cross', 'sink', 'hide'], done: ['trash', 'keep', 'ask'], usual: [true, false], suggest: [true, false], newKind: ['page', 'list'] };
const KEY = name => 'cm-notes-' + name;

export function pref(name, storage = globalThis.localStorage) {
  let raw = null;
  try { raw = storage?.getItem(KEY(name)); } catch { /* blocked */ }
  const v = raw === 'true' ? true : raw === 'false' ? false : raw;
  return CHOICES[name]?.includes(v) ? v : DEFAULTS[name];
}
export function setPref(name, value, storage = globalThis.localStorage) {
  if (!CHOICES[name]?.includes(value)) return false;
  try { storage?.setItem(KEY(name), String(value)); return true; } catch { return false; }
}

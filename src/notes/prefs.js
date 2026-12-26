// ═══════════════════════════════════════════════
//  The new ClassMap Notes: every choice that changes how Notes behaves, kept in this browser
//  ('cm-notes-<name>'). The Settings screen (settings.js) shows them all, grouped as in the plan;
//  the first-run setup asks the starred ones. A choice is added only when reasonable people want
//  opposite things. Language, light or dark and the colour themes stay in ClassMap's "Make it yours".
//
//  Home       showPinned, showLists, showRecent · layout ('cards' | 'rows') · stacks
//  Lists      checked* ('cross' | 'sink' | 'hide') · done* ('trash' | 'keep' | 'ask') · usual · suggest
//  Trash      trashDays (1 | 7 | 30, kept under its own name from N0: days.js)
//  Tidy-up    tidy* ('off' | 'ask' | 'auto') · tidyAfter (1 | 3 | 6 months)
//  Writing    textSize ('small' | 'medium' | 'large') · newKind* ('page' | 'list') · dash (the "- " shortcut)
//  Kinds      kindPage, kindList, kindBoard (one of them always stays on; boards from N4)
//  Live       liveEdit ('approve' | 'anyone': what guests on a live board can do, to start with) · cursors
//  Folders    folders (off: no folders anywhere)
//  Saving     drive (a copy in Google Drive; drive.js)
// ═══════════════════════════════════════════════
import { TRASH_KEY, TRASH_CHOICES, trashDays } from './days.js';

const ON_OFF = [true, false];
export const PREFS = {
  showPinned: { def: true, choices: ON_OFF },
  showLists: { def: true, choices: ON_OFF },
  showRecent: { def: true, choices: ON_OFF },
  layout: { def: 'cards', choices: ['cards', 'rows'] },
  stacks: { def: true, choices: ON_OFF },
  checked: { def: 'cross', choices: ['cross', 'sink', 'hide'] },
  done: { def: 'trash', choices: ['trash', 'keep', 'ask'] },
  usual: { def: true, choices: ON_OFF },
  suggest: { def: true, choices: ON_OFF },
  trashDays: { def: 7, choices: TRASH_CHOICES },
  tidy: { def: 'ask', choices: ['off', 'ask', 'auto'] },
  tidyAfter: { def: 3, choices: [1, 3, 6] },
  textSize: { def: 'medium', choices: ['small', 'medium', 'large'] },
  newKind: { def: 'page', choices: ['page', 'list'] },
  dash: { def: true, choices: ON_OFF },
  kindPage: { def: true, choices: ON_OFF },
  kindList: { def: true, choices: ON_OFF },
  kindBoard: { def: true, choices: ON_OFF },
  folders: { def: false, choices: ON_OFF },
  liveEdit: { def: 'approve', choices: ['approve', 'anyone'] },
  cursors: { def: true, choices: ON_OFF },
  drive: { def: false, choices: ON_OFF },
};
const KEY = name => (name === 'trashDays' ? TRASH_KEY : 'cm-notes-' + name);

export function pref(name, storage = globalThis.localStorage) {
  if (name === 'trashDays') return trashDays(storage);
  const p = PREFS[name];
  if (!p) return undefined;
  let raw = null;
  try { raw = storage?.getItem(KEY(name)); } catch { /* blocked */ }
  const v = raw === 'true' ? true : raw === 'false' ? false : /^\d+$/.test(raw ?? '') ? Number(raw) : raw;
  let out = p.choices.includes(v) ? v : p.def;
  // one kind of note always stays on, and the bar can't start a kind that is off
  if (name === 'kindPage' && !out && !pref('kindList', storage) && !pref('kindBoard', storage)) out = true;
  if (name === 'newKind') {
    if (out === 'page' && !pref('kindPage', storage)) out = 'list';
    if (out === 'list' && !pref('kindList', storage)) out = 'page';
  }
  if (name === 'dash' && !pref('kindList', storage)) out = false;
  return out;
}

export function setPref(name, value, storage = globalThis.localStorage) {
  const p = PREFS[name];
  if (!p?.choices.includes(value)) return false;
  if (!value && ['kindPage', 'kindList', 'kindBoard'].includes(name) && ['kindPage', 'kindList', 'kindBoard'].filter(k => k !== name && pref(k, storage)).length === 0) return false;
  try { storage?.setItem(KEY(name), String(value)); } catch { return false; }
  try { globalThis.dispatchEvent?.(new CustomEvent('nt-prefs', { detail: { name, value } })); } catch { /* not in a browser */ }
  return true;
}

// The first-run setup: shown once, then never again (Settings has every choice)
export const SETUP_KEY = 'cm-notes-setup-done';
export function setupDone(storage = globalThis.localStorage) { try { return storage?.getItem(SETUP_KEY) === '1'; } catch { return true; } }
export function markSetupDone(storage = globalThis.localStorage) { try { storage?.setItem(SETUP_KEY, '1'); } catch { /* blocked */ } }

// Folders: one level, by name. The names are kept here so an empty folder stays until it's deleted.
const FOLDERS_KEY = 'cm-notes-folder-names';
export function folderNames(storage = globalThis.localStorage) {
  try { const a = JSON.parse(storage?.getItem(FOLDERS_KEY) || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'string' && x.trim()) : []; } catch { return []; }
}
export function setFolderNames(names, storage = globalThis.localStorage) {
  const seen = new Set(), out = [];
  for (const n of names) { const s = String(n).trim().slice(0, 40), k = s.toLowerCase(); if (s && !seen.has(k)) { seen.add(k); out.push(s); } }
  try { storage?.setItem(FOLDERS_KEY, JSON.stringify(out)); } catch { /* blocked */ }
  return out;
}

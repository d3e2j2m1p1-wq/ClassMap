// ═══════════════════════════════════════════════
//  One Google Drive status for the header of every ClassMap app (shown by src/site/gpill.js).
//    setDrive({ ... })        the app says how its Drive saving is doing (see `app` below)
//    driveFetch(url, opts)    fetch for Google Drive: the header shows ↑ while something goes up
//                             and ↓ while something comes down
//    driveView()              what the header should show now: { kind, email, last, … }
//    onDrive(fn)              call fn when that changes; returns a way to stop
//  The lasting connection (src/site/gtoken.js) counts for every app: connected once, every app
//  shows it. Whether an app also keeps its work in Drive is still the app's own switch.
//  Nothing here is stored; it only describes what is happening on this page.
// ═══════════════════════════════════════════════
import { GOOGLE_CLIENT_ID } from '../config.js';
import { serverOn, serverToken } from './gtoken.js';

// what the app on this page says:
//   on        its Drive saving is turned on (Seating, Library); Slides has none and only says linked
//   linked    it has a Google key right now (Slides after saving or opening from Drive)
//   email     the account it uses
//   state     'synced' | 'syncing' | 'error' | 'waiting' (a question for you) | 'reconnect' (needs a tap) | 'connecting'
//   last      when it last synced (ms)
//   connect   turn saving on / sign in (from a tap)     syncNow   sync now (from a tap)
//   what      'classes' | 'library' | 'decks': which words the menu uses
let app = { on: false, linked: false, email: '', state: '', last: 0, connect: null, syncNow: null, what: '' };
let base = { on: false, email: '' };   // the lasting connection on this device
let up = 0, down = 0, checked = false;
const subs = new Set();
const emit = () => subs.forEach(fn => { try { fn(); } catch (e) { console.warn(e); } });

export const driveReady = () => !!GOOGLE_CLIENT_ID;

export function setDrive(patch) {
  const next = { ...app, ...patch };
  if (JSON.stringify({ ...next, connect: 0, syncNow: 0 }) === JSON.stringify({ ...app, connect: 0, syncNow: 0 }) && next.connect === app.connect && next.syncNow === app.syncNow) return;
  app = next;
  emit();
}
export function resetDrive() { app = { on: false, linked: false, email: '', state: '', last: 0, connect: app.connect, syncNow: app.syncNow, what: app.what }; base = { on: false, email: '' }; emit(); }

export function onDrive(fn) {
  subs.add(fn);
  if (!checked) { checked = true; void checkConnection(); }
  return () => subs.delete(fn);
}

// Is this device connected (the lasting connection)? Asked once per page, and after signing in or out.
export async function checkConnection() {
  if (!driveReady() || !(await serverOn())) return;
  const t = await serverToken();
  const next = t ? { on: true, email: t.email || '' } : { on: false, email: '' };
  if (next.on !== base.on || next.email !== base.email) { base = next; emit(); }
}

// Up or down: anything that isn't a plain GET sends something; a GET of a file's contents brings it.
// Each shows for at least a moment, so a quick one can still be seen.
export async function driveFetch(url, opts = {}) {
  const method = (opts.method || 'GET').toUpperCase();
  const dir = method !== 'GET' ? 'up' : /[?&]alt=media|\/export\b/.test(String(url)) ? 'down' : '';
  if (dir === 'up') up++; else if (dir === 'down') down++;
  if (dir) emit();
  const t0 = Date.now();
  try { return await fetch(url, opts); }
  finally {
    if (dir) setTimeout(() => { if (dir === 'up') up--; else down--; emit(); }, Math.max(0, 700 - (Date.now() - t0)));
  }
}

// What to show. kind:
//   off         not connected: "Connect Drive"
//   connected   connected, and this app isn't saving to Drive (or has nothing to sync): "Connected"
//   synced      this app's work is in Drive: "Synced"
//   up / down   something is going up / coming down right now
//   checking    looking for changes
//   offline     no internet; it syncs when it's back
//   reconnect   the connection ended: "Sign in again"
//   error       the last sync didn't work: "Try again"
//   waiting     a question about two lists is waiting for you
//   connecting  just opened, getting a key
export function driveView() {
  const email = app.email || base.email;
  const live = app.on || app.linked || base.on;
  let kind;
  if (!live) kind = 'off';
  else if (typeof navigator !== 'undefined' && navigator.onLine === false) kind = 'offline';
  else if (up) kind = 'up';
  else if (down) kind = 'down';
  else if (app.on && app.state === 'reconnect') kind = base.on ? 'connecting' : 'reconnect';
  else if (app.on && app.state === 'connecting') kind = 'connecting';
  else if (app.on && app.state === 'syncing') kind = 'checking';
  else if (app.on && app.state === 'error') kind = 'error';
  else if (app.on && app.state === 'waiting') kind = 'waiting';
  else if (app.on) kind = 'synced';
  else kind = 'connected';
  return { kind, email, last: app.last || 0, on: app.on, what: app.what, connect: app.connect, syncNow: app.syncNow };
}

addEventListener('online', emit);
addEventListener('offline', emit);
addEventListener('cm-account', () => { void checkConnection(); });   // signed in or out somewhere on this page

// For tests
export const _driveStatus = { get app() { return app; }, get base() { return base; }, get busy() { return { up, down }; } };

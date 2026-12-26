// ═══════════════════════════════════════════════
//  The new ClassMap Notes, connected (N6): a copy in your own Google Drive (Settings → Saving,
//  off until you turn it on). Only when ClassMap's Google sign-in is set up.
//    • One file, "ClassMap Notes.json", holds every note (merge.js), and a folder, "ClassMap Notes
//      pictures", holds each picture once. Permission is drive.file: Notes sees only what it made.
//    • Syncing reads Drive's copy, merges it in (nothing typed on either device is lost), then writes
//      the merged copy back, so a second device that turns it on gets everything, and keeps up.
//    • It syncs when Notes opens, a little after changes, when the page is hidden, and when the
//      internet comes back; the Drive pill in the app bar shows it, with Sync now.
//  The browser talks to Google directly with a short-lived key; no ClassMap server keeps anything.
// ═══════════════════════════════════════════════
import { GOOGLE_CLIENT_ID } from '../config.js';
import { accountHint, rememberAccount } from '../site/account.js';
import { serverOn, serverToken, connectWithGoogle, connectReturn } from '../site/gtoken.js';
import { driveFetch, setDrive } from '../site/drivestatus.js';
import { pref, setPref } from './prefs.js';
import * as S from './store.js';
import { snapshot, mergeIn } from './merge.js';

const SCOPES = 'https://www.googleapis.com/auth/drive.file openid email';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
export const SYNC_FILE = 'ClassMap Notes.json';
export const PICTURES = 'ClassMap Notes pictures';
const KEY = 'cm-notes-drive-sync'; // { file, folder, email, last } (cm-notes-drive is the setting itself)
const AFTER_CHANGE_MS = 15000;

export const driveReady = () => !!GOOGLE_CLIENT_ID;
const mem = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
const remember = patch => { try { localStorage.setItem(KEY, JSON.stringify({ ...mem(), ...patch })); } catch { /* private */ } };

// ── a key for Google Drive ──
let token = null, until = 0, client = null, waiter = null;
const hasToken = () => !!token && Date.now() < until - 60000;
const loadScript = src => new Promise((res, rej) => {
  if ([...document.scripts].some(s => s.src === src)) return res();
  const s = document.createElement('script');
  s.src = src; s.async = true; s.onload = () => res(); s.onerror = () => rej(new Error('script'));
  document.head.append(s);
});
async function silentToken() {
  if (hasToken()) return true;
  const s = await serverToken();
  if (!s) return false;
  token = s.token; until = s.until;
  return true;
}
// From a tap: the lasting connection if there is one; otherwise Google's own sign-in
async function signIn() {
  if (await silentToken()) return token;
  const hint = mem().email || accountHint();
  if (await serverOn()) return connectWithGoogle('notes', hint);
  if (!window.google?.accounts?.oauth2) await loadScript('https://accounts.google.com/gsi/client');
  client ||= window.google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID, scope: SCOPES,
    callback: r => { const w = waiter; waiter = null; if (!w) return; if (r.error) w.reject(new Error(r.error)); else w.resolve(r); },
    error_callback: e => { const w = waiter; waiter = null; w?.reject(new Error(e?.type || 'popup_closed')); },
  });
  const r = await new Promise((resolve, reject) => { waiter = { resolve, reject }; client.requestAccessToken({ prompt: hint ? '' : 'consent', hint: hint || undefined }); });
  token = r.access_token;
  until = Date.now() + (Number(r.expires_in) || 3600) * 1000;
  return token;
}
async function api(url, opts = {}) {
  if (!hasToken()) throw new Error('expired');
  const res = await driveFetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
  if (res.status === 401) { token = null; throw new Error('expired'); }
  if (!res.ok) throw new Error('Google Drive error ' + res.status);
  return res;
}
async function find(name, folder = false) {
  const query = `name='${name.replace(/['\\]/g, '\\$&')}' and trashed=false` + (folder ? " and mimeType='application/vnd.google-apps.folder'" : '');
  return (await (await api(`${API}?q=${encodeURIComponent(query)}&spaces=drive&orderBy=modifiedTime desc&fields=files(id,modifiedTime)`)).json()).files?.[0] || null;
}
async function meta(id) {
  try { const m = await (await api(`${API}/${id}?fields=id,modifiedTime,trashed`)).json(); return m.trashed ? null : m; }
  catch (e) { if (e.message === 'expired') throw e; return null; }
}
// a new file's name and place, then what's in it
async function create(info) { return (await (await api(`${API}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(info) })).json()).id; }
async function put(id, body, type) { return (await api(`${UPLOAD}/${id}?uploadType=media&fields=id,modifiedTime`, { method: 'PATCH', headers: { 'Content-Type': type }, body })).json(); }
async function folder() {
  const m = mem();
  if (m.folder && await meta(m.folder)) return m.folder;
  const id = (await find(PICTURES, true))?.id || await create({ name: PICTURES, mimeType: 'application/vnd.google-apps.folder', description: 'The pictures in your ClassMap Notes' });
  remember({ folder: id });
  return id;
}

// ── syncing ──
let running = null, again = false, changeTimer = 0;
const show = patch => setDrive({ what: 'notes', on: pref('drive'), connect: () => turnOn(), syncNow: () => sync({ tap: true }), ...patch });

// Turn it on (from a tap)
export async function turnOn() {
  try { await signIn(); } catch { show({ state: 'reconnect' }); return false; }
  setPref('drive', true);
  return sync({ tap: true });
}
export function turnOff() { setPref('drive', false); show({ on: false, state: '' }); }

export function sync({ tap = false } = {}) {
  if (!driveReady() || !pref('drive')) return Promise.resolve(false);
  if (running) { again = true; return running; }
  running = (async () => {
    show({ state: 'syncing' });
    try {
      if (!(await silentToken())) {
        if (!tap) { show({ state: 'reconnect' }); return false; }
        await signIn();
      }
      if (!mem().email) {
        try { const e = (await (await api('https://www.googleapis.com/oauth2/v3/userinfo')).json()).email || ''; if (e) { remember({ email: e }); rememberAccount(e); } } catch (e) { if (e.message === 'expired') throw e; }
      }
      for (let round = 0; round < 3; round++) {
        let file = mem().file ? await meta(mem().file) : null;
        file ||= await find(SYNC_FILE);
        const remote = file ? await (await api(`${API}/${file.id}?alt=media`)).json().catch(() => null) : null;
        const driveIds = {};
        if (remote?.files) for (const [fid, f] of Object.entries(remote.files)) if (f?.drive) driveIds[fid] = f.drive;
        if (remote) await mergeIn(remote, async fid => (driveIds[fid] ? (await api(`${API}/${encodeURIComponent(driveIds[fid])}?alt=media`)).blob() : null));
        const snap = await snapshot();
        // each picture once, in the pictures folder
        for (const fid of Object.keys(snap.files)) {
          if (driveIds[fid]) { snap.files[fid].drive = driveIds[fid]; continue; }
          const f = await S.getFile(fid);
          if (!f?.blob) { delete snap.files[fid]; continue; }
          const id = await create({ name: fid, parents: [await folder()] });
          await put(id, f.blob, f.type || f.blob.type || 'application/octet-stream');
          snap.files[fid].drive = id;
        }
        // written only if nobody wrote Drive's copy meanwhile (another device): otherwise once more
        if (file) { const now = await meta(file.id); if (now && now.modifiedTime !== file.modifiedTime) continue; }
        const id = file?.id || await create({ name: SYNC_FILE, mimeType: 'application/json', description: 'Your notes, saved by ClassMap Notes' });
        await put(id, JSON.stringify(snap), 'application/json');
        remember({ file: id, last: Date.now() });
        break;
      }
      show({ state: 'synced', last: mem().last || Date.now(), email: mem().email || '' });
      dispatchEvent(new CustomEvent('cm-notes-synced'));
      return true;
    } catch (e) {
      show({ state: e?.message === 'expired' || /popup|access_denied/.test(e?.message) ? 'reconnect' : 'error' });
      return false;
    } finally {
      running = null;
      if (again) { again = false; setTimeout(() => sync(), 0); }
    }
  })();
  return running;
}

// When Notes opens: show the pill, finish turning on after Google's page, sync, and keep syncing
export function startDrive() {
  if (!driveReady()) return;
  const back = connectReturn();
  if (back.app === 'notes' && back.result === 'connected') setPref('drive', true);
  show({ state: pref('drive') ? 'connecting' : '', last: mem().last || 0, email: mem().email || '' });
  if (pref('drive')) sync();
  S.changes.addEventListener('change', () => { if (!pref('drive') || running) return; clearTimeout(changeTimer); changeTimer = setTimeout(() => sync(), AFTER_CHANGE_MS); });
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pref('drive') && changeTimer) { clearTimeout(changeTimer); changeTimer = 0; sync(); } });
  addEventListener('online', () => { if (pref('drive')) sync(); });
}

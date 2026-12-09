// ═══════════════════════════════════════════════
//  ClassMap Library and Google Drive (optional; only when ClassMap's Google sign-in is set up).
//    • Sync: one file, "ClassMap Library.json", in the person's own Drive, holding the collection
//      and the class library, and the list of their own files (not the files themselves).
//    • Keep in Google Drive: copies of a title's own files in a "ClassMap Library files" folder,
//      so other devices can get them (src/collection/lib/files/cloud.ts).
//    • Files from Drive: Google's own file picker, for manga chapters, videos, audiobooks
//      (needs VITE_GOOGLE_API_KEY and VITE_GOOGLE_APP_ID, as for Slides' "Open from Drive").
//  Permission is drive.file only: Library sees only the file it made and the files picked for it.
//  The browser talks to Google directly with a short-lived token kept in memory; there is no
//  ClassMap server in between.
// ═══════════════════════════════════════════════
import { GOOGLE_CLIENT_ID, GOOGLE_API_KEY, GOOGLE_APP_ID } from '../config.js';
import { accountHint, rememberAccount } from '../site/account.js';
import { serverOn, serverToken, connectWithGoogle } from '../site/gtoken.js';
import { driveFetch } from '../site/drivestatus.js';

const SCOPES = 'https://www.googleapis.com/auth/drive.file openid email';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
export const SYNC_FILE = 'ClassMap Library.json';

export const syncReady = () => !!GOOGLE_CLIENT_ID;
export const pickerReady = () => !!(GOOGLE_CLIENT_ID && GOOGLE_API_KEY && GOOGLE_APP_ID) || !!(import.meta.env.DEV && window.__testPicker);   // (tests turn on a pretend picker)

let token = null, until = 0, client = null, waiter = null;
export const hasToken = () => !!token && Date.now() < until - 60000;
const loadScript = src => new Promise((res, rej) => {
  if ([...document.scripts].some(s => s.src === src)) return res();
  const s = document.createElement('script');
  s.src = src; s.async = true; s.onload = () => res(); s.onerror = () => rej(new Error('script'));
  document.head.append(s);
});

// A key without asking: from classmap.dev's lasting connection (worker/google.js), if there is one
export async function silentToken() {
  if (hasToken()) return true;
  const s = await serverToken();
  if (!s) return false;
  token = s.token; until = s.until;
  return true;
}

// A token (Google shows its own sign-in the first time; it must start from a tap).
// With the lasting connection: no pop-up; the first time, Google's own page, then back here.
export async function signIn(hint = '') {
  if (await silentToken()) return token;
  if (await serverOn()) return connectWithGoogle('library', hint || accountHint());
  hint ||= accountHint();   // ClassMap's one sign-in: Google doesn't ask which account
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
export function signOut() {
  try { if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token, () => {}); } catch { /* gone already */ }
  token = null; until = 0;
}
async function api(url, opts = {}) {
  if (!hasToken()) throw new Error('expired');
  const res = await driveFetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
  if (res.status === 401) { token = null; throw new Error('expired'); }
  if (!res.ok) throw new Error('Google Drive error ' + res.status);
  return res;
}
export async function email() {
  const email = (await (await api('https://www.googleapis.com/oauth2/v3/userinfo')).json()).email || '';
  rememberAccount(email);
  return email;
}

// ── the sync file ──
export async function findSyncFile() {
  const q = encodeURIComponent(`name='${SYNC_FILE}' and trashed=false`);
  return (await (await api(`${API}?q=${q}&spaces=drive&orderBy=modifiedTime desc&fields=files(id,modifiedTime)`)).json()).files?.[0] || null;
}
export async function fileMeta(id) {
  try { const m = await (await api(`${API}/${id}?fields=id,modifiedTime,trashed`)).json(); return m.trashed ? null : m; }
  catch (e) { if (e.message === 'expired') throw e; return null; }
}
export const readJSON = async id => (await api(`${API}/${id}?alt=media`)).json();
export async function writeJSON(id, data) {
  const body = JSON.stringify(data);
  if (id) return (await api(`${UPLOAD}/${id}?uploadType=media&fields=id,modifiedTime`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body })).json();
  const b = 'classmap' + Date.now();
  const meta = { name: SYNC_FILE, mimeType: 'application/json', description: 'Your collection and class library, saved by ClassMap Library' };
  return (await api(`${UPLOAD}?uploadType=multipart&fields=id,modifiedTime`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` },
    body: `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`,
  })).json();
}

// ── files from Drive, in Google's picker ──
// mimeTypes: what the picker offers (e.g. ['video/*'] or ['application/pdf', 'image/jpeg']).
// Returns the picked files, downloaded (onEach(n, total) while they come); [] if nothing picked.
export async function pickFiles({ title = 'Pick files from Google Drive', mimeTypes = [], multiple = true, onEach = () => {} } = {}) {
  const tok = await signIn(lastEmail());
  if (!window.gapi) await loadScript('https://apis.google.com/js/api.js');
  await new Promise(res => window.gapi.load('picker', res));
  const P = window.google.picker;
  const docs = await new Promise(resolve => {
    let view = new P.DocsView(P.ViewId.DOCS).setIncludeFolders(true).setSelectFolderEnabled(false);
    if (mimeTypes.length) view = view.setMimeTypes(mimeTypes.join(','));
    let b = new P.PickerBuilder().addView(view).setOAuthToken(tok).setDeveloperKey(GOOGLE_API_KEY).setAppId(GOOGLE_APP_ID)
      .setLocale(document.documentElement.lang === 'es' ? 'es' : 'en').setTitle(title)
      .setCallback(d => {
        if (d.action === P.Action.CANCEL) resolve([]);
        else if (d.action === P.Action.PICKED) resolve(d.docs || []);
      });
    if (multiple) b = b.enableFeature(P.Feature.MULTISELECT_ENABLED);
    b.build().setVisible(true);
  });
  const out = [];
  for (const [i, d] of docs.entries()) {
    onEach(i + 1, docs.length);
    const res = await api(`${API}/${d.id}?alt=media`);
    const f = new File([await res.blob()], d.name || 'file', { type: d.mimeType || '' });
    f.driveId = d.id;   // so other devices can get the same file from Drive
    out.push(f);
  }
  return out;
}

// A token for a tap that needs Drive (Get, Keep in Google Drive): asks Google only if needed
export const ensureToken = () => (hasToken() ? Promise.resolve(token) : signIn(lastEmail()));

// ── your own files, kept in Drive ──
// Library's folder for the copies it makes ("Keep in Google Drive"); made the first time
export const FILES_FOLDER = 'ClassMap Library files';
let folderId = '';
export async function filesFolder() {
  if (folderId) return folderId;
  const q = encodeURIComponent(`name='${FILES_FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const found = (await (await api(`${API}?q=${q}&spaces=drive&fields=files(id)`)).json()).files?.[0];
  if (found) return (folderId = found.id);
  const made = await (await api(`${API}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: FILES_FOLDER, mimeType: 'application/vnd.google-apps.folder', description: 'Copies of your own manga, videos and audiobooks, so your other devices can get them' }) })).json();
  return (folderId = made.id);
}
// A file into that folder (a resumable upload: big videos are fine) → its Drive id
export async function uploadFile(blob, name, type = '') {
  const parent = await filesFolder();
  const start = await api(`${UPLOAD}?uploadType=resumable&fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type || blob.type || 'application/octet-stream', 'X-Upload-Content-Length': String(blob.size) },
    body: JSON.stringify({ name: String(name).slice(0, 200), parents: [parent] }),
  });
  const where = start.headers.get('Location');
  if (!where) throw new Error('Google Drive error (no upload address)');
  const res = await driveFetch(where, { method: 'PUT', headers: { 'Content-Type': type || blob.type || 'application/octet-stream' }, body: blob });
  if (res.status === 401) { token = null; throw new Error('expired'); }
  if (!res.ok) throw new Error('Google Drive error ' + res.status);
  return (await res.json()).id;
}
// A file from Drive (one Library made, or one picked in the picker)
export async function downloadFile(id) {
  return (await api(`${API}/${encodeURIComponent(id)}?alt=media`)).blob();
}
// Into Drive's bin (only copies Library made); gone already is fine
export async function trashFile(id) {
  try { await api(`${API}/${encodeURIComponent(id)}?fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }); }
  catch (e) { if (e.message === 'expired') throw e; }
}
// the account last used for sync, so the picker doesn't ask which one
const lastEmail = () => { try { return JSON.parse(localStorage.getItem('cm-lib-sync') || '{}').email || ''; } catch { return ''; } };

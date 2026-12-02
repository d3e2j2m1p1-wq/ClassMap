// ═══════════════════════════════════════════════
//  ClassMap Library and Google Drive (optional; only when ClassMap's Google sign-in is set up).
//    • Sync: one file, "ClassMap Library.json", in the person's own Drive, holding the collection
//      and the class library (not the big files: manga chapters, videos and audio stay here).
//    • Files from Drive: Google's own file picker, for manga chapters, videos, audiobooks
//      (needs VITE_GOOGLE_API_KEY and VITE_GOOGLE_APP_ID, as for Slides' "Open from Drive").
//  Permission is drive.file only: Library sees only the file it made and the files picked for it.
//  The browser talks to Google directly with a short-lived token kept in memory; there is no
//  ClassMap server in between.
// ═══════════════════════════════════════════════
import { GOOGLE_CLIENT_ID, GOOGLE_API_KEY, GOOGLE_APP_ID } from '../config.js';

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

// A token (Google shows its own sign-in the first time; it must start from a tap)
export async function signIn(hint = '') {
  if (hasToken()) return token;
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
  const res = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
  if (res.status === 401) { token = null; throw new Error('expired'); }
  if (!res.ok) throw new Error('Google Drive error ' + res.status);
  return res;
}
export async function email() {
  return (await (await api('https://www.googleapis.com/oauth2/v3/userinfo')).json()).email || '';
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
    out.push(new File([await res.blob()], d.name || 'file', { type: d.mimeType || '' }));
  }
  return out;
}
// the account last used for sync, so the picker doesn't ask which one
const lastEmail = () => { try { return JSON.parse(localStorage.getItem('cm-lib-sync') || '{}').email || ''; } catch { return ''; } };

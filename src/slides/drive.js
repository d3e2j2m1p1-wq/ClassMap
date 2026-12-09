// ═══════════════════════════════════════════════
//  ClassMap Slides and Google Drive (optional; only when ClassMap's Google sign-in is set up).
//    • Save a deck to Drive: a .cmslides file in a "ClassMap Slides" folder in the person's own
//      Drive, updated in place each time. Open it on any device from Your decks → Google Drive.
//    • Save as Google Slides: the deck made into a PowerPoint here, then converted by Google.
//    • Open from Drive: a PowerPoint, Word, PDF, Google Doc or Google Slides file, picked in
//      Google's own file picker (needs VITE_GOOGLE_API_KEY and VITE_GOOGLE_APP_ID).
//  Permission is drive.file only: Slides sees only files it made or that were picked for it.
//  The browser talks to Google directly with a short-lived token kept in memory; there is no
//  ClassMap server in between and nothing is stored anywhere else.
// ═══════════════════════════════════════════════
import { GOOGLE_CLIENT_ID, GOOGLE_API_KEY, GOOGLE_APP_ID } from '../config.js';
import { t } from './i18n.js';
import { el, esc, openDialog, toast } from './ui.js';
import { encodeDecks } from './store.js';
import { accountHint } from '../site/account.js';
import { serverOn, serverToken, connectWithGoogle } from '../site/gtoken.js';
import { setDrive, driveFetch } from '../site/drivestatus.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const GSLIDES = 'application/vnd.google-apps.presentation', GDOCS = 'application/vnd.google-apps.document';
const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const driveReady = () => !!GOOGLE_CLIENT_ID;
export const pickerReady = () => !!(GOOGLE_CLIENT_ID && GOOGLE_API_KEY && GOOGLE_APP_ID);

let token = null, tokenUntil = 0, client = null, waiter = null;
const loadScript = src => new Promise((res, rej) => {
  if ([...document.scripts].some(s => s.src === src)) return res();
  const s = document.createElement('script');
  s.src = src; s.async = true; s.onload = () => res(); s.onerror = () => rej(new Error('script'));
  document.head.append(s);
});
// a token for drive.file (Google shows its own sign-in the first time; it must start from a tap).
// With classmap.dev's lasting connection (worker/google.js): no pop-up; the first time, Google's
// own page, then back here (the deck is already saved on this device).
async function signIn() {
  if (token && Date.now() < tokenUntil - 60000) return token;
  const held = await serverToken();
  if (held) { token = held.token; tokenUntil = held.until; setDrive({ linked: true, email: held.email || accountHint() }); return token; }
  if (await serverOn()) return connectWithGoogle('slides', accountHint());
  if (!window.google?.accounts?.oauth2) await loadScript('https://accounts.google.com/gsi/client');
  client ||= window.google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID, scope: SCOPE,
    callback: r => { const w = waiter; waiter = null; if (!w) return; if (r.error) w.reject(new Error(r.error)); else w.resolve(r); },
    error_callback: e => { const w = waiter; waiter = null; w?.reject(new Error(e?.type || 'popup_closed')); },
  });
  const r = await new Promise((resolve, reject) => { waiter = { resolve, reject }; client.requestAccessToken({ prompt: '', hint: accountHint() || undefined }); });
  token = r.access_token;
  tokenUntil = Date.now() + (Number(r.expires_in) || 3600) * 1000;
  setDrive({ linked: true, email: accountHint() });
  return token;
}
// The Drive pill's "Connect Drive" (must come from a tap: Google may show its own window)
export async function connectDrive() {
  try { await signIn(); } catch (e) { if (!/popup_closed|access_denied/.test(e.message)) toast(t('Google sign-in didn\'t work. Please try again.')); }
}
async function api(url, opts = {}) {
  const res = await driveFetch(url, { ...opts, headers: { Authorization: 'Bearer ' + await signIn(), ...(opts.headers || {}) } });
  if (res.status === 401) { token = null; throw new Error('expired'); }
  if (!res.ok) throw new Error('drive ' + res.status);
  return res;
}
const q = s => encodeURIComponent(s);
// A file with metadata and content, in one request
function multipart(meta, blob) {
  const b = 'cm' + Math.random().toString(36).slice(2);
  return {
    body: new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${blob.type || 'application/octet-stream'}\r\n\r\n`, blob, `\r\n--${b}--`]),
    type: `multipart/related; boundary=${b}`,
  };
}

// The "ClassMap Slides" folder (made once, found again by a tag only Slides puts on it)
async function folder() {
  const r = await (await api(`${API}?q=${q("appProperties has { key='classmapSlides' and value='folder' } and trashed=false")}&fields=files(id)&spaces=drive`)).json();
  if (r.files?.[0]) return r.files[0].id;
  const made = await (await api(API + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'ClassMap Slides', mimeType: FOLDER_MIME, appProperties: { classmapSlides: 'folder' } }) })).json();
  return made.id;
}
const fileName = deck => (deck.title || t('Untitled deck')).replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 100) || 'deck';

// Save (or update) the deck in Drive
export async function saveDeckToDrive(deck) {
  const blob = new Blob([await encodeDecks([deck])], { type: 'application/octet-stream' });
  const parent = await folder();
  const found = await (await api(`${API}?q=${q(`appProperties has { key='classmapDeck' and value='${deck.id}' } and trashed=false`)}&fields=files(id)&spaces=drive`)).json();
  const meta = { name: fileName(deck) + '.cmslides', appProperties: { classmapDeck: deck.id, classmapSlides: 'deck' } };
  let file;
  if (found.files?.[0]) {
    const m = multipart(meta, blob);
    file = await (await api(`${UPLOAD}/${found.files[0].id}?uploadType=multipart&fields=id,webViewLink`, { method: 'PATCH', headers: { 'Content-Type': m.type }, body: m.body })).json();
  } else {
    const m = multipart({ ...meta, parents: [parent] }, blob);
    file = await (await api(`${UPLOAD}?uploadType=multipart&fields=id,webViewLink`, { method: 'POST', headers: { 'Content-Type': m.type }, body: m.body })).json();
  }
  toast(t('Saved to Google Drive, in the ClassMap Slides folder.'), 4000);
  return file;
}

// Save as Google Slides: Google converts the PowerPoint made on this device
export async function saveAsGoogleSlides(deck, pptx) {
  const parent = await folder();
  const m = multipart({ name: fileName(deck), mimeType: GSLIDES, parents: [parent] }, new Blob([pptx], { type: PPTX }));
  const file = await (await api(`${UPLOAD}?uploadType=multipart&fields=id,webViewLink`, { method: 'POST', headers: { 'Content-Type': m.type }, body: m.body })).json();
  const url = file.webViewLink || `https://docs.google.com/presentation/d/${file.id}/edit`;
  await openDialog({
    title: t('Saved as Google Slides'),
    body: `<p>${esc(t('“{}” is in your Google Drive, in the ClassMap Slides folder.', deck.title || t('Untitled deck')))}</p><p><a class="sl-btn sl-btn-primary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(t('Open in Google Slides'))}</a></p>`,
    actions: [{ label: t('Close'), value: null }],
  });
  return file;
}

// The decks Slides saved to this person's Drive
export async function listDriveDecks() {
  const r = await (await api(`${API}?q=${q("appProperties has { key='classmapSlides' and value='deck' } and trashed=false")}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime,size)&pageSize=100&spaces=drive`)).json();
  return r.files || [];
}
export async function downloadFile(id, name, mime) {
  // Google's own files are exported (Slides → PowerPoint, Docs → Word); others come as they are
  const exp = mime === GSLIDES ? PPTX : mime === GDOCS ? DOCX : null;
  const res = await api(exp ? `${API}/${id}/export?mimeType=${q(exp)}` : `${API}/${id}?alt=media`);
  const file = exp ? (name || 'file').replace(/\.(pptx|docx)$/i, '') + (exp === PPTX ? '.pptx' : '.docx') : name || 'file';
  return new File([await res.blob()], file, { type: exp || mime || '' });
}

// Google's file picker: one PowerPoint, Word, PDF, Google Doc, Google Slides or .cmslides file
export async function pickFromDrive({ brand = false } = {}) {
  const tok = await signIn();
  if (!window.gapi) await loadScript('https://apis.google.com/js/api.js');
  await new Promise(res => window.gapi.load('picker', res));
  const P = window.google.picker;
  const mimes = brand ? [GSLIDES, PPTX] : [GSLIDES, GDOCS, PPTX, DOCX, 'application/pdf', 'application/octet-stream', 'text/plain'];
  return new Promise(resolve => {
    const view = new P.DocsView(P.ViewId.DOCS).setMimeTypes(mimes.join(',')).setIncludeFolders(true).setSelectFolderEnabled(false);
    const picker = new P.PickerBuilder()
      .addView(view).setOAuthToken(tok).setDeveloperKey(GOOGLE_API_KEY).setAppId(GOOGLE_APP_ID)
      .setLocale(document.documentElement.lang === 'es' ? 'es' : 'en').setTitle(brand ? t('Pick a PowerPoint or Google Slides file') : t('Open from Google Drive'))
      .setCallback(async d => {
        if (d.action === P.Action.CANCEL) return resolve(null);
        if (d.action !== P.Action.PICKED) return;
        const doc = d.docs?.[0];
        if (!doc) return resolve(null);
        try { resolve(await downloadFile(doc.id, doc.name, doc.mimeType)); } catch { toast(t("Couldn't download that file from Google Drive.")); resolve(null); }
      }).build();
    picker.setVisible(true);
  });
}

// Your decks → Google Drive: the decks saved there, and (if set up) any file from Drive
export async function openFromDrive({ openFile }) {
  let files;
  try { files = await listDriveDecks(); } catch (e) { toast(e.message === 'expired' ? t('Google sign-in ran out. Try again.') : t("Couldn't reach Google Drive.")); return; }
  const lang = document.documentElement.lang || 'en';
  const body = el('div', { class: 'sl-drive' });
  body.innerHTML = `${files.length ? `<p>${esc(t('Decks saved to your Google Drive from ClassMap Slides:'))}</p><ul class="sl-drive-list">${files.map(f => `<li><button type="button" data-id="${esc(f.id)}" data-name="${esc(f.name)}"><b>${esc(f.name.replace(/\.cmslides$/, ''))}</b><small>${esc(new Date(f.modifiedTime).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' }))}</small></button></li>`).join('')}</ul>`
    : `<p>${esc(t('No decks saved to Google Drive yet. In a deck, choose Share → Save to Google Drive.'))}</p>`}
    ${pickerReady() ? `<button type="button" class="sl-btn sl-btn-ghost sl-drive-pick">${esc(t('Open another file from Drive (PowerPoint, Word, PDF, Google Docs or Slides)'))}</button>` : ''}`;
  let close;
  body.addEventListener('click', async e => {
    const b = e.target.closest('[data-id]');
    if (b) { close(); try { openFile(await downloadFile(b.dataset.id, b.dataset.name, 'application/octet-stream')); } catch { toast(t("Couldn't download that file from Google Drive.")); } return; }
    if (e.target.closest('.sl-drive-pick')) { close(); const f = await pickFromDrive(); if (f) openFile(f); }
  });
  return openDialog({ title: t('Google Drive'), body, actions: [{ label: t('Close'), value: null }], onOpen: o => { close = () => o.querySelector('.sl-dialog-x')?.click(); } });
}

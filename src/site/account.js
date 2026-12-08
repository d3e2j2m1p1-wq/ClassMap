// ═══════════════════════════════════════════════
//  One Google sign-in for all of ClassMap (optional; only when VITE_GOOGLE_CLIENT_ID is set).
//    • Signing in only says who you are: your email (and a name, if Google gives one) is kept in this browser
//      ("cm-account"), so every page and app shows the same account and Google doesn't ask
//      which account to use again. Nothing is loaded from Google but the sign-in itself, and no token is ever stored.
//    • The round account button can show a picture or a colour you choose ("cm-account-look").
//      The picture is made small (128 px) and kept only in this browser; it is never sent anywhere.
//    • Saving to your own Google Drive is still something you turn on in each app.
//      The apps pass this account to Google as a hint (src/storage/drive.js, src/slides/drive.js,
//      src/library/gdrive.js, src/storage/classroom.js) and record it after their own sign-in.
//    • Signing out here forgets the account on this device and turns off Drive saving in the
//      apps on this device. Work stays on the device, and the copies in Drive stay in Drive.
//  There is no ClassMap server: the browser talks to Google directly.
// ═══════════════════════════════════════════════
import { GOOGLE_CLIENT_ID } from '../config.js';
import { disconnectGoogle } from './gtoken.js';

const KEY = 'cm-account';
const LOOK = 'cm-account-look';   // { email, pic (a small data: URL), color }
const APP_SYNC_KEYS = ['classmap_sync', 'cm-lib-sync'];   // Seating's and Library's Drive saving
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const json = k => { try { return JSON.parse(get(k) || 'null'); } catch { return null; } };

export const accountReady = () => !!GOOGLE_CLIENT_ID;

// { email, name } or null. Someone already saving to Drive in an app counts as signed in.
export function account() {
  const a = json(KEY);
  if (a?.email) return a;
  for (const k of APP_SYNC_KEYS) {
    const email = json(k)?.email;
    if (email) { save({ email, name: '' }); return { email, name: '' }; }
  }
  return null;
}
export const accountHint = () => account()?.email || '';

function save(a) { try { localStorage.setItem(KEY, JSON.stringify({ email: a.email, name: a.name || '' })); } catch { /* private mode */ } }
const changed = () => dispatchEvent(new CustomEvent('cm-account'));

// An app signed in to Google on its own: that's the account now
export function rememberAccount(email, name = '') {
  if (!email) return;
  const cur = json(KEY);
  if (cur?.email === email && (cur.name || !name)) return;
  save({ email, name: name || (cur?.email === email ? cur.name : '') });
  changed();
}

export function forgetAccount() {
  void disconnectGoogle();   // the lasting Google Drive connection on this device ends too
  try { localStorage.removeItem(KEY); localStorage.removeItem(LOOK); for (const k of APP_SYNC_KEYS) localStorage.removeItem(k); } catch { /* private mode */ }
  changed();
}

export function onAccount(fn) {
  const h = () => fn(account());
  const s = e => { if (e.key === null || e.key === KEY || e.key === LOOK) h(); };
  addEventListener('cm-account', h);
  addEventListener('storage', s);   // another tab signed in or out
  return () => { removeEventListener('cm-account', h); removeEventListener('storage', s); };
}

// ── Your picture or colour on the account button (this browser only) ──
export function accountLook() {
  const a = account(), l = json(LOOK);
  return a && l?.email === a.email ? { pic: typeof l.pic === 'string' && l.pic.startsWith('data:image/') ? l.pic : '', color: /^#[0-9a-f]{6}$/i.test(l.color || '') ? l.color : '' } : { pic: '', color: '' };
}
export function setAccountLook(change) {
  const a = account(); if (!a) return false;
  const next = { ...accountLook(), ...change, email: a.email };
  try { localStorage.setItem(LOOK, JSON.stringify(next)); } catch { return false; }   // full or private mode
  changed();
  return true;
}
// A picture file → a 128 px square (the middle of it), small enough to keep in localStorage
export async function squarePicture(file, size = 128) {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  bmp.close?.();
  const webp = c.toDataURL('image/webp', 0.85);
  return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', 0.85);
}

// ── Google (only loaded after a tap on Sign in) ──
const GIS = 'https://accounts.google.com/gsi/client';
const loadGis = () => window.google?.accounts?.oauth2 ? Promise.resolve() : new Promise((res, rej) => {
  const s = document.createElement('script');
  s.src = GIS; s.async = true; s.onload = () => res(); s.onerror = () => rej(new Error('script'));
  document.head.append(s);
});
let client = null, waiter = null;
// Must start from a tap (the browser blocks Google's window otherwise)
export async function signInAccount() {
  await loadGis();
  client ||= window.google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID, scope: 'openid email',   // the same permissions ClassMap already has approved; no new ones
    callback: r => { const w = waiter; waiter = null; if (!w) return; if (r.error) w.reject(new Error(r.error)); else w.resolve(r); },
    error_callback: e => { const w = waiter; waiter = null; w?.reject(new Error(e?.type || 'popup_closed')); },
  });
  const hint = accountHint();
  const r = await new Promise((resolve, reject) => { waiter = { resolve, reject }; client.requestAccessToken({ prompt: hint ? '' : 'select_account', hint: hint || undefined }); });
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + r.access_token } });
  if (!res.ok) throw new Error('userinfo ' + res.status);
  const info = await res.json();
  if (!info.email) throw new Error('no email');
  // a different account than the apps were saving with: they start fresh
  const before = accountHint();
  if (before && before !== info.email) for (const k of APP_SYNC_KEYS) { try { localStorage.removeItem(k); } catch { /* */ } }
  save({ email: info.email, name: info.name || info.given_name || '' });
  changed();
  return account();
}

// ── The account button: "Sign in" (site header only), or a round initial with a small menu ──
const S = {
  en: {
    signIn: 'Sign in', signInTitle: 'Sign in with Google to use the same account in every ClassMap app',
    acct: 'Your account', note: 'Signed in on this device. Saving to your own Google Drive is something you turn on in each app.',
    out: 'Sign out on this device', sure: 'Sign out on this device? Apps that save to your Drive stop until you sign in again. Your work stays on this device, and your Drive copy stays in your Drive.',
    cancel: 'Cancel', yes: 'Sign out', failed: 'Google sign-in didn\'t work. Please try again.',
    edit: 'Change your picture', pick: 'Choose a picture…', drop: 'Remove picture', colour: 'Colour', picNote: 'Your picture stays on this device.', picFail: 'That picture didn\'t work. Try a JPG or PNG.',
  },
  es: {
    signIn: 'Iniciar sesión', signInTitle: 'Inicia sesión con Google para usar la misma cuenta en todas las apps de ClassMap',
    acct: 'Tu cuenta', note: 'Sesión iniciada en este dispositivo. Guardar en tu propio Google Drive se activa en cada app.',
    out: 'Cerrar sesión en este dispositivo', sure: '¿Cerrar sesión en este dispositivo? Las apps que guardan en tu Drive se detienen hasta que vuelvas a iniciar sesión. Tu trabajo se queda en este dispositivo, y la copia de tu Drive se queda en tu Drive.',
    cancel: 'Cancelar', yes: 'Cerrar sesión', failed: 'No se pudo iniciar sesión con Google. Inténtalo de nuevo.',
    edit: 'Cambiar tu imagen', pick: 'Elegir una imagen…', drop: 'Quitar la imagen', colour: 'Color', picNote: 'Tu imagen se queda en este dispositivo.', picFail: 'Esa imagen no funcionó. Prueba con un JPG o PNG.',
  },
};
const t = k => S[document.documentElement.lang === 'es' ? 'es' : 'en'][k];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const G_LOGO = '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.5c-.5-1.4-.8-2.9-.8-4.5s.3-3.1.8-4.5l-7.9-6.2C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.7l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>';
const COLORS = ['#0E8A9E', '#D9485A', '#7353BA', '#C77A12', '#2F8A4E', '#2E6BD1'];
const colorFor = email => COLORS[[...email].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length];
const initial = a => ((a.name || a.email).trim()[0] || '?').toUpperCase();
// each app marks dark mode its own way
function isDark() {
  const r = document.documentElement;
  if (r.dataset.look) return r.dataset.look === 'dark';          // the website
  if (document.getElementById('vetro-root')) return r.classList.contains('dark');   // Library
  return !document.body.classList.contains('light');               // Seating, Slides, Pixel
}

const CSS = `
.cm-acct { position: relative; display: inline-flex; flex: none; }
.cm-acct-in { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid rgba(0,0,0,.14); background: #fff; color: #1f1f1f; font-family: inherit; font-weight: 800; font-size: .92rem; line-height: 1; cursor: pointer; }
.cm-acct-in:hover { box-shadow: 0 2px 8px rgba(0,0,0,.12); }
.cm-acct-me { width: 38px; height: 38px; border-radius: 50%; border: 2px solid #fff; background: var(--cm-acct, #0E8A9E); color: #fff; font-family: inherit; font-weight: 900; font-size: 1.05rem; line-height: 1; cursor: pointer; display: grid; place-items: center; padding: 0; box-shadow: 0 2px 8px rgba(0,0,0,.18); }
.cm-acct-me:focus-visible, .cm-acct-in:focus-visible, .cm-acct-menu button:focus-visible { outline: 3px solid #0E8A9E; outline-offset: 2px; }
.cm-acct-menu { position: absolute; top: calc(100% + 10px); right: 0; z-index: 1000; width: min(300px, calc(100vw - 24px)); padding: 14px; border-radius: 18px; background: #fff; color: #1f2a2c; border: 1px solid rgba(0,0,0,.1); box-shadow: 0 18px 40px rgba(0,0,0,.2); font-family: inherit; text-align: left; }
.cm-acct-menu[hidden] { display: none; }
.cm-acct-menu.dark { background: #1d2427; color: #eef3f4; border-color: rgba(255,255,255,.12); }
.cm-acct-who { display: flex; align-items: center; gap: 10px; }
.cm-acct-who i { width: 40px; height: 40px; flex: none; border-radius: 50%; display: grid; place-items: center; color: #fff; font-family: inherit; font-style: normal; font-weight: 900; font-size: 1.1rem; line-height: 1; }
.cm-acct-who b { display: block; font-size: .98rem; font-weight: 900; }
.cm-acct-who span { display: block; font-size: .84rem; opacity: .75; overflow-wrap: anywhere; }
.cm-acct-menu p { margin: 12px 0; font-size: .86rem; line-height: 1.4; opacity: .85; }
.cm-acct-menu .cm-acct-row { display: flex; gap: 8px; justify-content: flex-end; }
.cm-acct-menu button.cm-acct-btn { min-height: 40px; padding: 0 14px; border-radius: 999px; border: 1px solid rgba(127,127,127,.35); background: transparent; color: inherit; font-family: inherit; font-weight: 800; font-size: .88rem; line-height: 1; cursor: pointer; }
.cm-acct-menu button.cm-acct-btn.main { background: #D9485A; border-color: transparent; color: #fff; }
.cm-acct-menu button.cm-acct-btn.wide { width: 100%; }
.cm-acct-me.pic, .cm-acct-who i.pic { background-size: cover; background-position: center; color: transparent; }
.cm-acct-face { position: relative; flex: none; width: 48px; height: 48px; padding: 0; border: 0; border-radius: 50%; background: none; cursor: pointer; }
.cm-acct-face i { width: 48px !important; height: 48px !important; font-size: 1.25rem !important; }
.cm-acct-face .pen { position: absolute; right: -3px; bottom: -3px; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; background: #fff; color: #1f2a2c; border: 1px solid rgba(0,0,0,.15); box-shadow: 0 1px 4px rgba(0,0,0,.2); }
.cm-acct-face:focus-visible { outline: 3px solid #0E8A9E; outline-offset: 2px; }
.cm-acct-look { margin-top: 12px; padding: 12px; border-radius: 14px; background: rgba(127,127,127,.1); display: grid; gap: 10px; }
.cm-acct-look[hidden] { display: none; }
.cm-acct-dots { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; font-size: .84rem; font-weight: 800; }
.cm-acct-dots span { margin-right: 4px; }
.cm-acct-dots button { width: 24px; height: 24px; padding: 0; border-radius: 50%; border: 2px solid transparent; background: var(--c); cursor: pointer; box-shadow: inset 0 0 0 2px rgba(255,255,255,.7); }
.cm-acct-dots button[aria-pressed="true"] { border-color: currentColor; }
.cm-acct-look .cm-acct-row { justify-content: flex-start; flex-wrap: wrap; gap: 6px; }
.cm-acct-look button.cm-acct-btn { min-height: 36px; padding: 0 12px; font-size: .82rem; }
.cm-acct-look p { margin: 0 !important; font-size: .8rem !important; }
.cm-acct-err { margin: 0 !important; color: #B3261E; font-weight: 700; }
.cm-acct-menu.dark .cm-acct-err { color: #FFB4AB; }
@media (max-width: 520px) { .cm-acct-in .cm-acct-label { display: none; } .cm-acct-in { width: 40px; padding: 0; justify-content: center; } }
`;
function addCss() {
  if (document.getElementById('cm-acct-css')) return;
  const s = document.createElement('style');
  s.id = 'cm-acct-css'; s.textContent = CSS;
  document.head.append(s);
}

// host: an empty element in a header. signIn: show "Sign in" when signed out (the website);
// the apps show nothing until you're signed in (their own Drive buttons sign in too).
export function mountAccount(host, { signIn = false } = {}) {
  if (!host || !accountReady() || host.dataset.acctMounted) return;
  host.dataset.acctMounted = '1';
  addCss();
  host.classList.add('cm-acct');
  let open = false, confirm = false, error = '', busy = false, editing = false, picErr = false;

  const render = () => {
    const a = account();
    if (!a) {
      open = confirm = false;
      host.innerHTML = signIn ? `<button type="button" class="cm-acct-in" data-acct="in" title="${esc(t('signInTitle'))}" ${busy ? 'aria-busy="true"' : ''}>${G_LOGO}<span class="cm-acct-label">${t('signIn')}</span></button>
        ${error ? `<div class="cm-acct-menu ${isDark() ? 'dark' : ''}" role="alert"><p class="cm-acct-err">${esc(error)}</p></div>` : ''}` : '';
      return;
    }
    const look = accountLook();
    const c = look.color || colorFor(a.email);
    const face = look.pic ? ` pic" style="background-image:url('${look.pic}')` : `" style="background:${c}`;
    host.innerHTML = `<button type="button" class="cm-acct-me${look.pic ? ` pic" style="--cm-acct:${c};background-image:url('${look.pic}')` : `" style="--cm-acct:${c}`}" data-acct="me" aria-haspopup="true" aria-expanded="${open}" aria-label="${esc(t('acct'))}: ${esc(a.name || a.email)}" title="${esc(a.name ? `${a.name} · ${a.email}` : a.email)}">${esc(initial(a))}</button>
      ${open ? `<div class="cm-acct-menu ${isDark() ? 'dark' : ''}" role="dialog" aria-label="${esc(t('acct'))}">
        <div class="cm-acct-who"><button type="button" class="cm-acct-face" data-acct="edit" aria-expanded="${editing}" aria-label="${esc(t('edit'))}" title="${esc(t('edit'))}"><i class="${face}" aria-hidden="true">${esc(initial(a))}</i><span class="pen" aria-hidden="true"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></span></button><div>${a.name ? `<b>${esc(a.name)}</b>` : ''}<span>${esc(a.email)}</span></div></div>
        <div class="cm-acct-look" ${editing ? '' : 'hidden'}>
          <div class="cm-acct-dots" role="group" aria-label="${esc(t('colour'))}"><span>${esc(t('colour'))}</span>${COLORS.map(x => `<button type="button" data-acct="color" data-c="${x}" style="--c:${x}" aria-label="${x}" aria-pressed="${!look.pic && x === c}"></button>`).join('')}</div>
          <div class="cm-acct-row"><button type="button" class="cm-acct-btn" data-acct="pick">${esc(t('pick'))}</button>${look.pic ? `<button type="button" class="cm-acct-btn" data-acct="drop">${esc(t('drop'))}</button>` : ''}</div>
          ${picErr ? `<p class="cm-acct-err" role="alert">${esc(t('picFail'))}</p>` : `<p>${esc(t('picNote'))}</p>`}
        </div>
        ${confirm
          ? `<p>${esc(t('sure'))}</p><div class="cm-acct-row"><button type="button" class="cm-acct-btn" data-acct="cancel">${t('cancel')}</button><button type="button" class="cm-acct-btn main" data-acct="yes">${t('yes')}</button></div>`
          : `<p>${esc(t('note'))}</p><button type="button" class="cm-acct-btn wide" data-acct="out">${t('out')}</button>`}
      </div>` : ''}`;
  };
  const close = () => { if (!open && !error) return; open = confirm = editing = picErr = false; error = ''; render(); };
  const choosePicture = () => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.addEventListener('change', async () => {
      const f = inp.files?.[0]; if (!f) return;
      try { picErr = !setAccountLook({ pic: await squarePicture(f) }); }
      catch { picErr = true; }
      open = editing = true; render();
      host.querySelector('[data-acct="pick"]')?.focus();
    });
    inp.click();
  };

  host.addEventListener('click', async e => {
    const b = e.target.closest('[data-acct]'); if (!b) return;
    const act = b.dataset.acct;
    if (act === 'in') {
      if (busy) return;
      busy = true; error = ''; render();
      try { await signInAccount(); }
      catch (err) { if (!/popup_closed|access_denied|popup_failed/.test(err.message)) { error = t('failed'); setTimeout(() => { error = ''; render(); }, 5000); } }
      busy = false; render();
      host.querySelector('button')?.focus();
      return;
    }
    if (act === 'edit') { editing = !editing; picErr = false; render(); host.querySelector('[data-acct="edit"]')?.focus(); return; }
    if (act === 'color') { setAccountLook({ color: b.dataset.c, pic: '' }); host.querySelector(`[data-c="${b.dataset.c}"]`)?.focus(); return; }
    if (act === 'pick') { choosePicture(); return; }
    if (act === 'drop') { setAccountLook({ pic: '' }); host.querySelector('[data-acct="pick"]')?.focus(); return; }
    if (act === 'me') { open = !open; confirm = editing = picErr = false; render(); if (open) host.querySelector('[data-acct="out"]')?.focus(); return; }
    if (act === 'out') { confirm = true; render(); host.querySelector('[data-acct="cancel"]')?.focus(); return; }
    if (act === 'cancel') { confirm = false; render(); host.querySelector('[data-acct="out"]')?.focus(); return; }
    if (act === 'yes') { open = confirm = false; forgetAccount(); return; }
  });
  host.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { close(); host.querySelector('[data-acct="me"]')?.focus(); } });
  document.addEventListener('pointerdown', e => { if (!host.contains(e.target)) close(); }, true);
  onAccount(render);
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  render();
}

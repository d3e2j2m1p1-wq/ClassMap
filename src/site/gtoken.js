// ═══════════════════════════════════════════════
//  One Google Drive connection for every ClassMap app, that survives refreshes, going back,
//  new tabs and moving between apps (worker/google.js keeps Google's long-lasting key locked in
//  a cookie on this device; this asks it for one-hour keys).
//    serverOn()            is classmap.dev set up for it? (not on a test or dev server)
//    serverToken()         { token, until, email } or null (not connected yet, or signed out)
//    connectWithGoogle()   off to Google's sign-in page, and back to this page
//    disconnectGoogle()    this device is signed out of Drive (the key is cancelled)
//    connectReturn()       { result: 'connected' | 'cancelled' | 'failed' | '', app } when just back (?google=…)
//  When it's not set up, each app falls back to Google's pop-up, as before.
// ═══════════════════════════════════════════════
let status = null, cache = null, inflight = null;
const INTENT = 'cm-g-intent';

export async function serverOn() {
  if (status !== null) return status;
  try {
    const r = await fetch('/api/google/status', { cache: 'no-store' });
    status = r.ok && /json/.test(r.headers.get('Content-Type') || '') && (await r.json()).on === true;
  } catch { status = false; }
  return status;
}

export async function serverToken({ fresh = false } = {}) {
  if (!fresh && cache && Date.now() < cache.until - 60000) return cache;
  if (!(await serverOn())) return null;
  if (inflight) return inflight;
  inflight = fetch('/api/google/token', { method: 'POST', headers: { 'X-ClassMap': '1' }, cache: 'no-store' })
    .then(async r => {
      if (!r.ok) { cache = null; return null; }
      const j = await r.json();
      cache = { token: j.access_token, until: Date.now() + (Number(j.expires_in) || 3600) * 1000, email: j.email || '' };
      return cache;
    })
    .catch(() => null)
    .finally(() => { inflight = null; });
  return inflight;
}

// Off to Google's page. `app` says who asked, so that app finishes turning sync on when we're back.
export function connectWithGoogle(app = '', hint = '') {
  try { if (app) sessionStorage.setItem(INTENT, app); } catch { /* private mode */ }
  const search = location.search.replace(/([?&])google=[a-z]+&?/, '$1').replace(/[?&]$/, '');
  const back = location.pathname + search + location.hash;
  location.assign('/api/google/start?return=' + encodeURIComponent(back) + (hint ? '&hint=' + encodeURIComponent(hint) : ''));
  return new Promise(() => {});   // the page is leaving
}

export async function disconnectGoogle() {
  cache = null;
  try { await fetch('/api/google/signout', { method: 'POST', headers: { 'X-ClassMap': '1' } }); } catch { /* offline: the key stays until next time */ }
}

// Just back from Google? Read (and tidy away) the ?google=… mark, and say which app asked.
let returned = null;
export function connectReturn() {
  if (returned) return returned;
  const m = /[?&]google=(connected|cancelled|failed)\b/.exec(location.search);
  let app = '';
  try { app = sessionStorage.getItem(INTENT) || ''; } catch { /* private mode */ }
  if (m) {
    const search = location.search.replace(/([?&])google=[a-z]+&?/, '$1').replace(/[?&]$/, '');
    history.replaceState(history.state, '', location.pathname + search + location.hash);
    try { sessionStorage.removeItem(INTENT); } catch { /* */ }
  }
  returned = { result: m ? m[1] : '', app: m ? app : '' };
  return returned;
}

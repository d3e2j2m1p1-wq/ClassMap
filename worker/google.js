// ═══════════════════════════════════════════════
//  /api/google/…: staying connected to Google Drive, across refreshes, tabs and every app
//
//  You sign in once (Google's own page). Google gives ClassMap a long-lasting key (a refresh
//  token). It's locked (AES-GCM, with a key only this worker can make) and put in a cookie on
//  YOUR device that pages can't read (HttpOnly). After that, any ClassMap app asks here for a
//  one-hour Drive key, and this worker asks Google with the locked one. Nothing is stored here:
//  no database, no logs; the key only passes through. Sign out deletes the cookie and cancels
//  the key with Google.
//
//  Routes
//   GET  /api/google/status    { on, client, looksRight }: whether this is set up (both secrets present), and
//                              enough of the (public) client ID to check it's the right one
//   GET  /api/google/start     → Google's sign-in page (?return=/app/ &hint=email)
//   GET  /api/google/callback  ← Google comes back here; the cookie is set; back to ?return
//   POST /api/google/token     { access_token, expires_in, email } or 401
//   POST /api/google/signout   the cookie is deleted and the key cancelled
//  Needs two worker secrets: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (wrangler secret put).
//  GOOGLE_OAUTH_FAKE=1 (tests only) stands in for Google, so nothing leaves the machine.
// ═══════════════════════════════════════════════
const SCOPES = 'openid email https://www.googleapis.com/auth/drive.file';
const COOKIE = 'cm_g', STATE = 'cm_gs', MAX_AGE = 180 * 86400;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

const fake = env => env.GOOGLE_OAUTH_FAKE === '1';
// a pasted value may carry spaces, a line break or quotes: Google wants it bare
const bare = v => String(v || '').trim().replace(/^["']+|["']+$/g, '').trim();
const cid = env => bare(env.GOOGLE_CLIENT_ID), csec = env => bare(env.GOOGLE_CLIENT_SECRET);
const ready = env => fake(env) || !!(cid(env) && csec(env));
// what /status shows of the client ID (it is public: it is in every page's code), so a wrong one can be spotted
const idShown = env => { const id = cid(env); return !id ? '' : id.length > 40 ? id.slice(0, 12) + '…' + id.slice(-28) : id; };

function cookies(request) {
  const out = {};
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
function setCookie(url, name, value, maxAge, path = '/api/google') {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
}

// the lock: a key made from the client secret (so only this worker can open the cookie)
async function lockKey(env) {
  const base = await crypto.subtle.importKey('raw', enc.encode(csec(env) || 'fake-secret-for-tests'), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('classmap-google-cookie'), info: enc.encode('v1') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function lock(env, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lockKey(env), enc.encode(JSON.stringify(obj)));
  return b64u(iv) + '.' + b64u(ct);
}
async function unlock(env, value) {
  try {
    const [iv, ct] = String(value || '').split('.');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv) }, await lockKey(env), unb64u(ct));
    return JSON.parse(dec.decode(pt));
  } catch { return null; }
}

// where to go back to: only a page of this site
const safeReturn = r => (typeof r === 'string' && /^\/(?!\/)[^\s\\]*$/.test(r) ? r : '/');

// ── Google (or the pretend one, for tests) ──
let fakeCount = 0;
async function googleToken(env, params) {
  if (fake(env)) {
    if (params.grant_type === 'authorization_code') return { refresh_token: 'fake-refresh', access_token: 'fake-access-' + (++fakeCount), expires_in: 3600, email: 'me@example.com' };
    if (params.refresh_token === 'fake-refresh-revoked') return { error: 'invalid_grant' };
    return { access_token: 'fake-access-' + (++fakeCount), expires_in: 3600 };
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cid(env), client_secret: csec(env), ...params }),
  });
  return res.json();
}
async function emailOf(env, tok) {
  if (fake(env)) return tok.email || 'me@example.com';
  if (tok.id_token) {
    try { return JSON.parse(dec.decode(unb64u(tok.id_token.split('.')[1]))).email || ''; } catch { /* fall through */ }
  }
  const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + tok.access_token } });
  return r.ok ? (await r.json()).email || '' : '';
}

export async function google(request, url, env) {
  const route = url.pathname.slice('/api/google/'.length);
  if (route === 'status') return json({ on: ready(env), client: fake(env) ? 'test' : idShown(env), looksRight: fake(env) || /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(cid(env)) });
  if (!ready(env)) return json({ error: 'not set up' }, 404);

  if (route === 'start' && request.method === 'GET') {
    const state = b64u(crypto.getRandomValues(new Uint8Array(18)));
    const back = safeReturn(url.searchParams.get('return'));
    const redirect = url.origin + '/api/google/callback';
    const hint = (url.searchParams.get('hint') || '').slice(0, 200);
    const to = fake(env)
      ? `${redirect}?code=fake-code&state=${state}`
      : 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: cid(env), redirect_uri: redirect, response_type: 'code', scope: SCOPES,
        access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state, ...(hint ? { login_hint: hint } : {}),
      });
    return new Response(null, { status: 302, headers: { Location: to, 'Set-Cookie': setCookie(url, STATE, state + '.' + b64u(enc.encode(back)), 600), 'Cache-Control': 'no-store' } });
  }

  if (route === 'callback' && request.method === 'GET') {
    const [state, backB64] = (cookies(request)[STATE] || '').split('.');
    const back = safeReturn(backB64 ? dec.decode(unb64u(backB64)) : '/');
    const clearState = setCookie(url, STATE, '', 0);
    const goBack = (flag, extra = []) => {
      // the result rides in the query (?google=connected), so pages with #/routes keep their place
      const [path, hash = ''] = back.split(/#(.*)/s);
      const to = path + (path.includes('?') ? '&' : '?') + 'google=' + flag + (hash ? '#' + hash : '');
      const h = new Headers({ Location: to, 'Cache-Control': 'no-store' });
      h.append('Set-Cookie', clearState);
      extra.forEach(c => h.append('Set-Cookie', c));
      return new Response(null, { status: 302, headers: h });
    };
    if (!state || url.searchParams.get('state') !== state) return goBack('failed');      // not the sign-in this browser started
    if (url.searchParams.get('error') || !url.searchParams.get('code')) return goBack('cancelled');
    const tok = await googleToken(env, { grant_type: 'authorization_code', code: url.searchParams.get('code'), redirect_uri: url.origin + '/api/google/callback' });
    if (!tok.refresh_token) return goBack('failed');
    const email = await emailOf(env, tok);
    const value = await lock(env, { r: tok.refresh_token, e: email });
    return goBack('connected', [setCookie(url, COOKIE, value, MAX_AGE)]);
  }

  // the rest are asked by ClassMap's own pages only (a custom header can't be sent from another site)
  if (request.method !== 'POST' || request.headers.get('X-ClassMap') !== '1') return json({ error: 'not allowed' }, 403);
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return json({ error: 'not allowed' }, 403);
  const held = await unlock(env, cookies(request)[COOKIE]);

  if (route === 'token') {
    if (!held?.r) return json({ error: 'signed out' }, 401);
    const tok = await googleToken(env, { grant_type: 'refresh_token', refresh_token: held.r });
    if (!tok.access_token) {
      // the key was cancelled (in the Google account, or by Google): this device is signed out
      return json({ error: 'signed out' }, 401, tok.error === 'invalid_grant' ? { 'Set-Cookie': setCookie(url, COOKIE, '', 0) } : {});
    }
    return json({ access_token: tok.access_token, expires_in: Number(tok.expires_in) || 3600, email: held.e || '' });
  }
  if (route === 'signout') {
    if (held?.r && !fake(env)) { try { await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(held.r), { method: 'POST' }); } catch { /* the cookie goes anyway */ } }
    return json({ ok: true }, 200, { 'Set-Cookie': setCookie(url, COOKIE, '', 0) });
  }
  return json({ error: 'not found' }, 404);
}

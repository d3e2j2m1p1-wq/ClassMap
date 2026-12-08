// Staying connected to Google Drive: sign in once, and a refresh, going back or another app
// keeps the connection (worker/google.js holds Google's long-lasting key in a locked cookie on
// the device). Runs on the built site with the worker, where a pretend Google stands in.
import { test, expect } from '@playwright/test';

test.use({ baseURL: 'http://127.0.0.1:8799' });

// a pretend Google Drive (the Drive calls go from the page straight to Google)
async function fakeDrive(page) {
  const seen = { auth: [] };
  let file = null, modified = 0;
  await page.route('https://www.googleapis.com/**', async route => {
    const req = route.request(), url = req.url(), m = req.method();
    seen.auth.push(req.headers().authorization || '');
    const meta = () => ({ id: 'f1', modifiedTime: 't' + modified });
    if (url.includes('/oauth2/v3/userinfo')) return route.fulfill({ json: { email: 'me@example.com' } });
    if (url.includes('/upload/drive/v3/files') && (m === 'POST' || m === 'PATCH')) { modified++; file = {}; return route.fulfill({ json: meta() }); }
    if (url.includes('alt=media')) return route.fulfill({ json: file || {} });
    if (url.includes('/drive/v3/files?q=')) return route.fulfill({ json: { files: file ? [meta()] : [] } });
    if (url.includes('/drive/v3/files/f1')) return route.fulfill({ json: meta() });
    return route.fulfill({ status: 404, body: '' });
  });
  // Google's pop-up script must never be needed
  await page.route('https://accounts.google.com/**', route => route.abort());
  return seen;
}

test('the worker: set up, locked cookie, only ClassMap pages may ask, and only back to this site', async ({ page, request }) => {
  expect(await (await request.get('/api/google/status')).json()).toEqual({ on: true });
  // without the cookie: signed out
  const none = await request.post('/api/google/token', { headers: { 'X-ClassMap': '1' } });
  expect(none.status()).toBe(401);
  // without ClassMap's header (another site can't send it): refused
  expect((await request.post('/api/google/token')).status()).toBe(403);
  // the way back must be a page of this site
  await page.goto('/api/google/start?return=' + encodeURIComponent('//evil.example/x'));
  await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:8799\/\?google=connected/);
  // the cookie can't be read by the page
  expect(await page.evaluate(() => document.cookie)).not.toContain('cm_g');
  const ok = await page.evaluate(async () => (await fetch('/api/google/token', { method: 'POST', headers: { 'X-ClassMap': '1' } })).json());
  expect(ok.access_token).toMatch(/^fake-access-/);
  expect(ok.email).toBe('me@example.com');
});

test('Seating: sign in once, then a refresh and another app need no button; signing out ends it', async ({ page }) => {
  const seen = await fakeDrive(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('cm-welcome-seen', '1'); localStorage.setItem('cm-lang', 'en'); } });
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await page.getByRole('button', { name: /Sign in with Google/ }).click();
  // off to (pretend) Google and back, then Drive saving turns on by itself
  await page.waitForURL(/\/app\/$/);
  await expect(page.locator('.sync-pill')).toContainText('Saved to Drive', { timeout: 15000 });
  expect(seen.auth.some(a => /^Bearer fake-access-/.test(a))).toBe(true);
  // a refresh: still connected, no button
  await page.reload();
  await page.waitForFunction(() => window.__classmapStarted);
  await expect(page.locator('.sync-pill')).toContainText('Saved to Drive', { timeout: 15000 });
  await expect(page.getByRole('button', { name: /Sign in with Google|Reconnect/ })).toHaveCount(0);
  // another app on the site gets a key without asking
  await page.goto('/slides/');
  const tok = await page.evaluate(async () => (await fetch('/api/google/token', { method: 'POST', headers: { 'X-ClassMap': '1' } })).status);
  expect(tok).toBe(200);
  // Sign out in the header: the connection ends on this device
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await page.locator('#cmBar [data-acct="me"]').click();
  await page.locator('#cmBar [data-acct="out"]').click();
  await page.locator('#cmBar [data-acct="yes"]').click();
  await expect.poll(() => page.evaluate(async () => (await fetch('/api/google/token', { method: 'POST', headers: { 'X-ClassMap': '1' } })).status)).toBe(401);
});

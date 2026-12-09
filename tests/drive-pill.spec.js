// The Google Drive pill in every app's header (src/site/gpill.js, src/site/drivestatus.js):
// connected or not, synced, uploading, downloading, offline, a problem; the menu; Spanish; phones.
// Google is faked: no network.
import { test, expect } from '@playwright/test';

async function fakeGoogle(page, { slow = 0 } = {}) {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('once')) { sessionStorage.setItem('once', '1'); localStorage.setItem('cm-welcome-seen', '1'); localStorage.setItem('cm-lang', 'en'); }
    window.google = { accounts: { oauth2: {
      initTokenClient: cfg => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600 }), 10) }),
      revoke: (t, cb) => cb && cb(),
    } } };
  });
  const drive = { file: null, modified: 0, slow, fail: false };
  const meta = () => ({ id: 'f1', modifiedTime: 't' + drive.modified });
  await page.route('https://www.googleapis.com/**', async route => {
    const req = route.request(), url = req.url(), m = req.method();
    if (url.includes('/oauth2/v3/userinfo')) return route.fulfill({ json: { email: 'teacher@example.com' } });
    if (url.includes('/upload/drive/v3/files') && (m === 'POST' || m === 'PATCH')) {
      if (drive.slow) await new Promise(r => setTimeout(r, drive.slow));
      if (drive.fail) return route.fulfill({ status: 500, body: '' });
      const body = req.postData();
      drive.file = m === 'POST' ? JSON.parse(body.split('\r\n\r\n')[2].split('\r\n--')[0]) : JSON.parse(body);
      drive.modified++;
      return route.fulfill({ json: meta() });
    }
    if (url.includes('alt=media')) { if (drive.slow) await new Promise(r => setTimeout(r, drive.slow)); return route.fulfill({ json: drive.file }); }
    if (url.includes('/drive/v3/files?q=')) return route.fulfill({ json: { files: drive.file ? [meta()] : [] } });
    if (url.includes('/drive/v3/files/f1')) return route.fulfill({ json: drive.file ? meta() : {} });
    return route.fulfill({ status: 404, body: '' });
  });
  return drive;
}
async function seating(page) {
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
}
const addClass = (page, name) => page.evaluate(n => { document.getElementById('newClassInput').value = n; window.__cm.addLandingClass(); }, name);

test('Seating: Connect Drive, then Synced; uploading and downloading show while they happen; offline; a problem says Try again', async ({ page, context }) => {
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const drive = await fakeGoogle(page);
  await seating(page);
  const pill = page.locator('#cmBar .cm-gpill');
  await expect(pill).toHaveAttribute('data-kind', 'off');
  await expect(pill).toHaveText('Connect Drive');
  await expect(page.locator('#cmBar [data-acct]')).toHaveCount(0);   // one Google button, not two

  await pill.click();
  await expect(pill).toHaveAttribute('data-kind', 'synced');
  await expect(pill).toHaveText('Synced');
  await expect(pill).toHaveAttribute('aria-label', 'Google Drive: Synced · teacher@example.com');

  // a change here: ↑ while it goes up
  drive.slow = 1500;
  await addClass(page, 'Period 1');
  await expect(pill).toHaveAttribute('data-kind', 'up', { timeout: 10000 });
  await expect(pill).toHaveText('Uploading…');
  await expect(pill.locator('.cm-gpill-arrow')).toBeVisible();
  await expect(pill).toHaveAttribute('data-kind', 'synced', { timeout: 10000 });
  expect(drive.file.classes.map(c => c.name)).toContain('Period 1');

  // another device's change: ↓ while it comes down
  drive.file = { ...drive.file, updatedAt: Date.now() + 1000, classes: [...drive.file.classes, { id: 'ipad', name: 'iPad class', students: [], hardRules: [] }] };
  drive.modified++;
  await page.evaluate(() => { window.__cm.syncNow(); });
  await expect(pill).toHaveAttribute('data-kind', 'down', { timeout: 10000 });
  await expect(pill).toHaveText('Downloading…');
  await expect(pill).toHaveAttribute('data-kind', 'synced', { timeout: 10000 });
  drive.slow = 0;

  // no internet: Offline, and the menu says the changes are safe
  await context.setOffline(true);
  await expect(pill).toHaveAttribute('data-kind', 'offline');
  await expect(pill).toHaveText('Offline');
  await pill.click();
  await expect(page.locator('.cm-gpill-menu')).toContainText('sync when you\'re back online');
  await expect(page.locator('[data-gp="sync"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await context.setOffline(false);
  await expect(pill).toHaveAttribute('data-kind', 'synced');

  // Google Drive fails: Try again, and the menu's button tries again
  drive.fail = true;
  await addClass(page, 'Period 2');
  await expect(pill).toHaveAttribute('data-kind', 'error', { timeout: 10000 });
  await expect(pill).toHaveText('Try again');
  drive.fail = false;
  await pill.click();
  await expect(page.locator('.cm-gpill-menu')).toContainText('The last sync didn\'t work');
  await page.locator('[data-gp="sync"]').click();
  await expect(pill).toHaveAttribute('data-kind', 'synced', { timeout: 10000 });
  expect(drive.file.classes.map(c => c.name)).toContain('Period 2');

  // the menu: the account, when it last synced, Sync now, Sign out (asks first; Cancel keeps it)
  await pill.click();
  const menu = page.locator('.cm-gpill-menu');
  await expect(menu.locator('[data-gp="email"]')).toHaveText('teacher@example.com');
  await expect(menu.locator('[data-gp="when"]')).toHaveText('Last synced just now');
  await menu.locator('[data-gp="out"]').click();
  await menu.locator('[data-gp="cancel"]').click();
  await expect(pill).toHaveAttribute('data-kind', 'synced');
  await page.mouse.click(640, 500);
  await expect(menu).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('after a reload without the lasting connection: Sign in again, and one tap brings it back', async ({ page }) => {
  await fakeGoogle(page);
  await seating(page);
  const pill = page.locator('#cmBar .cm-gpill');
  await pill.click();
  await expect(pill).toHaveAttribute('data-kind', 'synced');
  await page.reload();
  await page.waitForFunction(() => window.__classmapStarted);
  await expect(pill).toHaveAttribute('data-kind', 'reconnect');
  await expect(pill).toHaveText('Sign in again');
  await pill.click();
  await expect(page.locator('.cm-gpill-menu')).toContainText('The connection to Google ended');
  await page.locator('[data-gp="connect"]').click();
  await expect(pill).toHaveAttribute('data-kind', 'synced');
});

test('Spanish, a phone (just the G and its dot), and Slides and Library use the same pill', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  await fakeGoogle(page);
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await seating(page);
  const pill = page.locator('#cmBar .cm-gpill');
  await expect(pill).toHaveAttribute('aria-label', /Conectar Google Drive/);
  await pill.tap();
  await expect(pill).toHaveAttribute('data-kind', 'synced');
  await expect(pill).toHaveAttribute('aria-label', 'Google Drive: Sincronizado · teacher@example.com');
  // a phone: a round G, the word hidden, the dot on it
  const box = await pill.boundingBox();
  expect(Math.round(box.width)).toBe(38);
  await expect(pill.locator('.cm-gpill-label')).toHaveCSS('width', '1px');
  await expect(pill.locator('.cm-gpill-dot')).toBeVisible();
  await pill.tap();
  const menu = page.locator('.cm-gpill-menu');
  await expect(menu.locator('[data-gp="sync"]')).toHaveText('Sincronizar ahora');
  await expect(menu.locator('[data-gp="out"]')).toHaveText('Cerrar sesión en este dispositivo');
  const mb = await menu.boundingBox();
  expect(mb.x).toBeGreaterThanOrEqual(0);
  expect(mb.x + mb.width).toBeLessThanOrEqual(390);
  // Slides and Library: the same pill
  await page.goto('/slides/');
  await expect(page.locator('.sl-appbar .cm-gpill')).toHaveAttribute('aria-label', /Conectar Google Drive/);
  await page.goto('/library/');
  await expect(page.locator('.cm-bar .cm-gpill')).toBeVisible({ timeout: 15000 });
  await ctx.close();
});

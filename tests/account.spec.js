// ClassMap's one Google sign-in (src/site/account.js). Google is faked: no network.
import { test, expect } from '@playwright/test';

async function fakeGoogle(page, { email = 'miguel@example.com', name = 'Miguel Davila' } = {}) {
  await page.addInitScript(() => {
    localStorage.setItem('cm-welcome-seen', '1');
    window.__reqs = [];
    window.google = { accounts: { oauth2: {
      initTokenClient: cfg => ({ requestAccessToken: o => { window.__reqs.push({ scope: cfg.scope, ...o }); setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600 }), 10); } }),
      revoke: (t, cb) => cb && cb(),
    } } };
  });
  const drive = { uploads: 0 };
  await page.route('https://www.googleapis.com/**', route => {
    const url = route.request().url(), m = route.request().method();
    if (url.includes('/oauth2/v3/userinfo')) return route.fulfill({ json: { email, name } });
    if (url.includes('/upload/drive/v3/files') && (m === 'POST' || m === 'PATCH')) { drive.uploads++; return route.fulfill({ json: { id: 'f1', modifiedTime: 't1' } }); }
    if (url.includes('/drive/v3/files?q=')) return route.fulfill({ json: { files: [] } });
    return route.fulfill({ status: 404, body: '' });
  });
  return drive;
}
const store = (page, k) => page.evaluate(k => localStorage.getItem(k), k);

test('sign in from the header: the same account on every page and app, then sign out on this device', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await fakeGoogle(page);
  await page.goto('/');
  // signed out: a Sign in button, and Google isn't loaded until it's tapped
  await expect(page.locator('.sh-acct [data-acct="in"]')).toBeVisible();
  await page.locator('.sh-acct [data-acct="in"]').click();
  await expect(page.locator('.sh-acct [data-acct="me"]')).toHaveText('M');
  const req = await page.evaluate(() => window.__reqs[0]);
  expect(req.scope).toBe('openid email');
  expect(req.prompt).toBe('select_account');
  // only the name and email are kept: no token, no picture
  expect(JSON.parse(await store(page, 'cm-account'))).toEqual({ email: 'miguel@example.com', name: 'Miguel Davila' });

  await page.locator('.sh-acct [data-acct="me"]').click();
  const menu = page.locator('.sh-acct .cm-acct-menu');
  await expect(menu).toContainText('Miguel Davila');
  await expect(menu).toContainText('miguel@example.com');
  await expect(menu).toContainText('you turn on in each app');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  // the Apps page shows it too; the apps show their Google Drive pill instead of the picture
  await page.goto('/apps/');
  await expect(page.locator('.sh-acct [data-acct="me"]')).toBeVisible();
  for (const [url, bar] of [['/slides/', '.sl-appbar'], ['/app/', '#cmBar'], ['/library/', '.cm-bar']]) {
    await page.goto(url);
    await expect(page.locator(`${bar} .cm-gpill`)).toBeVisible({ timeout: 15000 });
    await expect(page.locator(`${bar} [data-acct]`)).toHaveCount(0);
  }
  await page.goto('/pixel/');
  await expect(page.locator('.px-appbar .cm-bar-lang')).toBeVisible();
  await expect(page.locator('.px-appbar [data-acct], .px-appbar .cm-gpill')).toHaveCount(0);

  // sign out (asks first), back on the website
  await page.goto('/');
  await page.locator('.sh-acct [data-acct="me"]').click();
  await page.locator('.sh-acct [data-acct="out"]').click();
  await expect(menu).toContainText('Your work stays on this device');
  await page.locator('.sh-acct [data-acct="cancel"]').click();
  await expect(page.locator('.sh-acct [data-acct="me"]')).toBeVisible();
  await page.locator('.sh-acct [data-acct="out"]').click();
  await page.locator('.sh-acct [data-acct="yes"]').click();
  await expect(page.locator('.sh-acct [data-acct="in"]')).toBeVisible();
  expect(await store(page, 'cm-account')).toBeNull();
  // the apps offer Connect Drive when signed out
  await page.goto('/slides/');
  await expect(page.locator('.sl-appbar .cm-gpill')).toHaveAttribute('data-kind', 'off');
  expect(errors).toEqual([]);
});

test('Seating: Drive saving uses the header account without asking which one, and shows it after', async ({ page }) => {
  const drive = await fakeGoogle(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('once')) { sessionStorage.setItem('once', '1'); localStorage.setItem('cm-account', JSON.stringify({ email: 'miguel@example.com', name: 'Miguel Davila' })); } });
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await page.locator('#cmBar .cm-gpill').click();
  await expect(page.locator('#cmBar .cm-gpill')).toHaveAttribute('data-kind', 'synced');
  const req = await page.evaluate(() => window.__reqs.at(-1));
  expect(req.hint).toBe('miguel@example.com');
  expect(req.prompt).toBe('');
  expect(drive.uploads).toBe(1);

  // Sign out in the pill's menu forgets the account and turns off Drive saving
  await page.locator('#cmBar .cm-gpill').click();
  await page.locator('#cmBar [data-gp="out"]').click();
  await page.locator('#cmBar [data-gp="yes"]').click();
  await expect(page.locator('#cmBar .cm-gpill')).toHaveAttribute('data-kind', 'off');
  expect(await store(page, 'classmap_sync')).toBeNull();
  expect(await store(page, 'cm-account')).toBeNull();
});

test('someone already saving to Drive in an app is signed in on the website; a new app sign-in is remembered', async ({ page }) => {
  await fakeGoogle(page, { email: 'teacher@example.com', name: 'Ana' });
  await page.addInitScript(() => { if (!sessionStorage.getItem('once')) { sessionStorage.setItem('once', '1'); localStorage.setItem('cm-lib-sync', JSON.stringify({ email: 'old@example.com' })); } });
  await page.goto('/');
  await expect(page.locator('.sh-acct [data-acct="me"]')).toHaveText('O');
  // Seating signs in with whichever account Google gives: that's the account everywhere now
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await page.locator('#cmBar .cm-gpill').click();
  await expect(page.locator('#cmBar .cm-gpill')).toHaveAttribute('data-kind', 'synced');
  await page.goto('/');
  await expect(page.locator('.sh-acct [data-acct="me"]')).toHaveText('T');
});

test('Spanish, and the phone header still fits', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await fakeGoogle(page);
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await page.goto('/');
  await expect(page.locator('.sh-acct [data-acct="in"]')).toHaveAttribute('title', /Inicia sesión con Google/);
  await page.locator('.sh-acct [data-acct="in"]').tap();
  await page.locator('.sh-acct [data-acct="me"]').tap();
  await expect(page.locator('.sh-acct .cm-acct-menu')).toContainText('Cerrar sesión en este dispositivo');
  const bar = await page.locator('.sh-bar').boundingBox();
  expect(bar.x + bar.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await ctx.close();
});

test('the account picture: choose a colour or a picture (kept on this device), every page shows it, signing out removes it', async ({ page }) => {
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await fakeGoogle(page);
  await page.goto('/');
  await page.locator('.sh-acct [data-acct="in"]').click();
  const me = page.locator('.sh-acct [data-acct="me"]');
  await expect(me).toHaveText('M');
  await me.click();
  // the picture in the menu has a pencil: it opens the colours and "Choose a picture…"
  await page.locator('.sh-acct [data-acct="edit"]').click();
  await page.locator('.sh-acct [data-acct="color"][data-c="#7353BA"]').click();
  await expect(me).toHaveCSS('background-color', 'rgb(115, 83, 186)');
  const chooser = page.waitForEvent('filechooser');
  await page.locator('.sh-acct [data-acct="pick"]').click();
  await (await chooser).setFiles({ name: 'me.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAADwAAAAoCAIAAAAt2Q6oAAAARklEQVR42u3OQQ0AIAwAsYEnDBAeaJhz3KBijyU9AZeOdzNqWvsUnWc0DBoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhq6Tx/M3AKGxy307AAAAABJRU5ErkJggg==', 'base64') });
  await expect(me).toHaveClass(/pic/);
  await expect(me).toHaveCSS('background-image', /data:image\//);
  const look = JSON.parse(await store(page, 'cm-account-look'));
  expect(look.email).toBe('miguel@example.com');
  expect(look.pic.length).toBeLessThan(20000);      // made small: 128 px
  // the Apps page shows the same picture
  await page.goto('/apps/');
  await expect(page.locator('.sh-acct [data-acct="me"]')).toHaveCSS('background-image', /data:image\//);
  // Remove picture goes back to the letter
  await page.goto('/');
  await me.click();
  await page.locator('.sh-acct [data-acct="edit"]').click();
  await page.locator('.sh-acct [data-acct="drop"]').click();
  await expect(me).not.toHaveClass(/pic/);
  await expect(me).toHaveText('M');
  // signing out forgets the picture and colour too
  await page.locator('.sh-acct [data-acct="out"]').click();
  await page.locator('.sh-acct [data-acct="yes"]').click();
  await expect(page.locator('.sh-acct [data-acct="in"]')).toBeVisible();
  expect(await store(page, 'cm-account-look')).toBeNull();
  expect(errors).toEqual([]);
});

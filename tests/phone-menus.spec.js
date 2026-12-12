// Menus on a phone: the apps menu (every app's bar) and Seating's ⚙ menu come up from the bottom at
// full width, above the tab bar, and only one is open at a time. (On an iPhone they ran off the sides
// of the screen, and both could be open together.)
import { test, expect } from '@playwright/test';
import { PHONE, noSideways, smallTargets } from './phone-checks.js';

test.use(PHONE);

async function open(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem('cm-ai', JSON.stringify({ tipSeen: true })));
  await page.goto('/app/');
  await page.waitForFunction(() => window.__cm && window.__classmapStarted);
  await page.evaluate(() => {
    const cm = window.__cm;
    document.getElementById('newClassInput').value = '6C'; cm.addLandingClass();
    cm.store.activeClassId = cm.store.landingData.classes[0].id; cm.saveLandingData(); cm.createNewChart();
  });
  await page.evaluate(() => window.goHome());
  return errors;
}
// on screen, full width (8 px each side), and above the tab bar
async function fits(page, sel) {
  await page.locator(sel).evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));   // it slides up as it opens
  const r = await page.locator(sel).boundingBox();
  const tabs = await page.locator('.landing-detail-tabs').boundingBox();
  expect(Math.round(r.x)).toBe(8);
  expect(Math.round(r.x + r.width)).toBe(390 - 8);
  expect(r.y).toBeGreaterThanOrEqual(0);
  expect(r.y + r.height).toBeLessThanOrEqual(tabs.y + 1);
}

test('the apps menu and ⚙ fit on screen, above the tabs, one at a time', async ({ page }) => {
  const errors = await open(page);
  const apps = page.locator('.cm-bar-pop'), gear = page.locator('.home-more-menu');
  await page.locator('.cm-bar-menu-btn').tap();
  await expect(apps).toBeVisible();
  await fits(page, '.cm-bar-pop');
  expect(await smallTargets(page, '.cm-bar-pop')).toEqual([]);
  // ⚙ closes the apps menu
  await page.locator('#homeMore .gear-btn').tap();
  await expect(gear).toBeVisible();
  await expect(apps).toBeHidden();
  await fits(page, '.home-more-menu');
  // and the apps menu closes ⚙
  await page.locator('.cm-bar-menu-btn').tap();
  await expect(apps).toBeVisible();
  await expect(gear).toBeHidden();
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined });
  test('⚙ still drops down under its button', async ({ page }) => {
    const errors = await open(page);
    await page.locator('#homeMore .gear-btn').click();
    const g = await page.locator('#homeMore .gear-btn').boundingBox(), m = await page.locator('.home-more-menu').boundingBox();
    expect(m.y).toBeGreaterThan(g.y + g.height - 2);
    expect(m.width).toBeLessThan(500);
    expect(errors).toEqual([]);
  });
});

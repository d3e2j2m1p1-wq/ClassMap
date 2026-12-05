// Seating refresh (push 3): the header like Slides and Pixel, line icons, chart cards with a
// picture of the room, colour themes, the backup reminder in ⚙, Save as picture, phones.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

async function start(page, { sample = true } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem('cm-ai', JSON.stringify({ tipSeen: true })));
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  if (sample) {
    await page.evaluate(() => window.__cm.createSampleClass());
    await page.waitForTimeout(300);
  }
  return errors;
}
const home = async page => { await page.evaluate(() => window.__cm.goHome()); await expect(page.locator('#landing-page')).toBeVisible(); };
const EMOJI = /[\u{1F300}-\u{1FAFF}☀-➿⭐⇡]/u;

test('home header: one slim band like the other apps, no flowers, Seating in the wren\'s hand, Send at the top', async ({ page }) => {
  const errors = await start(page, { sample: false });
  const box = await page.locator('.landing-header').boundingBox();
  expect(box.height).toBeLessThanOrEqual(62);
  await expect(page.locator('.landing-sprig, .landing-sprig-wrap')).toHaveCount(0);
  await expect(page.locator('.landing-subtitle')).toHaveText('Seating');
  await expect(page.locator('#cmBar .cm-bar-apps a')).toHaveText(['Seating charts', 'Notes', 'Slides', 'Library', 'Pixel']);
  await expect(page.locator('#cmBar .cm-bar-apps a[aria-current]')).toHaveText('Seating charts');
  // Send at the top opens Send or receive; the sidebar has no send card or code box any more
  await page.locator('.landing-header .hdr-send').click();
  await expect(page.locator('#shareDialog h2')).toHaveText('Send or receive classes');
  await page.keyboard.press('Escape');
  await expect(page.locator('.share-side, .got-code')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('line icons instead of emoji in the tabs, the class buttons and the chart header', async ({ page }) => {
  const errors = await start(page);
  await expect(page.locator('#panel-assign')).toHaveClass(/active/);
  for (const sel of ['#undoBtn', '#redoBtn', 'header [aria-label="Print"]', 'header [aria-label="Present"]', 'header [aria-label="Home"]', '.att-toggle', '.pts-toggle', '#assignFloatPanel .assign-float-title']) {
    await expect(page.locator(sel).locator('svg.ic')).toHaveCount(1);
    expect(await page.locator(sel).textContent()).not.toMatch(EMOJI);
  }
  await home(page);
  for (const tab of ['charts', 'roster', 'rules', 'tools']) {
    const t = page.locator(`.ld-tab[data-tab=${tab}]`);
    await expect(t.locator('svg.ic')).toHaveCount(1);
    expect(await t.textContent()).not.toMatch(EMOJI);
  }
  expect(errors).toEqual([]);
});

test('chart cards: a picture of the room with taken seats filled, the date as words, and it can still change', async ({ page }) => {
  const errors = await start(page);
  await home(page);
  const card = page.locator('.chart-card').first();
  await expect(card.locator('svg.cp')).toBeVisible();
  await expect(card.locator('.cp-seat')).toHaveCount(20);
  await expect(card.locator('.cp-seat.on')).toHaveCount(20);
  await expect(card.locator('.cp-table')).toHaveCount(5);
  // the date reads as words; the picker is underneath
  await expect(card.locator('.chart-date-btn')).toHaveText(/^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}$/);
  await card.locator('.chart-date-input').evaluate(el => { el.value = '2026-03-05'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await expect(page.locator('.chart-card').first().locator('.chart-date-btn')).toHaveText('Thu, Mar 5');
  // the card's tools are still there, with names
  for (const name of ['Send chart', 'Copy chart to today', 'Delete chart']) await expect(page.getByRole('button', { name }).first()).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('colour themes: pick one in ⚙, it colours the header and buttons, sticks, and the website uses the same one', async ({ page }) => {
  const errors = await start(page);
  await home(page);
  const band = () => page.locator('.landing-header').evaluate(el => getComputedStyle(el).backgroundColor);
  const before = await band();
  await page.locator('#homeMore [aria-haspopup]').click();
  await expect(page.locator('#hmThemes .hm-theme')).toHaveCount(4);
  await page.locator('#hmThemes [data-theme-pick="grove"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'grove');
  await expect(page.locator('#hmThemes [data-theme-pick="grove"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await band()).toBe('rgb(44, 58, 46)');
  expect(await band()).not.toBe(before);
  expect(await page.evaluate(() => localStorage.getItem('cm-site-theme'))).toBe('grove');
  // after a reload it's there before anything draws, and the chart editor's header follows
  await page.reload();
  await page.waitForFunction(() => window.__classmapStarted);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'grove');
  await page.locator('.chart-card').first().click();
  expect(await page.locator('header').evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(44, 58, 46)');
  // the website reads the same setting
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'grove');
  // ClassMap again
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await page.locator('#homeMore [aria-haspopup]').click();
  await page.locator('#hmThemes [data-theme-pick="classmap"]').click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /./);
  expect(errors).toEqual([]);
});

test('Save as picture: a PNG of the chart, named after the class and date', async ({ page }) => {
  const errors = await start(page);
  await expect(page.locator('#panel-assign')).toHaveClass(/active/);
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    page.getByRole('button', { name: 'Save as picture' }).click(),
  ]);
  expect(dl.suggestedFilename()).toMatch(/^Sample class .+\.png$/);
  const file = await dl.path();
  const head = fs.readFileSync(file).subarray(0, 8);
  expect([...head]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);   // a real PNG
  expect(fs.statSync(file).size).toBeGreaterThan(20000);
  await expect(page.locator('.pic-view')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('phone: the header fits, and someone new sees the welcome before the empty class list', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = await start(page, { sample: false });
  const bar = await page.locator('.landing-header').boundingBox();
  expect(bar.height).toBeLessThanOrEqual(62);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  for (const sel of ['.hdr-send', '.cm-bar-menu-btn', '#homeMore [aria-haspopup]', '#themeSwitchHome']) {
    const b = await page.locator('.landing-header ' + sel).boundingBox();
    expect(b.x + b.width).toBeLessThanOrEqual(360);
  }
  const welcome = await page.locator('.welcome').boundingBox();
  const classes = await page.locator('.landing-classes').boundingBox();
  expect(welcome.y).toBeLessThan(classes.y);
  expect(errors).toEqual([]);
  await ctx.close();
});

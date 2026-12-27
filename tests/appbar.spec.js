// The shared app bar (src/site/appbar.js): the same apps, square language switch and Google Drive pill in every app,
// and nothing in a header covering anything else, on a computer and on a phone.
import { test, expect } from '@playwright/test';

const APPS = [
  { id: 'seating', url: '/app/', bar: '#cmBar', head: '.landing-header', lang: true },
  { id: 'slides', url: '/slides/', bar: '.sl-appbar', head: '.sl-top', lang: true },
  { id: 'library', url: '/library/', bar: '.cm-bar', head: 'header[aria-label="ClassMap Library"]', lang: true },
  { id: 'pixel', url: '/pixel/', bar: '.px-appbar', head: '.px-top', lang: true, noDrive: true },
];
const NAMES = ['Seating charts', 'Notes', 'Library'];   // Pixel and Slides are retiring: no longer listed
const overlap = (a, b) => a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;

async function open(page, url) {
  await page.addInitScript(() => { if (sessionStorage.getItem('cm-test')) return; sessionStorage.setItem('cm-test', '1'); localStorage.setItem('cm-welcome-seen', '1'); localStorage.setItem('cm-lang', 'en'); });
  await page.goto(url);
}
// every visible control in the header, each must sit clear of the others and inside the screen
async function headerBoxes(page, head) {
  return page.locator(`${head} :is(a, button, select, input, .theme-switch):visible`).evaluateAll(els => els
    .filter(e => !e.closest('.cm-bar-pop, .cm-gpill-menu') && !(e.parentElement && e.parentElement.closest('button, a')))
    .map(e => { const r = e.getBoundingClientRect(); return { name: (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 30), x: r.x, y: r.y, width: r.width, height: r.height }; })
    .filter(r => r.width > 0 && r.height > 0));
}

for (const a of APPS) {
  test(`${a.id}: the shared bar on a computer`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await open(page, a.url);
    const bar = page.locator(a.bar);
    await expect(bar.locator('.cm-bar-apps a')).toHaveText(NAMES, { timeout: 15000 });
    await expect(bar.locator('.cm-bar-apps a[aria-current="page"]')).toHaveCount(a.id === 'pixel' || a.id === 'slides' ? 0 : 1);   // a retiring app isn't in the list, even in itself
    await expect(bar.locator('.cm-bar-lang')).toHaveCount(a.lang ? 1 : 0);
    await expect(bar.locator('.cm-bar-lang')).toHaveText('EN');
    const lb = await bar.locator('.cm-bar-lang').boundingBox();
    expect(Math.abs(lb.width - lb.height)).toBeLessThan(2);                 // a square
    await expect(bar.locator('.cm-gpill')).toHaveCount(a.noDrive ? 0 : 1);   // one Google Drive pill, no round account picture
    await expect(page.locator(`${a.head} [data-acct]`)).toHaveCount(0);
    const boxes = await headerBoxes(page, a.head);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++)
      expect(overlap(boxes[i], boxes[j]), `${boxes[i].name} covers ${boxes[j].name}`).toBe(false);
    expect(errors).toEqual([]);
  });

  test(`${a.id}: on a phone the apps fold into a menu and nothing in the header overlaps`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 760 }, hasTouch: true });
    const page = await ctx.newPage();
    await open(page, a.url);
    const bar = page.locator(a.bar);
    await expect(bar.locator('.cm-bar-menu-btn')).toBeVisible({ timeout: 15000 });
    await expect(bar.locator('.cm-bar-apps')).toBeHidden();
    const boxes = await headerBoxes(page, a.head);
    for (const b of boxes) expect(b.x + b.width, `${b.name} is off the screen`).toBeLessThanOrEqual(376);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++)
      expect(overlap(boxes[i], boxes[j]), `${boxes[i].name} covers ${boxes[j].name}`).toBe(false);
    await bar.locator('.cm-bar-menu-btn').click();
    const pop = bar.locator('.cm-bar-pop');
    await expect(pop.locator('a[data-app]')).toHaveText(NAMES);
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    await ctx.close();
  });
}

test('the language switch is the same in every app and they all follow it', async ({ page }) => {
  await open(page, '/slides/');
  await page.locator('.sl-appbar .cm-bar-lang').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('.sl-appbar .cm-bar-apps a')).toHaveText(['Mapas de asientos', 'Notas', 'Biblioteca']);
  await expect(page.locator('.sl-appbar .cm-bar-lang')).toHaveText('ES');
  // Seating picks it up and switches back on the spot, without a reload
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await expect(page.locator('#cmBar .cm-bar-lang')).toHaveText('ES');
  await page.locator('#cmBar .cm-bar-lang').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#cmBar .cm-bar-apps a').first()).toHaveText('Seating charts');
  expect(await page.evaluate(() => localStorage.getItem('cm-lang'))).toBe('en');
});

test('Seating on a phone: the helper bubble is in ⚙ on the home screen, so it covers nothing', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage();
  await open(page, '/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await expect(page.locator('.ai-bubble')).toBeHidden();
  await page.locator('#homeMore .gear-btn').click();
  await page.locator('.home-more-menu button', { hasText: 'Ask ClassMap' }).click();
  await expect(page.locator('.ai-panel')).toBeVisible();
  await ctx.close();
});

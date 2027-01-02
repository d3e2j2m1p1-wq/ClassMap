// The website on a phone (plan batch P6): Make it yours comes up from the bottom with Done always in
// view; the home page's apps are one row of cards to swipe; the Apps page is a grid of tiles and
// each opens its demo full screen; the top bar slims down while scrolling down.
import { test, expect } from '@playwright/test';
import { PHONE, noSideways, smallTargets } from './phone-checks.js';

function watch(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
const seen = page => page.addInitScript(() => { localStorage.setItem('cm-welcome-seen', '1'); sessionStorage.setItem('cm-seat-tutor', '1'); });
const spanish = page => page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'es'); } });
const inView = loc => loc.evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.width > 0; });

test.use(PHONE);

test('Make it yours: a sheet from the bottom, language and theme first, Done in view; More choices opens the rest', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  const card = page.locator('.mi-card');
  await expect(card).toBeVisible({ timeout: 5000 });
  await expect.poll(() => card.evaluate(el => { const r = el.getBoundingClientRect(); return Math.abs(r.bottom - innerHeight) < 2 && Math.round(r.width) === innerWidth; })).toBe(true);
  expect(await inView(page.locator('.mi-done'))).toBe(true);
  await expect(card.locator('[data-lang]')).toHaveCount(2);
  await expect(card.locator('[data-theme-pick]').first()).toBeVisible();
  await expect(card.locator('[data-look]').first()).toBeHidden();
  expect(await smallTargets(page, '.mi-card')).toEqual([]);
  await card.locator('.mi-more-btn').tap();
  await expect(card.locator('.mi-more-btn')).toHaveAttribute('aria-expanded', 'true');
  await expect(card.locator('[data-look="dark"]')).toBeVisible();
  expect(await inView(page.locator('.mi-done'))).toBe(true);        // still in view, the rest scrolls
  await card.locator('[data-look="dark"]').tap();
  await expect(page.locator('html')).toHaveAttribute('data-look', 'dark');
  await page.locator('.mi-done').tap();
  await expect(card).toBeHidden();
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test('home: the apps are a row of cards to swipe, with dots; the page is much shorter', async ({ page }) => {
  const errors = watch(page);
  await seen(page);
  await page.goto('/');
  const row = page.locator('.pn-apps');
  // (the page scrolls smoothly; jump there at once, so nothing is still moving when the dots are tapped)
  await row.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const cards = row.locator(':scope > .pn');
  await expect(cards).toHaveCount(3);
  const [a, b] = [await cards.nth(0).boundingBox(), await cards.nth(1).boundingBox()];
  expect(Math.abs(a.y - b.y)).toBeLessThan(2);                     // side by side
  expect(b.x).toBeGreaterThan(a.x + a.width - 2);
  expect(a.width).toBeLessThan(390);
  const dots = page.locator('.pn-dots button');
  await expect(dots).toHaveCount(3);
  await expect(dots.first()).toHaveAttribute('aria-current', 'true');
  expect(await smallTargets(page, '.pn-dots')).toEqual([]);
  // a swipe moves one card along and snaps
  const box = await row.boundingBox(), y = box.y + 120;
  await page.mouse.move(box.x + 300, y);
  // (straight to the second card: with three cards, a partial swipe can snap to the last one)
  await row.evaluate(el => { const c = el.querySelectorAll(':scope > .pn'); el.scrollTo({ left: c[1].offsetLeft - c[0].offsetLeft, behavior: 'instant' }); });
  await expect.poll(() => row.evaluate(el => Math.round(el.scrollLeft))).toBeGreaterThan(200);
  await expect(dots.nth(1)).toHaveAttribute('aria-current', 'true');
  // the dots take you to a card
  await dots.nth(2).tap();
  await expect(dots.nth(2)).toHaveAttribute('aria-current', 'true');
  // the row has moved along to it (it scrolls there smoothly; tapping a dot can also scroll the page up or down)
  await expect.poll(() => cards.nth(2).evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= -2 && r.right <= innerWidth + 2; })).toBe(true);
  // each card: its picture, its headline, one line, Try it and Open
  const last = cards.nth(2);            // the last card (Library)
  await expect(last.locator('.ticks li').filter({ visible: true })).toHaveCount(1);
  await expect(last.locator('.sb-main')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(844 * 6.5);
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test('home: the privacy diagram stays one row (servers ✕ — this device → Drive)', async ({ page }) => {
  await seen(page);
  await page.goto('/');
  const flow = page.locator('.flow');
  await flow.scrollIntoViewIfNeeded();
  const boxes = await flow.locator(':scope > *').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; }));
  expect(boxes).toHaveLength(5);
  for (let i = 1; i < 5; i++) expect(boxes[i].x).toBeGreaterThanOrEqual(boxes[i - 1].x + boxes[i - 1].w - 1);   // left to right
  expect(Math.max(...boxes.map(b => b.y)) - Math.min(...boxes.map(b => b.y))).toBeLessThan(40);               // one row
  expect(await noSideways(page)).toBe(true);
});

test('home: the top bar slims while scrolling down; the back-to-top wren only shows going up', async ({ page }) => {
  const errors = watch(page);
  await seen(page);
  await page.goto('/');
  const nav = page.locator('.sh-nav');
  await page.mouse.wheel(0, 900);
  await expect(nav).toHaveClass(/slim/);
  await expect(page.locator('.to-top')).not.toHaveClass(/\bup\b/);
  await page.mouse.wheel(0, 900);
  await page.mouse.wheel(0, -300);
  await expect(nav).not.toHaveClass(/slim/);
  await expect(page.locator('.to-top')).toHaveClass(/\bup\b/);
  expect(errors).toEqual([]);
});

test('Apps: a grid of tiles; Try it here opens the demo full screen; ✕ and Back return to the tiles', async ({ page }) => {
  const errors = watch(page);
  await seen(page);
  await page.goto('/apps/');
  // nothing runs until it's opened
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.demo-host')].every(h => !h.children.length))).toBe(true);
  // the tiles wobble in at first (smaller for a moment): measure once they've settled
  await page.waitForFunction(() => [...document.querySelectorAll('.ac')].every(c => c.getAnimations().every(a => a.playState !== 'running')));
  const [seat, notes, library] = await Promise.all(['#seating', '#notes', '#library'].map(s => page.locator(s).boundingBox()));
  expect(seat.width).toBeGreaterThan(library.width * 1.6);        // Seating gets the full width
  expect(Math.abs(notes.y - library.y)).toBeLessThan(2);            // the others two across
  expect(await smallTargets(page, '.apps-grid', ['.ac-wake'])).toEqual([]);
  await page.locator('#notes .ac-ph-try').tap();
  const notesCard = page.locator('#notes');
  await expect(notesCard).toHaveClass(/ph-open/);
  await expect(notesCard.locator('.demo-host')).not.toBeEmpty();
  expect(await notesCard.evaluate(el => { const r = el.getBoundingClientRect(); return r.top === 0 && Math.round(r.width) === innerWidth && Math.round(r.height) === innerHeight; })).toBe(true);
  await expect(page).toHaveURL(/#notes$/);
  await notesCard.locator('.ac-ph-close').tap();
  await expect(notesCard).not.toHaveClass(/ph-open/);
  await expect(page).not.toHaveURL(/#/);
  // the phone's Back closes it too, and stays on the page
  await page.locator('#library').tap({ position: { x: 20, y: 120 } });
  await expect(page.locator('#library')).toHaveClass(/ph-open/);
  await page.goBack();
  await expect(page.locator('#library')).not.toHaveClass(/ph-open/);
  await expect(page).toHaveURL(/\/apps\/$/);
  // from the home page's Try it: apps/#notes opens Notes full screen
  await page.goto('/apps/#notes');
  await expect(page.locator('#notes')).toHaveClass(/ph-open/);
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test('in Spanish: More choices, the cards\' dots and Try it here', async ({ page }) => {
  const errors = watch(page);
  await spanish(page);
  await page.goto('/');
  await expect(page.locator('.mi-more-btn')).toContainText('Más opciones', { timeout: 5000 });
  await page.locator('.mi-more-btn').tap();
  await expect(page.locator('.mi-more-btn')).toContainText('Menos opciones');
  await page.locator('.mi-done').tap();
  await expect(page.locator('.pn-dots button').first()).toHaveAttribute('aria-label', 'Mostrar Mapas de asientos');
  await expect(page.locator('.pn-apps')).toHaveAttribute('aria-label', 'Las apps');
  await page.goto('/apps/');
  await expect(page.locator('#notes .ac-ph-try')).toHaveText('Pruébalo aquí');
  await expect(page.locator('#notes .ac-ph-try')).toHaveAttribute('aria-label', 'Pruébalo aquí: Notas');
  await page.locator('#notes .ac-ph-try').tap();
  await expect(page.locator('#notes .ac-ph-close')).toHaveAttribute('aria-label', 'Cerrar');
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined });
  test('nothing changes: panels one under another, every demo running, no phone buttons', async ({ page }) => {
    const errors = watch(page);
    await seen(page);
    await page.goto('/');
    await expect(page.locator('.pn-dots')).toBeHidden();
    const [a, b] = [await page.locator('#seating').boundingBox(), await page.locator('#notes').boundingBox()];
    expect(b.y).toBeGreaterThan(a.y + a.height);
    await page.goto('/apps/');
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.demo-host')].every(h => h.children.length > 0))).toBe(true);
    await expect(page.locator('.ac-ph-try').first()).toBeHidden();
    await page.locator('[data-prefs]').click();
    await expect(page.locator('.mi-more-btn')).toBeHidden();
    await expect(page.locator('.mi-card [data-look="dark"]')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

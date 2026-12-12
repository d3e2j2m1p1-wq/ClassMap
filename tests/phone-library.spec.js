// Library on a phone (plan batch P5): the dock at the bottom shows each part's name under its icon,
// with the pill on the open one, and Library's windows (a book, Check out…) come up from the bottom.
import { test, expect } from '@playwright/test';
import { PHONE, noSideways, smallTargets } from './phone-checks.js';

const CLASSES = [{ id: 'c12', name: 'Room 12', students: [{ id: 's1', name: 'Mia Rossi' }, { id: 's3', name: 'Ben Ortiz' }] }];

async function open(page, { lang = 'en' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(l => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', l); } }, lang);
  await page.goto('/library/#/books');
  await page.waitForFunction(() => window.__lib);
  await page.evaluate(classes => new Promise(res => {
    const r = indexedDB.open('classmap', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const tx = r.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ classes, charts: [] }, 'landingData'); tx.oncomplete = () => { r.result.close(); res(); }; };
  }), CLASSES);
  await page.evaluate(async () => {
    const st = await import('/src/library/store.js');
    await st.saveBook({ title: 'Holes', authors: ['Louis Sachar'], copies: 2 });
    await window.__lib.load();
  });
  await expect(page.locator('.lb-book')).toHaveCount(1);
  return errors;
}
const dock = page => page.locator('nav[data-dock] a');
// a window that sits on the bottom edge, as wide as the screen
const fromBottom = loc => loc.evaluate(el => { const r = el.getBoundingClientRect(); return Math.abs(r.bottom - innerHeight) < 2 && Math.round(r.width) === innerWidth; });

test.use(PHONE);

test('the dock: six parts with their names, 44 px or more, the pill on the open one', async ({ page }) => {
  const errors = await open(page);
  await expect(dock(page)).toHaveCount(6);
  await expect(dock(page)).toHaveText(['Books', 'Collection', 'Search', 'Calendar', 'Stats', 'Settings']);
  await expect(dock(page).first()).toHaveAttribute('aria-current', 'page');
  expect(await smallTargets(page, 'nav[data-dock]')).toEqual([]);
  // the names still say the whole thing to a screen reader
  await expect(dock(page).nth(4)).toHaveAttribute('aria-label', 'Statistics');
  await dock(page).nth(2).tap();
  await expect(dock(page).nth(2)).toHaveAttribute('aria-current', 'page');
  await expect(dock(page).first()).not.toHaveAttribute('aria-current', 'page');
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test('a book and Check out come up from the bottom, with 44 px buttons', async ({ page }) => {
  const errors = await open(page);
  await page.locator('.lb-book').tap();
  const book = page.locator('.lb-book-dialog');
  await expect(book).toBeVisible();
  await expect.poll(() => fromBottom(book)).toBe(true);
  await expect(book.locator('.lb-lend')).toBeVisible();
  const lowest = await book.locator('button:visible').evaluateAll(bs => Math.min(...bs.map(b => b.getBoundingClientRect().height)));
  expect(lowest).toBeGreaterThanOrEqual(43.5);
  await book.locator('.lb-lend').tap();
  const lend = page.locator('.lb-lend-dialog');
  await expect(lend).toBeVisible();
  await expect.poll(() => fromBottom(lend)).toBe(true);
  await lend.locator('.lb-name', { hasText: 'Mia' }).tap();
  await expect(page.locator('.lb-toast')).toContainText('checked out to Mia');
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test('in Spanish: the dock\'s names', async ({ page }) => {
  const errors = await open(page, { lang: 'es' });
  await expect(dock(page)).toHaveText(['Libros', 'Colección', 'Buscar', 'Calendario', 'Cifras', 'Ajustes']);
  await expect(dock(page).nth(4)).toHaveAttribute('aria-label', 'Estadísticas');
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined });
  test('nothing changes: no dock, a book opens in the middle', async ({ page }) => {
    const errors = await open(page);
    await expect(page.locator('nav[data-dock]')).toBeHidden();
    await page.locator('.lb-book').click();
    const box = await page.locator('.lb-book-dialog').boundingBox();
    expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(4);       // centred, not a full-width sheet
    expect(box.width).toBeLessThan(1000);
    expect(box.y + box.height).toBeLessThan(800 - 5);
    expect(errors).toEqual([]);
  });
});

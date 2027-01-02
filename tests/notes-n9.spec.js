// ClassMap Notes, N9: swipe an item to the left to delete it (with Undo); Delete crossed-off items; and
// the phone keyboard. While the keyboard is up, the page stops scrolling: the body is pinned to the part of
// the screen you can see and only the notes area scrolls, so the bar stays right above the keyboard instead
// of jumping behind it (it did on iPhones). The keyboard is played here by a stand-in for
// window.visualViewport, which is what the browser uses to say how much of the screen is left.
import { test, expect } from '@playwright/test';
import { PHONE } from './phone-checks.js';

test.use({ ...PHONE });

async function open(page, { lang = 'en' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(l => {
    if (!sessionStorage.getItem('t')) {
      sessionStorage.setItem('t', '1');
      localStorage.setItem('cm-lang', l);
      localStorage.setItem('cm-notes-setup-done', '1');
    }
    // the keyboard: __kb(height of what's left, how far iOS has panned it)
    const vv = new EventTarget();
    Object.assign(vv, { width: innerWidth, height: innerHeight, offsetTop: 0, offsetLeft: 0, pageTop: 0, pageLeft: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    window.__kb = (h, top = 0) => { vv.height = h ?? innerHeight; vv.offsetTop = top; vv.dispatchEvent(new Event('resize')); };
  }, lang);
  await page.goto('/notes/');
  await page.waitForFunction(() => window.__notes);
  return errors;
}
const bar = page => page.locator('.nt-bar-input');
async function type(page, ...lines) { for (const l of lines) { await bar(page).fill(l); await bar(page).press('Enter'); } }
async function newList(page, name, ...lines) {
  await type(page, '- ' + name);
  await expect(page.locator('.nt-list-screen')).toBeVisible();
  await type(page, ...lines);
}
const items = page => page.locator('.nt-check .nt-item-text').allTextContents();
const box = (page, sel) => page.locator(sel).first().evaluate(e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });

// drag a row sideways with the mouse (touch works the same way: pointer events)
async function drag(page, text, dx, { dy = 0, steps = 8 } = {}) {
  const row = page.locator('.nt-check', { hasText: text });
  await expect(row).toBeVisible();
  await page.waitForTimeout(80);                            // (the rows are drawn again a moment after a change)
  const r = await row.boundingBox();
  const x = r.x + r.width - 24, y = r.y + r.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps });
  await page.mouse.up();
}

test('swipe an item to the left to delete it, with Undo; a short swipe springs back; a tap still crosses off', async ({ page }) => {
  const errors = await open(page);
  await newList(page, 'Groceries', '# Costco', 'Beef', 'Tortillas', 'Napkins', 'Milk');
  // far enough: it slides away and is deleted
  await drag(page, 'Napkins', -260);
  await expect.poll(() => items(page)).toEqual(['Beef', 'Tortillas', 'Milk']);
  await expect(page.locator('.nt-toast')).toContainText('Deleted “Napkins”');
  await page.locator('.nt-toast button', { hasText: 'Undo' }).click();
  await expect.poll(() => items(page)).toEqual(['Beef', 'Tortillas', 'Napkins', 'Milk']);
  // while swiping, the row shows Delete behind it, red once it's far enough
  const r = await page.locator('.nt-check', { hasText: 'Milk' }).boundingBox();
  await page.mouse.move(r.x + r.width - 24, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width - 90, r.y + r.height / 2, { steps: 5 });
  await expect(page.locator('.nt-swipe-del')).toContainText('Delete');
  await expect(page.locator('.nt-item.nt-swipe-far')).toHaveCount(0);
  await page.mouse.move(r.x + 40, r.y + r.height / 2, { steps: 5 });
  await expect(page.locator('.nt-item.nt-swipe-far')).toHaveCount(1);
  // …and back again before letting go: nothing is deleted
  await page.mouse.move(r.x + r.width - 40, r.y + r.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('.nt-swipe-del')).toHaveCount(0);
  await expect.poll(() => items(page)).toEqual(['Beef', 'Tortillas', 'Napkins', 'Milk']);
  // a short swipe springs back, and isn't taken as a tap (a quick flick past 40 px would delete)
  await drag(page, 'Beef', -34, { steps: 4 });
  await expect(page.locator('.nt-swipe-del')).toHaveCount(0);
  await expect(page.locator('.nt-check', { hasText: 'Beef' })).toHaveAttribute('aria-pressed', 'false');
  // up and down isn't a swipe
  await drag(page, 'Tortillas', -20, { dy: 120 });
  await expect.poll(() => items(page)).toEqual(['Beef', 'Tortillas', 'Napkins', 'Milk']);
  // a tap still crosses off, and a crossed-off item can be swiped away too
  await page.locator('.nt-check', { hasText: 'Milk' }).click();
  await expect(page.locator('.nt-check', { hasText: 'Milk' })).toHaveAttribute('aria-pressed', 'true');
  await drag(page, 'Milk', -280);
  await expect.poll(() => items(page)).toEqual(['Beef', 'Tortillas', 'Napkins']);
  // saved
  await page.evaluate(() => window.__notes.flushAll());
  await page.reload();
  await page.waitForFunction(() => window.__notes);
  await expect.poll(() => items(page)).toEqual(['Beef', 'Tortillas', 'Napkins']);
  expect(errors).toEqual([]);
});

test('Delete crossed-off items: after the shop, what is crossed off goes and the rest stays (with Undo)', async ({ page }) => {
  const errors = await open(page, { lang: 'es' });
  await newList(page, 'Compras', '# Costco', 'Carne', 'Tortillas', '# Trader Joes', 'Bagels', 'Arroz');
  await page.locator('.nt-check', { hasText: 'Carne' }).click();
  await page.locator('.nt-check', { hasText: 'Tortillas' }).click();
  await page.locator('.nt-list-more').click();
  await page.locator('.nt-menu button', { hasText: 'Borrar lo tachado' }).click();
  await expect.poll(() => items(page)).toEqual(['Bagels', 'Arroz']);
  await expect(page.locator('.nt-heading-btn', { hasText: 'Costco' })).toBeVisible();     // the heading stays
  await expect(page.locator('.nt-toast')).toContainText('Se borraron 2 elementos tachados');
  await page.locator('.nt-toast button', { hasText: 'Deshacer' }).click();
  await expect.poll(() => items(page)).toEqual(['Carne', 'Tortillas', 'Bagels', 'Arroz']);
  await expect(page.locator('.nt-check', { hasText: 'Carne' })).toHaveAttribute('aria-pressed', 'true');
  // swiping, in Spanish
  await drag(page, 'Arroz', -280);
  await expect(page.locator('.nt-toast')).toContainText('Arroz');
  expect(errors).toEqual([]);
});

test('the keyboard: the bar stays right above it, the page stops scrolling under it, and new items show above the bar', async ({ page }) => {
  const errors = await open(page);
  await newList(page, 'Groceries', '# Costco', 'Beef', 'Tortillas', 'Napkins', 'Milk', '# Trader Joes', 'Dumplings', 'Bagels', 'Rice', 'Eggs', 'Apples', 'Cheese', 'Bread', 'Butter');
  const vh = page.viewportSize().height;
  await page.waitForTimeout(200);                           // (the last item added has been scrolled to)
  await page.evaluate(() => window.scrollTo(0, 200));
  const before = await page.locator('.nt-check', { hasText: 'Dumplings' }).evaluate(e => e.getBoundingClientRect().top);
  // the keyboard comes up and takes 330px
  await page.evaluate(h => window.__kb(h - 330), vh);
  await expect(page.locator('html')).toHaveClass(/nt-kb/);
  expect(Math.round((await box(page, '.nt-bar-wrap')).bottom)).toBe(vh - 330);             // right above the keyboard
  expect(await page.evaluate(() => scrollY)).toBe(0);                                           // the page can't scroll…
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
  const after = await page.locator('.nt-check', { hasText: 'Dumplings' }).evaluate(e => e.getBoundingClientRect().top);
  expect(Math.abs(after - before)).toBeLessThan(2);                                             // …and the same items stay in view
  // scrolling the notes doesn't move the bar
  await page.locator('.nt-main').evaluate(m => { m.scrollTop = 0; });
  expect(Math.round((await box(page, '.nt-bar-wrap')).bottom)).toBe(vh - 330);
  // iOS pans what you can see: the whole screen, bar included, goes with it
  await page.evaluate(h => window.__kb(h - 330, 90), vh);
  await expect.poll(async () => Math.round((await box(page, '.nt-bar-wrap')).bottom)).toBe(vh - 330 + 90);
  expect(Math.round((await box(page, '.nt-top')).top)).toBe(90);
  await page.evaluate(h => window.__kb(h - 330, 0), vh);
  // a new item, under a heading near the top, shows above the bar (not behind it)
  await page.locator('.nt-heading-btn', { hasText: 'Costco' }).click();
  await type(page, 'Paper towels');
  await page.waitForTimeout(150);
  const item = await page.locator('.nt-check', { hasText: 'Paper towels' }).evaluate(e => e.getBoundingClientRect().bottom);
  expect(item).toBeLessThanOrEqual((await box(page, '.nt-bar-wrap')).top + 1);
  // the keyboard goes down: the page scrolls again, where it was
  await page.locator('.nt-main').evaluate(m => { m.scrollTop = 150; });
  await page.evaluate(() => window.__kb(null));
  await expect(page.locator('html')).not.toHaveClass(/nt-kb/);
  expect(await page.evaluate(() => scrollY)).toBe(150);
  expect(Math.round((await box(page, '.nt-bar-wrap')).bottom)).toBe(vh);
  // leaving the list with the keyboard up leaves nothing pinned
  await page.evaluate(h => window.__kb(h - 330), vh);
  await expect(page.locator('html')).toHaveClass(/nt-kb/);
  await page.locator('.nt-back').click();
  await expect(page.locator('.nt-home')).toBeVisible();
  await page.evaluate(() => window.__kb(null));
  await expect(page.locator('html')).not.toHaveClass(/nt-kb/);
  expect(errors).toEqual([]);
});

test('the keyboard on a page: what you type stays above the tools, and zooming in lets the page scroll as usual', async ({ page }) => {
  const errors = await open(page);
  await type(page, 'Lesson plan');
  await expect(page.locator('.nt-page-screen')).toBeVisible();
  await page.locator('.nt-prose').click();
  for (let i = 0; i < 30; i++) await page.keyboard.type(`Line ${i} of the plan.\n`);
  const vh = page.viewportSize().height;
  await page.evaluate(h => window.__kb(h - 330), vh);
  await expect(page.locator('html')).toHaveClass(/nt-kb/);
  const caret = () => page.evaluate(() => { const r = getSelection().getRangeAt(0).getClientRects(); const n = getSelection().getRangeAt(0).endContainer; return (r.length ? r[r.length - 1] : (n.nodeType === 1 ? n : n.parentElement).getBoundingClientRect()).bottom; });
  const tools = async () => (await box(page, '.nt-toolbar-wrap')).top;
  await expect.poll(async () => (await caret()) <= (await tools())).toBe(true);
  await page.keyboard.type('And one more line at the end.');
  await expect.poll(async () => (await caret()) <= (await tools())).toBe(true);
  expect(Math.round((await box(page, '.nt-toolbar-wrap')).bottom)).toBe(vh - 330);
  // pinch-zoomed in: not the keyboard, so nothing is pinned
  await page.evaluate(() => { visualViewport.scale = 2; window.__kb(400); });
  await expect(page.locator('html')).not.toHaveClass(/nt-kb/);
  await page.evaluate(() => { visualViewport.scale = 1; window.__kb(null); });
  expect(errors).toEqual([]);
});

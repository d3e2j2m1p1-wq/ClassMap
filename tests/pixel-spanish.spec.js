// ClassMap Pixel in Spanish (src/pixel/i18n.js, es.js): every screen this test can reach is opened in
// Spanish, and nothing on it may be left in English (window.__pixelMissing collects any English the
// page translator saw without a translation). Names typed by people stay as they are.
// The crawl opens each button's menu, popover or dialog, then each item in it, and closes them again.
import { test, expect } from '@playwright/test';

// Names this test makes (they are names, not words to translate)
const NAMES = new Set(['Robot', 'Sky', 'Fondo azul', 'Robot (copia)']);

async function start(page, lang = 'es') {
  await page.addInitScript(l => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', l); } }, lang);
  page.on('dialog', d => d.dismiss().catch(() => {}));
  page.on('filechooser', () => {});
  page.context().on('page', p => p.close().catch(() => {}));
}
const missing = page => page.evaluate(() => [...(window.__pixelMissing || [])]);
async function closeAll(page) {
  for (let i = 0; i < 4; i++) {
    if (!(await page.locator('.px-pop:visible, .px-overlay:visible, .px-menu:visible').count())) return;
    const x = page.locator('.px-overlay:visible .px-dialog-x').last();
    if (await x.count()) await x.click({ timeout: 1000 }).catch(() => {});
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
  }
}
const SKIP = 'noscript *, .px-sw, .px-tl-cel, .px-tl-head, .px-card-open, .cm-bar *, .px-back, [data-a="del"], [data-a="delete"], [data-a="remove-all"], .px-dialog-x';
// the visible buttons in what's newest on top (a dialog, a popover or a menu)
const top = page => page.locator('.px-overlay:visible, .px-pop:visible').last();
async function revealTabs(scope) {
  for (const sel of ['[role="tab"]', '.px-seg button', '.px-tabs button']) {
    const n = await scope.locator(sel + ':visible').count();
    for (let i = 0; i < n; i++) await scope.locator(sel + ':visible').nth(i).click({ timeout: 800 }).catch(() => {});
  }
}
// Click the button; if something opened, open each of its items once (and the tabs inside), then close
async function explore(page, button, depth = 1) {
  await closeAll(page);
  await button.click({ timeout: 1500 }).catch(() => {});
  await page.waitForTimeout(200);
  const opened = top(page);
  if (!(await opened.count())) return;
  await revealTabs(opened);
  if (depth <= 0) { await closeAll(page); return; }
  const n = Math.min(40, await opened.locator(`button:visible:not(${SKIP})`).count());
  await closeAll(page);
  for (let i = 0; i < n; i++) {
    await button.click({ timeout: 1500 }).catch(() => {});
    await page.waitForTimeout(150);
    const item = top(page).locator(`button:visible:not(${SKIP})`).nth(i);
    if (!(await item.count())) { await closeAll(page); continue; }
    await item.click({ timeout: 1500 }).catch(() => {});
    await page.waitForTimeout(220);
    const next = top(page);
    if (await next.count()) await revealTabs(next);
    await closeAll(page);
  }
}
async function exploreAll(page, container, depth = 1, max = 60) {
  const buttons = page.locator(`${container} button:visible:not(${SKIP})`);
  const n = Math.min(max, await buttons.count());
  for (let i = 0; i < n; i++) await explore(page, page.locator(`${container} button:visible:not(${SKIP})`).nth(i), depth);
}
const left = async page => (await missing(page)).filter(s => !NAMES.has(s));

test('Pixel in Spanish: the gallery, new artwork and every menu of an artwork', async ({ page }) => {
  test.setTimeout(240000);
  await start(page);
  await page.goto('/pixel/?new=1&w=16&h=16&name=Robot');
  await expect(page.locator('.px-name')).toHaveValue('Robot');
  await page.locator('.px-back').click();
  await expect(page.locator('.px-card').first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  // the gallery's buttons, the new artwork dialog (both kinds), an artwork's ⋯ menu and its items
  await exploreAll(page, '.px-gallery', 1);
  await explore(page, page.locator('.px-card-more').first(), 1);
  const out = await left(page);
  console.log('GALLERY MISSING', JSON.stringify(out));
  expect(out).toEqual([]);
});

async function editor(page) {
  await start(page);
  await page.goto('/pixel/?new=1&w=16&h=16&name=Robot');
  await expect(page.locator('.px-name')).toHaveValue('Robot');
  await expect(page.locator('.px-tool').first()).toBeVisible();
}
test('Pixel in Spanish: every tool and its options', async ({ page }) => {
  test.setTimeout(300000);
  await editor(page);
  const tools = page.locator('.px-tool:visible');
  for (let i = 0; i < await tools.count(); i++) {
    await closeAll(page);
    await tools.nth(i).click();
    await explore(page, tools.nth(i), 1);
  }
  const out = await left(page);
  console.log('TOOLS MISSING', JSON.stringify(out));
  expect(out).toEqual([]);
});
for (const [area, containers, open] of [
  ['the top bar (export, settings, send, references)', ['.px-top-editor'], []],
  ['the palette and colour tools', ['.px-palette'], []],
  ['layers', ['.px-layers'], ['.px-layers-btn']],
  ['the timeline', ['.px-timeline'], ['.px-timeline-btn']],
  ['the sliders and the selection bar', ['.px-sliders', '.px-context'], []],
]) {
  test(`Pixel in Spanish: ${area}`, async ({ page }) => {
    test.setTimeout(300000);
    await editor(page);
    for (const b of open) if (!(await page.locator(containers[0] + ' button:visible').count())) { await page.locator(b).click().catch(() => {}); await page.waitForTimeout(200); }
    for (const c of containers) await exploreAll(page, c, 1);
    const out = await left(page);
    console.log('MISSING in ' + area, JSON.stringify(out));
    expect(out).toEqual([]);
  });
}

test('Paint in Spanish: brushes, the brush editor and the panels', async ({ page }) => {
  test.setTimeout(300000);
  await start(page);
  await page.goto('/pixel/');
  await page.evaluate(async () => {
    const { createPaint } = await import('/src/pixel/paint/doc.js');
    const { saveArtwork } = await import('/src/pixel/storage/db.js');
    const d = createPaint({ name: 'Sky', width: 400, height: 300 });
    await saveArtwork(d, '');
    location.hash = '#/art/' + d.id;
  });
  await expect(page.locator('.pt-root')).toBeVisible({ timeout: 20000 });
  await exploreAll(page, '.pt-root', 1, 80);
  const out = await left(page);
  console.log('PAINT MISSING', JSON.stringify(out));
  expect(out).toEqual([]);
});

test('Pixel in English stays as it is written', async ({ page }) => {
  await start(page, 'en');
  await page.goto('/pixel/?new=1&w=16&h=16&name=Robot');
  await expect(page.locator('.px-name')).toHaveValue('Robot');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await page.evaluate(() => window.__pixelMissing)).toBeUndefined();
  await expect(page.locator('.px-export-btn')).toContainText('Export');
});

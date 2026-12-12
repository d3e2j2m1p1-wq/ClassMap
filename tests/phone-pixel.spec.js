// Pixel on a phone (plan batch P5): the editor's top bar is Back · name · ⋯ · Export at 44 px;
// Timeline, Layers, Reference images, Send and Settings are in ⋯ (a sheet from the bottom); a tool's
// options (tap the tool again) come up from the bottom too.
import { test, expect } from '@playwright/test';
import { PHONE, noSideways, smallTargets } from './phone-checks.js';

async function open(page, { lang = 'en' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(l => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', l); } }, lang);
  await page.goto('/pixel/?new=1&w=16&h=16&name=Robot');
  await expect(page.locator('.px-name')).toHaveValue('Robot');
  return errors;
}
const row = (page, sel) => page.locator(`.px-more-sheet .ph-row[data-for="${sel}"]`);
const more = async page => { await page.locator('.px-more-btn').tap(); await expect(page.locator('.px-more-sheet')).toBeVisible(); };

test.use(PHONE);

test('the top bar: back, the name, ⋯ and Export, 44 px; the name has room', async ({ page }) => {
  const errors = await open(page);
  for (const s of ['.px-back', '.px-more-btn', '.px-export-btn']) await expect(page.locator(s)).toBeVisible();
  for (const s of ['.px-timeline-btn', '.px-layers-btn', '.px-refs-btn', '.px-send-btn', '.px-top-btn.px-settings']) await expect(page.locator(s)).toBeHidden();
  expect(await smallTargets(page, '.px-top-editor')).toEqual([]);
  expect((await page.locator('.px-name').boundingBox()).width).toBeGreaterThan(80);
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test('⋯ opens a sheet: Timeline and Layers show and hide their panels; Reference images and Settings open', async ({ page }) => {
  const errors = await open(page);
  await more(page);
  const sheet = page.locator('.px-more-sheet');
  await expect(sheet.locator('.ph-row')).toHaveCount(5);
  expect(await smallTargets(page, '.px-more-sheet')).toEqual([]);
  await expect(row(page, '.px-layers-btn')).toContainText('Hidden');
  await row(page, '.px-layers-btn').tap();
  await expect(sheet).toBeHidden();
  await expect(page.locator('.px-layers')).toBeVisible();
  await more(page);
  await expect(row(page, '.px-layers-btn')).toContainText('Showing');
  await row(page, '.px-timeline-btn').tap();
  await expect(page.locator('.px-timeline')).toBeVisible();
  await expect(page.locator('.px-layers')).toBeHidden();          // one panel at a time, as before
  await more(page);
  await row(page, '.px-refs-btn').tap();
  await expect(page.locator('.px-menu [data-a="grab"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await more(page);
  await row(page, '.px-settings').tap();
  await expect(page.locator('.px-overlay .px-settings')).toBeVisible();
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test('a tool\'s options come up from the bottom, as wide as the screen', async ({ page }) => {
  const errors = await open(page);
  const tool = page.locator('.px-tool.on');
  await tool.tap();
  const pop = page.locator('.px-pop.px-opts-pop');
  await expect(pop).toBeVisible();
  await expect.poll(() => pop.evaluate(el => { const r = el.getBoundingClientRect(); return Math.abs(r.bottom - innerHeight) < 2 && Math.round(r.width) === innerWidth; })).toBe(true);
  await page.locator('#stage').tap({ position: { x: 200, y: 40 } });
  await expect(pop).toBeHidden();
  expect(errors).toEqual([]);
});

test('in Spanish: ⋯ and its sheet', async ({ page }) => {
  const errors = await open(page, { lang: 'es' });
  await expect(page.locator('.px-more-btn')).toHaveAttribute('aria-label', 'Más: línea de tiempo, capas, enviar, ajustes');
  await more(page);
  await expect(page.locator('.px-more-sheet .ph-sheet-title')).toHaveText('Más');
  await expect(row(page, '.px-timeline-btn')).toContainText('Línea de tiempo');
  await expect(row(page, '.px-timeline-btn')).toContainText('Oculto');
  await expect(row(page, '.px-send-btn')).toContainText('Enviar a otro dispositivo');
  const left = await page.evaluate(() => [...(window.__pixelMissing || [])].filter(s => s !== 'Robot'));
  expect(left).toEqual([]);
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined });
  test('nothing changes: no ⋯, the top bar buttons are there', async ({ page }) => {
    const errors = await open(page);
    await expect(page.locator('.px-more-btn')).toBeHidden();
    for (const s of ['.px-refs-btn', '.px-send-btn', '.px-top-btn.px-settings']) await expect(page.locator(s)).toBeVisible();
    await expect(page.locator('.px-timeline')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

// Slides on a phone (the phone kit, src/site/phone; plan batch P3): a slim top bar, the slide as wide
// as the screen, Slides / Add / Style / Notes at the bottom opening sheets, and the toolbar only while
// something is selected.
import { test, expect } from '@playwright/test';
import { PHONE, noSideways, smallTargets, smallInputs } from './phone-checks.js';

async function open(page, { lang = 'en' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(l => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', l); } }, lang);
  await page.goto('/slides/');
  await expect(page.locator('.sl-gal-actions .sl-new')).toBeVisible();
  return errors;
}
async function newDeck(page, name = 'Fractions') {
  await page.locator('.sl-gal-actions .sl-new').tap();
  await page.fill('.sl-nd-name', name);
  await page.locator('.sl-format[data-f="slides16"]').tap();
  await page.locator('.sl-dialog .sl-btn-primary').tap();
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('.sl-stage .ProseMirror').first()).toBeFocused();
}
const tab = (page, id) => page.locator(`.sl-phone-tabs [data-tab="${id}"]`);
const blur = page => page.locator('.sl-stage').tap({ position: { x: 12, y: 500 } });

test.use(PHONE);

test('Your decks: New deck first, buttons in two columns, search and sort at 16 px', async ({ page }) => {
  const errors = await open(page);
  expect(await smallInputs(page)).toEqual([]);
  const nw = await page.locator('.sl-gal-actions .sl-new').boundingBox();
  const imp = await page.locator('.sl-gal-actions .sl-import').boundingBox();
  expect(nw.y).toBeLessThan(imp.y);
  expect(nw.width).toBeGreaterThan(300);
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test('the editor: back, the name, Undo, ⋯ and Present on top; the slide as wide as the screen; four tabs at the bottom', async ({ page }) => {
  const errors = await open(page);
  await newDeck(page);
  for (const sel of ['.sl-back', '.sl-deck-title', '.sl-undo', '.sl-deck-more', '.sl-present-btn-top']) await expect(page.locator(sel)).toBeVisible();
  for (const sel of ['.sl-redo', '.sl-share-top']) await expect(page.locator(sel)).toBeHidden();
  for (const id of ['slides', 'add', 'style', 'notes']) expect((await tab(page, id).boundingBox()).y).toBeGreaterThan(844 - 90);
  await expect(page.locator('.sl-phone-tabs')).toHaveAttribute('role', 'tablist');
  // typing in the title: the format bar shows; tapping away hides it
  await expect(page.locator('.sl-toolbar .sl-tb-text')).toBeVisible();
  await blur(page);
  await expect(page.locator('.sl-toolbar')).toBeHidden();
  const slide = await page.locator('.sl-stage-inner').boundingBox();
  expect(slide.width).toBeGreaterThanOrEqual(390 * 0.9);
  expect(await noSideways(page)).toBe(true);
  expect(await smallTargets(page, '.sl-top-editor')).toEqual([]);
  expect(await smallTargets(page, '.sl-phone-tabs')).toEqual([]);
  // Redo is in ⋯
  await page.keyboard.type('x');
  await page.locator('.sl-undo').tap();
  await page.locator('.sl-deck-more').tap();
  await expect(page.getByRole('menuitem', { name: 'Redo' })).toBeVisible();
  await page.getByRole('menuitem', { name: 'Redo' }).tap();
  expect(errors).toEqual([]);
});

test('Add and Slides: a new slide from the Add sheet, then pick a slide from the Slides sheet', async ({ page }) => {
  await open(page);
  await newDeck(page);
  await page.keyboard.type('Halves');
  await tab(page, 'add').tap();
  const sheet = page.locator('.ph-sheet');
  await expect(sheet.locator('.ph-sheet-title')).toHaveText('Add');
  await expect(tab(page, 'add')).toHaveAttribute('aria-selected', 'true');
  expect(await smallTargets(page, '.ph-sheet')).toEqual([]);
  await sheet.locator('[data-act="add-slide"]').tap();
  await expect(page.locator('.sl-strip-item')).toHaveCount(2);
  await expect(page.locator('.ph-sheet')).toHaveCount(0);
  await expect(tab(page, 'add')).toHaveAttribute('aria-selected', 'false');
  // the strip lives in the Slides sheet while it's open
  await tab(page, 'slides').tap();
  await expect(page.locator('.ph-sheet .sl-strip-item')).toHaveCount(2);
  await page.locator('.ph-sheet .sl-strip-item').first().tap();
  await expect(page.locator('.ph-sheet')).toHaveCount(0);
  await expect(page.locator('.sl-strip-item').first()).toHaveClass(/current/);
  await expect(page.locator('.sl-stage')).toContainText('Halves');
  await expect(page.locator('.sl-work > .sl-strip')).toHaveCount(1);         // back where it belongs
  // New slide from inside the Slides sheet
  await tab(page, 'slides').tap();
  await page.locator('.ph-sheet .sl-add-slide').tap();
  await expect(page.locator('.sl-strip-item')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(page.locator('.ph-sheet')).toHaveCount(0);
});

test('Style and Notes: the theme from the Style sheet; notes typed in the Notes sheet stay with the slide', async ({ page }) => {
  await open(page);
  await newDeck(page);
  await blur(page);
  await tab(page, 'style').tap();
  await page.locator('.ph-sheet [data-act="theme"]').tap();
  await expect(page.locator('.sl-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.sl-dialog')).toHaveCount(0);
  await tab(page, 'notes').tap();
  const box = page.locator('.ph-sheet .sl-notes-text');
  await expect(box).toBeVisible();
  await box.fill('Ask who has eaten half a pizza');
  await page.locator('.ph-sheet .ph-sheet-x').tap();
  await expect(page.locator('.ph-sheet')).toHaveCount(0);
  await tab(page, 'add').tap();
  await page.locator('.ph-sheet [data-act="add-slide"]').tap();
  await tab(page, 'slides').tap();
  await page.locator('.ph-sheet .sl-strip-item').first().tap();
  await tab(page, 'notes').tap();
  await expect(page.locator('.ph-sheet .sl-notes-text')).toHaveValue('Ask who has eaten half a pizza');
  await expect(page.locator('.ph-sheet')).toContainText('Comments');
});

test('Spanish: the tabs and the sheets', async ({ page }) => {
  await open(page, { lang: 'es' });
  expect(await noSideways(page)).toBe(true);        // longer words still fit (else the phone zooms the page out)
  await newDeck(page);
  await expect(tab(page, 'add')).toHaveText('Agregar');
  await expect(tab(page, 'slides')).toHaveText('Diapositivas');
  for (const id of ['add', 'style', 'notes', 'slides']) {
    await tab(page, id).tap();
    await expect(page.locator('.ph-sheet')).toHaveCount(1);
    await expect(page.locator('.ph-sheet .ph-sheet-x')).toHaveAttribute('aria-label', 'Cerrar');
    await page.keyboard.press('Escape');
  }
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
});

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, userAgent: undefined, deviceScaleFactor: 1 });
  test('nothing changes: the toolbar and the strip as before, no tabs at the bottom', async ({ page }) => {
    await page.goto('/slides/');
    await page.click('.sl-gal-actions .sl-new');
    await page.fill('.sl-nd-name', 'Desk');
    await page.click('.sl-format[data-f="slides16"]');
    await page.click('.sl-dialog .sl-btn-primary');
    await expect(page.locator('#editor')).toBeVisible();
    await expect(page.locator('.sl-phone-tabs')).toBeHidden();
    await expect(page.locator('.sl-toolbar [data-a="add-slide"]')).toBeVisible();
    await expect(page.locator('.sl-work > .sl-strip')).toBeVisible();
    await expect(page.locator('.sl-redo')).toBeVisible();
  });
});

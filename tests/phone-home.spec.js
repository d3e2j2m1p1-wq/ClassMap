// Seating's home screen on a phone (src/landing/phoneHome.js): the classes slide in from the left
// (☰ 6C), the class's header is one slim row (☰ 6C · ⋯ · ＋ New chart), Charts / Roster / Rules /
// Tools are the tab bar at the bottom, and a chart card has one ⋯ instead of four buttons.
import { test, expect } from '@playwright/test';
import { PHONE, noSideways, smallTargets, smallInputs } from './phone-checks.js';

async function open(page, { lang } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(l => {
    localStorage.setItem('cm-ai', JSON.stringify({ tipSeen: true }));
    if (l && !sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', l); }
  }, lang || null);
  await page.goto('/app/');
  await page.waitForFunction(() => window.__cm && window.__classmapStarted);
  // two classes; the first has one chart
  await page.evaluate(() => {
    const cm = window.__cm;
    for (const name of ['6C', '6D']) { document.getElementById('newClassInput').value = name; cm.addLandingClass(); }
    const cls = cm.store.landingData.classes.find(c => c.name === '6C');
    'Liam,Owen,Ana,Sofia'.split(',').forEach((name, i) => cls.students.push({ id: 's' + i, name, gender: 'none' }));
    cm.store.activeClassId = cls.id;
    cm.saveLandingData();
    cm.createNewChart();
  });
  await page.evaluate(() => window.goHome());
  await page.evaluate(() => window.__cm.selectClass(window.__cm.store.landingData.classes.find(c => c.name === '6C').id));
  await expect(page.locator('.chart-card')).toHaveCount(1);
  await page.evaluate(() => document.querySelectorAll('.share-card').forEach(e => e.remove()));
  return errors;
}
const tabs = page => page.locator('.landing-detail-tabs');

test.use(PHONE);

test('the class header is one slim row; the tabs are at the bottom', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('.ph-lists-btn')).toBeVisible();
  await expect(page.locator('.ph-lists-btn')).toContainText('6C');
  await expect(page.locator('.ph-class-more')).toBeVisible();
  await expect(page.locator('#landingDetailClassName')).toBeHidden();
  await expect(page.locator('.landing-detail-header .ld-send')).toBeHidden();
  await expect(page.locator('.landing-classes')).not.toBeInViewport();
  const head = await page.locator('.landing-detail-header').boundingBox();
  expect(head.height).toBeLessThan(70);
  const bar = await tabs(page).boundingBox();
  expect(Math.round(bar.y + bar.height)).toBe(844);
  await expect(tabs(page).locator('.ld-tab')).toHaveText(['Charts', 'Roster', 'Rules', 'Tools']);
  expect(await smallTargets(page, '.landing-detail-header')).toEqual([]);
  expect(await smallTargets(page, '.landing-detail-tabs')).toEqual([]);
  await tabs(page).locator('[data-tab="roster"]').tap();
  await expect(page.locator('#ldp-roster')).toHaveClass(/active/);
  await expect(tabs(page).locator('[data-tab="roster"]')).toHaveAttribute('aria-selected', 'true');
  // a chart card's ⋯ sits above the tab bar when scrolled to the end
  await tabs(page).locator('[data-tab="charts"]').tap();
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test('☰ opens the classes from the left: switch class, add a class; a tap outside, Escape or a swipe closes it', async ({ page }) => {
  const errors = await open(page);
  const panel = page.locator('.landing-classes');
  await page.locator('.ph-lists-btn').tap();
  await expect(page.locator('.ph-lists-btn')).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toBeInViewport();
  expect(await smallTargets(page, '.landing-classes', ['.gc-import-btn'])).toEqual([]);
  expect(await smallInputs(page, '.landing-classes')).toEqual([]);
  // a tap outside
  await page.locator('.ph-lists-shade').tap({ position: { x: 370, y: 400 } });
  await expect(panel).not.toBeInViewport();
  // Escape
  await page.locator('.ph-lists-btn').tap();
  await expect(panel).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(panel).not.toBeInViewport();
  // a swipe to the left
  await page.locator('.ph-lists-btn').tap();
  await expect(panel).toBeInViewport();
  const box = await panel.boundingBox();
  await page.evaluate(({ x, y }) => {
    const el = document.querySelector('.landing-classes');
    const ev = (t, cx) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: cx, clientY: y, pointerId: 1, pointerType: 'touch' }));
    ev('pointerdown', x); ev('pointermove', x - 40); ev('pointermove', x - 90); ev('pointerup', x - 90);
  }, { x: box.x + box.width - 30, y: box.y + 300 });
  await expect(panel).not.toBeInViewport();
  // switch to 6D: it opens and the panel closes
  await page.locator('.ph-lists-btn').tap();
  await panel.locator('.class-item', { hasText: '6D' }).tap();
  await expect(page.locator('.ph-lists-btn')).toContainText('6D');
  await expect(panel).not.toBeInViewport();
  // add a class from the panel. Opening 6D finishes drawing a moment after the panel closes, and on a fast
  // computer that can close the panel again just after it reopens: open it (again if need be) until the Add button is there
  await expect(page.locator('body')).not.toHaveClass(/ph-lists-open/);
  await expect(async () => {
    if (!await panel.locator('.add-class-form .btn').isVisible()) await page.locator('.ph-lists-btn').tap();
    await panel.locator('#newClassInput').fill('7A', { timeout: 2000 });
    await panel.locator('.add-class-form .btn').tap({ timeout: 2000 });
  }).toPass({ timeout: 15000 });
  await expect(panel.locator('.class-item', { hasText: '7A' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a chart card: one ⋯ instead of four buttons; its sheet copies to today', async ({ page }) => {
  const errors = await open(page);
  const card = page.locator('.chart-card').first();
  await expect(card.locator('.chart-card-tools')).toBeHidden();
  await card.locator('.chart-card-more').tap();
  const sheet = page.locator('.ph-chart-menu');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.ph-row')).toHaveText(['↗Send chart', '▶Send chart to Notes', '⧉Copy to today', '✕Delete chart']);
  expect(await smallTargets(page, '.ph-chart-menu')).toEqual([]);
  await expect(page).toHaveURL(/\/app\//);                              // the ⋯ didn't open the chart
  await sheet.locator('.ph-row', { hasText: 'Copy to today' }).tap();
  await expect(sheet).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__cm.store.landingData.charts.length)).toBe(2);
  expect(errors).toEqual([]);
});

test('⋯ for the class: Send class, and Ask ClassMap (the bubble is in there and in ⚙ on phones)', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('.ai-bubble')).toBeHidden();
  await page.locator('.ph-class-more').tap();
  const sheet = page.locator('.ph-class-menu');
  await expect(sheet.locator('.ph-row')).toHaveText(['↗Send class', '💬Ask ClassMap']);
  await sheet.locator('.ph-row', { hasText: 'Ask ClassMap' }).tap();
  await expect(page.locator('.ai-panel')).toBeVisible();
  expect(errors).toEqual([]);
});

test('in Spanish, with lists: the header, the sheets and the tabs follow the teacher\'s word', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('w')) { sessionStorage.setItem('w', '1'); localStorage.setItem('cm-terms', JSON.stringify({ list: 'list', people: 'student' })); } });
  const errors = await open(page, { lang: 'es' });
  await expect(page.locator('.ph-class-more')).toHaveAttribute('aria-label', 'Más para esta lista');
  await expect(tabs(page).locator('.ld-tab')).toHaveText(['Mapas', 'Nombres', 'Reglas', 'Herramientas']);
  await page.locator('.ph-class-more').tap();
  await expect(page.locator('.ph-class-menu .ph-row')).toHaveText(['↗Enviar lista', '💬Pregúntale a ClassMap']);
  await page.keyboard.press('Escape');
  await page.locator('.chart-card-more').tap();
  await expect(page.locator('.ph-chart-menu .ph-row').nth(2)).toHaveText('⧉Copiar a hoy');
  await page.keyboard.press('Escape');
  // the month heading is Spanish too
  const month = (await page.locator('.month-label').first().innerText()).toLowerCase();
  expect(month).not.toMatch(/january|february|march|april|may|june|july|august|september|october|november|december|current/);
  await page.locator('.ph-lists-btn').tap();
  await expect(page.locator('.ph-lists-btn')).toHaveAttribute('aria-label', 'Listas');
  expect(await noSideways(page)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined });
  test('nothing changes: the class list beside, the tabs in the header, the card buttons on the picture', async ({ page }) => {
    const errors = await open(page);
    await expect(page.locator('.ph-lists-btn')).toBeHidden();
    await expect(page.locator('.ph-class-more')).toBeHidden();
    await expect(page.locator('.landing-classes')).toBeInViewport();
    await expect(page.locator('#landingDetailClassName')).toBeVisible();
    const bar = await tabs(page).boundingBox();
    expect(bar.y).toBeLessThan(300);
    await page.locator('.chart-card').hover();
    await expect(page.locator('.chart-card .chart-card-more')).toBeHidden();
    await expect(page.locator('.chart-card .chart-card-dup')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

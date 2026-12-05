// ClassMap Library: opens on the Books shelf; the Collection speaks Spanish; labels in sentence case.
import { test, expect } from '@playwright/test';

// what people add (the starter titles and their notes) is never translated, so it isn't "missing"
const STARTER = /Frieren|SPY x FAMILY|Dune|Severance|Dandadan|Mob Psycho|Spirited Away|Quiet, reflective|Sound design|^(DU|FR|SE|SP)$|^(ClassMap|ClassMap Library|Anthropic|OpenAI|OpenRouter|Google Gemini)$|Unexpected token|is not valid JSON|Failed to fetch/;

test('Library opens on the Books shelf, then on whichever part you used last', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'en'); } });
  await page.goto('/library/');
  await expect(page).toHaveURL(/#\/books$/);
  await expect(page.locator('nav[aria-label="Sections"] a')).toHaveText(['Books', 'Collection', 'Search', 'Calendar', 'Statistics']);
  await expect(page.getByRole('heading', { name: 'Books', exact: true })).toBeVisible();
  await page.locator('nav[aria-label="Sections"] a', { hasText: 'Collection' }).click();
  await expect(page.getByText('Your collection is empty')).toBeVisible();
  await page.goto('/library/');
  await expect(page).not.toHaveURL(/#\/books/);
  await expect(page.getByText('Your collection is empty')).toBeVisible();
  // the old "My collection" address opens the Collection
  await page.goto('/library/collection/');
  await expect(page.getByText('Your collection is empty')).toBeVisible();
});

test('the Collection in Spanish: every page, with no English left but the titles people added', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('cm-lang', 'es'); localStorage.setItem('cm-lib-last', '/'); });
  await page.goto('/library/#/');
  await expect(page.locator('nav[aria-label="Secciones"] a')).toHaveText(['Libros', 'Colección', 'Buscar', 'Calendario', 'Estadísticas']);
  await expect(page.getByText('Tu colección está vacía')).toBeVisible();
  await page.getByRole('button', { name: 'Cargar 4 títulos de ejemplo' }).click();
  await expect(page.getByText(/^4 títulos/)).toBeVisible();
  for (const r of ['#/search', '#/calendar', '#/stats', '#/settings', '#/secret', '#/']) {
    await page.goto('/library/' + r);
    await page.waitForTimeout(800);
  }
  await page.getByRole('button', { name: 'Añadir', exact: true }).first().click();
  await expect(page.getByText('Añadir un título').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('a[href*="#/title/"]').first().click();
  await page.waitForTimeout(1200);
  const missing = (await page.evaluate(() => [...window.__collMissing])).filter(s => !STARTER.test(s) && !/^[\d\s.,:%/·–-]+$/.test(s) && !/\d+ de [a-záéíóú]+|[a-z]+ de \d{4}/.test(s));   // dates come out in Spanish already
  expect(missing).toEqual([]);
  // the Books shelf has its own Spanish
  await page.goto('/library/#/books');
  await expect(page.getByRole('heading', { name: 'Libros', exact: true })).toBeVisible();
  expect(errors.filter(e => !/fetch|JSON/i.test(e))).toEqual([]);
});

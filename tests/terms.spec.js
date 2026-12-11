// "What do you call them?": one choice of words for lists and people, used by every app.
// Visitors start with List and People; the other tests run with Class and Students (playwright.config.js).
import { test, expect } from '@playwright/test';

async function seating(page, terms, lang = 'en') {
  await page.addInitScript(([t, l]) => {
    if (sessionStorage.getItem('t')) return;
    sessionStorage.setItem('t', '1');
    localStorage.setItem('cm-welcome-seen', '1');
    localStorage.setItem('cm-lang', l);
    if (t) localStorage.setItem('cm-terms', JSON.stringify(t)); else localStorage.removeItem('cm-terms');
  }, [terms, lang]);
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
}

test('List and People: the words visitors start with, in English and Spanish', async ({ page }) => {
  await seating(page, { list: 'list', people: 'people' });
  await expect(page.locator('.landing-section-title').first()).toHaveText('Lists');
  await expect(page.locator('#newClassInput')).toHaveAttribute('placeholder', 'New list name...');
  // a list named with the old word keeps its name exactly as typed
  await page.fill('#newClassInput', 'Class 5B');
  await page.locator('#newClassInput').press('Enter');
  await expect(page.getByText('Class 5B').first()).toBeVisible();
  expect(await page.evaluate(() => window.__cm.store.landingData.classes.map(c => c.name))).toContain('Class 5B');
  await page.evaluate(() => window.__cm.whenSaved());          // the new list is written before the page reloads
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await page.locator('#cmBar .cm-bar-lang').click();
  await expect(page.locator('.landing-section-title').first()).toHaveText('Listas');
  await expect(page.getByText('Class 5B', { exact: true }).first()).toBeVisible();   // the name as typed, not "Lista 5B"
});

test('Team and Players from the ⚙ menu: the page changes at once, and Spanish agrees (el equipo)', async ({ page }) => {
  await seating(page, { list: 'list', people: 'people' });
  await page.locator('#homeMore .gear-btn').click();
  await page.getByRole('menuitem', { name: /What you call them/ }).click();
  const dlg = page.locator('.cm-terms-card');
  await expect(dlg).toBeVisible();
  await dlg.locator('[data-terms-list="team"]').click();
  await dlg.locator('[data-terms-people="players"]').click();
  await expect(dlg.locator('.cm-terms-example')).toContainText('Add a team · Add players');
  await dlg.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.landing-section-title').first()).toHaveText('Teams');
  await expect(page.locator('#newClassInput')).toHaveAttribute('placeholder', 'New team name...');
  // Spanish: the little words agree with "equipo"
  await page.locator('#cmBar .cm-bar-lang').click();
  await expect(page.locator('.landing-section-title').first()).toHaveText('Equipos');
  await page.locator('#homeMore .gear-btn').click();
  await page.getByRole('menuitem', { name: /Cómo los llamas/ }).click();
  await expect(page.locator('.cm-terms-example')).toContainText('Agregar un equipo · Agregar jugadores');
});

test('your own word, with el or la for Spanish, kept for every app', async ({ page }) => {
  await seating(page, { list: 'list', people: 'people' }, 'es');
  await page.locator('#homeMore .gear-btn').click();
  await page.getByRole('menuitem', { name: /Cómo los llamas/ }).click();
  const dlg = page.locator('.cm-terms-card');
  await dlg.locator('[data-terms-list="custom"]').click();
  await dlg.locator('[data-terms-own="list"] [data-own="0"]').fill('cuadrilla');
  await dlg.locator('[data-terms-own="list"] [data-own="1"]').fill('cuadrillas');
  await dlg.locator('[data-terms-own="list"] [data-own="1"]').press('Tab');
  await dlg.locator('[data-terms-own="list"] [data-own-g="f"]').click();
  await expect(dlg.locator('.cm-terms-example')).toContainText('Agregar una cuadrilla');
  await dlg.getByRole('button', { name: 'Listo' }).click();
  await expect(page.locator('.landing-section-title').first()).toHaveText('Cuadrillas');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cm-terms')));
  expect(saved.list).toBe('custom');
  expect(saved.listCustom.es).toEqual(['cuadrilla', 'cuadrillas', 'f']);
  expect(saved.listCustom.en).toEqual(['cuadrilla', 'cuadrillas']);   // English starts from the same word until it's set
});

test('Make it yours on the website sets the words, and the apps follow', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'en'); localStorage.removeItem('cm-welcome-seen'); localStorage.setItem('cm-terms', JSON.stringify({ list: 'list', people: 'people' })); } });
  await page.goto('/');
  const card = page.locator('.mi-card');
  await expect(card).toBeVisible();
  await card.locator('[data-terms-list="class"]').click();
  await card.locator('[data-terms-people="students"]').click();
  await expect(card.locator('.cm-terms-example')).toContainText('Add a class · Add students');
  await card.locator('.mi-done').click();
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await expect(page.locator('.landing-section-title').first()).toHaveText('Classes');
  // Library's Books shelf and Slides use the same words
  await page.evaluate(() => localStorage.setItem('cm-terms', JSON.stringify({ list: 'team', people: 'players' })));
  await page.goto('/library/#/books');
  await expect(page.locator('.lb-embed')).toBeVisible({ timeout: 15000 });
  const text = await page.locator('.lb-embed').innerText();
  expect(text).not.toMatch(/\bclass(es)?\b|\bstudents?\b/i);
});

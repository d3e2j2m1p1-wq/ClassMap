// The Spanish guides, privacy and contact pages (made by tools/es-pages.mjs): in step with the English
// ones, the same look, links that work, and the Español / English switch that every app follows
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { PAGES, UNLISTED } from '../tools/es-pages.mjs';

test('the Spanish pages are up to date with the English ones, and in the sitemap', () => {
  // fails when an English page changed and the Spanish wasn't made again (or a text has no Spanish)
  execFileSync(process.execPath, ['tools/es-pages.mjs', '--check'], { stdio: 'pipe' });
  const map = readFileSync('public/sitemap.xml', 'utf8');
  for (const [en, es] of Object.entries(PAGES)) {
    // a retiring app's guide is left out of the sitemap, in both languages
    const listed = !UNLISTED.has(en);
    expect(map.includes(`<loc>https://classmap.dev${en}</loc>`)).toBe(listed);
    expect(map.includes(`<loc>https://classmap.dev${es}</loc>`)).toBe(listed);
  }
});

test('every Spanish page: the new look, in Spanish, its own address, nothing from other sites, links that work', async ({ page }) => {
  test.setTimeout(120_000);
  const outside = [], errors = [];
  page.on('request', r => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol.startsWith('http')) outside.push(r.url()); });
  page.on('pageerror', e => errors.push(String(e)));
  const links = new Set();
  for (const [en, es] of Object.entries(PAGES)) {
    await page.goto(es);
    await expect(page).toHaveURL(new RegExp(es + '$'));
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('.site-top .brand img')).toBeVisible();
    await expect(page.locator('.page-head h1')).toBeVisible();
    await expect(page.locator('main .sheet')).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain('Nunito');
    await expect(page.locator('.footer a[href="/es/contacto/"]')).toHaveCount(1);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://classmap.dev' + es);
    await expect(page.locator('link[hreflang=en]')).toHaveAttribute('href', 'https://classmap.dev' + en);
    await expect(page.locator('.lang-link')).toHaveAttribute('href', en);
    // the title and the first heading are in Spanish, not the English page's
    const enTitle = await (await page.request.get(en)).text().then(h => h.match(/<title>([^<]*)/)[1]);
    expect(await page.title()).not.toBe(enTitle);
    for (const h of await page.locator('a[href^="/"]:not(.lang-link)').evaluateAll(as => as.map(a => a.getAttribute('href')))) links.add(h.split('#')[0]);
  }
  // links inside the site: none to a missing page, and none from a Spanish page to an English one that has Spanish
  for (const href of links) {
    expect(PAGES[href], `${href} has a Spanish page`).toBeUndefined();
    if (/\.(png|ico|xml)$/.test(href) || href.startsWith('/notes/')) continue;
    expect((await page.request.get(href)).status(), href).toBe(200);
  }
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test('every English page has its Spanish link, which is kept for the next visit and for every app', async ({ page }) => {
  for (const [en, es] of Object.entries(PAGES)) {
    await page.goto(en);
    await expect(page.locator('link[hreflang=es]')).toHaveAttribute('href', 'https://classmap.dev' + es);
    await expect(page.locator('.lang-link')).toHaveAttribute('href', es);
  }
  await page.goto('/guides/separating-students/');
  await page.locator('.lang-link').click();
  await expect(page).toHaveURL(/\/es\/guias\/separar-estudiantes\/$/);
  expect(await page.evaluate(() => localStorage.getItem('cm-lang'))).toBe('es');
  // a link or a bookmark to the English page now opens the Spanish one
  await page.goto('/privacy/#library');
  await expect(page).toHaveURL(/\/es\/privacidad\/#library$/);
  await expect(page.locator('h1')).toContainText('Política de privacidad');
  // and back: English stays English
  await page.locator('.lang-link').click();
  await expect(page).toHaveURL(/\/privacy\/$/);
  expect(await page.evaluate(() => localStorage.getItem('cm-lang'))).toBe('en');
  await page.goto('/guides/');
  await expect(page).toHaveURL(/\/guides\/$/);
});

test('on a phone the language link is still in the menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/es/guias/');
  await expect(page.locator('.lang-link')).toBeVisible();
  await page.goto('/contact/');
  await expect(page.locator('.lang-link')).toBeVisible();
});

test('Spanish contact form writes the email in Spanish, with the same subject to sort by', async ({ page, context }) => {
  await page.addInitScript(() => { window.__cmOpenMail = u => { window.__mail = u; }; });
  await page.goto('/es/contacto/');
  await page.getByRole('button', { name: /Escribir el correo/ }).click();
  expect(await page.evaluate(() => window.__mail ?? null)).toBeNull();
  await page.getByText('Idea para una función', { exact: true }).click();
  await page.fill('input[name=name]', 'Sra. Rivera');
  await page.fill('input[name=school]', '4.º grado');
  await page.fill('textarea[name=message]', '¿El temporizador puede mostrar los segundos más grandes?');
  await page.getByRole('button', { name: /Escribir el correo/ }).click();
  const mail = decodeURIComponent(await page.evaluate(() => window.__mail));
  expect(mail).toContain('subject=ClassMap: Feature idea (ES)');
  expect(mail).toContain('De: Sra. Rivera');
  expect(mail).toContain('Escuela / puesto: 4.º grado');
  expect(mail).toContain('Enviado desde classmap.dev/es/contacto');
  await expect(page.locator('#contactSent')).toBeVisible();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('.copy-btn').click();
  await expect(page.locator('.copy-btn')).toHaveText('Copiado ✓');
  await expect(page.locator('.copy-btn')).toHaveText('Copiar', { timeout: 4000 });
});

// The seating chart maker page (/seating-chart-maker/, and /es/creador-de-mapas-de-asientos/): the page
// search engines can match to "seating chart maker", with a real heading, a picture of the app, how it
// works, questions, and buttons into the app. The home page, the footers and the sitemap point to it, and
// the app page itself has one real heading.
import { test, expect } from '@playwright/test';

const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };

test('the seating chart maker page: heading, picture, how it works, questions, and the way into the app', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/seating-chart-maker/');
  await expect(page).toHaveTitle('Free Seating Chart Maker for Teachers, No Account Needed — ClassMap');
  await expect(page.locator('h1')).toHaveText('Free seating chart maker');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /seating chart/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://classmap.dev/seating-chart-maker/');
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  // the picture of the app loads
  const img = page.locator('.shot img');
  await expect(img).toHaveAttribute('alt', /seating chart/);
  expect(await img.evaluate(i => i.complete && i.naturalWidth)).toBeGreaterThan(1000);
  // how it works, and the questions
  await expect(page.locator('main h2')).toContainText(['How to make a seating chart in ClassMap', 'A random seating chart, or one that follows your rules']);
  await expect(page.locator('main ol > li')).toHaveCount(4);
  await expect(page.locator('main h3').first()).toHaveText('Is the seating chart maker really free?');
  // both buttons open the app; the guides it points to are real pages
  const go = page.locator('.page-head a.btn, main a.btn');           // (and Open ClassMap at the top)
  await expect(go).toHaveCount(2);
  for (const a of await go.all()) await expect(a).toHaveAttribute('href', '../app/');
  for (const href of await page.locator('main a[href*="guides/"]').evaluateAll(as => as.map(a => a.href))) {
    expect((await page.request.get(href)).status()).toBe(200);
  }
  // structured data: a free web app
  const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  expect(ld).toMatchObject({ '@type': 'WebApplication', applicationCategory: 'EducationalApplication', offers: { price: '0' }, url: 'https://classmap.dev/seating-chart-maker/' });
  await go.first().click();
  await expect(page).toHaveURL(/\/app\/$/);
  expect(errors).toEqual([]);
});

test('in Spanish, and everything points to it: the home page, the footers, the sitemap', async ({ page, request }) => {
  await page.goto('/es/creador-de-mapas-de-asientos/');
  await expect(page.locator('h1')).toHaveText('Creador de mapas de asientos gratis');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', 'https://classmap.dev/seating-chart-maker/');
  await page.addInitScript(() => { localStorage.setItem('cm-lang', 'en'); localStorage.setItem('cm-welcome-seen', '1'); });
  await page.goto('/');
  await expect(page).toHaveTitle('Free Seating Chart Maker, Notes and a Classroom Library — ClassMap');
  await expect(page.locator('#seating a[href="seating-chart-maker/"]')).toHaveText('How the seating chart maker works');
  await expect(page.locator('footer a[href="seating-chart-maker/"]')).toHaveText('Free seating chart maker');
  await page.goto('/guides/how-to-make-a-seating-chart/');
  await expect(page.locator('footer a[href="/seating-chart-maker/"]')).toHaveText('Seating chart maker');
  const map = await (await request.get('/sitemap.xml')).text();
  expect(map).toContain('<loc>https://classmap.dev/seating-chart-maker/</loc>');
  expect(map).toContain('<loc>https://classmap.dev/es/creador-de-mapas-de-asientos/</loc>');
});

test('the app page has one real heading (the start-up error is no longer one)', async ({ page }) => {
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveText('ClassMap seating chart maker');
  await expect(page.locator('#bootFail h1')).toHaveCount(0);
});

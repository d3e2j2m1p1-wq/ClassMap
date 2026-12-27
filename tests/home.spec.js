// The home page: the glass hero over the teacher, the panels ("What's inside") with frozen demos,
// the scroll effects, and "Make it yours" (language, theme, light / dark, motion)
import { test, expect } from '@playwright/test';

function watch(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
// most tests skip the first-visit card so it doesn't sit over the page
const seen = page => page.addInitScript(() => { try { localStorage.setItem('cm-welcome-seen', '1'); } catch { /* none */ } });

test('home page loads with no errors: hero, Apps button, six panels and three frozen demos', async ({ page }) => {
  const errors = watch(page);
  await seen(page);
  await page.goto('/');
  await expect(page.locator('h1')).toContainText('stay on your device');
  await expect(page.locator('.sh-apps')).toHaveAttribute('href', 'apps/');
  await expect(page.locator('.pn')).toHaveCount(6);
  await expect(page.locator('.shot-host.dm')).toHaveCount(3);
  // the pictures are copies of the demos, not working apps
  for (const host of await page.locator('.shot-host').all()) {
    expect(await host.evaluate(el => el.inert)).toBe(true);
  }
  await expect(page.locator('.shot-host[data-demo="seating"] .ds-seat')).toHaveCount(16);
  // every app has its panel, a way to try it and a way to open it
  for (const [id, href] of [['seating', 'app/'], ['notes', 'notes/'], ['library', 'library/#/books']]) {
    await expect(page.locator(`#${id} a[href="apps/#${id}"]`)).toBeVisible();
    await expect(page.locator(`#${id} a[href="${href}"]`)).toBeVisible();
  }
  const broken = await page.evaluate(() => [...document.querySelectorAll('img')].filter(i => i.complete && !i.naturalWidth).map(i => i.src));
  expect(broken).toEqual([]);
  expect(errors).toEqual([]);
});

test('hero: the things around the teacher drift as you scroll and the glass box tilts with the mouse', async ({ page }) => {
  const errors = watch(page);
  await seen(page);
  await page.goto('/');
  await expect(page.locator('.hero .hl:not(.s-in)')).toHaveCount(17);   // the seasons' pieces are extra
  const cal = page.locator('.hero .hl:not(.s-in)').nth(6);              // the calendar, on the right
  await page.evaluate(() => scrollTo(0, 300));
  await expect.poll(() => cal.evaluate(el => el.style.transform), { timeout: 10000 }).toMatch(/translate3d/);
  // it sits on the right, so it drifts right and up
  await expect.poll(async () => {
    const m = (await cal.evaluate(el => el.style.transform)).match(/translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/);
    return m && +m[1] > 0 && +m[2] < 0;
  }, { timeout: 10000 }).toBe(true);
  await page.evaluate(() => scrollTo(0, 0));
  const box = await page.locator('.hero').boundingBox();
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.3);
  await expect.poll(() => page.locator('.glass').evaluate(el => el.style.transform), { timeout: 10000 }).toContain('rotateY');
  expect(errors).toEqual([]);
});

test('what\'s inside: pictures drift in their panels, decorations float and the plane flies down its trail', async ({ page }) => {
  const errors = watch(page);
  await seen(page);
  await page.goto('/');
  const shot = page.locator('#notes .pn-shot');
  await shot.scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollBy(0, 200));
  await expect.poll(() => shot.evaluate(el => el.style.translate), { timeout: 10000 }).toMatch(/px/);
  await expect.poll(() => page.locator('.fl:not(.s-in) img').nth(4).evaluate(el => el.style.transform), { timeout: 10000 }).toMatch(/translate3d/);
  await expect.poll(() => page.locator('.plane').evaluate(el => el.style.opacity), { timeout: 10000 }).toBe('1');
  expect(errors).toEqual([]);
});

test('home page makes no requests to other sites', async ({ page }) => {
  const outside = [];
  page.on('request', r => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol.startsWith('http')) outside.push(r.url()); });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(outside).toEqual([]);
});

test('Make it yours: shows once, and language, theme, light / dark and motion stick', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/');
  const card = page.locator('.mi-card');
  await expect(card).toBeVisible({ timeout: 8000 });
  await card.locator('[data-lang="es"]').click();
  await expect(page.locator('h1')).toContainText('se quedan en tu dispositivo');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(card.locator('h2')).toHaveText('Hazlo tuyo');
  await card.locator('[data-theme-pick="grove"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'grove');
  await card.locator('[data-look="dark"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-look', 'dark');
  await card.locator('[data-motion="calm"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-calm', '1');
  await card.locator('.mi-done').click();
  await expect(card).toBeHidden();
  // the apps share the language and light / dark settings
  expect(await page.evaluate(() => [localStorage.getItem('cm-lang'), localStorage.getItem('classmap_theme'), localStorage.getItem('cm-site-theme'), localStorage.getItem('cm-motion')])).toEqual(['es', 'dark', 'grove', 'calm']);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'grove');
  await expect(page.locator('h1')).toContainText('se quedan');
  await page.waitForTimeout(2000);
  await expect(card).toHaveCount(0);                       // not again on the second visit
  // the palette button opens it again; English puts the English back
  await page.locator('[data-prefs]').click();
  await page.locator('.mi-card [data-lang="en"]').click();
  await expect(page.locator('h1')).toContainText('stay on your device');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mi-card')).toBeHidden();
  expect(errors).toEqual([]);
});

test('Calm motion: nothing moves as you scroll', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('cm-welcome-seen', '1'); localStorage.setItem('cm-motion', 'calm'); });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-calm', '1');
  await page.evaluate(() => scrollTo(0, 400));
  // under Calm the pieces stay put: either never moved, or set to zero
  await expect.poll(() => page.locator('.hero .hl').nth(6).evaluate(el => el.style.transform), { timeout: 10000 })
    .toMatch(/^$|translate3d\(-?0(\.0)?px,\s*-?0(\.0)?px/);
  await page.waitForTimeout(400);
  expect(await page.locator('.hero .hl').nth(6).evaluate(el => el.style.transform)).toMatch(/^$|translate3d\(-?0(\.0)?px,\s*-?0(\.0)?px/);
});

test('an old handoff is ignored', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', 1); localStorage.setItem('cm-handoff', JSON.stringify({ names: ['Old'], at: Date.now() - 3 * 3600e3 })); } });
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  expect(await page.evaluate(() => window.__cm.store.landingData.classes.length)).toBe(0);
});

test('phone: no sideways scrolling, and the glass box comes first', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = watch(page);
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto('/');
  const [glass, scene] = await Promise.all(['.glass', '.scene'].map(s => page.locator(s).boundingBox()));
  expect(glass.y).toBeLessThan(scene.y);
  for (const f of [0, 0.3, 0.6, 1]) {
    await page.evaluate(f => scrollTo(0, document.body.scrollHeight * f), f);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  await expect(page.locator('.sh-apps')).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});

test('seasons: October and December dress the hero up by the date on this device; the rest of the year, and with Seasonal looks off, she is as always', async ({ page }) => {
  const errors = watch(page);
  await seen(page);
  const shown = sel => page.locator(sel).evaluate(el => getComputedStyle(el).display !== 'none');
  const src = () => page.locator('.hero .hl.teacher:not(.s-ground)').filter({ visible: true }).locator('img').first().getAttribute('src');
  // January 5 (first, on a fresh page): as always, and nothing seasonal was even downloaded
  await page.clock.setFixedTime(new Date(2027, 0, 5, 10, 0));
  const asked = [];
  page.on('request', r => { if (r.url().includes('/art/season/')) asked.push(r.url()); });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveAttribute('data-season', /./);
  expect(await src()).toContain('teacher-hd');
  await page.waitForTimeout(800);
  expect(asked).toEqual([]);
  page.removeAllListeners('request');
  // October 15: the witch costume, a pumpkin at her feet, bats for the paper planes; the calendar and name cards stay
  await page.clock.setFixedTime(new Date(2026, 9, 15, 10, 0));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-season', 'october');
  expect(await src()).toContain('teacher-october');
  expect(await shown('.hero .hl:has(img[src*="pumpkin"])')).toBe(true);
  expect(await shown('.hero .hl:has(img[src="/art/apple.webp"])')).toBe(false);
  expect(await shown('.hero .hl:has(img[src*="calendar"])')).toBe(true);
  await expect(page.locator('.hero .s-bat').filter({ visible: true })).not.toHaveCount(0);
  await expect(page.locator('.sh-brand img').filter({ visible: true })).toHaveAttribute('src', /wren-october/);
  // December 20: the sweater, the tree, and snow
  await page.clock.setFixedTime(new Date(2026, 11, 20, 10, 0));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-season', 'december');
  expect(await src()).toContain('teacher-december');
  await expect(page.locator('.hero .snow i')).toHaveCount(34);
  // ?season= previews a month; Make it yours turns the seasons off on this device
  await page.goto('/?season=october');
  await expect(page.locator('html')).toHaveAttribute('data-season', 'october');
  await page.clock.setFixedTime(new Date(2026, 9, 15, 10, 0));
  await page.goto('/');
  await page.locator('[data-prefs]').first().click();
  await page.locator('.mi-card [data-season="off"]').click();
  await expect(page.locator('html')).not.toHaveAttribute('data-season', /./);
  await page.reload();
  await expect(page.locator('html')).not.toHaveAttribute('data-season', /./);
  expect(await src()).toContain('teacher-hd');
  expect(errors).toEqual([]);
});

test('scrollbars fit the site: a slim one in the theme colour on the page, none in panels or the little apps', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'en'));
  await page.goto('/');
  await expect(page.locator('.mi-card')).toBeVisible({ timeout: 8000 });   // Make it yours, on a first visit
  const bars = await page.evaluate(() => ({
    page: getComputedStyle(document.documentElement).scrollbarWidth,
    colour: getComputedStyle(document.documentElement).scrollbarColor,
    card: getComputedStyle(document.querySelector('.mi-card')).scrollbarWidth,
    demo: getComputedStyle(document.querySelector('.shot-host.dm')).scrollbarWidth,
  }));
  expect(bars).toMatchObject({ page: 'thin', card: 'none', demo: 'none' });
  expect(bars.colour).not.toBe('auto');
  // the guides and privacy pages have the same slim one
  await page.goto('/guides/');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth)).toBe('thin');
});


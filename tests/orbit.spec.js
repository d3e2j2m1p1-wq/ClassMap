// The ClassMap loader (src/site/orbit.css, orbit.js): two dots circling a centre dot, in ClassMap's
// colours. Each app shows it on a quiet screen while it starts (only if that takes a moment) and
// takes it down when it's ready; waits like "Getting a code…" have it in front.
import { test, expect } from '@playwright/test';

const APPS = [
  ['/app/', () => window.__classmapStarted],
  ['/slides/', () => window.__slides],
  ['/library/', () => document.querySelector('#vetro-root')?.children.length],
  ['/pixel/', () => document.querySelector('.px-gallery, .px-new')],
];

for (const [url, ready] of APPS) {
  test(`${url}: the starting screen is gone once the app is ready`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(url);
    await page.waitForFunction(ready);
    await expect(page.locator('#cmBoot')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('a slow start: the loader shows, in the middle, then goes when Seating is ready', async ({ page }) => {
  // hold Seating's code back for 5 s, as on a slow phone (a busy test machine needs room too)
  await page.route('**/src/main.js', async r => { await new Promise(x => setTimeout(x, 5000)); await r.continue(); });
  const nav = page.goto('/app/');
  const boot = page.locator('#cmBoot');
  await expect(boot).toHaveCSS('opacity', '1', { timeout: 4500 });
  const dot = await boot.locator('.cm-orbit').boundingBox();
  expect(Math.abs(dot.x + dot.width / 2 - 640)).toBeLessThan(3);                // the middle of the screen
  await expect(boot.locator('.cm-orbit')).toHaveCSS('background-color', 'rgb(14, 138, 158)');   // teal
  await nav;
  await page.waitForFunction(() => window.__classmapStarted, null, { timeout: 20000 });
  await expect(boot).toHaveCount(0);
});

test('Send: "Getting a code…" has the loader in front; with Calm motion the dots stay still', async ({ page }) => {
  await page.goto('/app/');
  await page.waitForFunction(() => window.__cm && window.__classmapStarted);
  // the code is made on the device, so "Getting a code…" is up only for a moment: look at it as Send opens
  const seen = await page.evaluate(() => {
    const cm = window.__cm;
    document.getElementById('newClassInput').value = '6C'; cm.addLandingClass();
    cm.store.activeClassId = cm.store.landingData.classes[0].id;
    window.sendClass();
    const wait = document.querySelector('.sh-wait'), o = wait?.querySelector('.cm-orbit');
    const turning = () => getComputedStyle(o, '::before').animationName;
    const normal = o && turning();
    document.documentElement.setAttribute('data-calm', '');
    return { text: wait?.textContent, role: wait?.getAttribute('role'), normal, calm: o && turning() };
  });
  expect(seen).toEqual({ text: 'Getting a code…', role: 'status', normal: 'cm-orbit-turn', calm: 'none' });
});

test('each colour theme has its own three colours', async ({ page }) => {
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  const colours = () => page.evaluate(() => {
    const o = document.createElement('span'); o.className = 'cm-orbit'; document.body.append(o);
    const s = getComputedStyle(o), out = [s.backgroundColor, getComputedStyle(o, '::before').backgroundColor, getComputedStyle(o, '::after').backgroundColor];
    o.remove(); return out.join(' ');
  });
  expect(await colours()).toBe('rgb(14, 138, 158) rgb(242, 95, 107) rgb(245, 181, 68)');     // teal, coral, gold
  await page.evaluate(() => { document.documentElement.dataset.theme = 'grove'; });
  expect(await colours()).toBe('rgb(94, 115, 80) rgb(174, 91, 60) rgb(201, 167, 119)');
});

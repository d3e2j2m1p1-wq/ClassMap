// Seating shows "ClassMap didn't start" if it hasn't started 6 s after the page opens (app/index.html).
// When it starts late (a slow phone, a busy computer) that screen came up and stayed, over a working
// app, catching every tap. Now it comes down as soon as Seating starts.
import { test, expect } from '@playwright/test';

test('started late: the "didn\'t start" screen comes down once Seating is running', async ({ page }) => {
  // make the 6-second check fire at once, before Seating has started
  await page.addInitScript(() => {
    const st = window.setTimeout;
    window.setTimeout = (fn, ms, ...a) => st(fn, ms === 6000 ? 0 : ms, ...a);
  });
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await expect(page.locator('#bootFail')).toBeHidden();
  await page.locator('#newClassInput').fill('6C');                // taps reach the app
  await page.locator('.add-class-form .btn').click();
  await expect(page.locator('.class-item', { hasText: '6C' })).toBeVisible();
});

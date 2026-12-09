// ClassMap Library · My collection — ClassMap's look (D1): the frame, the fanned cards, the list and the feature card
import { test, expect } from '@playwright/test';

const PAGE = '/library/';
async function open(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/api/vetro/title-meta**', route => route.fulfill({ json: { description: null, bannerUrl: null, status: null, isFinishedAiring: false, totalEpisodes: null, averageScore: null, seasons: [], nextAiring: null, externalLinks: [] } }));
  await page.goto(PAGE + '#/');
  await expect(page.getByRole('heading', { name: 'Collection', exact: true })).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: 'Load 4 starter titles' }).click();
  await expect(page.getByTestId('title-list').locator('li')).toHaveCount(4);
  return errors;
}

test('home: keep-going cards, a list with round buttons, and the feature card that follows the list', async ({ page }) => {
  const errors = await open(page);
  // ClassMap's colours, not Vetro's orange (light by default, like the rest of ClassMap)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cm-accent').trim())).toBe('14 138 158');
  await expect(page.getByTestId('fan-card')).toHaveCount(4);
  const feature = page.getByTestId('feature-card');
  await expect(feature).toBeVisible();
  // pick a row: it goes into the feature card
  await page.getByTestId('title-list').locator('li', { hasText: 'Dune: Part Two' }).locator('p').first().click();
  await expect(page.getByTestId('feature-title')).toHaveText('Dune: Part Two');
  await expect(page.getByTestId('title-list').locator('li[aria-current="true"]')).toContainText('Dune: Part Two');
  // next, previous
  const order = await page.getByTestId('title-list').locator('li a').allTextContents();
  const at = order.indexOf('Dune: Part Two');
  await page.getByRole('button', { name: 'Next title' }).click();
  await expect(page.getByTestId('feature-title')).toHaveText(order[(at + 1) % order.length]);
  await page.getByRole('button', { name: 'Previous title' }).click();
  await expect(page.getByTestId('feature-title')).toHaveText('Dune: Part Two');
  // the heart in a row
  const row = page.getByTestId('title-list').locator('li', { hasText: 'Severance' });
  await row.getByRole('button', { name: 'Favorite Severance' }).click();
  await expect(row.getByRole('button', { name: 'Unfavorite Severance' })).toHaveAttribute('aria-pressed', 'true');
  // the ⋯ menu
  await row.getByRole('button', { name: 'Actions for Severance' }).click();
  await expect(page.getByRole('menuitem', { name: 'Edit title' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem')).toHaveCount(0);
  // the big play button opens the title
  await feature.getByRole('link', { name: 'Open Dune: Part Two' }).click();
  await expect(page).toHaveURL(/#\/title\//);
  await expect(page.getByTestId('title-cover')).toBeVisible();
  expect(errors).toEqual([]);
});

test('dark mode, and phones: no frame, the feature card on top, the dock at the bottom', async ({ page }) => {
  const errors = await open(page);
  await page.locator('.cm-lens').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--cm-accent').trim())).toBe('63 224 208');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('nav[aria-label="Shortcuts"]')).toBeHidden();
  await expect(page.locator('nav[aria-label="Primary navigation"]')).toBeVisible();
  await expect(page.getByTestId('feature-card')).toBeVisible();
  await page.waitForTimeout(400);   // the card settles after the resize
  const featureTop = (await page.getByTestId('feature-card').boundingBox()).y;
  const listTop = (await page.getByTestId('title-list').boundingBox()).y;
  expect(featureTop).toBeLessThan(listTop);
  // on a phone a row opens its title
  await page.getByTestId('title-list').locator('li', { hasText: 'Severance' }).locator('p').first().click();
  await expect(page).toHaveURL(/#\/title\//);
  expect(errors).toEqual([]);
});

test('no email sign-in: Google Drive sync instead, in the header and Settings', async ({ page }) => {
  await page.goto(PAGE + '#/login');
  await expect(page.getByRole('heading', { name: 'Collection', exact: true })).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/VETRO/)).toHaveCount(0);
  await expect(page.getByText(/password/i)).toHaveCount(0);
  await expect(page.locator('.cm-bar .cm-gpill')).toHaveAttribute('data-kind', 'off');   // the Google Drive pill: Connect Drive
  await page.goto(PAGE + '#/settings');
  await expect(page.getByText('Google Drive sync', { exact: true })).toBeVisible();
  await expect(page.getByText(/Supabase/)).toHaveCount(0);
});

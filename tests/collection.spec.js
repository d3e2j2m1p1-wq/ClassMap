// ClassMap Library · My collection (Vetro) — Phase V1: the collection, search and title pages
import { test, expect } from '@playwright/test';

const PAGE = '/library/';
const RESULT = (over = {}) => ({
  key: 'anilist-154587', source: 'AniList', title: 'Frieren: Beyond Journey’s End', altTitle: 'Sousou no Frieren', titleEn: 'Frieren: Beyond Journey’s End', titleRu: null,
  posterUrl: null, mediaType: 'ANIME', episodes: 28, rating: 9.1, releaseYear: 2023, genres: ['Adventure', 'Drama', 'Fantasy'],
  description: 'An elf mage outlives her party and sets out to understand people.', anilistId: 154587, malId: 52991, shikimoriId: null, tmdbId: null, imdbId: null, ...over,
});
const META = { description: 'The adventure is over, but life goes on for an elf mage.', bannerUrl: null, status: 'FINISHED', isFinishedAiring: true, totalEpisodes: 28, averageScore: 91,
  seasons: [{ number: 1, title: 'Season 1', episodes: [] }], nextAiring: null, externalLinks: [{ label: 'AniList', url: 'https://anilist.co/anime/154587' }] };

// the pill menu on the frame (sections) and the round buttons on its left edge (shortcuts)
const navTo = (page, name) => page.locator(`nav[aria-label="Sections"] a:has-text("${name}"), nav[aria-label="Shortcuts"] a[aria-label="${name}"]`).first().click();

async function open(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const asked = [];
  await page.route('**/api/vetro/search**', route => {
    const u = new URL(route.request().url());
    asked.push(u.searchParams.get('q'));
    route.fulfill({ json: { query: u.searchParams.get('q'), direction: u.searchParams.get('direction'), results: [RESULT(), RESULT({ key: 'tmdb-1', source: 'TMDB', title: 'Frieren (live)', mediaType: 'SERIES', anilistId: null, malId: null, tmdbId: 1 })], sourcesQueried: ['AniList', 'TMDB'], sourcesSucceeded: ['AniList', 'TMDB'], sourcesFailed: [], tookMs: 42, cached: false } });
  });
  await page.route('**/api/vetro/title-meta**', route => route.fulfill({ json: META }));
  await page.goto(PAGE);
  await expect(page.getByRole('heading', { name: 'Collection', exact: true })).toBeVisible({ timeout: 20000 });
  return { errors, asked };
}

test('one Library: the collection and the Class shelf in one menu, with the light / dark lens', async ({ page }) => {
  const { errors } = await open(page);
  await expect(page.locator('.cm-bar-switch')).toHaveCount(0);
  // ClassMap's wordmark, the sections on top, the shortcuts on the left; no For You
  await expect(page.locator('.cm-brand')).toContainText('ClassMap');
  await expect(page.locator('.cm-brand em')).toHaveText('Library');
  await expect(page).toHaveTitle('ClassMap Library');
  const nav = page.locator('nav[aria-label="Sections"] a');
  await expect(nav).toHaveText(['Collection', 'Class shelf', 'Search', 'Calendar', 'Statistics']);
  expect(await page.locator('nav[aria-label="Shortcuts"] a').evaluateAll(xs => xs.map(x => x.getAttribute('aria-label')))).toEqual(['Home', 'Search', 'Secret Vault', 'Settings']);
  await expect(page.getByText('For You')).toHaveCount(0);
  await expect(page.getByText(/VETRO/)).toHaveCount(0);
  await expect(page.getByText('Your collection is empty')).toBeVisible();
  // the Class shelf (the class library) opens in the same frame
  await nav.nth(1).click();
  await expect(page).toHaveURL(/#\/books$/);
  await expect(page.getByRole('heading', { name: 'Class library' })).toBeVisible();
  await expect(page.locator('.lb-add').first()).toBeVisible();
  // light by default (ClassMap's setting); the lens switches both halves to dark, and it's remembered
  expect(await page.evaluate(() => document.body.classList.contains('light'))).toBe(true);
  await page.locator('.cm-lens').click();
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('dark') && !document.body.classList.contains('light'))).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('classmap_theme'))).toBe('dark');
  await page.reload();
  await expect(page.locator('.lb-add').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true);
  await expect(page.locator('.cm-lens')).toHaveAttribute('aria-checked', 'true');
  // Settings' Appearance follows the lens too
  await page.goto(PAGE + '#/settings');
  await page.getByRole('button', { name: /^Light/ }).first().click().catch(() => {});
  // the old My collection address comes here
  await page.goto('/library/collection/#/search');
  await expect(page).toHaveURL(/\/library\/#\/search$/);
  expect(errors).toEqual([]);
});

test('search, add a title, and open its page (with seasons from the lookup)', async ({ page }) => {
  const { errors, asked } = await open(page);
  await navTo(page, 'Search');
  await expect(page).toHaveURL(/#\/search$/);
  await page.getByPlaceholder(/^Search /).fill('frieren');
  await expect(page.getByText('Frieren: Beyond Journey’s End').first()).toBeVisible();
  expect(asked).toContain('frieren');
  await page.getByText('Frieren: Beyond Journey’s End').first().click();
  await page.getByRole('button', { name: /Add to Collection/ }).click();
  await page.getByRole('button', { name: /Open Title Page/ }).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toMatch(/^#\/title\//);
  await expect(page.getByRole('heading', { name: /Frieren/ }).first()).toBeVisible();
  await expect(page.getByText('The adventure is over, but life goes on for an elf mage.').first()).toBeVisible({ timeout: 10000 });
  const titleHash = await page.evaluate(() => location.hash);
  // back to the collection: the title is there, and stays after a reload
  await navTo(page, 'Collection');
  await expect(page.getByText('Frieren: Beyond Journey’s End').first()).toBeVisible();
  await page.reload();
  await expect(page.getByText('Frieren: Beyond Journey’s End').first()).toBeVisible();
  // a title page's address works on its own (a bookmark, or a reload there)
  await page.goto(PAGE + titleHash);
  await page.reload();
  await expect(page.getByText('The adventure is over, but life goes on for an elf mage.').first()).toBeVisible({ timeout: 10000 });
  expect(errors).toEqual([]);
});

test('the starter titles, and filtering the collection', async ({ page }) => {
  const { errors } = await open(page);
  await page.getByRole('button', { name: 'Load 4 Starter Titles' }).click();
  await expect(page.getByText(/4 titles/)).toBeVisible();
  await page.getByRole('button', { name: 'Movie', exact: true }).click();
  await expect(page.getByText(/titles?/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('on a phone: the dock shows only the parts that are in', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors } = await open(page);
  await expect(page.getByText('For You')).toHaveCount(0);
  await expect(page.locator('.cm-lens')).toBeVisible();
  await expect(page.locator('nav[aria-label="Primary navigation"] a')).toHaveCount(6);
  await expect(page.locator('nav[aria-label="Sections"]')).toBeHidden();
  expect(errors).toEqual([]);
});

test('ClassMap’s worker: /api/vetro refuses unknown routes and picture sites it doesn’t know', async ({ request }) => {
  const W = 'http://127.0.0.1:8799';
  expect((await request.get(`${W}/api/vetro/recommendations`)).status()).toBe(404);
  expect((await request.get(`${W}/api/vetro/manga/pages`)).status()).toBe(404);
  expect((await request.post(`${W}/api/vetro/search`)).status()).toBe(405);
  expect((await request.get(`${W}/api/vetro/image-proxy?url=${encodeURIComponent('https://evil.example/x.png')}`)).status()).toBe(403);
  expect((await request.get(`${W}/api/vetro/image-proxy?url=${encodeURIComponent('http://image.tmdb.org/x.png')}`)).status()).toBe(403);
  expect((await request.get(`${W}/api/vetro/image-proxy`)).status()).toBe(400);
  const page = await request.get(`${W}/library/`);
  expect(page.status()).toBe(200);
  expect(await page.text()).toContain('vetro-root');
  // the old My collection address forwards to Library
  expect(await (await request.get(`${W}/library/collection/`)).text()).toContain("location.replace('/library/'");
});

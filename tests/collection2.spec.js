// ClassMap Library · My collection (Vetro) — Phase V2: calendar, stats, settings, frame search,
// and reading manga from your own files
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import JSZip from 'jszip';
import { PDFDocument, rgb } from 'pdf-lib';

const PAGE = '/library/';
const PNG = readFileSync(new URL('./fixtures/cover.png', import.meta.url));

async function cbz(n = 3) {
  const z = new JSZip();
  for (let i = n; i >= 1; i--) z.file(`page ${i}.png`, PNG);            // out of order on purpose
  z.file('__MACOSX/._page 1.png', 'junk');
  return Buffer.from(await z.generateAsync({ type: 'uint8array' }));
}
async function pdf(n = 2) {
  const d = await PDFDocument.create();
  for (let i = 0; i < n; i++) d.addPage([400, 600]).drawRectangle({ x: 20, y: 20, width: 360, height: 560, color: rgb(0.9, 0.3, 0.1 * i) });
  return Buffer.from(await d.save());
}

async function open(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/api/vetro/title-meta**', route => route.fulfill({ json: { description: null, bannerUrl: null, status: null, isFinishedAiring: false, totalEpisodes: null, averageScore: null, seasons: [], nextAiring: null, externalLinks: [] } }));
  await page.goto(PAGE + '#/');
  await expect(page.getByRole('heading', { name: 'Collection', exact: true })).toBeVisible({ timeout: 20000 });
  return errors;
}
async function starters(page) {
  await page.getByRole('button', { name: 'Load 4 starter titles' }).click();
  await expect(page.getByText(/4 titles/)).toBeVisible();
}
const navTo = (page, name) => page.locator(`nav[aria-label="Sections"] a:has-text("${name}"), nav[aria-label="Shortcuts"] a[aria-label="${name}"]`).first().click();

test('the menu has the V2 pages; Settings shows its parts', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('nav[aria-label="Sections"] a')).toHaveText(['Books', 'Collection', 'Search', 'Calendar', 'Statistics']);
  await expect(page.locator('nav[aria-label="Shortcuts"] a[aria-label="Secret vault"]')).toBeVisible();
  await navTo(page, 'Settings');
  await expect(page).toHaveURL(/#\/settings$/);
  await expect(page.getByText('Appearance and layout')).toBeVisible();
  await expect(page.getByText('Storage and backup')).toBeVisible();
  await expect(page.getByText('Account & Cloud Sync')).toHaveCount(0);
  await expect(page.getByText('Google Drive sync', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('settings: back up the collection, clear it, and bring it back', async ({ page }) => {
  const errors = await open(page);
  await starters(page);
  await navTo(page, 'Settings');
  const dl = page.waitForEvent('download');
  await page.getByText('Export a JSON backup').click();
  const file = await (await dl).path();
  expect(readFileSync(file, 'utf8')).toContain('SPY x FAMILY');
  await page.getByText('Clear the database in this browser').click();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByText('Local database cleared')).toBeVisible();
  await page.locator('input[type=file][accept="application/json"]').setInputFiles(file);
  await expect(page.getByText('Imported 4 titles')).toBeVisible();
  await expect(page.getByText('Saved on this device.')).toBeVisible();
  await navTo(page, 'Collection');
  await expect(page.getByText('SPY x FAMILY').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('the calendar asks the worker for upcoming episodes and shows them', async ({ page }) => {
  const errors = await open(page);
  await starters(page);
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  let asked = null;
  await page.route('**/api/vetro/calendar', route => {
    asked = route.request().postDataJSON();
    route.fulfill({ json: { releases: [{ id: 'r1', animeId: null, anilistId: 154587, title: 'Frieren: Beyond Journey’s End', posterUrl: null, mediaType: 'ANIME', seasonNumber: 2, episode: 3, dateIso: today, airingAtMs: Date.now() + 3600e3, projected: false, inCollection: true, source: 'AniList' }] } });
  });
  await navTo(page, 'Calendar');
  await expect(page.getByText('Frieren: Beyond Journey’s End').first()).toBeVisible();
  expect(asked).not.toBeNull();
  expect(errors).toEqual([]);
});

test('statistics work out from the collection', async ({ page }) => {
  const errors = await open(page);
  await starters(page);
  await navTo(page, 'Statistics');
  await expect(page).toHaveURL(/#\/stats$/);
  await expect(page.getByRole('heading').first()).toBeVisible();
  await expect(page.locator('main')).toContainText(/4/);
  // without an AI key, flipping a tile explains the number, with no AI
  await page.getByText('Library overview', { exact: true }).first().click();
  await expect(page.getByText('Generating AI commentary')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('frame search: a screenshot goes to the worker, and the anime comes back', async ({ page }) => {
  const errors = await open(page);
  let gotImage = false;
  await page.route('**/api/vetro/tracemoe', route => {
    gotImage = (route.request().headers()['content-type'] || '').includes('multipart/form-data');
    route.fulfill({ json: { matches: [{ anilistId: 21, malId: 21, title: 'One Piece', altTitle: null, similarity: 0.97, episode: 1, fromSec: 60, toSec: 63, previewImageUrl: null, previewVideoUrl: null, posterUrl: null, episodes: 1100, rating: 8.7, releaseYear: 1999, genres: ['Adventure'], description: 'Pirates.' }] } });
  });
  await navTo(page, 'Search');
  await page.getByRole('button', { name: 'By frame' }).click();
  await page.locator('input[type=file][accept="image/*"]').setInputFiles({ name: 'frame.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByText('One Piece').first()).toBeVisible();
  expect(gotImage).toBe(true);
  expect(errors).toEqual([]);
});

test('manga from your own files: CBZ and PDF chapters, in order, read and remembered', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await open(page);
  await starters(page);
  await page.locator('[data-testid=title-list] a', { hasText: 'SPY x FAMILY' }).click();   // open it from the list
  await expect(page.getByTestId('manga-files')).toBeVisible();
  // no online reader, and no links to other sites
  await expect(page.getByText(/MangaDex|Remanga/)).toHaveCount(0);
  await expect(page.getByTestId('manga-files').locator('a[href^="http"]')).toHaveCount(0);
  const ch = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add files' }).click();
  await (await ch).setFiles([
    { name: 'Chapter 10.pdf', mimeType: 'application/pdf', buffer: await pdf(2) },
    { name: 'Chapter 2.cbz', mimeType: 'application/zip', buffer: await cbz(3) },
    { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a chapter') },
  ]);
  await expect(page.getByText('Added 2 chapters')).toBeVisible();
  const rows = page.locator('[data-testid="manga-files"] [data-chapter]');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Chapter 2');
  await expect(rows.nth(1)).toContainText('Chapter 10');
  // read chapter 2: three pages, right to left by default (the left arrow goes forward)
  await page.getByRole('link', { name: 'Read Chapter 2' }).click();
  const reader = page.getByTestId('manga-reader');
  await expect(reader).toBeVisible();
  await expect(page.getByTestId('reader-page')).toHaveText('1 / 3');
  await expect(page.getByTestId('reader-img')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('reader-page')).toHaveText('2 / 3');
  // left to right instead
  await page.getByRole('button', { name: 'Reading right to left' }).click();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('reader-page')).toHaveText('1 / 3');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('reader-page')).toHaveText('2 / 3');
  // it remembers the page
  await page.waitForTimeout(300);
  await page.reload();
  await expect(page.getByTestId('reader-page')).toHaveText('2 / 3', { timeout: 20000 });
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('reader-page')).toHaveText('3 / 3');
  // the last page: on to the PDF chapter
  await page.getByRole('button', { name: 'Next chapter' }).first().click();
  // the PDF chapter is opened and read first (slow on a busy computer)
  await expect(page.getByTestId('reader-title')).toHaveText('Chapter 10', { timeout: 20000 });
  await expect(page.getByTestId('reader-page')).toHaveText('1 / 2', { timeout: 20000 });
  await expect(page.getByTestId('reader-img')).toBeVisible({ timeout: 15000 });
  // scroll mode shows the pages one under another
  await page.getByRole('button', { name: 'Scroll down the pages' }).click();
  await expect(page.getByTestId('reader-scroll').locator('img')).toHaveCount(2, { timeout: 15000 });
  // back to the title: chapter 2 is marked read
  await page.keyboard.press('Escape');
  await expect(rows.nth(0).getByRole('button', { name: 'Mark unread' })).toBeVisible();
  // delete a chapter
  await rows.nth(1).getByRole('button', { name: 'Delete Chapter 10' }).click();
  await expect(rows).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('the video player plays your own link, and asks for skip times', async ({ page }) => {
  const errors = await open(page);
  await starters(page);
  let skipAsked = null;
  await page.route('**/api/vetro/skip-segments**', route => { skipAsked = new URL(route.request().url()).searchParams; route.fulfill({ json: { segments: [] } }); });
  await page.route('https://media.example.org/**', route => route.fulfill({ status: 404, body: '' }));
  await page.locator('[data-testid=title-list] a', { hasText: 'Frieren: Beyond Journey\'s End' }).click();   // open it from the list
  await page.getByRole('button', { name: /Watch Ep\. 1/ }).click();
  const link = page.getByPlaceholder('https://example.com/stream/master.m3u8');
  await expect(link).toBeVisible();
  await expect.poll(() => skipAsked && skipAsked.get('episode')).toBe('1');
  await link.fill('https://media.example.org/frieren/e01.mp4');
  await page.getByRole('button', { name: 'Play Stream URL' }).click();
  await expect(page.locator('video')).toHaveAttribute('src', 'https://media.example.org/frieren/e01.mp4');
  // remembered for this title
  expect(await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('vetro_stream_')))).toBe(true);
  await page.getByRole('button', { name: 'Close video player' }).click();
  await expect(page.locator('video')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('ClassMap’s worker: the V2 routes check what they get', async ({ request }) => {
  const W = 'http://127.0.0.1:8799';
  expect((await request.get(`${W}/api/vetro/calendar`)).status()).toBe(405);
  expect((await request.get(`${W}/api/vetro/tracemoe`)).status()).toBe(405);
  expect((await request.post(`${W}/api/vetro/tracemoe`, { data: {} })).status()).toBe(400);
  expect((await request.post(`${W}/api/vetro/skip-segments`)).status()).toBe(405);
  expect((await request.get(`${W}/api/vetro/manga/chapters`)).status()).toBe(404);
});

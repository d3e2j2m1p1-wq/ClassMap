// ClassMap Library · My collection — reading a Tapas / webtoon download: one seamless strip you just scroll
import { test, expect } from '@playwright/test';
import { mkdtempSync, mkdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { deflateSync } from 'zlib';

// a plain PNG of w×h in one colour, with a darker band at the top (so slices can be told apart)
function png(w, h, [r, g, b]) {
  const row = Buffer.alloc(1 + w * 3);
  const raw = Buffer.alloc((1 + w * 3) * h);
  for (let y = 0; y < h; y++) {
    const k = y < 40 ? 0.5 : 1;
    for (let x = 0; x < w; x++) { row[1 + x * 3] = r * k; row[2 + x * 3] = g * k; row[3 + x * 3] = b * k; }
    row.copy(raw, y * row.length);
  }
  const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc = buf => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// how a Tapas download looks: the comic's folder, a folder per episode, the episode's slices inside
function tapasFolder() {
  const root = join(mkdtempSync(join(tmpdir(), 'tapas-')), 'My Tapas Comic');
  const ep = (name, slices) => { const d = join(root, name); mkdirSync(d, { recursive: true }); slices.forEach(([h, col], i) => writeFileSync(join(d, `${String(i + 1).padStart(3, '0')}.png`), png(940, h, col))); };
  ep('Episode 1', [[1600, [242, 95, 107]], [1200, [14, 138, 158]], [1400, [245, 181, 68]], [700, [63, 224, 208]]]);
  ep('Episode 2', [[2600, [110, 79, 192]]]);
  ep('Episode 10', [[1500, [28, 140, 94]], [900, [242, 95, 107]]]);
  return root;
}

async function open(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/api/vetro/title-meta**', route => route.fulfill({ json: { description: null, bannerUrl: null, status: null, isFinishedAiring: false, totalEpisodes: null, averageScore: null, seasons: [], nextAiring: null, externalLinks: [] } }));
  await page.goto('/library/#/');
  await expect(page.getByRole('heading', { name: 'Collection', exact: true })).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: 'Load 4 starter titles' }).click();
  await page.locator('[data-testid=title-list] a', { hasText: 'SPY x FAMILY' }).click();
  await expect(page.getByTestId('manga-files')).toBeVisible();
  return errors;
}
const scrollTop = page => page.getByTestId('reader-scroll').evaluate(e => e.scrollTop);

test('a Tapas folder: episodes in order, read as one seamless strip you just scroll', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await open(page);
  const ch = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add a folder' }).click();
  await (await ch).setFiles(tapasFolder());
  await expect(page.getByText('Added 3 chapters')).toBeVisible({ timeout: 20000 });
  const rows = page.locator('[data-testid="manga-files"] [data-chapter]');
  await expect(rows).toHaveText([/Episode 1/, /Episode 2/, /Episode 10/]);

  await page.getByRole('link', { name: 'Read Episode 1' }).click();
  const reader = page.getByTestId('manga-reader');
  await expect(reader).toHaveAttribute('data-mode', 'scroll');           // no button to tap
  const strip = page.getByTestId('reader-scroll');
  await expect(strip.locator('[data-i]')).toHaveCount(4);
  await expect(strip.locator('img').first()).toBeVisible({ timeout: 15000 });   // pictures load as you come near them
  // edge to edge: each slice starts where the last one ends, with nothing between
  const boxes = await strip.locator('[data-i]').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [r.top, r.bottom, r.width]; }));
  for (let i = 1; i < boxes.length; i++) expect(Math.abs(boxes[i][0] - boxes[i - 1][1])).toBeLessThan(0.6);
  // the slices keep their shape (940 wide): 1600 tall is 1600/940 of the width
  expect(Math.abs((boxes[0][1] - boxes[0][0]) / boxes[0][2] - 1600 / 940)).toBeLessThan(0.01);

  // scrolling down tucks the bars away; scrolling up brings them back
  await strip.hover();
  await page.mouse.wheel(0, 900);
  await expect(page.getByTestId('reader-top')).toHaveClass(/opacity-0/);
  await page.mouse.wheel(0, -300);
  await expect(page.getByTestId('reader-top')).toHaveClass(/opacity-100/);

  // it remembers the spot
  await strip.evaluate(e => e.scrollTo(0, 2300));
  // wait until the spot is saved (a busy computer can take longer than a moment)
  await expect.poll(() => page.evaluate(async () => {
    const { db } = await import('/src/collection/db/localDb.ts');
    return Math.max(0, ...(await db.mangaProgress.toArray()).map(r => r.pageIndex || 0));
  }), { timeout: 15000 }).toBeGreaterThan(0);
  const before = await scrollTop(page);
  await page.reload();
  await expect(page.getByTestId('reader-scroll')).toBeVisible({ timeout: 15000 });
  await expect.poll(() => scrollTop(page), { timeout: 15000 }).toBeGreaterThan(before - 40);
  expect(Math.abs((await scrollTop(page)) - before)).toBeLessThan(40);

  // the bottom: on to the next episode
  await page.getByTestId('reader-scroll').evaluate(e => e.scrollTo(0, e.scrollHeight));
  const next = page.getByRole('button', { name: /Next chapter: Episode 2/ });
  await expect(next).toBeVisible();
  await next.click();
  await expect(page.getByTestId('reader-title')).toHaveText('Episode 2');
  await expect(page.getByTestId('manga-reader')).toHaveAttribute('data-mode', 'scroll');
  // back on the title page: episode 1 is read
  await page.keyboard.press('Escape');
  await expect(rows.nth(0).getByRole('button', { name: 'Mark unread' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('which chapters read as a strip, and which as pages', async ({ page }) => {
  await page.goto('/library/#/');
  const r = await page.evaluate(async () => {
    const { looksLikeStrip } = await import('/src/collection/manga/MangaReader.tsx');
    const s = (...a) => a.map(([w, h]) => ({ w, h }));
    return {
      tapasSlices: looksLikeStrip(s([940, 1600], [940, 1200], [940, 1400], [940, 700])),
      oneTallPicture: looksLikeStrip(s([800, 12000])),
      webtoonEvenSlices: looksLikeStrip(s([800, 1280], [800, 1280], [800, 1280], [800, 2200])),
      mangaPages: looksLikeStrip(s([900, 1300], [900, 1300], [900, 1300], [900, 1300])),
      mangaWithASpread: looksLikeStrip(s([900, 1300], [1800, 1300], [900, 1300])),
      scansNotQuiteSame: looksLikeStrip(s([1000, 1450], [1004, 1446], [998, 1452])),
    };
  });
  expect(r).toEqual({ tapasSlices: true, oneTallPicture: true, webtoonEvenSlices: true, mangaPages: false, mangaWithASpread: false, scansNotQuiteSame: false });
});

test('switching by hand is remembered for that title', async ({ page }) => {
  const errors = await open(page);
  const ch = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add a folder' }).click();
  await (await ch).setFiles(tapasFolder());
  await expect(page.getByText('Added 3 chapters')).toBeVisible({ timeout: 20000 });
  await page.getByRole('link', { name: 'Read Episode 1' }).click();
  await expect(page.getByTestId('manga-reader')).toHaveAttribute('data-mode', 'scroll');
  await page.getByRole('button', { name: 'One page at a time' }).click();
  await expect(page.getByTestId('manga-reader')).toHaveAttribute('data-mode', 'page');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Read Episode 1' }).click();
  await expect(page.getByTestId('manga-reader')).toHaveAttribute('data-mode', 'page');
  expect(errors).toEqual([]);
});

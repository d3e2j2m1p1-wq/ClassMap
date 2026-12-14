// Pixel is retiring (Dec 2026). It's no longer listed anywhere (home page, Apps page, the apps menu,
// the sitemap, search engines); it's still offered in From ClassMap and Slides' Insert only on a device
// that already has Pixel art; and Pixel itself says it's leaving, with one button that downloads every
// artwork as ordinary pictures in a zip (big, and at the original size).
import { test, expect } from '@playwright/test';
import JSZip from 'jszip';
import fs from 'node:fs';

function watch(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
const lang = (page, l) => page.addInitScript(l => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', l); localStorage.setItem('cm-welcome-seen', '1'); } }, l);

// two artworks: an 8×8 still one and a 4×4 one with two frames
async function makeArt(page) {
  await page.goto('/pixel/');
  await page.evaluate(async () => {
    const { createSprite, uid } = await import('/src/pixel/core/sprite.js');
    const { saveArtwork } = await import('/src/pixel/storage/db.js');
    const frog = createSprite({ name: 'Frog', width: 8, height: 8 });
    for (let i = 0; i < 64; i++) frog.cels[0].pixels.set([46, 133, 64, 255], i * 4);
    await saveArtwork(frog, '');
    const blink = createSprite({ name: 'Blink', width: 4, height: 4 });
    for (let i = 0; i < 16; i++) blink.cels[0].pixels.set([242, 95, 107, 255], i * 4);
    const f2 = { ...blink.frames[0], id: uid() };
    blink.frames.push(f2);
    blink.cels.push({ ...blink.cels[0], frameId: f2.id, pixels: new Uint8ClampedArray(16 * 4).fill(255) });
    await saveArtwork(blink, '');
  });
}
const pngSize = bytes => [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
const gifSize = bytes => [bytes.readUInt16LE(6), bytes.readUInt16LE(8)];

test('Pixel says it is leaving, and "Download all my art" gives every picture, big and at its own size', async ({ page }) => {
  const errors = watch(page);
  await lang(page, 'en');
  await makeArt(page);
  await page.reload();
  const note = page.locator('.px-sunset');
  await expect(note).toContainText('Pixel is leaving ClassMap');
  await expect(note).toContainText('Download your art to keep it');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  const [dl] = await Promise.all([page.waitForEvent('download'), note.locator('.px-dl-all').click()]);
  expect(dl.suggestedFilename()).toMatch(/^classmap-pixel-art-\d{4}-\d\d-\d\d\.zip$/);
  const zip = await JSZip.loadAsync(fs.readFileSync(await dl.path()));
  const names = Object.keys(zip.files).filter(n => !zip.files[n].dir).sort();
  expect(names).toEqual(['Blink.gif', 'Frog.png', 'Original size/Blink.gif', 'Original size/Frog.png']);
  const buf = async n => Buffer.from(await zip.file(n).async('uint8array'));
  expect(pngSize(await buf('Frog.png'))).toEqual([640, 640]);                    // 8 px × 80
  expect(pngSize(await buf('Original size/Frog.png'))).toEqual([8, 8]);
  expect(gifSize(await buf('Blink.gif'))).toEqual([640, 640]);                   // 4 px × 160, still moving
  expect(gifSize(await buf('Original size/Blink.gif'))).toEqual([4, 4]);
  await expect(page.locator('.px-toast, [role="status"]').filter({ hasText: 'Your art is downloaded.' }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('in Spanish, and with no art yet', async ({ page }) => {
  const errors = watch(page);
  await lang(page, 'es');
  await page.goto('/pixel/');
  const note = page.locator('.px-sunset');
  await expect(note).toContainText('Pixel se va de ClassMap');
  await expect(note.locator('.px-dl-all')).toHaveText('Descargar todos mis dibujos');
  await note.locator('.px-dl-all').click();
  await expect(page.getByText('No hay dibujos en este dispositivo.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('no longer listed: the home page, the apps menu, the sitemap', async ({ page, request }) => {
  await lang(page, 'en');
  await page.goto('/');
  await expect(page.locator('#pixel')).toHaveCount(0);
  await expect(page.locator('a[href*="pixel/"]')).toHaveCount(0);
  await expect(page).toHaveTitle(/^ClassMap — Free Seating Charts, Notes, Slides and a Classroom Library$/);
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await expect(page.locator('#cmBar .cm-bar-apps a')).toHaveText(['Seating charts', 'Notes', 'Slides', 'Library']);
  const map = await (await request.get('/sitemap.xml')).text();
  expect(map).not.toContain('/pixel/');
  expect(map).toContain('/slides/');
});

test('From ClassMap and Slides\' Insert offer Pixel only on a device that has Pixel art', async ({ page }) => {
  const errors = watch(page);
  await lang(page, 'en');
  const grabTabs = async () => {
    await page.goto('/slides/');
    await page.click('.sl-gal-actions .sl-new');
    await page.fill('.sl-nd-name', 'Deck');
    await page.click('.sl-dialog .sl-btn-primary');
    await expect(page.locator('#editor')).toBeVisible();
    await expect(page.locator('.sl-stage .ProseMirror-focused')).toHaveCount(1);
    await page.click('[data-a="insert"]');
    const q = page.locator('.sl-palette-q');
    await q.fill('pixel');
    const offered = await page.locator('.sl-palette-list [role="option"]', { hasText: 'Pixel art' }).count();
    await page.keyboard.press('Escape');
    await page.click('[data-a="insert"]');
    await page.locator('.sl-palette-q').fill('From ClassMap');
    await page.locator('.sl-palette-q').press('Enter');
    await expect(page.locator('.cm-grab [role="tab"]').first()).toBeVisible();
    const tabs = await page.locator('.cm-grab [role="tab"]').allTextContents();
    await page.locator('.cm-grab-x').click();
    return { offered, tabs: tabs.map(s => s.trim()) };
  };
  const none = await grabTabs();
  expect(none.offered).toBe(0);
  expect(none.tabs).not.toContain('Pixel');
  await makeArt(page);
  const some = await grabTabs();
  expect(some.offered).toBe(1);
  expect(some.tabs).toContain('Pixel');
  expect(errors).toEqual([]);
});

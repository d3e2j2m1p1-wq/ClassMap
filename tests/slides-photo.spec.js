// ClassMap Slides 11: photo tools (crop, shape, filters, adjust, flip), Remove background and
// Make bigger on the device, Your pictures, and free photos through ClassMap's worker
import { test, expect } from '@playwright/test';
import JSZip from 'jszip';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };
const panel = page => page.locator('.sl-style-panel');

// A deck with one picture: hills and a sun (800 × 600), or a red ball on a plain background
async function photoDeck(page, { kind = 'hills', extra = '' } = {}) {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  const id = await page.evaluate(async ({ kind, extra }) => {
    const { newDeck } = await import('/src/slides/model.js');
    const { saveDeck, putAsset } = await import('/src/slides/store.js');
    const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d');
    if (kind === 'ball') {
      g.fillStyle = '#dfe8ee'; g.fillRect(0, 0, 800, 600);
      g.fillStyle = '#c0392b'; g.beginPath(); g.arc(400, 320, 190, 0, 7); g.fill();
    } else {
      const gr = g.createLinearGradient(0, 0, 0, 600); gr.addColorStop(0, '#7ec8e3'); gr.addColorStop(1, '#f7e7b4'); g.fillStyle = gr; g.fillRect(0, 0, 800, 600);
      g.fillStyle = '#2e8b57'; g.beginPath(); g.moveTo(0, 600); g.lineTo(250, 260); g.lineTo(520, 600); g.fill();
      g.fillStyle = '#ffcc33'; g.beginPath(); g.arc(640, 130, 60, 0, 7); g.fill();
    }
    const h = await putAsset(await new Promise(r => c.toBlob(r, 'image/png')));
    const d = newDeck({ title: 'Photos' });
    d.slides = [{ id: 's1', notes: '', blocks: [{ id: 'im', type: 'image', asset: h, alt: 'A picture', size: 'l' }] }];
    if (extra) new Function('d', extra)(d);
    await saveDeck(d);
    return d.id;
  }, { kind, extra });
  await page.goto(URL + '#/deck/' + id);
  await expect(page.locator('#editor')).toBeVisible();
  return id;
}
const saved = (page, id) => page.evaluate(async id => (await (await import('/src/slides/store.js')).loadDeck(id)), id);
const pic = (page, id) => saved(page, id).then(d => d.slides[0].blocks.find(b => b.type === 'image'));
const natural = page => page.locator('.sl-stage [data-id="im"] img').evaluate(async i => { if (!i.complete || !i.naturalWidth) await new Promise(r => i.addEventListener('load', r, { once: true })); return [i.naturalWidth, i.naturalHeight]; });
const alphaAt = (page, x, y) => page.locator('.sl-stage [data-id="im"] img').evaluate(async (i, [x, y]) => {
  if (!i.complete || !i.naturalWidth) await new Promise(r => i.addEventListener('load', r, { once: true }));
  const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
  const g = c.getContext('2d'); g.drawImage(i, 0, 0);
  return g.getImageData(x, y, 1, 1).data[3];
}, [x, y]);

test('Photo: crop square, zoom, a heart, a filter, the sliders and flip; it saves, Undo works, Reset clears it', async ({ page }) => {
  const errors = watch(page);
  const id = await photoDeck(page);
  await page.locator('.sl-stage [data-id="im"]').click();
  await page.click('[data-a="photo"]');
  await expect(panel(page)).toContainText('Crop');
  await panel(page).locator('[data-mask="heart"]').click();      // a heart makes the crop square
  const box = page.locator('.sl-stage [data-id="im"] .sl-photo');
  await expect(box).toHaveClass(/masked/);
  await expect(box).toHaveCSS('aspect-ratio', '1 / 1');
  expect(await box.evaluate(e => getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage)).toContain('svg');
  await panel(page).locator('[data-filter="vintage"]').click();
  await expect(page.locator('.sl-stage [data-id="im"] img')).toHaveCSS('filter', /saturate/);
  await expect(page.locator('.sl-stage [data-id="im"] .sl-photo-tint')).toHaveCount(1);
  await expect(page.locator('.sl-stage [data-id="im"] .sl-photo-over')).toHaveCount(1);
  // the filter previews show this picture
  await expect(panel(page).locator('.sl-ph-pv img').first()).toHaveAttribute('src', /^blob:/);
  const zoom = panel(page).locator('[data-pr="z"]');
  await zoom.fill('180'); await zoom.dispatchEvent('change');
  await expect(page.locator('.sl-stage [data-id="im"] img')).toHaveCSS('transform', /matrix\(1\.8/);
  const lr = panel(page).locator('[data-pr="x"]');
  await lr.fill('20'); await lr.dispatchEvent('change');
  await panel(page).locator('.sl-ph-adjust summary').click();
  const warm = panel(page).locator('[data-pa="w"]');
  await warm.fill('-60'); await warm.dispatchEvent('change');
  await panel(page).locator('[data-flip="h"]').click();
  await expect(page.locator('.sl-stage [data-id="im"] .sl-photo-flip')).toHaveCSS('transform', 'matrix(-1, 0, 0, 1, 0, 0)');
  await page.waitForTimeout(900);
  const p = (await pic(page, id)).photo;
  expect(p).toMatchObject({ ar: '1:1', mask: 'heart', z: 1.8, x: 20, flip: 'h' });
  expect(p.adj).toMatchObject({ s: -35, w: -60, fade: 30, vig: 35 });
  expect(p.f).toBeUndefined();                                  // a slider makes it your own mix
  // Undo takes the flip off
  await page.keyboard.press('Control+z');
  await expect(page.locator('.sl-stage [data-id="im"] .sl-photo-flip')).not.toHaveCSS('transform', 'matrix(-1, 0, 0, 1, 0, 0)');
  // Reset: a plain picture again
  await page.locator('.sl-stage [data-id="im"]').click();
  await panel(page).locator('[data-ptool="reset"]').click();
  await expect(page.locator('.sl-stage [data-id="im"] .sl-photo')).toHaveCount(0);
  await page.waitForTimeout(900);
  expect((await pic(page, id)).photo).toBeUndefined();
  expect(errors).toEqual([]);
});

test('Make bigger and Put the original back: twice the size on the device, the first picture kept with the deck', async ({ page }) => {
  const errors = watch(page);
  const id = await photoDeck(page);
  const before = (await pic(page, id)).asset;
  await page.locator('.sl-stage [data-id="im"]').click();
  await page.click('[data-a="photo"]');
  await panel(page).locator('[data-ptool="big"]').click();
  await expect(page.locator('.sl-toast').last()).toContainText('twice as big');
  await expect.poll(() => natural(page)).toEqual([1600, 1200]);
  await page.waitForTimeout(900);
  const b = await pic(page, id);
  expect(b.orig).toBe(before);
  expect(b.asset).not.toBe(before);
  // a backup or a .cmslides file carries both pictures
  expect(await page.evaluate(async id => { const { deckAssets } = await import('/src/slides/model.js'); const d = await (await import('/src/slides/store.js')).loadDeck(id); return deckAssets(d).length; }, id)).toBe(2);
  await panel(page).locator('[data-ptool="orig"]').click();
  await expect.poll(() => natural(page)).toEqual([800, 600]);
  await page.waitForTimeout(900);
  const back = await pic(page, id);
  expect(back.asset).toBe(before);
  expect(back.orig).toBeUndefined();
  expect(errors).toEqual([]);
});

test('Remove background runs on this device: the model and engine come from classmap.dev, nothing is uploaded', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watch(page);
  const sent = [];
  page.on('request', r => { if (!/^(http:\/\/localhost:5199|blob:|data:)/.test(r.url())) sent.push(r.url()); if (r.method() !== 'GET') sent.push(r.method() + ' ' + r.url()); });
  page.on('worker', w => w.on('request', r => sent.push('worker ' + r.url())));
  const id = await photoDeck(page, { kind: 'ball' });
  expect(await alphaAt(page, 10, 10)).toBe(255);
  await page.locator('.sl-stage [data-id="im"]').click();
  await page.click('[data-a="photo"]');
  await panel(page).locator('[data-ptool="bg"]').click();
  await expect(page.locator('.sl-toast').last()).toContainText('Background removed', { timeout: 90000 });
  await expect.poll(() => alphaAt(page, 10, 10)).toBe(0);           // the background is see-through
  expect(await alphaAt(page, 400, 320)).toBe(255);                   // the ball is kept
  await page.waitForTimeout(900);
  const b = await pic(page, id);
  expect(b.orig).toBeTruthy();
  expect(sent.filter(u => !u.startsWith('worker '))).toEqual([]);
  // Put the original back
  await panel(page).locator('[data-ptool="orig"]').click();
  await expect.poll(() => alphaAt(page, 10, 10)).toBe(255);
  expect(errors).toEqual([]);
});

test('Pictures window: Your pictures reuses a picture; Free photos searches through ClassMap only and keeps where the photo came from', async ({ page }) => {
  const errors = watch(page);
  const calls = [];
  await page.route('**/api/photos/**', route => {
    const u = new globalThis.URL(route.request().url());
    calls.push(u.pathname + u.search);
    if (u.pathname === '/api/photos/search') {
      const pg = +u.searchParams.get('page');
      return route.fulfill({ json: { photos: [1, 2, 3].map(i => ({ id: `${pg}000000${i}-0000-4000-8000-000000000000`, title: `Volcano ${pg}-${i}`, creator: 'NASA', license: 'pdm', w: 800, h: 600, page: 'https://example.org/volcano' })), more: pg < 2 } });
    }
    return route.fulfill({ path: 'public/icons/icon-512.png', contentType: 'image/png' });
  });
  const id = await photoDeck(page);
  // Your pictures: the hills are there; picking them adds a second copy on the slide
  await page.click('[data-a="insert"]');
  await page.keyboard.type('Your pictures');
  await page.keyboard.press('Enter');
  const dlg = page.locator('.sl-pics-dlg');
  await expect(dlg.locator('.sl-pics-item')).toHaveCount(1);
  await expect(dlg.locator('.sl-pics-item img')).toHaveAttribute('src', /^blob:/);
  await dlg.locator('.sl-pics-item').click();
  await expect(dlg).toHaveCount(0);
  await expect(page.locator('.sl-stage .sl-img')).toHaveCount(2);
  // Free photos
  await page.click('[data-a="insert"]');
  await page.keyboard.type('Free photos');
  await page.keyboard.press('Enter');
  await expect(dlg).toContainText('Only your search words leave this device');
  await dlg.locator('.sl-pics-q').fill('volcano');
  await dlg.locator('.sl-pics-q').press('Enter');
  await expect(dlg.locator('.sl-pics-item')).toHaveCount(3);
  await dlg.getByRole('button', { name: 'More' }).click();
  await expect(dlg.locator('.sl-pics-item')).toHaveCount(6);
  await expect(dlg.getByRole('button', { name: 'More' })).toBeHidden();
  await dlg.locator('.sl-pics-item').nth(4).click();
  await expect(dlg).toHaveCount(0);
  await expect(page.locator('.sl-stage .sl-img')).toHaveCount(3);
  await page.waitForTimeout(900);
  const d = await saved(page, id);
  const free = d.slides[0].blocks.filter(b => b.type === 'image').at(-1);
  expect(free.alt).toBe('Volcano 2-2');
  expect(free.credit).toEqual({ title: 'Volcano 2-2', creator: 'NASA', license: 'pdm', page: 'https://example.org/volcano' });
  expect(calls).toContain('/api/photos/search?q=volcano&page=1');
  expect(calls).toContain('/api/photos/full/20000002-0000-4000-8000-000000000000');
  // the Photo panel says where it came from
  await page.locator(`.sl-stage [data-id="${free.id}"]`).click();
  await page.click('[data-a="photo"]');
  await expect(panel(page).locator('.sl-ph-credit')).toContainText('Volcano 2-2 · NASA · Public domain');
  // Replace from the Photo panel
  await panel(page).locator('[data-ptool="replace"]').click();
  await dlg.locator('[data-tab="mine"]').click();
  await expect(dlg.locator('.sl-pics-item')).toHaveCount(2);
  await dlg.locator('.sl-pics-item').last().click();
  await page.waitForTimeout(900);
  const after = (await saved(page, id)).slides[0].blocks.find(b => b.id === free.id);
  expect(after.credit).toBeUndefined();
  expect(after.asset).toBe(d.slides[0].blocks[0].asset);
  expect(errors).toEqual([]);
});

test('present and PowerPoint: a shaped, filtered picture shows the same, and goes into PowerPoint as a picture', async ({ page }) => {
  const errors = watch(page);
  await photoDeck(page, { extra: `d.slides[0].blocks[0].photo = { ar: '1:1', mask: 'circle', adj: { s: -100 } };` });
  await page.click('.sl-present-btn-top');
  const shown = page.locator('.sl-present .sl-pwrap .sl-photo.masked');
  await expect(shown).toBeVisible();
  await expect(shown.locator('img')).toHaveCSS('filter', /saturate\(0\)/);
  await page.keyboard.press('Escape');
  const xml = await page.evaluate(async () => {
    const id = location.hash.split('/').pop();
    const d = await (await import('/src/slides/store.js')).loadDeck(id);
    const { deckPPTX } = await import('/src/slides/export.js');
    const blob = await deckPPTX(d);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  });
  const zip = await JSZip.loadAsync(Buffer.from(xml, 'base64'));
  const slide = await zip.file('ppt/slides/slide1.xml').async('string');
  expect((slide.match(/<p:pic>/g) || []).length).toBe(1);
  expect(slide).toContain('descr="A picture"');
  expect(errors).toEqual([]);
});

test('ClassMap’s worker: /api/photos takes only search words, a page number or a photo id', async ({ request }) => {
  const W = 'http://127.0.0.1:8799';
  expect((await request.get(`${W}/api/photos/search?q=a`)).status()).toBe(400);
  expect((await request.get(`${W}/api/photos/search?q=${'x'.repeat(101)}`)).status()).toBe(400);
  expect((await request.get(`${W}/api/photos/search?q=volcano&page=0`)).status()).toBe(400);
  expect((await request.get(`${W}/api/photos/search?q=volcano&page=21`)).status()).toBe(400);
  expect((await request.get(`${W}/api/photos/full/https%3A%2F%2Fexample.org%2Fa.png`)).status()).toBe(404);
  expect((await request.get(`${W}/api/photos/thumb/not-an-id`)).status()).toBe(404);
  expect((await request.get(`${W}/api/photos/full/00000000-0000-0000-0000-00000000000g`)).status()).toBe(404);
  expect((await request.get(`${W}/api/photos/other`)).status()).toBe(404);
  // the model ships with the site
  const m = await request.get(`${W}/ml/u2netp.onnx`);
  expect(m.status()).toBe(200);
  expect((await m.body()).length).toBe(4574861);
});

test('Spanish: the photo tools and the Pictures window are translated', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await photoDeck(page);
  await page.locator('.sl-stage [data-id="im"]').click();
  await page.click('[data-a="photo"]');
  await expect(panel(page)).toContainText('Recortar');
  await expect(panel(page)).toContainText('Quitar el fondo');
  await expect(panel(page).locator('[data-filter="bw"]')).toContainText('Blanco y negro');
  await panel(page).locator('[data-ptool="replace"]').click();
  await expect(page.locator('.sl-pics-dlg')).toContainText('Tus imágenes');
  await page.locator('.sl-pics-dlg [data-tab="free"]').click();
  await expect(page.locator('.sl-pics-dlg')).toContainText('Solo tus palabras de búsqueda');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
});

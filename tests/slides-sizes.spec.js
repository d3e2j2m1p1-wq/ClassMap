// ClassMap Slides 13: any size (ready-made and your own), Magic Resize, and PDFs at the real size,
// with bleed and crop marks for a print shop
import { test, expect } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };
const saved = (page, id) => page.evaluate(async id => (await (await import('/src/slides/store.js')).loadDeck(id)), id);
const deckId = page => page.evaluate(() => location.hash.split('/').pop());

async function freeDeck(page, extra = '') {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  const id = await page.evaluate(async extra => {
    const { newDeck, textBlock } = await import('/src/slides/model.js');
    const { docFromLines } = await import('/src/slides/pptx.js');
    const { saveDeck } = await import('/src/slides/store.js');
    const d = newDeck({ title: 'Science fair' });
    const title = textBlock(docFromLines([{ kind: 'h1', content: [{ type: 'text', text: 'Science Fair' }] }])); title.id = 'tt'; title.box = { x: 100, y: 120, w: 700, r: 0 };
    const sh = { id: 'a', type: 'shape', shape: 'ellipse', fill: 'teal', line: null, lw: 2, ar: 1, size: 's', box: { x: 900, y: 260, w: 260, r: 0 } };
    d.slides = [{ id: 's1', notes: 'Say hi', free: true, blocks: [title, sh] }];
    if (extra) new Function('d', extra)(d);
    await saveDeck(d);
    return d.id;
  }, extra);
  await page.goto(URL + '#/deck/' + id);
  await expect(page.locator('#editor')).toBeVisible();
  return id;
}
const pdfOf = (page, id, opts) => page.evaluate(async ({ id, opts }) => {
  const d = await (await import('/src/slides/store.js')).loadDeck(id);
  const blob = await (await import('/src/slides/export.js')).deckPDF(d, null, opts);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}, { id, opts }).then(b64 => PDFDocument.load(Buffer.from(b64, 'base64')));

test('a new deck at any size: a bookmark from the list, then your own size in Page setup', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  await page.getByRole('button', { name: 'New deck' }).first().click();
  await page.locator('.sl-new-deck .sl-nd-name').fill('Reading bookmark');
  await page.locator('[data-f="custom"]').click();
  await page.locator('.sl-size-dialog [data-size="bookmark"]').click();
  await page.locator('.sl-size-dialog .sl-btn-primary').click();
  await expect(page.locator('[data-f="custom"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-f="custom"] .sl-any-sub')).toContainText('2 × 6 in');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.locator('#editor')).toBeVisible();
  const id = await deckId(page);
  let d = await saved(page, id);
  expect(d.format).toBe('custom');
  expect(d.size).toMatchObject({ pw: 2, ph: 6, unit: 'in', w: 900, h: 2700, name: 'Bookmark' });
  await expect(page.locator('.sl-stage .sl-slide')).toHaveCSS('width', '900px');
  await expect(page.locator('.sl-stage .sl-slide')).toHaveCSS('height', '2700px');
  // Page setup: your own size, 20 × 30 cm (a size that's too thin is refused)
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Page setup…' }).click();
  await page.locator('[data-f="custom"]').click();
  const dlg = page.locator('.sl-size-dialog');
  await dlg.locator('.sz-w').fill('1'); await dlg.locator('.sz-h').fill('30'); await dlg.locator('.sz-u').selectOption('cm');
  await dlg.locator('.sz-own').click();
  await expect(dlg.locator('.sl-size-err')).toBeVisible();
  await dlg.locator('.sz-w').fill('20');
  await dlg.locator('.sz-own').click();
  await expect(dlg.locator('.sl-size-err')).toBeHidden();
  await dlg.locator('.sl-btn-primary').click();
  await expect(page.locator('[data-f="custom"] .sl-any-sub')).toContainText('20 × 30 cm');
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.waitForTimeout(900);
  d = await saved(page, id);
  expect(d.size).toMatchObject({ pw: 20, ph: 30, unit: 'cm', w: 900, h: 1350 });
  expect(errors).toEqual([]);
});

test('Magic Resize: a poster copy (fit and fill), and this deck to a square with Undo', async ({ page }) => {
  const errors = watch(page);
  const id = await freeDeck(page);
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Resize…' }).click();
  const dlg = page.locator('.sl-size-dialog');
  await dlg.locator('.sl-btn-primary').click();                       // nothing picked: the same size isn't a resize
  await expect(dlg.locator('.sl-size-same')).toBeVisible();
  await dlg.locator('[data-size="poster"]').click();
  await dlg.locator('.sl-btn-primary').click();
  await expect(page.locator('.sl-toast').last()).toContainText('Science fair (Poster 18 × 24)');
  await expect.poll(() => deckId(page)).not.toBe(id);
  const copy = await saved(page, await deckId(page));
  expect(copy.title).toBe('Science fair (Poster 18 × 24)');
  expect(copy.size).toMatchObject({ pw: 18, ph: 24, unit: 'in', w: 900, h: 1200 });
  // fit: everything scaled by 900/1280 and centred top to bottom
  const k = 900 / 1280, oy = (1200 - 720 * k) / 2;
  const tt = copy.slides[0].blocks.find(b => b.id === 'tt');
  expect(tt.box).toMatchObject({ x: Math.round(100 * k), y: Math.round(120 * k + oy), w: Math.round(700 * k) });
  expect(tt.fs).toBeCloseTo(26 / 30 * k, 2);
  expect(copy.slides[0].notes).toBe('Say hi');
  // the original is unchanged
  const orig = await saved(page, id);
  expect(orig.format).toBe('slides16');
  expect(orig.slides[0].blocks.find(b => b.id === 'tt').box.x).toBe(100);
  // back in the original: resize this deck to a square, spread to the edges
  await page.goto(URL + '#/deck/' + id);
  await expect(page.locator('#editor')).toBeVisible();
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Resize…' }).click();
  await dlg.locator('[data-size="square"]').click();
  await dlg.locator('[name="sz-mode"][value="fill"]').check();
  await dlg.locator('[name="sz-how"][value="this"]').check();
  await dlg.locator('.sl-btn-primary').click();
  await expect(page.locator('.sl-stage .sl-slide')).toHaveCSS('height', '1080px');
  await page.waitForTimeout(900);
  let d = await saved(page, id);
  expect(d.format).toBe('square');
  const a = d.slides[0].blocks.find(b => b.id === 'a').box, kk = Math.min(1080 / 1280, 1080 / 720);
  expect(a.w).toBe(Math.round(260 * kk));
  expect(a.y).toBe(Math.round(260 * 1080 / 720));                     // spread top to bottom
  expect(Math.abs(a.x + a.w / 2 - (900 + 130) * 1080 / 1280)).toBeLessThanOrEqual(1);   // its middle keeps its place across
  await page.locator('.sl-stage').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(900);
  d = await saved(page, id);
  expect(d.format).toBe('slides16');
  expect(errors).toEqual([]);
});

test('PDF at the real size, and for a print shop: 300 dpi, 1/8 in bleed, crop marks, TrimBox and BleedBox', async ({ page }) => {
  const errors = watch(page);
  const id = await freeDeck(page, `d.format = 'custom'; d.size = { pw: 8.5, ph: 11, unit: 'in', name: 'Letter' }; d.slides[0].blocks[1].box.x = 500;`);
  const plain = await pdfOf(page, id, {});
  expect(plain.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
  const shop = await pdfOf(page, id, { print: true });
  const p = shop.getPage(0);
  expect(p.getSize()).toEqual({ width: 612 + 54, height: 792 + 54 });
  expect(p.getTrimBox()).toEqual({ x: 27, y: 27, width: 612, height: 792 });
  expect(p.getBleedBox()).toEqual({ x: 18, y: 18, width: 630, height: 810 });
  // the picture inside is at least 300 dots per inch across the bleed
  const img = await page.evaluate(async id => {
    const d = await (await import('/src/slides/store.js')).loadDeck(id);
    const blob = await (await import('/src/slides/export.js')).deckPDF(d, null, { print: true });
    const s = new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
    const m = /\/Subtype\s*\/Image[\s\S]*?\/Width (\d+)[\s\S]*?\/Height (\d+)|\/Height (\d+)[\s\S]*?\/Width (\d+)/.exec(s);
    return m ? [+(m[1] || m[4]), +(m[2] || m[3])] : null;
  }, id);
  expect(img[0]).toBeGreaterThanOrEqual(Math.floor(8.75 * 300) - 2);
  // slides 16:9 stay 13.33 × 7.5 in
  const sixteen = await freeDeck(page);
  expect((await pdfOf(page, sixteen, {})).getPage(0).getSize()).toEqual({ width: 960, height: 540 });
  expect(errors).toEqual([]);
});

test('pictures in screen pixels come out at exactly that size; printing uses the real page size', async ({ page }) => {
  const errors = watch(page);
  const id = await freeDeck(page, `d.format = 'custom'; d.size = { pw: 1500, ph: 500, unit: 'px', name: 'Web banner' };`);
  const size = await page.evaluate(async id => {
    const d = await (await import('/src/slides/store.js')).loadDeck(id);
    const [p] = await (await import('/src/slides/export.js')).slidePNGs(d);
    const bmp = await createImageBitmap(p.blob);
    return [bmp.width, bmp.height];
  }, id);
  expect(size).toEqual([1500, 500]);
  const poster = await freeDeck(page, `d.format = 'custom'; d.size = { pw: 18, ph: 24, unit: 'in', name: 'Poster 18 × 24' };`);
  const css = await page.evaluate(async id => {
    window.print = () => {};
    const d = await (await import('/src/slides/store.js')).loadDeck(id);
    await (await import('/src/slides/export.js')).printDeck(d);
    return [...document.head.querySelectorAll('style')].map(s => s.textContent).find(s => s.includes('@page')) || '';
  }, poster);
  expect(css).toContain('size: 18.000in 24.000in');
  expect(css).toMatch(/zoom: 1\.92/);
  expect(errors).toEqual([]);
});

test('sizes from files are checked: too small, too thin or unknown units fall back to 16:9', async ({ page }) => {
  await page.goto(URL);
  const r = await page.evaluate(async () => {
    const { fixDeck } = await import('/src/slides/model.js');
    const mk = size => fixDeck({ title: 'x', format: 'custom', size, slides: [{ blocks: [] }] });
    return [mk({ pw: 0.2, ph: 6, unit: 'in' }), mk({ pw: 1, ph: 9, unit: 'in' }), mk({ pw: 5, ph: 7, unit: 'ft' }), mk({ pw: 5, ph: 7, unit: 'in', w: 1, h: 1 }), fixDeck({ title: 'y', format: 'slides4', size: { pw: 1, ph: 1, unit: 'in' }, slides: [{ blocks: [] }] })]
      .map(d => [d.format, d.size || null]);
  });
  expect(r[0][0]).toBe('slides16');
  expect(r[1][0]).toBe('slides16');
  expect(r[2][0]).toBe('slides16');
  expect(r[3]).toEqual(['custom', { w: 900, h: 1260, pw: 5, ph: 7, unit: 'in', name: '' }]);   // the design size is worked out again
  expect(r[4]).toEqual(['slides4', null]);
});

test('Spanish: the size window, Resize and the print option are translated', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await freeDeck(page);
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Cambiar tamaño…' }).click();
  await expect(page.locator('.sl-size-dialog')).toContainText('Marcapáginas');
  await expect(page.locator('.sl-size-dialog')).toContainText('Hacer una copia con el nuevo tamaño');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Compartir' }).click();
  await expect(page.locator('.sl-share')).toContainText('Para una imprenta: sangrado y marcas de corte');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
});

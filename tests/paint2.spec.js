// ClassMap Pixel · Paint mode (Phase 2: brushes) — browser tests
import { test, expect } from '@playwright/test';

// Painting tests draw many pointer moves: on a busy computer (8 test windows at once) they need longer than 30 s
test.describe.configure({ timeout: 60000 });

async function newPaint(page, w = 600, h = 400, bg = 'clear') {
  await page.goto('/pixel/');
  await page.click('.px-new');
  await page.click('.px-na-kind [data-v="paint"]');
  await page.fill('.px-np-w', String(w));
  await page.fill('.px-np-h', String(h));
  if (bg !== 'white') await page.click(`.px-na-paint .px-seg[data-name="bg"] [data-v="${bg}"]`);
  await page.click('.px-dialog .px-btn-primary');
  await page.waitForFunction(() => window.__paint?.doc && window.__paint.cam.zoom > 0);
}
const P = page => page.evaluate.bind(page);
const pixel = (page, x, y) => page.evaluate(([x, y]) => __paint.pixel(x, y), [x, y]);
const scr = (page, x, y) => page.evaluate(([x, y]) => __paint.toScreen(x, y), [x, y]);
const select = (page, id) => page.evaluate(id => __paint.select(id), id);
const tweak = (page, fn) => page.evaluate(src => { const p = __paint.preset(); new Function('p', src)(p); __paint.changed(p); }, fn);
const color = (page, c) => page.evaluate(c => { __px.state.settings.primary = c; }, c);
async function stroke(page, pts, steps = 8) {
  await page.mouse.move(...await scr(page, ...pts[0]));
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(...await scr(page, ...p), { steps });
  await page.mouse.up();
}
// a pen stroke along a line, with pressure (and optional tilt) per point
async function pen(page, pts) {
  await page.evaluate(pts => {
    const cv = document.querySelector('.pt-canvas'), at = pts.map(([x, y]) => __paint.toScreen(x, y));
    pts.forEach(([, , p = 0.8, tiltX = 0, tiltY = 0], i) => {
      const type = i === 0 ? 'pointerdown' : i === pts.length - 1 ? 'pointerup' : 'pointermove';
      cv.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'pen', clientX: at[i][0], clientY: at[i][1], bubbles: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, pressure: type === 'pointerup' ? 0 : p, tiltX, tiltY }));
    });
  }, pts);
}
const line = (x0, y0, x1, y1, n = 30, p = 0.8) => Array.from({ length: n + 1 }, (_, i) => [x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, p]);
// how many pixels across a column (or row) have paint
const width = (page, x, y, vertical = true, span = 80) => page.evaluate(([x, y, v, s]) => {
  const d = v ? __paint.region(x, y - s, 1, 2 * s + 1) : __paint.region(x - s, y, 2 * s + 1, 1);
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 100) n++; return n;
}, [x, y, vertical, span]);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { window.__pxDownload = () => {}; });
});

test('the brush library: tags, search, favourites, recent, choosing a brush', async ({ page }) => {
  await newPaint(page);
  await expect(page.locator('.pt-cur b')).toHaveText('Soft round');
  await page.click('.pt-cur');
  const items = page.locator('.pt-lib-grid .pt-preset');
  expect(await items.count()).toBeGreaterThanOrEqual(30);
  await expect(items.first().locator('img')).toHaveAttribute('src', /^data:image\/png/);
  await page.click('.pt-lib-chips [data-t="Ink"]');
  const inks = await items.locator('span').allTextContents();
  expect(inks.join('|')).toContain('Ink pen');
  expect(inks.join('|')).not.toContain('Airbrush');
  await page.click('.pt-lib-chips [data-t="All"]');
  await page.fill('.pt-lib-q', 'char');
  await expect(items).toHaveCount(1);
  await items.locator('.pt-star').click();               // a favourite
  await items.first().click();
  await expect(page.locator('.pt-cur b')).toHaveText('Charcoal');
  // favourites and recent remember
  await page.click('.pt-cur');
  await page.fill('.pt-lib-q', '');
  await page.click('.pt-lib-chips [data-t="Favourites"]');
  await expect(page.locator('.pt-lib-grid .pt-preset:has-text("Charcoal")')).toHaveCount(1);
  await page.click('.pt-lib-chips [data-t="Recent"]');
  await expect(page.locator('.pt-lib-grid .pt-preset').first()).toContainText('Charcoal');
  await page.keyboard.press('Escape');
  await select(page, 'ink-pen');
  await expect(page.locator('.pt-recent [data-id="charcoal"]')).toHaveCount(1);
  await page.click('.pt-recent [data-id="charcoal"]');
  await expect(page.locator('.pt-cur b')).toHaveText('Charcoal');
  await page.reload();
  await page.waitForFunction(() => window.__paint?.doc);
  await expect(page.locator('.pt-cur b')).toHaveText('Charcoal');
  await page.click('.pt-cur');
  await page.click('.pt-lib-chips [data-t="Favourites"]');
  await expect(page.locator('.pt-lib-grid .pt-preset:has-text("Charcoal")')).toHaveCount(1);
});

test('tips: square and narrow tips follow their angle; picture tips leave texture', async ({ page }) => {
  await newPaint(page);
  await color(page, [0, 0, 0, 255]);
  // calligraphy: a thin nib at 35°, so up-down strokes are wider than they are thick left-right
  await select(page, 'calligraphy');
  await tweak(page, 'p.size = 40; p.dyn = {}; p.smooth = 0;');
  await stroke(page, [[60, 100], [260, 100]]);
  await stroke(page, [[400, 40], [400, 240]]);
  const across = await width(page, 160, 100, true), along = await width(page, 400, 140, false);
  expect(across).toBeGreaterThan(8); expect(along).toBeGreaterThan(across * 1.2);
  // a square tip has corners: a single dab fills its corner
  await select(page, 'marker');
  await tweak(page, 'p.size = 40; p.tip.ratio = 1; p.tip.angle = 0; p.tip.hard = 1; p.opacity = 1; p.smooth = 0;');
  await stroke(page, [[150, 300], [150.2, 300]]);
  expect((await pixel(page, 150 + 17, 300 + 17))[3]).toBeGreaterThan(200);
  // chalk: patchy, not solid
  await select(page, 'chalk');
  await tweak(page, 'p.size = 60; p.dyn = {}; p.scatter = 0; p.smooth = 0;');
  await stroke(page, [[300, 320], [560, 320]]);
  const row = await P(page)(() => __paint.region(330, 320, 200, 1));
  const as = []; for (let i = 3; i < row.length; i += 4) as.push(row[i]);
  expect(Math.max(...as)).toBeGreaterThan(200);
  expect(as.filter(a => a < 160).length).toBeGreaterThan(8);
});

test('wash caps a stroke at its opacity; build-up keeps adding', async ({ page }) => {
  await newPaint(page);
  await color(page, [0, 0, 0, 255]);
  await select(page, 'hard-round');
  await tweak(page, "p.size = 30; p.opacity = 0.5; p.flow = 1; p.mode = 'wash'; p.dyn = {}; p.smooth = 0;");
  await stroke(page, [[50, 100], [250, 100], [50, 100], [250, 100]]);
  const wash = (await pixel(page, 150, 100))[3];
  expect(wash).toBeGreaterThan(118); expect(wash).toBeLessThan(138);
  // flow builds up inside one stroke but never past the opacity
  await tweak(page, "p.opacity = 0.8; p.flow = 0.2;");
  await stroke(page, [[50, 200], [250, 200]]);
  const once = (await pixel(page, 150, 200))[3];
  expect(once).toBeLessThan(205);
  // build-up: going over the same place again keeps darkening
  await tweak(page, "p.mode = 'buildup'; p.opacity = 1; p.flow = 0.1; p.spacing = 0.5;");
  await stroke(page, [[50, 300], [250, 300]]);
  const one = (await pixel(page, 150, 300))[3];
  await stroke(page, [[50, 300], [250, 300], [50, 300], [250, 300]]);
  const more = (await pixel(page, 150, 300))[3];
  expect(more).toBeGreaterThan(one + 20);
  // build-up strokes undo like any other
  await page.keyboard.press('Control+z');
  expect((await pixel(page, 150, 300))[3]).toBe(one);
  await page.keyboard.press('Control+z');
  expect((await pixel(page, 150, 300))[3]).toBe(0);
});

test('a brush can paint with its own blend mode, or erase', async ({ page }) => {
  await newPaint(page, 400, 300);
  await select(page, 'hard-round');
  await tweak(page, 'p.size = 60; p.dyn = {}; p.smooth = 0;');
  await color(page, [0, 0, 255, 255]);
  await stroke(page, [[100, 150], [300, 150]]);
  await tweak(page, "p.blend = 'multiply';");
  await color(page, [255, 0, 0, 255]);
  await stroke(page, [[200, 60], [200, 240]]);
  const px = await pixel(page, 200, 150);
  expect(px[0] + px[1] + px[2]).toBeLessThan(12);                  // red × blue = black
  expect((await pixel(page, 200, 70))).toEqual([255, 0, 0, 255]);   // over nothing it is just red
  await page.keyboard.press('Control+z');
  expect(await pixel(page, 200, 150)).toEqual([0, 0, 255, 255]);
  await tweak(page, "p.blend = 'erase';");
  await stroke(page, [[120, 150], [121, 150]]);
  expect((await pixel(page, 120, 150))[3]).toBe(0);
});

test('sensors with curves: pressure curve, fade, drawing angle, tilt; the editor shapes them', async ({ page }) => {
  await newPaint(page);
  await color(page, [0, 0, 0, 255]);
  await select(page, 'hard-round');
  await tweak(page, "p.size = 40; p.smooth = 0; p.dyn = { size: [{ src: 'pressure', curve: [[0, 0], [1, 1]] }] };");
  await pen(page, line(40, 60, 300, 60, 30, 0.25));
  await pen(page, line(40, 140, 300, 140, 30, 1));
  const lo = await width(page, 170, 60, true, 35), hi = await width(page, 170, 140, true, 35);
  expect(hi).toBeGreaterThan(lo * 2.5);
  // reverse the curve in the editor: light pressure now paints wide
  await page.click('.pt-edit');
  await page.click('.pt-dyn-opts [data-o="size"]');
  await page.click('.pt-sensors [data-cs="pressure"]');
  await page.click('.pt-curve-presets [data-c="Reverse"]');
  await expect(page.locator('.pt-dyn-opts [data-o="size"] span')).toHaveText('Pressure');
  await page.click('.px-dialog .px-btn-primary');
  await pen(page, line(320, 60, 560, 60, 30, 0.25));
  expect(await width(page, 440, 60, true, 35)).toBeGreaterThan(lo * 2.5);
  // fade: the stroke tapers away over 40 dabs
  await tweak(page, "p.spacing = 0.1; p.dyn = { size: [{ src: 'fade', curve: [[0, 1], [1, 0.1]], length: 40 }] };");
  await pen(page, line(40, 260, 560, 260, 40, 1));
  expect(await width(page, 50, 260)).toBeGreaterThan((await width(page, 500, 260)) * 2);
  // tilt: a pen lying down paints wider than an upright one, when tilt changes size
  await tweak(page, "p.dyn = { size: [{ src: 'tilt', curve: [[0, 1], [1, 0.3]] }] };");
  await pen(page, line(40, 330, 260, 330, 20, 1).map(p => [...p, 0, 0]));
  await pen(page, line(320, 330, 560, 330, 20, 1).map(p => [...p, 60, 0]));
  expect(await width(page, 440, 330)).toBeGreaterThan((await width(page, 150, 330)) * 1.6);
});

test('the editor: changes stay on the preset through a reload; reset, save as new, delete', async ({ page }) => {
  await newPaint(page);
  await select(page, 'ink-pen');
  await page.click('.pt-edit');
  await page.locator('.pt-bnum input[data-k="scatter"]').fill('80');
  await page.click('.px-seg[data-g="tipkind"] [data-v="image"]');
  await page.click('.pt-tips [data-tip="star"]');
  await expect(page.locator('.pt-tips [data-tip="star"]')).toHaveClass(/on/);
  await page.click('.px-dialog .px-btn-primary');
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForFunction(() => window.__paint?.doc);
  let p = await P(page)(() => __paint.preset());
  expect([p.id, p.scatter, p.tip.kind, p.tip.image]).toEqual(['ink-pen', 0.8, 'image', 'star']);
  await page.click('.pt-cur');
  await expect(page.locator('.pt-preset[data-id="ink-pen"] em')).toHaveCount(1);   // marked as changed
  await page.keyboard.press('Escape');
  // reset
  await page.click('.pt-edit');
  await page.click('.pt-bed-reset');
  p = await P(page)(() => __paint.preset());
  expect([p.scatter, p.tip.kind]).toEqual([0, 'round']);
  // save as new, with a tag of its own
  await page.fill('.pt-bed-tags', 'Ink, Comics');
  await page.locator('.pt-bed-tags').press('Tab');
  await page.click('.pt-bed-saveas');
  await page.fill('.px-dialog >> nth=1 >> input', 'My inker');
  await page.click('.px-dialog >> nth=1 >> .px-btn-primary');
  await page.click('.px-dialog .px-btn-primary');
  await expect(page.locator('.pt-cur b')).toHaveText('My inker');
  await page.click('.pt-cur');
  await page.click('.pt-lib-chips [data-t="Comics"]');
  await expect(page.locator('.pt-lib-grid .pt-preset')).toHaveCount(2);              // the changed Ink pen and the new one
  await page.keyboard.press('Escape');
  await page.click('.pt-edit');
  await page.click('.pt-bed-del');
  await page.click('.px-dialog .px-btn-danger');
  await expect(page.locator('.pt-cur b')).toHaveText('Soft round');
});

test('locked size stays when switching brushes; the quick engine; tips from a picture', async ({ page }) => {
  await newPaint(page);
  await select(page, 'pencil-hb');
  await page.click('.pt-edit');
  await page.locator('.pt-bnum input[data-k="size"]').fill('77');
  await page.click('[data-lock="size"]');
  await expect(page.locator('[data-lock="size"]')).toHaveAttribute('aria-pressed', 'true');
  await page.click('.px-dialog .px-btn-primary');
  await select(page, 'marker');
  await expect(page.locator('.pt-brush [data-name="size"]')).toHaveValue('77');
  // the quick brush hides what it doesn't use, and paints
  await select(page, 'quick-round');
  await expect(page.locator('.pt-brush [data-name="flow"]')).toHaveCount(0);
  await page.click('.pt-edit');
  await expect(page.locator('.pt-bnum input[data-k="scatter"]')).toHaveCount(0);
  await expect(page.locator('.pt-dyn-opts [data-o]')).toHaveCount(2);
  // a tip from a picture
  await page.click('.px-seg[data-g="engine"] [data-v="pixel"]');
  await page.click('.px-seg[data-g="tipkind"] [data-v="image"]');
  const png = await P(page)(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#000'; g.fillRect(8, 24, 48, 16); return c.toDataURL('image/png').split(',')[1]; });
  await page.setInputFiles('.pt-tip-add input', { name: 'bar.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.locator('.px-toast').last()).toContainText('bar');
  expect(await P(page)(() => __paint.preset().tip.image)).toMatch(/^tip-/);
  await page.click('.px-dialog .px-btn-primary');
  await color(page, [0, 0, 0, 255]);
  await tweak(page, 'p.size = 100; p.dyn = {}; p.tip.angle = 0; p.scatter = 0; p.smooth = 0;');
  await stroke(page, [[300, 200], [300.2, 200]]);
  // the bar is wide and short
  expect((await pixel(page, 320, 200))[3]).toBeGreaterThan(150);
  expect((await pixel(page, 300, 225))[3]).toBeLessThan(40);
});

test('colour picker: area, blending, this layer only', async ({ page }) => {
  await newPaint(page, 400, 300, 'white');
  await select(page, 'hard-round');
  await tweak(page, 'p.size = 60; p.dyn = {}; p.tip.hard = 1; p.smooth = 0;');
  await color(page, [255, 0, 0, 255]);
  await stroke(page, [[100, 100], [100.2, 100]]);
  await color(page, [0, 0, 255, 255]);
  await stroke(page, [[160, 100], [160.2, 100]]);
  await page.keyboard.press('i');
  await expect(page.locator('.pt-brush .pt-bhead')).toHaveText('Colour picker');
  await page.click('.pt-brush .px-seg[data-name="area"] [data-v="15"]');
  await color(page, [0, 0, 0, 255]);
  await page.mouse.click(...await scr(page, 130, 100));
  let c = await P(page)(() => __px.state.settings.primary);
  expect(c[0]).toBeGreaterThan(60); expect(c[2]).toBeGreaterThan(60);           // red and blue mixed
  await page.click('.pt-brush .px-seg[data-name="area"] [data-v="1"]');
  await page.locator('.pt-brush [data-name="blend"]').fill('50');
  await color(page, [0, 0, 0, 255]);
  await page.mouse.click(...await scr(page, 100, 100));
  c = await P(page)(() => __px.state.settings.primary);
  expect(c[0]).toBeGreaterThan(120); expect(c[0]).toBeLessThan(135);            // half of red
  // this layer only: the white background isn't on the layer
  await page.locator('.pt-brush [data-name="blend"]').fill('100');
  await page.click('.pt-brush .px-seg[data-name="layer"] [data-v="layer"]');
  await page.mouse.click(...await scr(page, 300, 250));
  await expect(page.locator('.px-toast').last()).toContainText('Nothing to pick');
  await page.mouse.click(...await scr(page, 160, 100));
  expect(await P(page)(() => __px.state.settings.primary)).toEqual([0, 0, 255, 255]);
});

test('on the canvas: Shift-drag sizes the brush, right-click opens the pop-up palette; Simple shows 8 brushes', async ({ page }) => {
  await newPaint(page);
  await select(page, 'soft-round');
  const s0 = await P(page)(() => __paint.preset().size);
  const [x, y] = await scr(page, 300, 200);
  await page.keyboard.down('Shift');
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 150, y, { steps: 5 }); await page.mouse.up();
  await page.keyboard.up('Shift');
  expect(await P(page)(() => __paint.preset().size)).toBeGreaterThan(s0 * 1.5);
  expect(await P(page)(() => __paint.undo)).toBe(0);                // no paint
  await page.mouse.click(x, y, { button: 'right' });
  await expect(page.locator('.pt-pal')).toBeVisible();
  await page.click('.pt-pal [data-id="ink-pen"]');
  await expect(page.locator('.pt-pal')).toHaveCount(0);
  await expect(page.locator('.pt-cur b')).toHaveText('Ink pen');
  await page.mouse.click(x, y, { button: 'right' });
  await page.click('.pt-pal [data-c]');
  await expect(page.locator('.pt-pal')).toHaveCount(0);
  // Simple: eight big brushes, no library, no editor
  await page.click('.pt-modes [data-mode="simple"]');
  await expect(page.locator('.pt-simple-set .pt-sp')).toHaveCount(8);
  await expect(page.locator('.pt-cur')).toHaveCount(0);
  await expect(page.locator('.pt-edit')).toBeHidden();
  await page.click('.pt-sp[data-id="marker"]');
  await expect(page.locator('.pt-sp[data-id="marker"]')).toHaveClass(/on/);
  await color(page, [0, 100, 0, 255]);
  await stroke(page, [[100, 300], [300, 300]]);
  expect((await pixel(page, 200, 300))[3]).toBeGreaterThan(150);
  expect(await P(page)(() => __paint.preset().id)).toBe('marker');
});

test('a build-up stroke that turns into a two-finger gesture leaves nothing behind', async ({ page }) => {
  await newPaint(page);
  await select(page, 'airbrush');
  await page.evaluate(() => {
    const cv = document.querySelector('.pt-canvas');
    const ev = (type, id, x, y) => { const [cx, cy] = __paint.toScreen(x, y); cv.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: cx, clientY: cy, bubbles: true, isPrimary: id === 1, button: 0, buttons: type === 'pointerup' ? 0 : 1, pressure: 0.5 })); };
    ev('pointerdown', 1, 200, 200); ev('pointermove', 1, 220, 200); ev('pointerdown', 2, 320, 200); ev('pointermove', 2, 340, 210); ev('pointerup', 1, 220, 200); ev('pointerup', 2, 340, 210);
  });
  expect((await pixel(page, 205, 200))[3]).toBe(0);
  expect(await P(page)(() => __paint.undo)).toBe(0);
  expect(await P(page)(() => __paint.doc.layers[0].tiles.size)).toBe(0);
});

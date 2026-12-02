// ClassMap Pixel · Paint mode (Phase 1) — browser tests
import { test, expect } from '@playwright/test';

// Painting tests draw many pointer moves: on a busy computer (8 test windows at once) they need longer than 30 s
test.describe.configure({ timeout: 60000 });

const URL = '/pixel/';

async function newPaint(page, w = 640, h = 480, { name = 'Test painting', bg = 'white' } = {}) {
  await page.goto(URL);
  await page.click('.px-new');
  await page.click('.px-na-kind [data-v="paint"]');
  await page.fill('.px-na-name', name);
  await page.fill('.px-np-w', String(w));
  await page.fill('.px-np-h', String(h));
  if (bg !== 'white') await page.click(`.px-na-paint .px-seg[data-name="bg"] [data-v="${bg}"]`);
  await page.click('.px-dialog .px-btn-primary');
  await expect(page.locator('.pt-root')).toBeVisible();
  await page.waitForFunction(() => window.__paint?.doc && window.__paint.cam.zoom > 0);
}
const P = page => page.evaluate.bind(page);
const pixel = (page, x, y) => page.evaluate(([x, y]) => __paint.pixel(x, y), [x, y]);
const scr = (page, x, y) => page.evaluate(([x, y]) => __paint.toScreen(x, y), [x, y]);
async function stroke(page, pts, { steps = 6 } = {}) {
  await page.mouse.move(...await scr(page, ...pts[0]));
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(...await scr(page, ...p), { steps });
  await page.mouse.up();
}
// Synthetic pen / touch pointers on the canvas, in picture coordinates
async function pointers(page, type, steps) {
  await page.evaluate(([type, steps]) => {
    const cv = document.querySelector('.pt-canvas');
    const at = steps.map(([, , x, y]) => __paint.toScreen(x, y));      // where they are before the view moves
    for (const [i, [ev, id, , , pressure = 0.6]] of steps.entries()) {
      const [cx, cy] = at[i];
      cv.dispatchEvent(new PointerEvent(ev, { pointerId: id, pointerType: type, clientX: cx, clientY: cy, bubbles: true, cancelable: true, isPrimary: id === 1, button: 0, buttons: ev === 'pointerup' ? 0 : 1, pressure: ev === 'pointerup' ? 0 : pressure }));
    }
  }, [type, steps]);
}
const setColor = (page, rgba) => page.evaluate(c => window.__px.state.settings.primary = c, rgba);
const setSize = async (page, n) => { await page.fill('.pt-brush [data-name="size"]', String(n)); await page.press('.pt-brush [data-name="size"]', 'Enter'); };
const near = (a, b, tol = 3) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.__pxDownloads = [];
    window.__pxDownload = async (a, blob) => { window.__pxDownloads.push({ name: a.download, type: blob.type, bytes: [...new Uint8Array(await blob.arrayBuffer())] }); };
  });
});

test('New artwork offers Painting; it opens Paint mode and shows in the gallery', async ({ page }) => {
  await page.goto(URL);
  await page.click('.px-new');
  await expect(page.locator('.px-na-pixel')).toBeVisible();
  await page.click('.px-na-kind [data-v="paint"]');
  await expect(page.locator('.px-na-pixel')).toBeHidden();
  await expect(page.locator('.px-na-paint')).toBeVisible();
  // the size limit follows this device
  const max = Number(await page.locator('.px-np-w').getAttribute('max'));
  expect([4096, 8192]).toContain(max);
  await page.fill('.px-np-w', String(max + 1));
  await page.click('.px-dialog .px-btn-primary');
  await expect(page.locator('.px-toast').last()).toContainText('Size must be');
  await page.click('.px-paint-presets button >> nth=0');
  await expect(page.locator('.px-np-w')).toHaveValue('1920');
  await page.click('.px-dialog .px-btn-primary');
  await expect(page.locator('.pt-root')).toBeVisible();
  await expect(page.locator('.px-top')).toBeHidden();
  expect(page.url()).toMatch(/#\/art\//);
  await expect(page.locator('.pt-name')).toHaveValue('Untitled');
  await expect(page.locator('.pt-row')).toHaveCount(1);
  expect(await pixel(page, 10, 10)).toEqual([255, 255, 255, 255]);   // white background
  await page.click('.pt-back');
  await expect(page.locator('#gallery')).toBeVisible();
  await expect(page.locator('.px-card .px-kind')).toHaveText('Paint');
  await expect(page.locator('.px-card-meta')).toContainText('1920 × 1080');
  // New artwork remembers the last kind
  await page.click('.px-new');
  await expect(page.locator('.px-na-paint')).toBeVisible();
});

test('brush paints the colour, undo and redo work, the eraser removes paint', async ({ page }) => {
  await newPaint(page, 400, 300, { bg: 'clear' });
  await setColor(page, [220, 40, 60, 255]);
  expect(await pixel(page, 100, 100)).toEqual([0, 0, 0, 0]);
  await stroke(page, [[60, 100], [200, 100]]);
  await expect.poll(() => pixel(page, 100, 100)).toEqual([220, 40, 60, 255]);
  expect(await P(page)(() => __paint.undo)).toBe(1);
  await page.click('.pt-undo');
  expect(await pixel(page, 100, 100)).toEqual([0, 0, 0, 0]);
  await page.keyboard.press('Control+Shift+Z');
  expect(await pixel(page, 100, 100)).toEqual([220, 40, 60, 255]);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+y');
  expect(await pixel(page, 100, 100)).toEqual([220, 40, 60, 255]);
  // overlapping parts of one stroke don't get darker (half opacity stays half)
  await page.locator('.pt-brush [data-name="opacity"]').fill('50');
  await stroke(page, [[60, 200], [200, 200], [60, 202]]);
  const half = await pixel(page, 120, 200);
  expect(half[3]).toBeGreaterThan(115); expect(half[3]).toBeLessThan(140);
  // eraser
  await page.keyboard.press('e');
  expect(await P(page)(() => __paint.tool)).toBe('eraser');
  await setSize(page, 60);
  await stroke(page, [[100, 100], [101, 100]]);
  expect((await pixel(page, 100, 100))[3]).toBe(0);
  expect((await pixel(page, 190, 100))[3]).toBe(255);
  await page.keyboard.press('Control+z');
  expect(await pixel(page, 100, 100)).toEqual([220, 40, 60, 255]);
  // brackets change the size
  const s0 = await P(page)(() => __paint.brush().size);
  await page.keyboard.press(']');
  expect(await P(page)(() => __paint.brush().size)).toBeGreaterThan(s0);
});

test('pen pressure changes the stroke width; smoothing keeps strokes on the line', async ({ page }) => {
  await newPaint(page, 400, 300, { bg: 'clear' });
  await setColor(page, [0, 0, 0, 255]);
  await setSize(page, 40);
  const line = (y, p) => [['pointerdown', 1, 40, y, p], ...Array.from({ length: 20 }, (_, i) => ['pointermove', 1, 40 + i * 15, y, p]), ['pointerup', 1, 340, y, p]];
  await pointers(page, 'pen', line(80, 0.2));
  await pointers(page, 'pen', line(200, 1));
  const width = async y => { const col = await P(page)(([y]) => __paint.region(200, y - 30, 1, 61), [y]); let n = 0; for (let i = 3; i < col.length; i += 4) if (col[i] > 128) n++; return n; };
  const thin = await width(80), thick = await width(200);
  expect(thin).toBeGreaterThan(2);
  expect(thick).toBeGreaterThan(thin * 2.5);
  // the pen was noticed, so fingers now move the view instead of painting
  expect(await P(page)(() => __px.state.sawPen)).toBe(true);
  // pressure for opacity, set in the brush editor
  await page.click('.pt-edit');
  await page.click('.pt-dyn-opts [data-o="opacity"]');
  await page.check('.pt-sensors [data-s="pressure"]');
  await page.click('.px-dialog .px-btn-primary');
  await pointers(page, 'pen', line(260, 0.3));
  const a = (await pixel(page, 200, 260))[3];
  expect(a).toBeGreaterThan(40); expect(a).toBeLessThan(140);
  // the pen's eraser end erases, whatever tool is chosen
  await page.evaluate(() => {
    const cv = document.querySelector('.pt-canvas');
    const ev = (type, x, y, button, buttons) => { const [cx, cy] = __paint.toScreen(x, y); cv.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'pen', clientX: cx, clientY: cy, bubbles: true, button, buttons, pressure: buttons ? 1 : 0 })); };
    ev('pointerdown', 190, 200, 5, 32); ev('pointermove', 210, 200, -1, 32); ev('pointerup', 210, 200, 5, 0);
  });
  expect((await pixel(page, 200, 200))[3]).toBe(0);
  expect(await P(page)(() => __paint.tool)).toBe('brush');
});

test('layers: add, hide, opacity, blend modes, groups, order, delete with undo', async ({ page }) => {
  await newPaint(page, 300, 200);
  await setColor(page, [0, 0, 255, 255]);
  await setSize(page, 80);
  await stroke(page, [[100, 100], [102, 100]]);
  await page.click('[data-l="add"]');
  await expect(page.locator('.pt-row')).toHaveCount(2);
  await expect(page.locator('.pt-row.on .pt-lname')).toHaveText('Layer 2');
  await setColor(page, [255, 0, 0, 255]);
  await stroke(page, [[100, 100], [102, 100]]);
  expect(await pixel(page, 100, 100)).toEqual([255, 0, 0, 255]);
  // opacity 50 % → half red over blue
  await page.locator('.pt-lprops [data-p="opacity"]').fill('50');
  expect(near(await pixel(page, 100, 100), [128, 0, 128, 255], 3)).toBe(true);
  await expect(page.locator('.pt-row.on .pt-lop')).toHaveText('50%');
  await page.keyboard.press('Control+z');
  expect(await pixel(page, 100, 100)).toEqual([255, 0, 0, 255]);
  // multiply: red × blue = black
  await page.selectOption('.pt-lprops [data-p="blend"]', 'multiply');
  expect(near(await pixel(page, 100, 100), [0, 0, 0, 255])).toBe(true);
  expect(near(await pixel(page, 5, 5), [255, 255, 255, 255])).toBe(true);    // white background untouched
  await page.selectOption('.pt-lprops [data-p="blend"]', 'screen');
  expect(near(await pixel(page, 100, 100), [255, 0, 255, 255])).toBe(true);
  await page.selectOption('.pt-lprops [data-p="blend"]', 'normal');
  // hide the top layer
  await page.click('.pt-row.on .pt-eye');
  expect(await pixel(page, 100, 100)).toEqual([0, 0, 255, 255]);
  await page.click('.pt-row.on .pt-eye');
  // locked layers refuse paint
  await page.click('.pt-row.on .pt-lock');
  await stroke(page, [[30, 30], [32, 30]]);
  await expect(page.locator('.px-toast').last()).toContainText('locked');
  await page.click('.pt-row.on .pt-lock');
  // move the red layer below the blue one
  await page.click('[data-l="down"]');
  expect(await P(page)(() => __paint.doc.layers.map(l => l.name))).toEqual(['Layer 2', 'Layer 1']);
  expect(await pixel(page, 100, 100)).toEqual([0, 0, 255, 255]);
  await page.keyboard.press('Control+z');
  expect(await pixel(page, 100, 100)).toEqual([255, 0, 0, 255]);
  // a group: layers moved in, group opacity affects them all together
  await page.click('[data-l="group"]');
  expect(await P(page)(() => __paint.doc.layers.map(l => l.kind))).toEqual(['paint', 'paint', 'group']);
  await page.click('.pt-row:has-text("Layer 2")');
  await page.click('[data-l="up"]');                        // into the group
  expect(await P(page)(() => __paint.doc.layers[1].children.map(l => l.name))).toEqual(['Layer 2']);
  await page.click('.pt-row.pt-grp');
  await page.locator('.pt-lprops [data-p="opacity"]').fill('0');
  expect(await pixel(page, 100, 100)).toEqual([0, 0, 255, 255]);
  await page.locator('.pt-lprops [data-p="opacity"]').fill('100');
  // painting needs a paint layer, not a group
  await stroke(page, [[30, 30], [32, 30]]);
  await expect(page.locator('.px-toast').last()).toContainText('Pick a layer');
  // duplicate, delete, undo
  await page.click('.pt-row:has-text("Layer 1")');
  await page.click('[data-l="dup"]');
  await expect(page.locator('.pt-row')).toHaveCount(4);
  await page.click('[data-l="del"]');
  await expect(page.locator('.pt-row')).toHaveCount(3);
  await page.keyboard.press('Control+z');
  await expect(page.locator('.pt-row:has-text("Layer 1 copy")')).toHaveCount(1);
  // clear layer (Delete) is undoable
  await page.click('.pt-row:has-text("Layer 2")');
  await page.keyboard.press('Delete');
  expect(await pixel(page, 100, 100)).toEqual([0, 0, 255, 255]);
  await page.keyboard.press('Control+z');
  expect(await pixel(page, 100, 100)).toEqual([255, 0, 0, 255]);
  // rename by double-click
  await page.dblclick('.pt-row:has-text("Layer 2") .pt-lname');
  await page.fill('.px-dialog input', 'Sky');
  await page.click('.px-dialog .px-btn-primary');
  await expect(page.locator('.pt-row:has-text("Sky")')).toHaveCount(1);
});

test('navigation: zoom, rotate and mirror keep the brush under the pointer', async ({ page }) => {
  await newPaint(page, 600, 400, { bg: 'clear' });
  await setColor(page, [10, 120, 30, 255]);
  await P(page)(() => __paint.select('hard-round'));
  await setSize(page, 6);
  await page.click('.pt-status [data-v="100"]');
  await expect(page.locator('.pt-zoom')).toHaveText('100%');
  await page.keyboard.press('+');
  await expect(page.locator('.pt-zoom')).toHaveText('125%');
  await page.keyboard.press('6'); await page.keyboard.press('6');            // 30°
  await expect(page.locator('.pt-deg')).toHaveText('30°');
  await page.keyboard.press('m');
  await expect(page.locator('.pt-mirror')).toHaveAttribute('aria-pressed', 'true');
  for (const [x, y] of [[300, 200], [120, 90], [480, 320]]) {
    await stroke(page, [[x, y], [x + 0.2, y]]);
    expect((await pixel(page, x, y))[3]).toBe(255);
  }
  // the picture itself is never flipped
  expect((await pixel(page, 600 - 120, 90))[3]).toBe(0);
  // wheel with Ctrl zooms around the pointer; the point stays put
  const [sx, sy] = (await scr(page, 120, 90)).map(Math.round);
  const under = await P(page)(([x, y]) => __paint.toDoc(x, y), [sx, sy]);
  await page.mouse.move(sx, sy);
  await page.keyboard.down('Control'); await page.mouse.wheel(0, -200); await page.keyboard.up('Control');
  const [sx2, sy2] = await scr(page, ...under);
  expect(Math.abs(sx2 - sx) + Math.abs(sy2 - sy)).toBeLessThan(2);
  expect(await P(page)(() => __paint.cam.percent)).toBeGreaterThan(125);
  // zoom goes up to 3200 %
  for (let i = 0; i < 30; i++) await page.keyboard.press('+');
  await expect(page.locator('.pt-zoom')).toHaveText('3200%');
  // reset rotation, fit
  await page.keyboard.press('5');
  await expect(page.locator('.pt-deg')).toHaveText('0°');
  await page.keyboard.press('0');
  expect(await P(page)(() => __paint.cam.percent)).toBeLessThan(200);
  // hand tool (space) pans instead of painting
  const before = await P(page)(() => [__paint.cam.cx, __paint.cam.cy]);
  await page.keyboard.down(' ');
  await stroke(page, [[300, 200], [350, 200]]);
  await page.keyboard.up(' ');
  const after = await P(page)(() => [__paint.cam.cx, __paint.cam.cy]);
  expect(after[0]).not.toBeCloseTo(before[0], 0);
  expect(await P(page)(() => __paint.undo)).toBe(3);
  // two fingers pinch-zoom; a finger then a second one makes no paint
  const z0 = await P(page)(() => __paint.cam.zoom);
  await pointers(page, 'touch', [['pointerdown', 1, 250, 200], ['pointerdown', 2, 350, 200], ['pointermove', 1, 200, 200], ['pointermove', 2, 400, 200], ['pointerup', 1, 200, 200], ['pointerup', 2, 400, 200]]);
  expect(await P(page)(() => __paint.cam.zoom)).toBeGreaterThan(z0 * 1.5);
  expect(await P(page)(() => __paint.undo)).toBe(3);
});

test('colour picker: I or Alt-click picks the colour under the pointer', async ({ page }) => {
  await newPaint(page, 300, 200);
  await setColor(page, [30, 160, 90, 255]);
  await setSize(page, 40);
  await stroke(page, [[100, 100], [101, 100]]);
  await setColor(page, [0, 0, 0, 255]);
  await page.keyboard.down('Alt');
  await page.mouse.click(...await scr(page, 100, 100));
  await page.keyboard.up('Alt');
  expect(await P(page)(() => __px.state.settings.primary)).toEqual([30, 160, 90, 255]);
  await page.keyboard.press('i');
  await page.mouse.click(...await scr(page, 10, 10));
  expect(await P(page)(() => __px.state.settings.primary)).toEqual([255, 255, 255, 255]);
  // a swatch sets the colour and goes back to the brush
  await page.click('.pt-swatches [data-c="#0e8a9e"]');
  expect(await P(page)(() => __px.state.settings.primary)).toEqual([14, 138, 158, 255]);
  expect(await P(page)(() => __paint.tool)).toBe('brush');
});

test('autosave keeps paint, layers and settings through a reload', async ({ page }) => {
  await newPaint(page, 1000, 700, { name: 'Keep me' });
  await setColor(page, [200, 100, 0, 255]);
  await setSize(page, 30);
  await stroke(page, [[100, 100], [900, 600]]);
  await page.click('[data-l="add"]');
  await setColor(page, [0, 80, 200, 255]);
  await stroke(page, [[900, 100], [100, 600]]);
  await page.locator('.pt-lprops [data-p="opacity"]').fill('40');
  await expect(page.locator('.pt-saved')).toHaveText('Saved', { timeout: 10000 });
  const a = await pixel(page, 500, 350), b = await pixel(page, 300, 240);
  await page.reload();
  await page.waitForFunction(() => window.__paint?.doc);
  await expect(page.locator('.pt-name')).toHaveValue('Keep me');
  await expect(page.locator('.pt-row')).toHaveCount(2);
  expect(await pixel(page, 500, 350)).toEqual(a);
  expect(await pixel(page, 300, 240)).toEqual(b);
  expect(await P(page)(() => __paint.doc.layers[1].opacity)).toBeCloseTo(0.4, 2);
  // the gallery thumbnail shows the painting
  await page.click('.pt-back');
  const thumb = await page.locator('.px-card img').getAttribute('src');
  expect(thumb).toMatch(/^data:image\/png;base64,/);
  expect(thumb.length).toBeGreaterThan(600);
  // a version snapshot is taken when a painted picture is opened again
  await page.click('.px-card-open');
  await page.waitForFunction(() => window.__paint?.doc);
  await page.click('.pt-back');
  await page.click('.px-card-more');
  await page.click('.px-menu [data-a="info"]');
  await expect(page.locator('.px-info-list')).toContainText('Painting');
  await expect(page.locator('.px-version')).toHaveCount(1);
});

test('gallery: rename, duplicate, back up, restore and delete a painting', async ({ page }) => {
  await newPaint(page, 320, 240, { name: 'Original' });
  await setColor(page, [255, 0, 0, 255]);
  await setSize(page, 50);
  await stroke(page, [[160, 120], [161, 120]]);
  await page.click('.pt-back');
  await page.click('.px-card-more');
  await page.click('.px-menu [data-a="rename"]');
  await page.fill('.px-dialog input', 'Renamed');
  await page.click('.px-dialog .px-btn-primary');
  await expect(page.locator('.px-card-name')).toHaveText('Renamed');
  await page.click('.px-card-more');
  await page.click('.px-menu [data-a="dup"]');
  await expect(page.locator('.px-card')).toHaveCount(2);
  await page.click('.px-card:has-text("Renamed copy") .px-card-open');
  await page.waitForFunction(() => window.__paint?.doc?.name === 'Renamed copy');
  expect(await pixel(page, 160, 120)).toEqual([255, 0, 0, 255]);
  await page.click('.pt-back');
  await page.click('.px-backup');
  await page.waitForFunction(() => window.__pxDownloads.length === 1);
  const backup = await P(page)(() => window.__pxDownloads[0]);
  expect(backup.name).toMatch(/\.cmpixel$/);
  // delete both, then restore from the backup
  for (let i = 0; i < 2; i++) {
    await page.click('.px-card-more >> nth=0');
    await page.click('.px-menu [data-a="del"]');
    await page.click('.px-dialog .px-btn-danger');
  }
  await expect(page.locator('.px-card')).toHaveCount(0);
  await page.setInputFiles('.px-restore-file', { name: 'b.cmpixel', mimeType: 'application/octet-stream', buffer: Buffer.from(backup.bytes) });
  await page.click('.px-dialog .px-btn-primary');
  await expect(page.locator('.px-card')).toHaveCount(2);
  await page.click('.px-card:has-text("Renamed copy") .px-card-open');
  await page.waitForFunction(() => window.__paint?.doc);
  expect(await pixel(page, 160, 120)).toEqual([255, 0, 0, 255]);
});

test('export: PNG at full and half size, JPEG, and the project file; also from the gallery', async ({ page }) => {
  await newPaint(page, 1500, 1100, { name: 'Export me', bg: 'clear' });
  await setColor(page, [0, 200, 100, 255]);
  await setSize(page, 100);
  await stroke(page, [[200, 200], [1300, 900]]);
  const dims = (bytes) => page.evaluate(async bytes => {
    const bmp = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
    const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    return { w: bmp.width, h: bmp.height, corner: [...g.getImageData(0, 0, 1, 1).data], mid: [...g.getImageData(Math.floor(bmp.width * 750 / 1500), Math.floor(bmp.height * 550 / 1100), 1, 1).data] };
  }, bytes);
  await page.click('.pt-export');
  await page.fill('.pt-ex-name', 'My painting');
  await page.click('.px-dialog .px-btn-primary');
  await page.waitForFunction(() => window.__pxDownloads.length === 1);
  let d = await P(page)(() => window.__pxDownloads[0]);
  expect(d.name).toBe('My painting.png');
  let info = await dims(d.bytes);
  expect([info.w, info.h]).toEqual([1500, 1100]);
  expect(info.corner[3]).toBe(0);
  expect(info.mid).toEqual([0, 200, 100, 255]);
  await page.click('.pt-export');
  await page.click('.px-seg[data-name="scale"] [data-v="0.5"]');
  await page.click('.px-seg[data-name="fmt"] [data-v="jpeg"]');
  await page.click('.px-dialog .px-btn-primary');
  await page.waitForFunction(() => window.__pxDownloads.length === 2);
  d = await P(page)(() => window.__pxDownloads[1]);
  expect(d.name).toMatch(/\.jpg$/);
  info = await dims(d.bytes);
  expect([info.w, info.h]).toEqual([750, 550]);
  expect(info.corner.slice(0, 3).every(v => v > 245)).toBe(true);     // see-through → white
  await page.click('.pt-export');
  await page.click('.pt-ex-project');
  await page.waitForFunction(() => window.__pxDownloads.length === 3);
  expect(await P(page)(() => window.__pxDownloads[2].name)).toBe('Export me.cmpixel');
  await page.keyboard.press('Escape');
  // from the gallery, without opening it
  await page.click('.pt-back');
  await page.click('.px-card-more');
  await page.click('.px-menu [data-a="png"]');
  await page.click('.px-dialog .px-btn-primary');
  await page.waitForFunction(() => window.__pxDownloads.length === 4);
  info = await dims(await P(page)(() => window.__pxDownloads[3].bytes));
  expect([info.w, info.h]).toEqual([1500, 1100]);
  expect(info.mid).toEqual([0, 200, 100, 255]);
});

test('Simple and Full modes; hiding the panels; memory meter', async ({ page }) => {
  await newPaint(page, 800, 600);
  // Full by default: blending, overview, rotation
  await expect(page.locator('.pt-blend')).toBeVisible();
  await expect(page.locator('.pt-overview')).toBeVisible();
  await expect(page.locator('.pt-mem .pt-mb')).toHaveText(/\d+ MB/);
  await expect(page.locator('.pt-brush [data-name="flow"]')).toBeVisible();
  await page.keyboard.press('6');
  await page.click('.pt-modes [data-mode="simple"]');
  await expect(page.locator('.pt-blend')).toBeHidden();
  await expect(page.locator('.pt-overview')).toBeHidden();
  await expect(page.locator('.pt-brush [data-name="flow"]')).toBeHidden();
  await expect(page.locator('[data-v="rl"]')).toBeHidden();
  await expect(page.locator('[data-l="group"]')).toBeHidden();
  expect(await P(page)(() => __paint.cam.degrees)).toBe(0);           // Simple straightens the view
  expect(Number(await page.locator('.pt-brush [data-name="size"]').getAttribute('max'))).toBe(200);
  const big = await page.locator('.pt-tool[data-tool="brush"]').boundingBox();
  expect(big.width).toBeGreaterThanOrEqual(56);
  // painting still works in Simple mode
  await setColor(page, [255, 0, 0, 255]);
  await stroke(page, [[400, 300], [401, 300]]);
  expect(await pixel(page, 400, 300)).toEqual([255, 0, 0, 255]);
  // remembered
  await page.reload();
  await page.waitForFunction(() => window.__paint?.doc);
  expect(await P(page)(() => __paint.simple)).toBe(true);
  await page.click('.pt-modes [data-mode="full"]');
  await expect(page.locator('.pt-blend')).toBeVisible();
  // Tab hides the panels
  await page.keyboard.press('Tab');
  await expect(page.locator('.pt-side')).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(page.locator('.pt-side')).toBeVisible();
  // the meter counts layers and undo
  const m0 = await P(page)(() => __paint.memory());
  await stroke(page, [[50, 50], [750, 550]]);
  expect(await P(page)(() => __paint.memory())).toBeGreaterThan(m0);
});

test('a big picture with ten layers stays quick @speed', async ({ page }) => {
  test.setTimeout(120000);
  await newPaint(page, 4000, 3000);
  await setSize(page, 120);
  for (let i = 0; i < 10; i++) {
    if (i) await page.click('[data-l="add"]');
    await setColor(page, [i * 25, 100, 255 - i * 25, 255]);
    await stroke(page, [[200 + i * 300, 300], [3800 - i * 300, 2700]], { steps: 3 });
  }
  await expect(page.locator('.pt-row')).toHaveCount(10);
  // time Paint's own work for strokes on top of everything (pen events sent inside the page, so the
  // test tool's mouse and other test windows running at the same time don't count)
  const strokeMs = await P(page)(async () => {
    const cv = document.querySelector('.pt-canvas'), frame = () => new Promise(r => requestAnimationFrame(r));
    const ev = (type, x, y) => { const [cx, cy] = __paint.toScreen(x, y); cv.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: 'pen', clientX: cx, clientY: cy, bubbles: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, pressure: type === 'pointerup' ? 0 : 0.8 })); };
    let work = 0;
    for (let i = 0; i < 3; i++) {
      const y = 1500 + i * 100;
      let t = performance.now(); ev('pointerdown', 300, y); work += performance.now() - t;
      for (let k = 1; k <= 60; k++) { t = performance.now(); ev('pointermove', 300 + k * 56, y); work += performance.now() - t; await frame(); }
      t = performance.now(); ev('pointerup', 3660, y); work += performance.now() - t;
      await frame();
    }
    return work / 3;
  });
  console.log('paint: ms of work per 3400-pixel stroke on a 4000 x 3000, 10-layer picture:', Math.round(strokeMs));
  expect(strokeMs).toBeLessThan(1500);
  // panning and zooming only redraw the screen
  const ms = await P(page)(async () => {
    const t = performance.now();
    for (let i = 0; i < 20; i++) { __paint.viewAction(i % 2 ? 'in' : 'out'); await new Promise(r => requestAnimationFrame(r)); }
    return (performance.now() - t) / 20;
  });
  expect(ms).toBeLessThan(250);
  await expect(page.locator('.pt-saved')).toHaveText('Saved', { timeout: 30000 });
  await page.reload();
  await page.waitForFunction(() => window.__paint?.doc, null, { timeout: 30000 });
  await expect(page.locator('.pt-row')).toHaveCount(10);
  expect((await pixel(page, 2000, 1500))[3]).toBe(255);
});

test('pixel art still opens in the pixel editor next to paintings', async ({ page }) => {
  await newPaint(page, 300, 200, { name: 'Paint one' });
  await page.click('.pt-back');
  await page.click('.px-new');
  await page.click('.px-na-kind [data-v="pixel"]');
  await page.fill('.px-na-name', 'Pixel one');
  await page.click('.px-dialog .px-btn-primary');
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('.pt-root')).toBeHidden();
  await page.click('.px-back');
  await page.click('.px-card:has-text("Paint one") .px-card-open');
  await expect(page.locator('.pt-root')).toBeVisible();
  // the browser's back button returns to the gallery
  await page.goBack();
  await expect(page.locator('#gallery')).toBeVisible();
  await expect(page.locator('.pt-root')).toBeHidden();
});

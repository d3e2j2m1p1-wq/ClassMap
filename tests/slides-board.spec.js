// ClassMap Slides 17: Boards, a big space for sticky notes, drawing and ideas
import { test, expect } from '@playwright/test';
import JSZip from 'jszip';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };
const saved = (page, id) => page.evaluate(async id => (await (await import('/src/slides/store.js')).loadDeck(id)), id);
const deckId = page => page.evaluate(() => location.hash.split('/').pop());
const stickies = d => d.slides[0].blocks.filter(b => b.type === 'sticky');
const drawings = d => d.slides[0].blocks.filter(b => b.type === 'drawing');

async function newBoard(page, name = 'Ideas') {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  await page.getByRole('button', { name: 'New deck' }).first().click();
  await page.locator('.sl-new-deck .sl-nd-name').fill(name);
  await page.locator('[data-f="board"]').click();
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.locator('#editor')).toBeVisible();
  // click an empty part of the board so keys go to the board, not the title
  const st = await page.locator('.sl-stage .sl-slide').boundingBox();
  await page.mouse.click(st.x + 40, st.y + st.height - 30);
  return { id: await deckId(page), st };
}
// one pen stroke, in screen pixels from the board's corner
async function stroke(page, st, x0, y0, x1, y1) {
  await page.mouse.move(st.x + x0, st.y + y0);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(st.x + x0 + (x1 - x0) * i / 12, st.y + y0 + (y1 - y0) * i / 12 + (i % 2) * 4);
  await page.mouse.up();
}

test('a new board: big and free; sticky notes with N, a double-click, and a colour', async ({ page }) => {
  const errors = watch(page);
  const { id, st } = await newBoard(page);
  let d = await saved(page, id);
  expect(d.format).toBe('board');
  expect(d.slides).toHaveLength(1);
  expect(d.slides[0].free).toBe(true);
  await expect(page.locator('.sl-stage .sl-slide')).toHaveCSS('width', '2560px');
  await expect(page.locator('.sl-tb-board')).toBeVisible();
  // N: a note in the middle, ready to type (on a busy computer the board can take a moment to listen for keys)
  const sticky = page.locator('.sl-stage .sl-sticky.c-yellow');
  await expect(async () => {
    if (!(await sticky.count())) {
      // the editor may put the cursor in a text box a moment after opening: give the keys back to the board
      if (await page.evaluate(() => !!document.activeElement?.closest('input, textarea, [contenteditable="true"]'))) {
        await page.evaluate(() => document.activeElement.blur());
        await page.mouse.click(st.x + 40, st.y + st.height - 30);
      }
      await page.keyboard.press('n');
    }
    await expect(sticky).toHaveCount(1, { timeout: 1000 });
  }).toPass({ timeout: 10000 });
  await page.keyboard.type('Volcanoes are mountains');
  await expect(page.locator('.sl-stage .sl-sticky.c-yellow')).toContainText('Volcanoes are mountains');
  // pick pink, then double-click the board for another
  await page.locator('[data-a="bt-color"]').click();
  await page.getByRole('menuitem', { name: 'Pink' }).click();
  await page.mouse.dblclick(st.x + st.width * 0.8, st.y + st.height * 0.75);
  await page.keyboard.type('Why do they erupt?');
  await expect(page.locator('.sl-stage .sl-sticky.c-pink')).toContainText('Why do they erupt?');
  await expect.poll(async () => stickies(await saved(page, id)).map(b => b.color).sort()).toEqual(['pink', 'yellow']);
  d = await saved(page, id);
  const pink = stickies(d).find(b => b.color === 'pink');
  // inside the board, near where it was double-clicked
  expect(pink.box.x).toBeGreaterThan(1700);
  expect(pink.box.x + pink.box.w).toBeLessThanOrEqual(2560);
  // the next note remembers the colour
  await page.mouse.click(st.x + 40, st.y + st.height - 30);
  await page.keyboard.press('n');
  await expect(page.locator('.sl-stage .sl-sticky.c-pink')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('pen, highlighter and eraser: strokes join into one drawing, the eraser rubs them out, undo brings them back', async ({ page }) => {
  const errors = watch(page);
  const { id, st } = await newBoard(page, 'Drawing');
  await page.keyboard.press('p');
  await expect(page.locator('[data-a="bt-pen"]')).toHaveAttribute('aria-pressed', 'true');
  await stroke(page, st, 200, 300, 500, 300);
  await stroke(page, st, 200, 360, 500, 360);
  await expect.poll(async () => drawings(await saved(page, id)).map(b => b.strokes.length)).toEqual([2]);
  // after a pause, a new drawing
  await page.waitForTimeout(1700);
  await page.keyboard.press('h');
  await expect(page.locator('[data-a="bt-hl"]')).toHaveAttribute('aria-pressed', 'true');
  await stroke(page, st, 200, 480, 600, 480);
  await expect.poll(async () => drawings(await saved(page, id)).length).toBe(2);
  let d = await saved(page, id);
  const hl = drawings(d)[1].strokes[0];
  expect(hl.hl).toBe(true);
  expect(hl.c).toBe('amber');   // dark ink turns into a yellow highlighter
  // the eraser: a rub next to the lines takes nothing; a rub across them takes them
  await page.keyboard.press('e');
  await page.mouse.move(st.x + 120, st.y + 300); await page.mouse.down(); await page.mouse.move(st.x + 130, st.y + 310, { steps: 3 }); await page.mouse.up();
  await expect.poll(async () => drawings(await saved(page, id)).flatMap(b => b.strokes).length).toBe(3);
  await page.mouse.move(st.x + 300, st.y + 340); await page.mouse.down(); await page.mouse.move(st.x + 300, st.y + 380, { steps: 6 }); await page.mouse.up();
  await expect.poll(async () => drawings(await saved(page, id)).flatMap(b => b.strokes).length).toBe(2);
  await page.mouse.move(st.x + 400, st.y + 270); await page.mouse.down(); await page.mouse.move(st.x + 400, st.y + 520, { steps: 12 }); await page.mouse.up();
  await expect.poll(async () => drawings(await saved(page, id)).length).toBe(0);
  // V puts the tools away; undo brings the drawing back
  await page.keyboard.press('v');
  await expect(page.locator('[data-a="bt-eraser"]')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Control+z');
  await expect.poll(async () => drawings(await saved(page, id)).length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('board templates: a KWL chart opens as a board, and its notes go out in PowerPoint and pictures', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  await page.click('.sl-gal-actions .sl-new');
  await page.click('[data-way="templates"]');
  await expect(page.locator('.sl-tpl-card[data-tpl="kwl"]')).toBeVisible();
  for (const tpl of ['brainstorm', 'venn', 'tchart', 'parking']) await expect(page.locator(`.sl-tpl-card[data-tpl="${tpl}"]`)).toBeVisible();
  await page.locator('.sl-tpl-card[data-tpl="kwl"]').click();
  await expect(page.locator('#editor')).toBeVisible();
  const id = await deckId(page);
  const d = await saved(page, id);
  expect(d.format).toBe('board');
  expect(stickies(d).map(b => b.color)).toEqual(['yellow', 'pink', 'green']);
  await expect(page.locator('.sl-stage .sl-sticky')).toHaveCount(3);
  const out = await page.evaluate(async id => {
    const d = await (await import('/src/slides/store.js')).loadDeck(id);
    const { deckPPTX, slidePNGs } = await import('/src/slides/export.js');
    const pngs = await slidePNGs(d, [0]);
    const pptx = await deckPPTX(d);
    const bytes = new Uint8Array(await pptx.arrayBuffer());
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const bmp = await createImageBitmap(pngs[0].blob || pngs[0]);
    return { pptx: btoa(bin), w: bmp.width, h: bmp.height };
  }, id);
  expect(out.w / out.h).toBeCloseTo(16 / 9, 1);
  const zip = await JSZip.loadAsync(Buffer.from(out.pptx, 'base64'));
  const xml = await zip.file('ppt/slides/slide1.xml').async('string');
  expect(xml).toContain('Add a note');
  expect(errors).toEqual([]);
});

test('Spanish: the board, its tools and its templates', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  await page.getByRole('button', { name: 'Nueva presentación' }).first().click();
  await expect(page.locator('[data-f="board"]')).toContainText('Pizarra');
  await page.locator('[data-f="board"]').click();
  await page.getByRole('button', { name: 'Crear' }).click();
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('[data-a="bt-pen"]')).toContainText('Pluma');
  await expect(page.locator('[data-a="bt-eraser"]')).toContainText('Borrador');
  const st = await page.locator('.sl-stage .sl-slide').boundingBox();
  await page.mouse.click(st.x + 40, st.y + st.height - 30);
  await page.keyboard.press('n');
  await expect(page.locator('.sl-stage .sl-sticky [data-placeholder], .sl-stage .sl-sticky .is-empty').first()).toHaveAttribute('data-placeholder', 'Escribe una idea');
  await page.goto(URL);
  await page.click('.sl-gal-actions .sl-new');
  await page.click('[data-way="templates"]');
  await page.locator('.sl-tpl-card[data-tpl="kwl"]').click();
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('.sl-stage')).toContainText('Queremos saber');
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
});

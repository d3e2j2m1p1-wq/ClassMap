// The new ClassMap Notes, N4 (boards), at /new-notes/: Notes' own board as a Yjs document, with
// Slides' pen, sticky notes, text, shapes and pictures, the five board templates, a page that flips
// to a board and back, and printing. Done when a board saves, prints and reopens offline.
import { test, expect } from '@playwright/test';
import { PHONE, noSideways, smallTargets } from './phone-checks.js';

const BUILT = 'http://127.0.0.1:8799';
async function open(page, { lang = 'en', url = '/new-notes/' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(l => {
    if (sessionStorage.getItem('t')) return;
    sessionStorage.setItem('t', '1');
    localStorage.setItem('cm-lang', l);
    localStorage.setItem('cm-notes-preview-hidden', '1');
    localStorage.setItem('cm-notes-setup-done', '1');
  }, lang);
  await page.goto(url);
  await expect(page.locator('#notes .nt-wrap')).toBeVisible();
  await page.waitForFunction(() => window.__notes);
  return errors;
}
async function newBoard(page, tpl = 'blank', newLabel = 'New board') {
  await page.locator('.nt-bar-go').click();
  await page.locator('.nt-menu-item', { hasText: newLabel }).click();
  await page.locator(`[data-tpl="${tpl}"]`).click();
  await expect(page.locator('.nt-stage')).toBeVisible();
}
// a point on the board (2560 × 1440) → a point on the screen
async function P(page, x, y) {
  const b = await page.locator('.nt-stage').boundingBox();
  return [b.x + x * b.width / 2560, b.y + y * b.height / 1440];
}
const items = page => page.evaluate(async () => {
  const id = location.hash.split('/')[2].split('?')[0];
  await window.__notes.flushAll();
  const h = await window.__notes.openDoc(id);
  const out = [...h.doc.getMap('board').values()].map(m => Object.fromEntries(m.entries()));
  await h.close();
  return out;
});
const tool = (page, name) => page.locator(`[data-btool="${name}"]`).click();

test('a board from a template: the + menu, the five templates, a card on the home screen', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('.nt-bar-go')).toContainText('New');
  await page.locator('.nt-bar-go').click();
  await expect(page.locator('.nt-menu-item span')).toHaveText(['New page', 'New list', 'New board…']);
  await page.locator('.nt-menu-item', { hasText: 'New board' }).click();
  await expect(page.locator('.nt-tpl b')).toHaveText(['Blank board', 'Brainstorm', 'KWL chart', 'Venn diagram', 'T-chart', 'Question parking lot']);
  await page.locator('[data-tpl="kwl"]').click();
  await expect(page.locator('.nt-title')).toHaveValue('KWL chart');
  await expect(page.locator('.nt-sticky')).toHaveCount(3);
  await expect(page.locator('.nt-btext')).toHaveText(['KWL chart: …', 'Know', 'Want to know', 'Learned']);
  await page.locator('.nt-back').click();
  const card = page.locator('.nt-card', { hasText: 'KWL chart' });
  await expect(card.locator('small')).toHaveText('Board');
  await expect(card.locator('.nt-card-preview li').first()).toHaveText('KWL chart: …');
  // Settings can turn boards off: they leave the + menu
  await page.evaluate(() => localStorage.setItem('cm-notes-kindBoard', 'false'));
  await page.reload();
  await page.locator('.nt-bar-go').click();
  await expect(page.locator('.nt-menu-item span')).toHaveText(['New page', 'New list']);
  expect(errors).toEqual([]);
});

test('sticky notes and text: tap to add, type, move, resize, delete with Undo; all kept after a reload', async ({ page }) => {
  const errors = await open(page);
  await newBoard(page);
  await page.locator('.nt-title').fill('Plants');
  await page.locator('.nt-title').press('Enter');
  await tool(page, 'sticky');
  await page.locator('[data-sticky="pink"]').click();
  await page.mouse.click(...await P(page, 600, 500));
  await expect(page.locator('.nt-editing')).toBeVisible();
  await page.keyboard.type('Plants need light');
  await page.keyboard.press('Escape');
  await expect(page.locator('.nt-sticky.c-pink')).toHaveText('Plants need light');
  await tool(page, 'text');
  await page.mouse.click(...await P(page, 200, 120));
  await page.keyboard.type('What do plants need?');
  await page.mouse.click(...await P(page, 2400, 1400));       // tapping the empty board finishes typing
  await expect(page.locator('.nt-btext')).toHaveText('What do plants need?');
  // move the note by dragging it
  let [s] = (await items(page)).filter(i => i.type === 'sticky');
  const from = await P(page, s.x + 100, s.y + 100), to = await P(page, s.x + 500, s.y + 300);
  await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 6 }); await page.mouse.up();
  [s] = (await items(page)).filter(i => i.type === 'sticky');
  expect(Math.abs(s.x - 870)).toBeLessThan(25);
  expect(Math.abs(s.y - 570)).toBeLessThan(25);
  // resize it from its corner
  const corner = await page.locator('.nt-sel-handle').boundingBox();
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2); await page.mouse.down();
  await page.mouse.move(...await P(page, s.x + s.w + 140, s.y + s.h + 140), { steps: 5 }); await page.mouse.up();
  [s] = (await items(page)).filter(i => i.type === 'sticky');
  expect(s.w).toBeGreaterThan(360);
  // a second tap on a chosen note types in it
  await page.mouse.click(...await P(page, s.x + 60, s.y + 60));
  await expect(page.locator('.nt-editing .nt-bitem-text')).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.type(' and water');
  await page.keyboard.press('Escape');
  await expect(page.locator('.nt-sticky')).toHaveText('Plants need light and water');
  await page.reload();
  await expect(page.locator('.nt-sticky')).toHaveText('Plants need light and water');
  await expect(page.locator('.nt-btext')).toHaveText('What do plants need?');
  // Delete, then Undo
  await page.locator('.nt-sticky').focus();
  await page.keyboard.press('Delete');
  await expect(page.locator('.nt-sticky')).toHaveCount(0);
  await page.locator('.nt-toast-btn', { hasText: 'Undo' }).click();
  await expect(page.locator('.nt-sticky')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('the pen, the highlighter and the eraser; undo and redo; shapes and arrows', async ({ page }) => {
  await open(page);
  await newBoard(page);
  await tool(page, 'pen');
  await page.locator('[data-ink="coral"]').click();
  await page.mouse.move(...await P(page, 400, 700)); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(...await P(page, 400 + i * 60, 700 + (i % 2) * 40));
  await page.mouse.up();
  await tool(page, 'hl');
  await page.mouse.move(...await P(page, 400, 1000)); await page.mouse.down(); await page.mouse.move(...await P(page, 1200, 1000), { steps: 8 }); await page.mouse.up();
  await expect(page.locator('.nt-ink')).toHaveCount(2);
  let ink = (await items(page)).filter(i => i.type === 'stroke');
  expect(ink.map(s => [s.c, !!s.hl])).toEqual(expect.arrayContaining([['coral', false], ['coral', true]]));     // the pen's colour carries to the highlighter, as in Slides
  // the eraser rubs out what it touches
  await tool(page, 'erase');
  await page.mouse.move(...await P(page, 800, 900)); await page.mouse.down(); await page.mouse.move(...await P(page, 800, 1100), { steps: 6 }); await page.mouse.up();
  await expect(page.locator('.nt-ink')).toHaveCount(1);
  await page.waitForTimeout(500);
  await page.locator('[data-bact="undo"]').click();
  await expect(page.locator('.nt-ink')).toHaveCount(2);
  await page.locator('[data-bact="redo"]').click();
  await expect(page.locator('.nt-ink')).toHaveCount(1);
  // an arrow and a box
  await page.locator('[data-btool="shape"]').click();
  await page.locator('.nt-menu-item', { hasText: 'Arrow' }).click();
  await page.mouse.move(...await P(page, 1500, 300)); await page.mouse.down(); await page.mouse.move(...await P(page, 2100, 600), { steps: 5 }); await page.mouse.up();
  await page.locator('[data-btool="shape"]').click();
  await page.locator('.nt-menu-item', { hasText: 'Box' }).click();
  await page.mouse.move(...await P(page, 1500, 800)); await page.mouse.down(); await page.mouse.move(...await P(page, 1900, 1100), { steps: 5 }); await page.mouse.up();
  const shapes = (await items(page)).filter(i => i.type === 'shape');
  expect(shapes.map(s => s.shape).sort()).toEqual(['arrow', 'rect']);
  const arrow = shapes.find(s => s.shape === 'arrow');
  expect(Math.abs(arrow.w - 600)).toBeLessThan(20);
  await expect(page.locator('[data-btool="select"]')).toHaveAttribute('aria-pressed', 'true');    // back to Select after a shape
});

test('pictures go on the board and are kept with it', async ({ page }) => {
  await open(page);
  await newBoard(page);
  const png = await page.evaluate(async () => {
    const c = new OffscreenCanvas(1200, 800), g = c.getContext('2d');
    g.fillStyle = '#3BA55C'; g.fillRect(0, 0, 1200, 800);
    return [...new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer())];
  });
  const chooser = page.waitForEvent('filechooser');
  await page.locator('[data-bact="picture"]').click();
  await (await chooser).setFiles({ name: 'garden.png', mimeType: 'image/png', buffer: Buffer.from(png) });
  await expect(page.locator('.nt-bimg img')).toHaveAttribute('src', /^blob:/);
  const [img] = (await items(page)).filter(i => i.type === 'image');
  expect([img.w, img.h]).toEqual([900, 600]);
  await page.reload();
  await expect(page.locator('.nt-bimg img')).toHaveAttribute('src', /^blob:/);
});

test('a page flips to a board (headings become labels, the rest sticky notes) and back, with nothing lost', async ({ page }) => {
  await open(page);
  await page.locator('.nt-bar-input').fill('Field trip');
  await page.locator('.nt-bar-input').press('Enter');
  await page.locator('.nt-title').press('Enter');
  await page.keyboard.type('## Bring'); await page.keyboard.press('Enter');
  await page.keyboard.type('[ ] Permission slips'); await page.keyboard.press('Enter'); await page.keyboard.type('Lunches');
  await page.locator('.nt-page-more').click();
  await page.locator('.nt-menu-item', { hasText: 'Flip to a board' }).click();
  await expect(page).toHaveURL(/#\/board\//);
  await expect(page.locator('.nt-btext')).toHaveText(['Field trip', 'Bring']);
  await expect(page.locator('.nt-sticky')).toHaveText(['Permission slips', 'Lunches']);
  await page.locator('.nt-board-more').click();
  await page.locator('.nt-menu-item', { hasText: 'Flip to a page' }).click();
  await expect(page).toHaveURL(/#\/page\//);
  await expect(page.locator('.nt-prose h2')).toHaveText('Bring');
  await expect(page.locator('.nt-prose li > div')).toHaveText(['Permission slips', 'Lunches']);
  // and the board is still there when it flips again
  await page.locator('.nt-page-more').click();
  await page.locator('.nt-menu-item', { hasText: 'Flip to a board' }).click();
  await expect(page.locator('.nt-sticky')).toHaveCount(2);
});

test('printing: the whole board on one landscape sheet, without the tools', async ({ page }) => {
  await open(page);
  await newBoard(page, 'venn');
  await page.emulateMedia({ media: 'print' });
  for (const sel of ['.nt-top', '.nt-board-bars', '.nt-page-head']) await expect(page.locator(sel)).toBeHidden();
  await expect(page.locator('.nt-print-title')).toHaveText('Venn diagram');
  const box = await page.locator('.nt-board-scroll').boundingBox();
  expect(Math.round(box.width)).toBe(940);
  const pdf = await page.pdf({ preferCSSPageSize: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  expect(pages).toBe(1);
  const size = pdf.toString('latin1').match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/);
  expect(Number(size[1])).toBeGreaterThan(Number(size[2]));        // landscape
  await page.emulateMedia({ media: 'screen' });
  await page.locator('.nt-board-more').click();
  await expect(page.locator('.nt-menu-item span').first()).toHaveText('Print');
});

test('the same board in two tabs stays the same', async ({ page, context }) => {
  await open(page);
  await newBoard(page, 'brainstorm');
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.locator('.nt-sticky')).toHaveCount(4);
  await page.locator('.nt-sticky', { hasText: 'An idea' }).focus();
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(async () => other.locator('.nt-sticky', { hasText: 'An idea' }).evaluate(e => parseInt(e.style.left))).toBe(660);
});

test('Spanish: the tools, the templates and their words, with nothing missing', async ({ page }) => {
  const errors = await open(page, { lang: 'es' });
  await newBoard(page, 'kwl', 'Pizarra nueva');
  await expect(page.locator('.nt-title')).toHaveValue('Tabla SQA');
  await expect(page.locator('.nt-btext').first()).toHaveText('Tabla SQA: …');
  await expect(page.locator('.nt-sticky').first()).toHaveText('Añade una nota');
  await expect(page.locator('[data-btool="sticky"]')).toHaveAttribute('aria-label', 'Nota adhesiva');
  await tool(page, 'pen');
  await expect(page.locator('[data-width="5"]')).toHaveAttribute('aria-label', 'Fino');
  await page.locator('[data-btool="shape"]').click();
  await expect(page.locator('.nt-menu-item span')).toHaveText(['Caja', 'Círculo', 'Línea', 'Flecha']);
  await page.keyboard.press('Escape');
  await page.locator('.nt-board-more').click();
  await expect(page.locator('.nt-menu-item span')).toContainText(['Imprimir', 'Voltear a página']);
  await page.keyboard.press('Escape');
  await tool(page, 'select');
  await page.locator('.nt-sticky').first().click();
  await expect(page.locator('[data-sel="front"]')).toHaveText('Traer al frente');
  expect(await page.evaluate(() => [...window.__notesMissing])).toEqual([]);
  expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
  test.use(PHONE);
  test('the board fits the screen, the tools are 44 px, and a finger adds a sticky note', async ({ page }) => {
    const errors = await open(page);
    await page.locator('.nt-bar-go').tap();
    await page.locator('.nt-menu-item', { hasText: 'New board' }).tap();
    await page.locator('[data-tpl="tchart"]').tap();
    await expect(page.locator('.nt-stage')).toBeVisible();
    expect(await noSideways(page)).toBe(true);
    const sc = await page.locator('.nt-board-scroll').boundingBox();
    expect(sc.x + sc.width).toBeLessThanOrEqual(390);
    expect(await smallTargets(page, '.nt-board-tools')).toEqual([]);
    expect(await smallTargets(page, '.nt-board-opts')).toEqual([]);
    await page.locator('[data-btool="sticky"]').tap();
    await page.touchscreen.tap(...await P(page, 1800, 1000));
    await page.keyboard.type('From a phone');
    await page.locator('[data-btool="select"]').tap();
    await expect(page.locator('.nt-sticky', { hasText: 'From a phone' })).toHaveCount(1);
    expect(errors).toEqual([]);
  });
});

// done when: a board saves, prints and reopens offline (the built site)
test.describe('offline', () => {
  test.use({ baseURL: BUILT });
  test('a board made with no internet is still there after a reload with no internet', async ({ page, context }) => {
    test.setTimeout(60000);
    await open(page);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await expect.poll(() => page.evaluate(async () => {
      const keys = (await (await caches.open('classmap-v3')).keys()).map(r => new URL(r.url).pathname);
      return keys.includes('/new-notes/') && keys.some(k => k.endsWith('.js'));
    }), { timeout: 15000 }).toBe(true);
    await page.waitForTimeout(500);
    await context.setOffline(true);
    await page.reload();
    await newBoard(page, 'parking');
    await tool(page, 'sticky');
    await page.mouse.click(...await P(page, 900, 700));
    await page.keyboard.type('Why is the sky blue?');
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(page.locator('.nt-sticky', { hasText: 'Why is the sky blue?' })).toHaveCount(1);
    await expect(page.locator('.nt-title')).toHaveValue('Question parking lot');
    await context.setOffline(false);
  });
});

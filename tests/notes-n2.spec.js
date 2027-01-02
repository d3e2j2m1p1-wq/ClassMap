// The new ClassMap Notes, N2 (pages), at /notes/: the writing editor (Tiptap) with headings,
// checklists, pictures and tables, the / menu, the toolbar, a checklist that becomes a list, clean
// printing, and the bar on the home screen starting a page ("- " first for a list).
import { test, expect } from '@playwright/test';
import { PHONE, noSideways, smallTargets } from './phone-checks.js';

async function open(page, { lang = 'en', init = {} } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(([l, kv]) => {
    if (sessionStorage.getItem('t')) return;
    sessionStorage.setItem('t', '1');
    localStorage.setItem('cm-lang', l);
    localStorage.setItem('cm-notes-setup-done', '1');      // the first-run setup (N3) has its own test
    for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v);
  }, [lang, init]);
  await page.goto('/notes/');
  await expect(page.locator('#notes .nt-wrap')).toBeVisible();
  await page.waitForFunction(() => window.__notes);
  return errors;
}
const bar = page => page.locator('.nt-bar-input');
const prose = page => page.locator('.nt-prose');
async function newPage(page, name) {
  await expect(page.locator('.nt-home')).toBeVisible();
  await bar(page).fill(name);
  await bar(page).press('Enter');
  await expect(prose(page)).toBeVisible();
  await expect(page.locator('.nt-title')).toBeFocused();
  await page.locator('.nt-title').press('Enter');
  await expect(prose(page)).toBeFocused();
}
const lines = page => page.evaluate(async () => {
  const id = location.hash.split('/')[2].split('?')[0];
  await window.__notes.flushAll();
  return (await window.__notes.getNote(id)).text;
});

test('the home bar starts a page; the name, then the writing: headings, bold, checklists, all kept after a reload', async ({ page }) => {
  const errors = await open(page);
  await page.locator('.nt-bar-input').fill('Sub plan');
  await expect(page.locator('.nt-bar-go')).toContainText('New page');
  await page.locator('.nt-bar-input').fill('');
  await newPage(page, 'Sub plan for Friday');
  await expect(page).toHaveURL(/#\/page\//);
  const k = s => page.keyboard.type(s);
  await k('## Period 2'); await page.keyboard.press('Enter');
  await k('Systems of ');
  await page.locator('[data-tool="bold"]').click();
  await k('equations');
  await page.locator('[data-tool="bold"]').click();
  await page.keyboard.press('Enter');
  await k('[ ] Take attendance'); await page.keyboard.press('Enter');
  await k('Collect homework');
  await expect(prose(page).locator('h2')).toHaveText('Period 2');
  await expect(prose(page).locator('strong')).toHaveText('equations');
  await expect(prose(page).locator('ul[data-type="taskList"] > li')).toHaveCount(2);
  await prose(page).locator('ul[data-type="taskList"] > li').first().locator('input').click();
  await expect(prose(page).locator('li[data-checked="true"] > div')).toHaveText('Take attendance');
  await expect(prose(page).locator('li[data-checked="true"] input')).toHaveAttribute('aria-label', 'Untick “Take attendance”');
  await page.reload();
  await expect(prose(page).locator('h2')).toHaveText('Period 2');
  await expect(prose(page).locator('strong')).toHaveText('equations');
  await expect(prose(page).locator('li[data-checked="true"] > div')).toHaveText('Take attendance');
  await expect(page.locator('.nt-title')).toHaveValue('Sub plan for Friday');
  // the home card shows the first lines, and search finds what's written
  await page.locator('.nt-back').click();
  const card = page.locator('.nt-card', { hasText: 'Sub plan for Friday' });
  await expect(card.locator('small')).toHaveText('Page');
  await expect(card.locator('.nt-card-preview li')).toHaveText(['Period 2', 'Systems of equations', 'Take attendance']);
  await bar(page).fill('homework');
  await expect(page.locator('.nt-card b')).toHaveText(['Sub plan for Friday']);
  // Enter on its name opens it, not a new one
  await bar(page).fill('sub plan for friday');
  await expect(page.locator('.nt-bar-go')).toContainText('Open');
  await bar(page).press('Enter');
  await expect(page.locator('.nt-title')).toHaveValue('Sub plan for Friday');
  expect(await page.evaluate(() => window.__notes.listNotes().then(l => l.length))).toBe(1);
  expect(errors).toEqual([]);
});

test('the / menu: filter by typing, Enter picks; a table, its rows and columns; undo and redo', async ({ page }) => {
  await open(page);
  await newPage(page, 'Seating notes');
  await page.keyboard.type('/');
  await expect(page.locator('.nt-slash .nt-menu-item')).toHaveCount(8);
  await page.keyboard.type('tab');
  await expect(page.locator('.nt-slash .nt-menu-item')).toHaveText(['Table']);
  await page.keyboard.press('Enter');
  await expect(page.locator('.nt-slash')).toHaveCount(0);
  await expect(prose(page).locator('table tr')).toHaveCount(3);
  await expect(prose(page).locator('p', { hasText: '/tab' })).toHaveCount(0);
  for (const s of ['Time', 'What', '', '9:05', 'Warm-up']) { await page.keyboard.type(s); await page.keyboard.press('Tab'); }
  const pause = () => page.waitForTimeout(700);     // changes made within half a second undo together
  await expect(page.locator('[data-tool="tablemenu"]')).toBeVisible();
  await page.locator('[data-tool="tablemenu"]').click();
  await pause();
  await page.locator('.nt-menu-item', { hasText: 'Add a row below' }).click();
  await expect(prose(page).locator('table tr')).toHaveCount(4);
  await pause();
  await page.locator('[data-tool="tablemenu"]').click();
  await page.locator('.nt-menu-item', { hasText: 'Delete this column' }).click();
  await expect(prose(page).locator('table tr').first().locator('th')).toHaveCount(2);
  await pause();
  await page.locator('[data-tool="undo"]').click();
  await expect(prose(page).locator('table tr').first().locator('th')).toHaveCount(3);
  await page.locator('[data-tool="redo"]').click();
  await expect(prose(page).locator('table tr').first().locator('th')).toHaveCount(2);
  // the heading menu in the toolbar
  await page.keyboard.press('Control+End');
  await page.locator('[data-tool="style"]').click();
  await page.locator('.nt-menu-item', { hasText: 'Big heading' }).click();
  await page.keyboard.type('Notes for next week');
  await expect(prose(page).locator('h1')).toHaveText('Notes for next week');
});

test('pictures: added from the picture button, made smaller, kept on the device with the page, and deleted with it', async ({ page }) => {
  await open(page);
  await newPage(page, 'Room layout');
  // a 3000 × 1500 picture, made in the browser
  const png = await page.evaluate(async () => {
    const c = new OffscreenCanvas(3000, 1500), g = c.getContext('2d');
    g.fillStyle = '#0E8A9E'; g.fillRect(0, 0, 3000, 1500); g.fillStyle = '#F25F6B'; g.fillRect(500, 300, 2000, 900);
    const b = await c.convertToBlob({ type: 'image/png' });
    return [...new Uint8Array(await b.arrayBuffer())];
  });
  const chooser = page.waitForEvent('filechooser');
  await page.locator('[data-tool="picture"]').click();
  await (await chooser).setFiles({ name: 'room.png', mimeType: 'image/png', buffer: Buffer.from(png) });
  const img = prose(page).locator('.nt-pic img');
  await expect(img).toHaveAttribute('src', /^blob:/);
  await expect(img).toHaveAttribute('alt', 'room');
  const size = await img.evaluate(i => new Promise(r => (i.complete ? r([i.naturalWidth, i.naturalHeight]) : i.onload = () => r([i.naturalWidth, i.naturalHeight]))));
  expect(size).toEqual([1800, 900]);
  // the page holds the file's id, not the picture
  const stored = await page.evaluate(async () => {
    const id = location.hash.split('/')[2].split('?')[0];
    await window.__notes.flushAll();
    const file = document.querySelector('.nt-pic img') && window.__notes;
    const db = await window.__notes.openDB();
    const files = await new Promise(r => { const q = db.transaction('files').objectStore('files').index('note').getAll(id); q.onsuccess = () => r(q.result); });
    return { id, count: files.length, type: files[0]?.type, bytes: files[0]?.blob.size };
  });
  expect(stored.count).toBe(1);
  expect(stored.type).toMatch(/image\/(webp|jpeg)/);
  await page.reload();
  await expect(prose(page).locator('.nt-pic img')).toHaveAttribute('src', /^blob:/);
  // deleted for good: the picture goes too
  const left = await page.evaluate(async id => {
    await window.__notes.trashNote(id);
    await window.__notes.deleteForever(id);
    const db = await window.__notes.openDB();
    return new Promise(r => { const q = db.transaction('files').objectStore('files').count(); q.onsuccess = () => r(q.result); });
  }, stored.id);
  expect(left).toBe(0);
});

test('a checklist becomes a list, named by the heading above it, with what was ticked; the page links to it', async ({ page }) => {
  await open(page);
  await newPage(page, 'Field trip');
  const k = s => page.keyboard.type(s);
  await k('## Bring'); await page.keyboard.press('Enter');
  await k('[ ] Permission slips'); await page.keyboard.press('Enter'); await k('Lunches'); await page.keyboard.press('Enter'); await k('First aid kit');
  await prose(page).locator('ul[data-type="taskList"] > li').first().locator('input').click();
  await page.keyboard.press('Control+Home');
  await expect(page.locator('[data-tool="tolist"]')).toBeHidden();      // only inside a checklist
  await prose(page).locator('li > div', { hasText: 'Lunches' }).click();
  await expect(page.locator('[data-tool="tolist"]')).toBeVisible();
  await page.locator('[data-tool="tolist"]').click();
  await expect(page.locator('.nt-toast-text')).toHaveText('“Bring” is now a list');
  await expect(prose(page).locator('ul[data-type="taskList"]')).toHaveCount(0);
  await expect(prose(page).locator('a')).toHaveText('Bring');
  await prose(page).locator('a', { hasText: 'Bring' }).click();
  await expect(page.locator('.nt-title')).toHaveValue('Bring');
  await expect(page.locator('.nt-check')).toHaveText(['Permission slips', 'Lunches', 'First aid kit']);
  await expect(page.locator('.nt-check').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.nt-list-count')).toHaveText('2 left of 3');
});

test('printing: only the name and the writing, on white', async ({ page }) => {
  await open(page, { init: { classmap_theme: 'dark' } });
  await newPage(page, 'Sub plan for Friday');
  await page.keyboard.type('## Period 2');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Warm-up on the board.');
  await page.emulateMedia({ media: 'print' });
  for (const sel of ['.nt-top', '.nt-toolbar-wrap', '.nt-page-head']) await expect(page.locator(sel)).toBeHidden();
  await expect(page.locator('.nt-print-title')).toBeVisible();
  await expect(page.locator('.nt-print-title')).toHaveText('Sub plan for Friday');
  const colors = await page.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector('.nt-prose h2')).color]);
  expect(colors[0]).toMatch(/rgba\(0, 0, 0, 0\)|transparent|rgb\(255, 255, 255\)/);
  expect(colors[1]).toBe('rgb(0, 0, 0)');
  const pdf = await page.pdf({ format: 'Letter' });
  expect(pdf.length).toBeGreaterThan(5000);
  await page.emulateMedia({ media: 'screen' });
  await page.locator('.nt-page-more').click();
  await expect(page.locator('.nt-menu-item', { hasText: 'Print' })).toBeVisible();
});

test('a page opened and left with no name and nothing written is not kept; the same page in two tabs stays the same', async ({ page, context }) => {
  await open(page);
  const id = await page.evaluate(() => window.__notes.createNote({ kind: 'page' }).then(n => n.id));
  await page.goto(`/notes/#/page/${id}`);
  await expect(page.locator('.nt-title')).toHaveAttribute('placeholder', 'Untitled page');
  await page.locator('.nt-back').click();
  await expect(page.locator('.nt-empty h1')).toHaveText('Nothing here yet');
  expect(await page.evaluate(() => window.__notes.listNotes().then(l => l.length))).toBe(0);
  await newPage(page, 'Shared');
  await page.keyboard.type('First line');
  const other = await context.newPage();
  await other.goto(page.url().replace('?new', ''));
  await expect(other.locator('.nt-prose')).toContainText('First line');
  await other.locator('.nt-prose').click();
  await other.keyboard.press('Control+End');
  await other.keyboard.press('Enter');
  await other.keyboard.type('From the other tab');
  await expect(prose(page)).toContainText('From the other tab');
  await expect.poll(() => lines(page)).toContain('From the other tab');
});

test('Spanish: the page, the toolbar and the / menu (found by Spanish words), with nothing missing', async ({ page }) => {
  const errors = await open(page, { lang: 'es' });
  await page.locator('.nt-bar-input').fill('Plan');
  await expect(page.locator('.nt-bar-go')).toContainText('Página nueva');
  await page.locator('.nt-bar-input').fill('');
  await newPage(page, 'Plan');
  await expect(prose(page)).toHaveAttribute('aria-label', 'Página');
  await page.keyboard.type('/tabla');
  await expect(page.locator('.nt-slash .nt-menu-item')).toHaveText(['Tabla']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('/tareas');
  await expect(page.locator('.nt-slash .nt-menu-item')).toHaveText(['Lista de tareas']);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Pasar lista');
  await expect(page.locator('[data-tool="tolist"]')).toContainText('Hacerla una lista');
  await page.locator('[data-tool="style"]').click();
  await expect(page.locator('.nt-menu-item span')).toHaveText(['Texto', 'Título grande', 'Título', 'Título pequeño']);
  await page.keyboard.press('Escape');
  await page.locator('.nt-page-more').click();
  await expect(page.locator('.nt-menu-item span').first()).toHaveText('Imprimir');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [...window.__notesMissing])).toEqual([]);
  expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
  test.use(PHONE);
  test('a page fits the screen, the toolbar sits at the bottom with 44 px buttons, and writing works', async ({ page }) => {
    const errors = await open(page);
    await bar(page).fill('Sub plan');
    await bar(page).press('Enter');
    await expect(prose(page)).toBeVisible();
    await prose(page).tap();
    await page.keyboard.type('## Period 2');
    await page.keyboard.press('Enter');
    await page.keyboard.type('A long paragraph that has to wrap onto several lines on a phone screen without going sideways at all.');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/table');
    await page.keyboard.press('Enter');
    await expect(prose(page).locator('table')).toBeVisible();
    expect(await noSideways(page)).toBe(true);
    const tb = await page.locator('.nt-toolbar').boundingBox();
    expect(tb.y + tb.height).toBeGreaterThan(844 - 70);
    expect(await smallTargets(page, '.nt-toolbar')).toEqual([]);
    expect(await smallTargets(page, '.nt-page-head')).toEqual([]);
    await page.locator('.nt-back').tap();
    await expect(page.locator('.nt-card').first()).toBeVisible();   // the home screen has drawn
    // (it can draw once more straight after, so look again until a card is there to measure)
    await expect.poll(async () => { const card = await page.locator('.nt-card').first().boundingBox(); return card && card.x + card.width <= 390; }).toBe(true);
    expect(errors).toEqual([]);
  });
});

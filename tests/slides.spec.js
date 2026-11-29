// ClassMap Slides (classmap.dev/slides) — Phase 1 browser tests
import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'url';
import { readFileSync } from 'fs';

const URL = '/slides/';
const PPTX = fileURLToPath(new globalThis.URL('./fixtures/water-cycle.pptx', import.meta.url));
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };
const strip = page => page.locator('.sl-strip-item');
const stage = page => page.locator('.sl-stage .sl-slide');

async function newDeck(page, name = 'Fractions', format = 'slides16') {
  await page.click('.sl-gal-actions .sl-new');
  await page.fill('.sl-nd-name', name);
  await page.click(`.sl-format[data-f="${format}"]`);
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(page.locator('#editor')).toBeVisible();
  await expect(stage(page).locator('.ProseMirror').first()).toBeFocused();
}
// a 1×1 picture, as a file the page can pick
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
async function pickWith(page, click, files) {
  const chooser = page.waitForEvent('filechooser');
  await click();
  await (await chooser).setFiles(files);
}

test('slides: make a deck; ten slides survive a reload and show in Your decks', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await expect(page.locator('.sl-empty')).toBeVisible();
  await newDeck(page, 'Fractions');
  await page.keyboard.type(', day 3');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Comparing fractions');
  for (let i = 2; i <= 10; i++) {
    await page.click('[data-a="add-slide"]');
    await page.keyboard.type('Slide number ' + i);
  }
  await expect(strip(page)).toHaveCount(10);
  await expect(page.locator('.sl-saved')).toHaveText('Saved');
  await page.reload();
  await expect(strip(page)).toHaveCount(10);
  await expect(stage(page)).toContainText('Slide number 10');
  await strip(page).first().click();
  await expect(stage(page).locator('h1')).toHaveText('Fractions, day 3');
  await expect(stage(page).locator('p')).toHaveText('Comparing fractions');
  await page.click('.sl-back');
  await expect(page.locator('.sl-card')).toHaveCount(1);
  await expect(page.locator('.sl-card-meta')).toContainText('10 slides');
  expect(errors).toEqual([]);
});

test('slides: text styles, lists, the / menu, colours, links; Undo and Redo', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'Styles');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Plants');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- roots');
  await page.keyboard.press('Enter');
  await page.keyboard.type('leaves');
  await expect(stage(page).locator('ul li')).toHaveCount(2);
  // bold with the keyboard
  await page.keyboard.press('Shift+Home');
  await page.keyboard.press('ControlOrMeta+b');
  await expect(stage(page).locator('strong')).toHaveText('leaves');
  await expect(page.locator('[data-a="strong"]')).toHaveAttribute('aria-pressed', 'true');
  // the / menu on an empty line
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('/');
  await page.getByRole('menuitem', { name: 'Subheading' }).click();
  await page.keyboard.type('Why it matters');
  await expect(stage(page).locator('h3')).toHaveText('Why it matters');
  // a colour and centring from the toolbar
  await page.keyboard.press('Shift+Home');
  await page.click('.sl-color.c-coral');
  await page.click('[data-a="center"]');
  await expect(stage(page).locator('h3 .c-coral')).toHaveText('Why it matters');
  await expect(stage(page).locator('h3')).toHaveAttribute('style', /center/);
  // Undo takes the last changes back, Redo puts them back
  await page.waitForTimeout(900);
  await page.click('.sl-undo');
  await expect(stage(page).locator('h3')).not.toHaveAttribute('style', /center/);
  await page.click('.sl-redo');
  await expect(stage(page).locator('h3')).toHaveAttribute('style', /center/);
  expect(errors).toEqual([]);
});

test('slides: the strip — duplicate, delete and undo, reorder, merge, list view, copy to another deck', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'Deck A');
  for (const w of ['Alpha', 'Bravo', 'Charlie']) { await page.click('[data-a="add-slide"]'); await page.keyboard.type(w); }
  await expect(strip(page)).toHaveCount(4);
  // duplicate from the slide's menu
  await strip(page).nth(3).locator('.sl-strip-more').click();
  await page.getByRole('menuitem', { name: 'Duplicate' }).click();
  await expect(strip(page)).toHaveCount(5);
  // delete, then Undo brings it back
  await strip(page).nth(4).locator('.sl-strip-more').click();
  await page.getByRole('menuitem', { name: 'Delete slide' }).click();
  await expect(strip(page)).toHaveCount(4);
  await page.click('.sl-undo');
  await expect(strip(page)).toHaveCount(5);
  // move Bravo down with the keyboard (Alt+↓ in the strip)
  await strip(page).nth(2).click();
  await page.locator('.sl-strip-list').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(strip(page).nth(3)).toContainText('Bravo');
  // merge Bravo into the slide above
  await strip(page).nth(3).locator('.sl-strip-more').click();
  await page.getByRole('menuitem', { name: 'Merge with the slide above' }).click();
  await expect(strip(page)).toHaveCount(4);
  await expect(stage(page)).toContainText('Charlie');
  await expect(stage(page)).toContainText('Bravo');
  // list view shows titles
  await page.click('[data-a="strip-mode"]');
  await expect(page.locator('.sl-strip-title').nth(1)).toHaveText('Alpha');
  await expect(page.locator('.sl-strip-thumb .sl-thumb')).toHaveCount(0);
  await page.click('[data-a="strip-mode"]');
  // drag to reorder with the mouse
  const from = await strip(page).nth(1).boundingBox(), to = await strip(page).nth(3).boundingBox();
  await page.mouse.move(from.x + 60, from.y + 30);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, to.y + to.height - 4, { steps: 8 });
  await page.mouse.up();
  await expect(strip(page).nth(3)).toContainText('Alpha');
  // copy a slide and paste it into another deck
  await strip(page).nth(3).locator('.sl-strip-more').click();
  await page.getByRole('menuitem', { name: 'Copy' }).click();
  await page.click('.sl-back');
  await newDeck(page, 'Deck B');
  await page.click('.sl-paste-slides');
  await expect(strip(page)).toHaveCount(2);
  await expect(stage(page)).toContainText('Alpha');
  expect(errors).toEqual([]);
});

test('slides: pictures — add, resize, alt text, delete; they come back after a reload', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'Pictures');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Our garden');
  await pickWith(page, () => page.click('[data-a="add-image"]'), { name: 'garden.png', mimeType: 'image/png', buffer: PNG });
  const fig = stage(page).locator('.sl-img');
  await expect(fig).toHaveCount(1);
  await expect(fig.locator('img')).toHaveAttribute('src', /^blob:/);
  await expect(page.locator('.sl-tb-image')).toBeVisible();
  await page.locator('[data-size="l"]').click();
  await expect(stage(page).locator('.sl-img.size-l')).toHaveCount(1);
  await page.click('[data-a="alt"]');
  await page.locator('.sl-dialog input').fill('Tomatoes in the school garden');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(stage(page).locator('.sl-img img')).toHaveAttribute('alt', 'Tomatoes in the school garden');
  await page.waitForTimeout(800);
  await page.reload();
  await expect(stage(page).locator('.sl-img img')).toHaveAttribute('src', /^blob:/);
  await expect(stage(page).locator('.sl-img img')).toHaveAttribute('alt', 'Tomatoes in the school garden');
  await stage(page).locator('.sl-img').click();
  await page.click('[data-a="delete-block"]');
  await expect(stage(page).locator('.sl-img')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('slides: a PowerPoint opens with its text, lists, pictures, table and speaker notes', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await pickWith(page, () => page.click('.sl-gal-actions .sl-import'), PPTX);
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('.sl-toast')).toContainText('Opened 4 slides');
  await expect(page.locator('.sl-toast')).toContainText('1 chart');
  await expect(strip(page)).toHaveCount(4);
  await expect(page.locator('.sl-deck-title')).toHaveValue('water-cycle');
  // 4:3, like the file
  await expect(stage(page)).toHaveClass(/fmt-slides4/);
  await expect(stage(page).locator('h1')).toHaveText('The Water Cycle');
  await expect(stage(page).locator('p')).toHaveText('Science, grade 4');
  await strip(page).nth(1).click();
  await expect(stage(page).locator('h2')).toHaveText('Four stages');
  await expect(stage(page).locator('.ProseMirror > ul > li')).toHaveCount(4);
  await expect(stage(page).locator('ul ul li')).toHaveText('The sun warms the water');
  await page.click('[data-a="notes"]');
  await expect(page.locator('.sl-notes-text')).toHaveValue('Ask: where does rain come from?');
  await strip(page).nth(2).click();
  await expect(stage(page).locator('.sl-img img')).toHaveAttribute('src', /^blob:/);
  await strip(page).nth(3).click();
  await expect(stage(page)).toContainText('March');
  await expect(stage(page)).toContainText('Rain (mm)');
  expect(errors).toEqual([]);
});

test('slides: Back up everything, then Restore into a fresh browser, pictures included', async ({ browser }) => {
  const a = await browser.newContext({ acceptDownloads: true });
  const p = await a.newPage();
  const errors = watch(p);
  await p.goto(URL);
  await newDeck(p, 'Field trip');
  await p.click('[data-a="add-slide"]');
  await p.keyboard.type('What to bring');
  await pickWith(p, () => p.click('[data-a="add-image"]'), { name: 'bus.png', mimeType: 'image/png', buffer: PNG });
  await expect(p.locator('.sl-saved')).toHaveText('Saved');
  await p.click('.sl-back');
  const dl = p.waitForEvent('download');
  await p.click('.sl-gal-tools .sl-backup');
  const file = await (await dl).path();
  expect((await dl).suggestedFilename()).toMatch(/^classmap-slides-backup-\d{4}-\d\d-\d\d\.cmslides$/);

  const b = await browser.newContext();
  const q = await b.newPage();
  await q.goto(URL);
  await pickWith(q, () => q.click('.sl-gal-tools .sl-restore'), { name: 'backup.cmslides', mimeType: 'application/octet-stream', buffer: readFileSync(file) });
  await q.click('.sl-dialog .sl-btn-primary');
  await expect(q.locator('.sl-card')).toHaveCount(1);
  await q.locator('.sl-card-open').click();
  await strip(q).nth(1).click();
  await expect(stage(q)).toContainText('What to bring');
  await expect(stage(q).locator('.sl-img img')).toHaveAttribute('src', /^blob:/);
  expect(errors).toEqual([]);
  await a.close(); await b.close();
});

test('slides: present mode — keys, the counter, Esc goes back to the same slide', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'Talk');
  for (const w of ['One', 'Two']) { await page.click('[data-a="add-slide"]'); await page.keyboard.type(w); }
  await strip(page).first().click();
  await page.click('.sl-present-btn-top');
  const pr = page.locator('.sl-present');
  await expect(pr).toBeVisible();
  await expect(page.locator('.sl-present-count')).toHaveText('1 of 3');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect(page.locator('.sl-present-count')).toHaveText('3 of 3');
  await expect(pr.locator('.sl-slide')).toContainText('Two');
  await page.keyboard.press('PageUp');
  await expect(page.locator('.sl-present-count')).toHaveText('2 of 3');
  await page.keyboard.press('Escape');
  await expect(pr).toHaveCount(0);
  await expect(strip(page).nth(1)).toHaveClass(/current/);
  expect(errors).toEqual([]);
});

test('slides: folders, tags and search in Your decks', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'Volcanoes');
  await page.click('.sl-back');
  await newDeck(page, 'Poetry week');
  await page.click('.sl-back');
  // a folder for one deck
  await page.locator('.sl-card', { hasText: 'Volcanoes' }).locator('.sl-card-more').click();
  await page.getByRole('menuitem', { name: 'Move to folder…' }).click();
  await page.locator('.sl-dialog select').selectOption('__new');
  await page.locator('.sl-dialog input').fill('Science');
  await page.click('.sl-dialog .sl-btn-primary');
  await page.locator('.sl-folder-open', { hasText: 'Science' }).click();
  await expect(page.locator('.sl-card')).toHaveCount(1);
  await page.locator('.sl-folder-open').first().click();
  // tags
  await page.locator('.sl-card', { hasText: 'Poetry week' }).locator('.sl-card-more').click();
  await page.getByRole('menuitem', { name: 'Tags…' }).click();
  await page.locator('.sl-dialog input').fill('ela, unit 2');
  await page.click('.sl-dialog .sl-btn-primary');
  await page.locator('.sl-tag', { hasText: 'ela' }).click();
  await expect(page.locator('.sl-card')).toHaveCount(1);
  await expect(page.locator('.sl-card')).toContainText('Poetry week');
  await page.locator('.sl-tag', { hasText: 'ela' }).click();
  // search finds words inside the slides too
  await page.fill('.sl-search input', 'volc');
  await expect(page.locator('.sl-card')).toHaveCount(1);
  await page.fill('.sl-search input', 'nothing like this');
  await expect(page.locator('.sl-empty-msg')).toBeVisible();
  expect(errors).toEqual([]);
});

test('slides: the Spanish interface has no English left', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await page.goto(URL);
  await expect(page.locator('h1')).toHaveText('Tus presentaciones');
  await page.click('.sl-gal-actions .sl-new');
  await expect(page.locator('.sl-dialog')).toContainText('Tamaño de diapositiva');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(page.locator('.sl-present-btn-top')).toContainText('Presentar');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Hola');
  await strip(page).nth(1).locator('.sl-strip-more').click();
  await expect(page.getByRole('menuitem', { name: 'Eliminar diapositiva' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.click('.sl-deck-more');
  await page.keyboard.press('Escape');
  await page.click('.sl-present-btn-top');
  await expect(page.locator('.sl-present-count')).toHaveText('2 de 2');
  await page.keyboard.press('Escape');
  await page.click('.sl-back');
  await page.locator('.sl-card-more').click();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
  expect(errors).toEqual([]);
});

test('slides: typing and adding slides on an iPad-size touch screen', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'iPad deck');
  await expect(page.locator('[data-a="add-camera"]')).toBeVisible();
  await page.locator('[data-a="add-slide"]').tap();
  await page.keyboard.type('Typed on a tablet');
  await expect(stage(page).locator('h2')).toHaveText('Typed on a tablet');
  // the slide fits the screen
  const box = await page.locator('.sl-stage-inner').boundingBox();
  expect(box.width).toBeLessThanOrEqual(820);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('slides: opens offline after a first visit (built site)', async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const base = 'http://127.0.0.1:8799/slides/';
  await page.goto(base);
  await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15000 }).catch(() => {});
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 15000 });
  await newDeck(page, 'Offline deck');
  await page.click('.sl-back');
  await page.waitForTimeout(500);
  await ctx.setOffline(true);
  await page.reload();
  await expect(page.locator('.sl-card')).toContainText('Offline deck');
  await page.locator('.sl-card-open').click();
  await expect(page.locator('#editor')).toBeVisible();
  await ctx.setOffline(false);
  await ctx.close();
});

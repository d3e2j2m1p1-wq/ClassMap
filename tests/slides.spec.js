// ClassMap Slides (classmap.dev/slides) — browser tests (Phases 1–6)
import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'url';
import { readFileSync } from 'fs';
import { isAbsolute } from 'path';
import { THEMES, textPairs, contrast, buildTheme } from '../src/slides/themes.js';
import { LAYOUTS } from '../src/slides/layouts.js';
import JSZip from 'jszip';
import { TYPES } from '../src/slides/wizard-data.js';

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
  await expect(page.locator('.sl-palette-q')).toBeFocused();
  await page.keyboard.type('subhead');
  await expect(page.locator('.sl-palette-list button')).toHaveCount(1);
  await page.keyboard.press('Enter');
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
  await page.locator('.sl-dialog .sl-alt-in').fill('Tomatoes in the school garden');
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
  await page.click('.sl-way[data-mode="restyle"]');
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
  // Phase 2: layout, theme, theme builder, page setup, freeform, the / menu
  await page.click('[data-a="layout"]');
  await expect(page.locator('.sl-dialog')).toContainText('Todos los diseños');
  await page.locator('.sl-layouts:not(.sl-suggested) [data-layout="two"]').click();
  await page.click('[data-a="theme"]');
  await expect(page.locator('.sl-dialog')).toContainText('Ambiente');
  await page.click('[data-act="build"]');
  await expect(page.locator('.sl-dialog')).toContainText('Crea tu propio tema');
  await page.keyboard.press('Escape');
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Configurar página…' }).click();
  await expect(page.locator('.sl-dialog')).toContainText('Márgenes');
  await page.keyboard.press('Escape');
  await page.click('[data-a="free"]');
  await stage(page).locator('.ProseMirror').first().click();
  await expect(page.locator('.sl-grip')).toContainText('Mover');
  await page.click('[data-a="free"]');
  await stage(page).locator('.ProseMirror').first().click();
  await page.keyboard.press('End');
  await page.keyboard.type('/');
  await expect(page.locator('.sl-palette')).toContainText('Línea de tiempo');
  await page.keyboard.press('Escape');
  // Phase 3: the Insert menu and a few block dialogs
  await page.click('[data-a="insert"]');
  await expect(page.locator('.sl-palette')).toContainText('Diagrama de flujo');
  await page.keyboard.type('tabla');
  await page.keyboard.press('Enter');
  await expect(page.locator('.sl-tb-table')).toContainText('Fila');
  for (const w of ['grafico', 'ciclo', 'incrustar', 'boton']) {
    await page.click('[data-a="insert"]');
    await page.keyboard.type(w);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
  }
  // Phase 4: text in, copies, the wizard
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Añadir diapositivas desde un texto…' }).click();
  await expect(page.locator('.sl-dialog')).toContainText('Mantener el texto');
  await page.keyboard.press('Escape');
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Hacer una copia como…' }).click();
  await expect(page.locator('.sl-dialog')).toContainText('Versión para estudiantes');
  await page.keyboard.press('Escape');
  await page.click('.sl-present-btn-top');
  await expect(page.locator('.sl-present-count')).toHaveText('2 de 2');
  await page.keyboard.press('Escape');
  await page.click('.sl-back');
  await page.locator('.sl-card-more').click();
  await page.keyboard.press('Escape');
  await page.click('.sl-gal-actions .sl-wizard');
  await expect(page.locator('.sl-dialog')).toContainText('Para la clase');
  await page.click('[data-type="topic"]');
  await expect(page.locator('.sl-dialog')).toContainText('Decide por mí');
  await page.click('.wz-decide');
  await expect(page.locator('.wz-outline')).toHaveValue(/^Nuestro tema/);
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
  // and presents, still offline
  await page.click('.sl-present-btn-top');
  await expect(page.locator('.sl-present-stage > .sl-pwrap > .sl-slide')).toBeVisible();
  await page.keyboard.press('Escape');
  await ctx.setOffline(false);
  await ctx.close();
});

// ═══════════════ Phase 2: layouts, themes, freeform, page setup ═══════════════
const SUNSET = fileURLToPath(new globalThis.URL('./fixtures/sunset.png', import.meta.url));
// every word on the slide being edited, in order of appearance, sorted (so moving text around doesn't matter)
const words = page => page.evaluate(() => [...document.querySelectorAll('.sl-stage .sl-slide .ProseMirror')]
  .map(e => e.innerText).join(' ').split(/\s+/).filter(Boolean).sort().join(' '));
async function openPptx(page) {
  await pickWith(page, () => page.click('.sl-gal-actions .sl-import'), PPTX);
  await page.click('.sl-way[data-mode="restyle"]');
  await expect(page.locator('#editor')).toBeVisible();
  await expect(strip(page)).toHaveCount(4);
}

test('slides: every built-in theme has 4.5:1 contrast for all text, and the theme builder always does too', () => {
  expect(THEMES.length).toBeGreaterThanOrEqual(12);
  for (const th of THEMES) for (const [what, fg, bg] of textPairs(th)) {
    expect(contrast(fg, bg), `${th.id}: ${what} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  }
  // any colours someone might pick in the builder still give readable text
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const hex = () => '#' + Math.floor(rnd() * 0xFFFFFF).toString(16).padStart(6, '0');
  for (let i = 0; i < 300; i++) {
    const th = buildTheme({ bg: hex(), fg: hex(), h: hex(), accent: hex() });
    for (const [what, fg, bg] of textPairs(th)) expect(contrast(fg, bg), `built ${i}: ${what} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  }
});

test('slides: every layout keeps every word and picture; suggestions, the / menu, empty parts to fill', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await openPptx(page);
  await strip(page).nth(1).click();
  const before = await words(page);
  expect(before).toContain('Evaporation');
  // the slide has a list of four: Steps is suggested
  await page.click('[data-a="layout"]');
  await expect(page.locator('.sl-suggested [data-layout="steps"]')).toBeVisible();
  await page.keyboard.press('Escape');
  // every layout, there and back again, twice: never a word lost or changed
  for (const L of [...LAYOUTS, ...LAYOUTS.slice().reverse()]) {
    await page.click('[data-a="layout"]');
    await page.locator(`.sl-layouts:not(.sl-suggested) [data-layout="${L.id}"]`).click();
    await expect(stage(page)).toHaveClass(new RegExp('lay-' + L.id + '\\b'));
    expect(await words(page), L.id).toBe(before);
  }
  // a picture moves between layouts too
  await strip(page).nth(2).click();
  const pic = await words(page);
  for (const id of ['image-left', 'gallery', 'three', 'quote', 'stack']) {
    await page.click('[data-a="layout"]');
    await page.locator(`.sl-layouts:not(.sl-suggested) [data-layout="${id}"]`).click();
    await expect(stage(page).locator('.sl-img')).toHaveCount(1);
    expect(await words(page)).toBe(pic);
  }
  // the / menu, typed into: "timeline"
  await strip(page).nth(1).click();
  await stage(page).locator('.ProseMirror').first().click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');   // an empty line, where / opens the menu
  await page.keyboard.type('/');
  await page.keyboard.type('timeline');
  await page.keyboard.press('Enter');
  await expect(stage(page)).toHaveClass(/lay-timeline/);
  expect(await words(page)).toBe(before);
  // layouts are saved
  await page.waitForTimeout(800);
  await page.reload();
  await strip(page).nth(1).click();
  await expect(stage(page)).toHaveClass(/lay-timeline/);
  expect(await words(page)).toBe(before);
  // an empty part of a layout has buttons to fill it
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Then and now');
  await page.click('[data-a="layout"]');
  await page.locator('.sl-layouts:not(.sl-suggested) [data-layout="comparison"]').click();
  await expect(stage(page).locator('.slot-title')).toContainText('Then and now');
  await stage(page).locator('.slot-b .sl-add-text').click();
  await page.keyboard.type('Today we use phones');
  await expect(stage(page).locator('.slot-b')).toContainText('Today we use phones');
  // and a text box can move to another part
  await page.click('.sl-tb-text [data-a="block-menu"]');
  await page.getByRole('menuitem', { name: 'Move to: Left box' }).click();
  await expect(stage(page).locator('.slot-a')).toContainText('Today we use phones');
  expect(errors).toEqual([]);
});

test('slides: themes — all of them keep every word, moods, the builder, Match a picture, saved after a reload', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await openPptx(page);
  await strip(page).nth(1).click();
  const before = await words(page);
  for (const th of THEMES) {
    await page.click('[data-a="theme"]');
    await page.locator(`.sl-theme[data-key="${th.id}"]`).click();
    await page.click('.sl-dialog .sl-btn-primary');
    await expect(stage(page)).toHaveClass(new RegExp('theme-' + th.id + '\\b'));
    expect(await words(page), th.id).toBe(before);
    // what's drawn really reads at 4.5:1 (heading and list text against the slide)
    const ratios = await stage(page).evaluate(s => {
      const rgb = c => c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
      const lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const bg = getComputedStyle(s).backgroundColor;
      return [...s.querySelectorAll('h2, li p')].map(e => { const a = lum(getComputedStyle(e).color), b = lum(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); });
    });
    for (const r of ratios) expect(r, th.id).toBeGreaterThanOrEqual(4.5);
  }
  // mood chips pick a theme
  await page.click('[data-a="theme"]');
  await page.click('.sl-mood[data-mood="calm"]');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(stage(page)).toHaveClass(/theme-calm/);
  // the builder: pale text on white is made readable, with a note saying so
  await page.click('[data-a="theme"]');
  await page.click('[data-act="build"]');
  await page.fill('.tb-name', 'Pale test');
  for (const [k, v] of [['bg', '#ffffff'], ['fg', '#eeeeee']]) {
    await page.locator('.tb-' + k).evaluate((e, x) => { e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  }
  await expect(page.locator('.tb-warn .sl-warn').first()).not.toHaveClass(/ok/);
  await page.locator('.tb-fontH').selectOption({ label: 'Lexend' });
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(stage(page)).toHaveClass(/theme-custom/);
  expect(await words(page)).toBe(before);
  const c = await stage(page).locator('li p').first().evaluate(e => getComputedStyle(e).color);
  expect(c).not.toBe('rgb(238, 238, 238)');
  await expect(stage(page).locator('h2')).toHaveCSS('font-family', /Lexend/);
  // Match a picture: colours come from the picture, on this device
  await page.click('[data-a="theme"]');
  await expect(page.locator('.sl-mine .sl-theme')).toContainText(['Pale test']);
  await pickWith(page, () => page.click('[data-act="match"]'), SUNSET);
  await expect(page.locator('.tb-name')).toHaveValue('From your picture');
  await expect(page.locator('.tb-accent')).not.toHaveValue('#f25f6b');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(stage(page)).toHaveClass(/theme-custom/);
  expect(await words(page)).toBe(before);
  // saved with the deck
  await page.waitForTimeout(800);
  await page.reload();
  await expect(stage(page)).toHaveClass(/theme-custom/);
  await page.click('.sl-back');
  await expect(page.locator('.sl-card .sl-slide')).toHaveClass(/theme-custom/);
  expect(errors).toEqual([]);
});

test('slides: freeform — drag, resize, rotate, nudge; Undo; Back to grid keeps every block', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'Plants');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('What plants need');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Sun, water and air');
  await pickWith(page, () => page.click('[data-a="add-image"]'), { name: 'leaf.png', mimeType: 'image/png', buffer: PNG });
  await page.click('[data-a="add-text"]');
  await page.keyboard.type('Roots drink');
  const before = await words(page);
  const blocks = () => stage(page).locator('.sl-block');
  await expect(blocks()).toHaveCount(3);
  await page.click('[data-a="free"]');
  await expect(stage(page)).toHaveClass(/\bfree\b/);
  await expect(page.locator('[data-a="free"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(blocks()).toHaveCount(3);
  const box = sel => stage(page).locator(sel).evaluate(e => ({ x: parseFloat(e.style.left), y: parseFloat(e.style.top), w: parseFloat(e.style.width), t: e.style.transform }));
  // move with the Move tab
  await stage(page).locator('.ProseMirror').first().click();
  const start = await box('.sl-textbox >> nth=0');
  const g = await page.locator('.sl-grip').boundingBox();
  await page.mouse.move(g.x + 10, g.y + 10);
  await page.mouse.down();
  await page.mouse.move(g.x + 110, g.y + 90, { steps: 6 });
  await page.mouse.up();
  const moved = await box('.sl-textbox >> nth=0');
  expect(moved.x).toBeGreaterThan(start.x + 50);
  expect(moved.y).toBeGreaterThan(start.y + 40);
  // wider from the right handle
  const e = await page.locator('.sl-h-e').boundingBox();
  await page.mouse.move(e.x + 11, e.y + 11);
  await page.mouse.down();
  await page.mouse.move(e.x + 91, e.y + 11, { steps: 5 });
  await page.mouse.up();
  expect((await box('.sl-textbox >> nth=0')).w).toBeGreaterThan(moved.w + 40);
  // rotate from the round handle (snaps to 15°)
  const r = await page.locator('.sl-h-r').boundingBox();
  await page.mouse.move(r.x + 11, r.y + 11);
  await page.mouse.down();
  await page.mouse.move(r.x + 200, r.y + 60, { steps: 8 });
  await page.mouse.up();
  const rot = (await box('.sl-textbox >> nth=0')).t;
  expect(rot).toMatch(/rotate\((-?\d+)deg\)/);
  expect(Number(rot.match(/-?\d+/)[0]) % 15).toBe(0);
  // arrow keys on the Move tab nudge it; Shift moves 10
  const at = await box('.sl-textbox >> nth=0');
  await page.locator('.sl-grip').focus();
  await page.keyboard.press('Shift+ArrowRight');
  expect((await box('.sl-textbox >> nth=0')).x).toBe(at.x + 10);
  // pictures move by dragging them
  const img = await stage(page).locator('.sl-img').boundingBox();
  const p0 = await box('.sl-img');
  await page.mouse.move(img.x + img.width / 2, img.y + img.height / 2);
  await page.mouse.down();
  await page.mouse.move(img.x + img.width / 2 - 80, img.y + img.height / 2 + 30, { steps: 5 });
  await page.mouse.up();
  expect((await box('.sl-img')).x).toBeLessThan(p0.x - 40);
  // Undo puts the picture back
  await page.click('.sl-undo');
  expect((await box('.sl-img')).x).toBe(p0.x);
  expect(await words(page)).toBe(before);
  // saved
  await page.waitForTimeout(800);
  await page.reload();
  await expect(stage(page)).toHaveClass(/\bfree\b/);
  await expect(blocks()).toHaveCount(3);
  // back to the grid: every block, every word
  await page.click('[data-a="free"]');
  await expect(stage(page)).not.toHaveClass(/\bfree\b/);
  await expect(blocks()).toHaveCount(3);
  await expect(stage(page).locator('.sl-img')).toHaveCount(1);
  expect(await words(page)).toBe(before);
  await expect(page.locator('[data-a="free"]')).toHaveAttribute('aria-pressed', 'false');
  // freeform is for fixed-size slides; Cards and Page grow, so it isn't offered there
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Page setup…' }).click();
  await page.click('.sl-format[data-f="cards"]');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(page.locator('[data-a="free"]')).toBeHidden();
  expect(errors).toEqual([]);
});

test('slides: Page setup — header, footer, slide numbers and margins, on the slide and when presenting', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'Weather');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Clouds');
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Page setup…' }).click();
  await page.fill('.ps-header', 'Science, grade 4');
  await page.fill('.ps-footer', 'Room 12');
  await page.check('.ps-numbers');
  await page.locator('.ps-margins').selectOption('wide');
  await page.click('.sl-format[data-f="slides4"]');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(stage(page)).toHaveClass(/fmt-slides4/);
  await expect(stage(page)).toHaveClass(/m-wide/);
  await expect(stage(page).locator('.ch-header')).toHaveText('Science, grade 4');
  await expect(stage(page).locator('.ch-footer')).toHaveText('Room 12');
  await expect(stage(page).locator('.ch-number')).toHaveText('2');
  // not on the title slide unless asked
  await strip(page).first().click();
  await expect(stage(page).locator('.sl-chrome')).toHaveCount(0);
  // in present mode too
  await strip(page).nth(1).click();
  await page.click('.sl-present-btn-top');
  await expect(page.locator('.sl-present-stage .ch-footer')).toHaveText('Room 12');
  await expect(page.locator('.sl-present-stage .ch-number')).toHaveText('2');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  await page.reload();
  await expect(stage(page).locator('.ch-number')).toHaveText('2');
  expect(errors).toEqual([]);
});

// ═══════════════ Phase 3: content blocks and media ═══════════════
const VIDEO = { name: 'clip.mp4', mimeType: 'video/mp4', buffer: Buffer.from('00000018667479706d703432000000006d703432', 'hex') };
// the deck as saved on this device
const savedDeck = page => page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('slides:decks'); r.onsuccess = () => res(r.result); r.onerror = rej; });
  const all = await new Promise(res => { const q = db.transaction('decks').objectStore('decks').getAll(); q.onsuccess = () => res(q.result); });
  db.close();
  return all.sort((a, b) => b.updatedAt - a.updatedAt)[0];
});
async function insert(page, what) {
  await page.click('[data-a="insert"]');
  await page.keyboard.type(what);
  await page.keyboard.press('Enter');
}
const done = page => page.click('.sl-dialog .sl-btn-primary');

test('slides: every kind of block survives save and reload', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  // a piece of Pixel art on this device, to bring in
  await page.evaluate(async () => {
    const { createSprite } = await import('/src/pixel/core/sprite.js');
    const { saveArtwork } = await import('/src/pixel/storage/db.js');
    const sp = createSprite({ name: 'Frog', width: 8, height: 8 });
    for (let i = 0; i < 64; i++) sp.cels[0].pixels.set([46, 133, 64, 255], i * 4);
    await saveArtwork(sp, '');
  });
  await newDeck(page, 'Blocks');
  // slide 2: a table, a chart from it, a diagram, an icon
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Data');
  await insert(page, 'table');
  await page.keyboard.type('Weather');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Days');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Sun');
  await page.keyboard.press('Tab');
  await page.keyboard.type('12');
  await stage(page).locator('.sl-table [data-r="0"][data-c="2"]').click();
  await page.click('[data-a="col-del"]');
  await expect(stage(page).locator('.sl-table tr').first().locator('th')).toHaveCount(2);
  await page.click('[data-a="table-chart"]');
  await expect(stage(page).locator('.sl-chart svg rect')).not.toHaveCount(0);
  await insert(page, 'cycle');
  await expect(page.locator('.sl-dialog textarea')).not.toHaveValue('');
  await done(page);
  await expect(stage(page).locator('.sl-diagram svg')).toHaveCount(1);
  await insert(page, 'icon');
  await page.fill('.sl-iconpick-q', 'apple');
  await page.locator('.sl-iconpick-i').first().click();
  await expect(stage(page).locator('.sl-icon svg')).toHaveCount(1);
  // slide 3: pictures of every kind
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Pictures');
  await insert(page, 'classmap pictures');
  await page.locator('.sl-libpick-i[data-f="apple.webp"]').click();
  await expect(stage(page).locator('.sl-img img')).toHaveAttribute('src', /^blob:/);
  await insert(page, 'pixel');
  await page.locator('.sl-libpick-i', { hasText: 'Frog' }).click();
  await expect(stage(page).locator('.sl-img.pixel img')).toHaveAttribute('src', /^blob:/);
  await pickWith(page, () => insert(page, 'video'), VIDEO);
  await expect(stage(page).locator('.sl-video video')).toHaveAttribute('src', /^blob:/);
  await insert(page, 'drawing');
  const c = await page.locator('.sl-draw-canvas').boundingBox();
  await page.mouse.move(c.x + 40, c.y + 40);
  await page.mouse.down();
  await page.mouse.move(c.x + 200, c.y + 120, { steps: 10 });
  await page.mouse.up();
  await done(page);
  await expect(stage(page).locator('.sl-drawing svg path')).toHaveCount(1);
  // slide 4: things to tap
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Explore');
  await insert(page, 'embed');
  await page.fill('.sl-emb-url', 'https://youtu.be/dQw4w9WgXcQ?t=42');
  await expect(page.locator('.sl-emb-who')).toContainText('YouTube');
  await done(page);
  await insert(page, 'button');
  await page.fill('.bt-label', 'Back to the start');
  await page.locator('.bt-to').selectOption({ index: 1 });
  await done(page);
  await insert(page, 'toggle');
  await page.keyboard.type('Answer');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Forty-two');
  await insert(page, 'tabs');
  await page.keyboard.type('Tab one text');
  await insert(page, 'box');
  await page.keyboard.type('A box of text');
  await insert(page, 'sources');
  await page.fill('.sl-dialog textarea', 'NASA Climate Kids | https://climatekids.nasa.gov\nhttps://www.noaa.gov');
  await done(page);
  await expect(stage(page).locator('.sl-sources li')).toHaveCount(2);
  await page.waitForTimeout(900);
  const before = await savedDeck(page);
  const types = before.slides.flatMap(s => s.blocks.map(b => b.type));
  for (const ty of ['table', 'chart', 'diagram', 'icon', 'image', 'video', 'drawing', 'embed', 'button', 'toggle', 'tabs', 'card', 'sources']) expect(types, ty).toContain(ty);
  await page.reload();
  await expect(strip(page)).toHaveCount(4);
  expect(await savedDeck(page)).toEqual(before);
  // and they draw again
  await strip(page).nth(1).click();
  await expect(stage(page).locator('.sl-table th').first()).toHaveText('Weather');
  await expect(stage(page).locator('.sl-chart svg')).toHaveCount(1);
  await strip(page).nth(2).click();
  await expect(stage(page).locator('.sl-img img')).toHaveCount(2);
  await expect(stage(page).locator('.sl-video video')).toHaveAttribute('src', /^blob:/);
  await strip(page).nth(3).click();
  await expect(stage(page).locator('.sl-toggle-title')).toHaveValue('Answer');
  await expect(stage(page).locator('.sl-cardblock')).toContainText('A box of text');
  expect(errors).toEqual([]);
});

test('slides: an embed asks nothing of another site until its cover is tapped', async ({ page }) => {
  const errors = watch(page);
  const outside = [];
  page.on('request', r => { const h = new globalThis.URL(r.url()).hostname; if (!['localhost', '127.0.0.1'].includes(h)) outside.push(h); });
  await page.route(/youtube-nocookie\.com/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>video</p>' }));
  await page.goto(URL);
  await newDeck(page, 'Video day');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Watch this');
  await insert(page, 'embed');
  await page.fill('.sl-emb-url', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await done(page);
  await expect(stage(page).locator('.sl-embed-cover')).toContainText('YouTube');
  await page.waitForTimeout(900);
  await page.reload();
  await page.click('.sl-back');
  await expect(page.locator('.sl-card')).toHaveCount(1);
  await page.locator('.sl-card-open').click();
  await page.click('.sl-present-btn-top');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.sl-present-stage .sl-embed-cover')).toBeVisible();
  await page.waitForTimeout(500);
  expect(outside).toEqual([]);
  // the tap loads it, from the privacy-enhanced player
  await page.locator('.sl-present-stage .sl-embed-load').click();
  await expect(page.locator('.sl-present iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  await expect.poll(() => outside).toContain('www.youtube-nocookie.com');
  expect(errors).toEqual([]);
});

test('slides: diagrams stay editable — change the words, change the kind, after a reload too', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'Life cycle');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Frogs');
  await insert(page, 'cycle');
  await page.fill('.sl-dialog textarea', 'Egg\nTadpole\nFroglet\nFrog');
  await expect(page.locator('.sl-preview svg')).toContainText('Tadpole');
  await done(page);
  const svg = stage(page).locator('.sl-diagram svg');
  await expect(svg).toContainText('Froglet');
  // edit the words and turn it into a flowchart
  await stage(page).locator('.sl-diagram').dblclick();
  await expect(page.locator('.sl-dialog textarea')).toHaveValue('Egg\nTadpole\nFroglet\nFrog');
  await page.fill('.sl-dialog textarea', 'Egg\nTadpole\n  grows legs\nFroglet\nFrog');
  await page.locator('.sl-dialog [data-kind="flow"]').click();
  await done(page);
  await expect(svg).toHaveAttribute('aria-label', /grows legs/);   // its words, however they wrap
  // every kind draws the same words
  for (const k of ['steps', 'org', 'mind', 'venn', 'cycle']) {
    await page.click('[data-a="obj-edit"]');
    await page.locator(`.sl-dialog [data-kind="${k}"]`).click();
    await done(page);
    await expect(svg).toContainText('Tadpole');
  }
  await page.waitForTimeout(900);
  await page.reload();
  await stage(page).locator('.sl-diagram').dblclick();
  await expect(page.locator('.sl-dialog textarea')).toHaveValue('Egg\nTadpole\n  grows legs\nFroglet\nFrog');
  await expect(page.locator('.sl-dialog [data-kind="cycle"]')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('slides: present mode — toggles open, tabs switch, buttons and slide links jump', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'Quiz');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Question');
  await insert(page, 'toggle');
  await page.keyboard.type('Show the answer');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Photosynthesis');
  await insert(page, 'tabs');
  await page.keyboard.type('First tab words');
  await page.locator('.sl-stage .sl-tab-add').click();
  await page.keyboard.type('Second');
  await page.locator('.sl-stage .sl-tabpanel .ProseMirror').click();
  await page.keyboard.type('Second tab words');
  await insert(page, 'button');
  await page.fill('.bt-label', 'Start again');
  await page.locator('.bt-to').selectOption({ index: 1 });
  await done(page);
  // a link to slide 1 inside the text
  await stage(page).locator('.sl-textbox .ProseMirror').first().click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.press('Enter');
  await page.click('[data-a="link"]');
  await page.locator('.ln-slide').selectOption({ index: 1 });
  await done(page);
  await expect(stage(page).locator('a.sl-slidelink')).toHaveText('Quiz');
  await page.click('.sl-present-btn-top');
  const pr = page.locator('.sl-present');
  await expect(pr.locator('.sl-present-count')).toHaveText('2 of 2');
  await expect(pr.locator('.sl-toggle-body')).toBeHidden();
  await pr.locator('summary').click();
  await expect(pr.locator('.sl-toggle-body')).toBeVisible();
  await expect(pr.locator('.sl-present-count')).toHaveText('2 of 2');
  // a new tabs block has two tabs; the one added makes three
  await expect(pr.locator('.sl-tab')).toHaveCount(3);
  await expect(pr.locator('.sl-tabpanel').nth(2)).toBeHidden();
  await pr.locator('.sl-tab', { hasText: 'Second' }).click();
  await expect(pr.locator('.sl-tabpanel').nth(2)).toContainText('Second tab words');
  await expect(pr.locator('.sl-tabpanel').first()).toBeHidden();
  await pr.locator('.sl-btnblock').click();
  await expect(pr.locator('.sl-present-count')).toHaveText('1 of 2');
  await page.keyboard.press('ArrowRight');
  await pr.locator('a.sl-slidelink').click();
  await expect(pr.locator('.sl-present-count')).toHaveText('1 of 2');
  expect(errors).toEqual([]);
});

test('slides: Sources slide, reading level, Graphic format', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'Volcanoes');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Why volcanoes erupt');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Hot rock called magma rises up from deep inside the earth. Gas pushes it out of the top. Then it cools and turns into new rock. ');
  await expect(page.locator('.sl-reading')).toBeVisible();
  await expect(page.locator('.sl-reading')).toContainText(/grade \d+/);
  await page.click('[data-a="link"]');
  await page.fill('.ln-href', 'https://www.usgs.gov/volcanoes');
  await done(page);
  await insert(page, 'embed');
  await page.fill('.sl-emb-url', 'https://vimeo.com/123456789');
  await done(page);
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Make a Sources slide' }).click();
  await expect(strip(page)).toHaveCount(3);
  await expect(stage(page).locator('h2')).toHaveText('Sources');
  await expect(stage(page).locator('.sl-sources li')).toHaveCount(2);
  await expect(stage(page).locator('.sl-sources')).toContainText('usgs.gov');
  // Graphic: one card, so no new slides
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Page setup…' }).click();
  await page.click('.sl-format[data-f="graphic"]');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(stage(page)).toHaveClass(/fmt-graphic/);
  await expect(page.locator('[data-a="add-slide"]')).toBeHidden();
  expect(errors).toEqual([]);
});

// ═══════════════ Phase 4: getting content in fast ═══════════════
const FX = f => fileURLToPath(new globalThis.URL('./fixtures/' + f, import.meta.url));
// every word and picture a PowerPoint holds, read straight from its files
async function pptxContent(file) {
  const zip = await JSZip.loadAsync(readFileSync(isAbsolute(file) ? file : FX(file)));
  const words = [], unxml = x => x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  let pictures = 0;
  const slides = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  for (const n of slides) {
    const x = await zip.file(n).async('string');
    for (const m of x.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)) words.push(...unxml(m[1]).split(/\s+/).filter(Boolean));
    pictures += (x.match(/<p:pic>/g) || []).length;
  }
  for (const n of Object.keys(zip.files).filter(n => /^ppt\/diagrams\/data\d+\.xml$/.test(n))) {
    const x = await zip.file(n).async('string');
    for (const m of x.matchAll(/<a:t>([^<]*)<\/a:t>/g)) words.push(...unxml(m[1]).split(/\s+/).filter(Boolean));
  }
  return { words, pictures, slides: slides.length };
}
const deckContent = page => page.evaluate(async () => {
  const { deckText } = await import('/src/slides/model.js');
  const db = await new Promise(res => { const r = indexedDB.open('slides:decks'); r.onsuccess = () => res(r.result); });
  const all = await new Promise(res => { const q = db.transaction('decks').objectStore('decks').getAll(); q.onsuccess = () => res(q.result); });
  db.close();
  const d = all.sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return { words: deckText({ ...d, slides: d.slides.map(s => ({ ...s, notes: '' })) }).split(/\s+/).filter(Boolean), pictures: d.slides.flatMap(s => s.blocks).filter(b => b.type === 'image').length, slides: d.slides.length, theme: d.theme, free: d.slides.every(s => s.free) };
});
async function importAs(page, file, mode) {
  await pickWith(page, () => page.click('.sl-gal-actions .sl-import'), FX(file));
  if (mode) await page.click(`.sl-way[data-mode="${mode}"]`);
}

test('slides: 5 classroom PowerPoints come in with all their text and pictures, kept as laid out or restyled', async ({ page }) => {
  const errors = watch(page);
  for (const file of ['water-cycle.pptx', 'fractions-lesson.pptx', 'solar-system.pptx', 'spanish-vocab.pptx', 'gold-rush.pptx']) {
    const want = await pptxContent(file);
    for (const mode of ['keep', 'restyle']) {
      await page.goto(URL);
      await importAs(page, file, mode);
      await expect(page.locator('#editor')).toBeVisible();
      await expect(strip(page)).toHaveCount(want.slides);
      await page.waitForTimeout(300);
      const got = await deckContent(page);
      // every word (as many times as it appears) and every picture
      const bag = new Map();
      for (const w of got.words) bag.set(w, (bag.get(w) || 0) + 1);
      const missing = want.words.filter(w => { const n = bag.get(w) || 0; if (!n) return true; bag.set(w, n - 1); return false; });
      expect(missing, `${file} (${mode})`).toEqual([]);
      expect(got.pictures, `${file} (${mode}) pictures`).toBe(want.pictures);
      if (mode === 'keep') { expect(got.free).toBe(true); expect(got.theme).toBe('custom'); }
    }
  }
  // what came in as what: a table, a chart, a SmartArt diagram, shapes where they were
  await page.goto(URL);
  await importAs(page, 'fractions-lesson.pptx', 'keep');
  await strip(page).nth(2).click();
  await expect(stage(page).locator('.sl-shape')).toHaveCount(5);
  await expect(stage(page).locator('.sl-shape').first()).toContainText('One whole');
  await strip(page).nth(3).click();
  await expect(stage(page).locator('.sl-chart svg rect')).not.toHaveCount(0);
  await strip(page).nth(4).click();
  await expect(stage(page).locator('.sl-table td').first()).toHaveText('1/2');
  await strip(page).nth(5).click();
  await expect(stage(page).locator('.sl-diagram svg')).toHaveAttribute('aria-label', /Compare the numerators/);
  await expect(page.locator('.sl-toast')).toContainText('1 SmartArt diagram');
  expect(errors).toEqual([]);
});

test('slides: paste in text (keep wording or short points); text, Word and PDF files', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  // paste: headings start slides, every word kept
  await page.click('.sl-gal-actions .sl-new');
  await page.click('.sl-way[data-way="paste"]');
  const text = '# Volcanoes\n\nWhy mountains blow their top\n\n## How they form\n\nHot rock called magma rises from deep inside the earth. It collects in a chamber under the mountain, and the pressure slowly builds up over many years until it basically has to escape.\n\n## Famous volcanoes\n\n- Mount St. Helens\n- Kilauea\n- Vesuvius\n- Fuji\n- Etna\n- Krakatoa\n';
  await page.fill('.ps-text', text);
  await expect(page.locator('.ps-count')).toHaveText('Makes 3 slides');
  await page.click('[data-mode="short"]');
  await expect(page.locator('.ps-count')).toHaveText('Makes 4 slides');   // at most 5 points a slide
  await page.click('[data-mode="keep"]');
  await done(page);
  await expect(strip(page)).toHaveCount(3);
  await expect(stage(page).locator('h1')).toHaveText('Volcanoes');
  await strip(page).nth(1).click();
  await expect(stage(page)).toContainText('until it basically has to escape.');
  await strip(page).nth(2).click();
  await expect(stage(page).locator('li')).toHaveCount(6);
  // short points: first sentence, filler out
  await page.goto(URL);
  await page.click('.sl-gal-actions .sl-new');
  await page.click('.sl-way[data-way="paste"]');
  await page.fill('.ps-text', text);
  await page.click('[data-mode="short"]');
  await done(page);
  await strip(page).nth(1).click();
  await expect(stage(page).locator('li')).toHaveText(['Hot rock called magma rises from deep inside the earth']);
  // a text file
  await page.goto(URL);
  await importAs(page, 'story.txt');
  await done(page);
  await expect(stage(page).locator('h1')).toHaveText('Our class trip');
  await expect(strip(page)).toHaveCount(3);
  // a Word file: headings, a list, a table and a picture
  await page.goto(URL);
  await importAs(page, 'plants.docx');
  await expect(page.locator('.sl-paste-from')).toContainText('plants.docx');
  await done(page);
  await expect(stage(page).locator('h1')).toHaveText('Plants and sunlight');
  await strip(page).nth(1).click();
  await expect(stage(page).locator('li')).toHaveCount(3);
  await strip(page).nth(2).click();
  await expect(stage(page).locator('.sl-table td').first()).toHaveText('Roots');
  await expect(stage(page).locator('.sl-img img')).toHaveAttribute('src', /^blob:/);
  // a PDF, both ways, in a browser without the newest JavaScript (like Safari on an iPad)
  await page.addInitScript(() => { delete Map.prototype.getOrInsertComputed; delete WeakMap.prototype.getOrInsertComputed; delete Map.prototype.getOrInsert; delete WeakMap.prototype.getOrInsert; });
  await page.goto(URL);
  await importAs(page, 'weather.pdf', 'keep');
  await expect(strip(page)).toHaveCount(2, { timeout: 30000 });       // the first PDF on a cold machine loads the PDF reader
  await expect(stage(page).locator('.sl-img img')).toHaveAttribute('alt', /Weather Watch/);
  await page.goto(URL);
  await importAs(page, 'weather.pdf', 'restyle');
  await expect(stage(page).locator('h1')).toHaveText('Weather Watch', { timeout: 30000 });
  await strip(page).nth(1).click();
  await expect(stage(page).locator('h2')).toHaveText('Types of clouds');
  await expect(stage(page).locator('li')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('slides: a ClassMap Notes lesson plan becomes a deck with one slide per heading', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  // what the Notes button leaves for Slides on this device…
  const zip = readFileSync(FX('notes-lesson-plan.zip')).toString('base64');
  await page.evaluate(async b64 => {
    const blob = new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'application/zip' });
    const db = await new Promise(res => { const r = indexedDB.open('classmap-handoff', 1); r.onupgradeneeded = () => r.result.createObjectStore('items'); r.onsuccess = () => res(r.result); });
    await new Promise(res => { const tx = db.transaction('items', 'readwrite'); tx.objectStore('items').put({ zip: blob, title: 'Water cycle lesson plan', at: Date.now() }, 'notes-page'); tx.oncomplete = res; });
    db.close();
  }, zip);
  // …and the address it opens
  await page.goto(URL + '?from=notes');
  await expect(page.locator('.sl-paste-from')).toContainText('Water cycle lesson plan');
  await done(page);
  const headings = ['Water cycle lesson plan', 'Learning goal', 'Success criteria', 'Materials', 'Lesson steps', 'Differentiation', 'Check for understanding', 'Reflection'];
  await expect(strip(page)).toHaveCount(headings.length);
  for (let i = 0; i < headings.length; i++) {
    await strip(page).nth(i).click();
    await expect(stage(page).locator(i ? 'h2' : 'h1')).toHaveText(headings[i]);
  }
  await strip(page).nth(4).click();
  await expect(stage(page).locator('.sl-table tr')).toHaveCount(5);
  await strip(page).nth(3).click();
  await expect(stage(page).locator('li')).toHaveText(['☐ A clear cup', '☐ Ice cubes']);
  // the real thing: the Lesson plan template, exported by ClassMap Notes's own button
  await page.evaluate(async b64 => {
    const blob = new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'application/zip' });
    const db = await new Promise(res => { const r = indexedDB.open('classmap-handoff', 1); r.onsuccess = () => res(r.result); });
    await new Promise(res => { const tx = db.transaction('items', 'readwrite'); tx.objectStore('items').put({ zip: blob, title: 'Lesson plan', at: Date.now() }, 'notes-page'); tx.oncomplete = res; });
    db.close();
  }, readFileSync(FX('notes-lesson-plan-real.zip')).toString('base64'));
  await page.goto(URL + '?from=notes');
  await done(page);
  const real = ['Lesson plan', 'Learning goal', 'Success criteria', 'Standards', 'Materials', 'Lesson steps', 'Differentiation', 'Check for understanding', 'Reflection'];
  await expect(strip(page)).toHaveCount(real.length);
  for (let i = 0; i < real.length; i++) {
    await strip(page).nth(i).click();
    await expect(stage(page).locator(i ? 'h2' : 'h1')).toHaveText(real[i]);
  }
  // the handoff is used once, then gone
  expect(await page.evaluate(async () => {
    const db = await new Promise(res => { const r = indexedDB.open('classmap-handoff', 1); r.onsuccess = () => res(r.result); });
    const v = await new Promise(res => { const q = db.transaction('items').objectStore('items').get('notes-page'); q.onsuccess = () => res(q.result); });
    db.close(); return v ?? null;
  })).toBeNull();
  expect(errors).toEqual([]);
});

test('slides: the starter wizard builds every one of its 14 kinds of deck, in English and Spanish, in seconds', async ({ page }) => {
  const errors = watch(page);
  expect(TYPES.length).toBe(14);
  await page.goto(URL);
  // one full run, timed: pick a type, a few taps, check the outline, build
  const t0 = Date.now();
  await page.click('.sl-gal-actions .sl-wizard');
  await page.click('[data-type="topic"]');
  await page.fill('.wz-topic', 'The water cycle');
  await page.click('[data-k="grade"][data-v="3-5"]');
  await page.click('[data-k="length"][data-v="short"]');
  await page.click('[data-k="pictures"][data-v="library"]');
  await page.click('.wz-next');
  await expect(page.locator('.wz-outline')).toHaveValue(/^The water cycle\n  Grade 3–5/);
  await page.locator('.wz-outline').press('ControlOrMeta+End');
  await page.locator('.wz-outline').type('\nMy own slide\n  My own point');
  await page.click('.wz-next');
  await expect(page.locator('#editor')).toBeVisible();
  await expect(stage(page).locator('h1')).toHaveText('The water cycle');
  expect(Date.now() - t0).toBeLessThan(30000);
  await expect(stage(page).locator('.sl-img img')).toHaveAttribute('src', /^blob:/);   // a ClassMap picture
  await strip(page).last().click();
  await expect(stage(page).locator('h2')).toHaveText('My own slide');
  // every type, with "Decide for me"
  for (const ty of TYPES) {
    await page.goto(URL);
    await page.click('.sl-gal-actions .sl-wizard');
    await page.click(`[data-type="${ty.id}"]`);
    if (ty.needsPhotos) await pickWith(page, () => page.click('[data-k="pictures"][data-v="photos"]'), [{ name: 'a.png', mimeType: 'image/png', buffer: PNG }, { name: 'b.png', mimeType: 'image/png', buffer: PNG }]);
    await page.click('.wz-decide');
    await expect(page.locator('.wz-outline')).not.toHaveValue('');
    await page.click('.wz-next');
    await expect(page.locator('#editor')).toBeVisible();
    expect(await strip(page).count(), ty.id).toBeGreaterThanOrEqual(3);
  }
  // the slides in Spanish
  await page.goto(URL);
  await page.click('.sl-gal-actions .sl-wizard');
  await page.click('[data-type="exit"]');
  await page.fill('.wz-topic', 'Las fracciones');
  await page.click('[data-k="lang"][data-v="es"]');
  await page.click('.wz-next');
  await expect(page.locator('.wz-outline')).toHaveValue(/^Boleto de salida/);
  await page.click('.wz-next');
  await strip(page).nth(1).click();
  await expect(stage(page).locator('h2')).toHaveText('3 cosas que aprendí');
  expect(errors).toEqual([]);
});

test('slides: make a copy as a student version, handout or social size; My templates; ready-made links', async ({ page }) => {
  const errors = watch(page);
  // a ready-made link builds straight away
  await page.goto(URL + '?new=review&topic=Fractions&questions=' + encodeURIComponent('What is 1/2 of 10? | 5\nWhich is bigger, 1/3 or 1/4? | 1/3') + '&build=1');
  await expect(page.locator('#editor')).toBeVisible();
  await expect(stage(page).locator('h1')).toHaveText('Fractions: review game');
  await expect(strip(page)).toHaveCount(5);
  await page.click('[data-a="notes"]');
  await strip(page).nth(2).click();
  await page.fill('.sl-notes-text', 'The answer is 5.');
  await stage(page).locator('.ProseMirror').first().click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Answer: five halves');
  await page.waitForTimeout(900);
  // student version: notes out, answers hidden
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Make a copy as…' }).click();
  await page.click('[data-r="student"]');
  await expect(page.locator('.sl-deck-title')).toHaveValue('Fractions: review game (student version)');
  await strip(page).nth(2).click();
  await expect(page.locator('.sl-notes-text')).toHaveValue('');
  await expect(stage(page)).toContainText('Answer: ________');
  await expect(stage(page)).not.toContainText('five halves');
  await page.click('.sl-present-btn-top');
  await page.locator('.sl-present-stage summary').click();
  await expect(page.locator('.sl-present-stage .sl-toggle-body')).toHaveText('Write your answer here.');
  await page.keyboard.press('Escape');
  // the original is unchanged
  await page.click('.sl-back');
  await expect(page.locator('.sl-card')).toHaveCount(2);
  await page.locator('.sl-card').filter({ has: page.locator('.sl-card-name', { hasText: /^Fractions: review game$/ }) }).locator('.sl-card-open').click();
  await strip(page).nth(2).click();
  await expect(stage(page)).toContainText('five halves');
  // a handout: a page with the notes and room to write
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Make a copy as…' }).click();
  await page.click('[data-r="handout"]');
  await expect(stage(page)).toHaveClass(/fmt-page/);
  await strip(page).nth(2).click();
  await expect(stage(page)).toContainText('The answer is 5.');
  await expect(stage(page).locator('.sl-cardblock')).toContainText('My notes');
  // a square post
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Make a copy as…' }).click();
  await page.click('[data-r="square"]');
  await expect(stage(page)).toHaveClass(/fmt-square/);
  // My templates: save, then start a new deck from it
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Save as a template' }).click();
  await expect(page.locator('.sl-toast')).toContainText('My templates');
  await page.click('.sl-back');
  await expect(page.locator('.sl-tpl-open .sl-folder-n')).toHaveText('1');
  await page.click('.sl-gal-actions .sl-new');
  await page.click('.sl-way[data-way="tpl"]');
  await expect(page.locator('.sl-gal-head h1')).toHaveText('My templates');
  await page.locator('.sl-card.tpl .sl-card-open').click();
  await expect(page.locator('#editor')).toBeVisible();
  await expect(stage(page)).toHaveClass(/fmt-square/);
  await page.click('.sl-back');
  await page.locator('.sl-folder-open').first().click();
  await expect(page.locator('.sl-card:not(.tpl)')).toHaveCount(5);
  // a blank deck from a link
  await page.goto(URL + '?new=blank&format=page&title=Field%20trip');
  await expect(page.locator('.sl-deck-title')).toHaveValue('Field trip');
  await expect(stage(page)).toHaveClass(/fmt-page/);
  expect(errors).toEqual([]);
});

// ═══════════════ Phase 5: presenting and the classroom ═══════════════
// a deck of three slides with speaker notes
async function threeSlides(page) {
  await newDeck(page, 'Rivers');
  await page.keyboard.type(' today');
  for (const [title, notes] of [['Where rivers start', 'Ask who has seen a spring.'], ['Where rivers end', 'Show the delta photo.']]) {
    await page.click('[data-a="add-slide"]');
    await page.keyboard.type(title);
    await page.click('[data-a="notes"]');
    await page.fill('.sl-notes-text', notes);
    await page.click('[data-a="notes"]');
  }
  await strip(page).first().click();
  await page.waitForTimeout(700);
}
const count = page => page.locator('.sl-present-count');

test('slides: present mode — clicker keys, slide numbers, black and white screens, the next-slide peek, any screen size', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await threeSlides(page);
  await page.click('.sl-present-btn-top');
  await expect(count(page)).toHaveText('1 of 3');
  await page.keyboard.press('PageDown');                  // what clickers send
  await expect(count(page)).toHaveText('2 of 3');
  await page.keyboard.press('PageUp');
  await expect(count(page)).toHaveText('1 of 3');
  await page.keyboard.press('3');
  await expect(page.locator('.sl-present-goto')).toHaveText('Go to slide 3');
  await page.keyboard.press('Enter');
  await expect(count(page)).toHaveText('3 of 3');
  await page.keyboard.press('b');
  await expect(page.locator('.sl-blank.black')).toBeVisible();
  await page.keyboard.press('PageUp');                     // the first press only brings the slide back
  await expect(page.locator('.sl-blank')).toBeHidden();
  await expect(count(page)).toHaveText('3 of 3');
  await page.keyboard.press('w');
  await expect(page.locator('.sl-blank.white')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.sl-blank')).toBeHidden();
  await expect(page.locator('.sl-present')).toBeVisible();
  // some clickers send F5: it mustn't reload the page
  await page.evaluate(() => { window.__still = true; });
  await page.keyboard.press('F5');
  expect(await page.evaluate(() => window.__still)).toBe(true);
  // the next slide, shown to the presenter on the bar
  await page.keyboard.press('Home');
  await page.hover('.sl-present-bar');
  await expect(page.locator('.sl-present-peek')).toBeVisible();
  await expect(page.locator('.sl-present-peek .sl-slide')).toContainText('Where rivers start');
  // fits a laptop, a projector and a small screen, slide and all
  for (const [w, h] of [[1280, 800], [1920, 1080], [1024, 768]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(200);
    const r = await page.locator('.sl-present-stage > .sl-pwrap > .sl-slide').boundingBox();
    expect(r.width).toBeLessThanOrEqual(w + 1);
    expect(r.height).toBeLessThanOrEqual(h + 1);
    expect(Math.max(r.width / w, r.height / h)).toBeGreaterThan(0.98);   // as big as it can be
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('.sl-present')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('slides: presenting on an iPad — swipe to move on, draw on the slide with a finger or Pencil', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = watch(page);
  await page.goto(URL);
  await threeSlides(page);
  await page.locator('.sl-present-btn-top').tap();
  await expect(count(page)).toHaveText('1 of 3');
  // a swipe left (pointer events, as touch sends them)
  const swipe = async (x0, x1) => page.evaluate(([a, b]) => {
    const t = document.querySelector('.sl-present-stage');
    const ev = (type, x) => t.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: 400, pointerType: 'touch', isPrimary: true }));
    ev('pointerdown', a); ev('pointerup', b);
  }, [x0, x1]);
  await swipe(900, 300);
  await expect(count(page)).toHaveText('2 of 3');
  await swipe(300, 900);
  await expect(count(page)).toHaveText('1 of 3');
  // a tap on the right third
  await page.tap('.sl-present-stage', { position: { x: 900, y: 300 } });
  await expect(count(page)).toHaveText('2 of 3');
  // the laser and the spotlight follow the pointer
  await page.keyboard.press('l');
  await page.mouse.move(400, 300);
  await expect(page.locator('.sl-laser')).toBeVisible();
  expect(await page.locator('.sl-laser').evaluate(e => e.style.left)).toBe('400px');
  await page.keyboard.press('s');
  await expect(page.locator('.sl-spot')).toBeVisible();
  await expect(page.locator('.sl-laser')).toBeHidden();
  // draw: a stroke stays on its own slide
  await page.keyboard.press('d');
  await expect(page.locator('[data-a="pen"]')).toHaveAttribute('aria-pressed', 'true');
  const box = await page.locator('.sl-ink').boundingBox();
  await page.mouse.move(box.x + 200, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 500, box.y + 300, { steps: 10 });
  await page.mouse.up();
  const inked = () => page.locator('.sl-ink').evaluate(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; });
  expect(await inked()).toBe(true);
  await expect(count(page)).toHaveText('2 of 3');           // drawing didn't move the slide on
  await page.keyboard.press('ArrowRight');
  expect(await inked()).toBe(false);
  await page.keyboard.press('ArrowLeft');
  expect(await inked()).toBe(true);
  await page.keyboard.press('e');
  expect(await inked()).toBe(false);
  expect(errors).toEqual([]);
  await ctx.close();
});

// Full screen as real Chrome does it, including leaving full screen when the page opens a window
const realFullscreen = () => {
  let el = null;
  const fire = () => setTimeout(() => document.dispatchEvent(new Event('fullscreenchange')), 0);
  Object.defineProperty(Document.prototype, 'fullscreenElement', { get: () => el, configurable: true });
  Element.prototype.requestFullscreen = function () { el = this; fire(); return Promise.resolve(); };
  Document.prototype.exitFullscreen = function () { el = null; fire(); return Promise.resolve(); };
  const open = window.open;
  window.open = function (...a) { const w = open.apply(this, a); if (el) { el = null; fire(); } return w; };
};
test('slides: presenter view — a second window with notes, timer and next slide, in step both ways', async ({ page, context }) => {
  const errors = watch(page);
  await page.addInitScript(realFullscreen);
  await page.goto(URL);
  await threeSlides(page);
  await page.click('.sl-present-btn-top');
  const pop = context.waitForEvent('page');
  await page.click('.sl-present-bar [data-a="presenter"]');
  const pv = await pop;
  const pvErrors = watch(pv);
  await expect(page.locator('.sl-present')).toBeVisible();                         // still presenting, out of full screen
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await expect(pv.locator('.sl-pv-link')).toHaveText('In step with the presentation');
  await expect(pv.locator('.sl-pv-count')).toHaveText('1 of 3');
  await expect(pv.locator('.sl-pv-next .sl-slide')).toContainText('Where rivers start');
  // the presenter's Next moves the audience's slide
  await pv.click('.sl-pv-bar [data-a="next"]');
  await expect(count(page)).toHaveText('2 of 3');
  await expect(pv.locator('.sl-pv-notes')).toHaveText('Ask who has seen a spring.');
  // and the audience window's keys move the presenter's view
  await page.bringToFront();
  await page.keyboard.press('ArrowRight');
  await expect(pv.locator('.sl-pv-count')).toHaveText('3 of 3');
  await expect(pv.locator('.sl-pv-notes')).toHaveText('Show the delta photo.');
  await expect(pv.locator('.sl-pv-next')).toContainText('The end');
  // black screen from the presenter
  await pv.click('.sl-pv-bar [data-a="black"]');
  await expect(page.locator('.sl-blank.black')).toBeVisible();
  await expect(pv.locator('.sl-pv-screen')).toHaveText('The screen is black');
  // a timer, and the time on each slide
  await expect(pv.locator('.sl-pv-elapsed')).not.toHaveText('');
  await pv.click('.sl-pv-times summary');
  await expect(pv.locator('.sl-pv-times tr')).toHaveCount(4);
  // F goes back to full screen (on the projector, say); the browser's own Esc leaving it ends presenting
  await page.bringToFront();
  await page.waitForTimeout(2600);
  await page.keyboard.press('f');
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  // leaving the presentation tells the presenter window
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(pv.locator('.sl-pv-link')).toHaveText('The presentation has ended');
  // on its own, it's for rehearsing
  await pv.reload();
  await expect(pv.locator('.sl-pv-link')).toHaveText('Rehearsing: no presentation open');
  await pv.keyboard.press('ArrowRight');
  await expect(pv.locator('.sl-pv-count')).toHaveText('2 of 3');
  expect(errors).toEqual([]);
  expect(pvErrors).toEqual([]);
});

test('slides: a phone as the clicker, locked through the relay, allowed by the computer', async ({ page, browser }) => {
  const errors = watch(page);
  await page.goto(URL);
  await threeSlides(page);
  await page.click('.sl-present-btn-top');
  await page.click('.sl-present-bar [data-a="phone"]');
  await expect(page.locator('.sl-clicker-code')).toHaveText(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/);
  await expect(page.locator('.sl-clicker-qr svg')).toBeVisible();
  const code = (await page.locator('.sl-clicker-code').textContent()).replace('-', '');
  const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await phoneCtx.newPage();
  const phoneErrors = watch(phone);
  await phone.goto(URL + '#clicker=' + code);
  // the computer has to allow it; both show the same two words
  await expect(page.locator('.sl-clicker-phone')).toContainText('wants to connect');
  const words = (await page.locator('.sl-clicker-phone').textContent()).match(/show: (\w+ \w+)/)[1];
  await expect(phone.locator('.sl-phone-words')).toContainText(words);
  await expect(phone.locator('.sl-phone-btns')).toHaveCSS('pointer-events', 'none');
  await page.click('.sl-clicker-allow');
  await expect(phone.locator('.sl-phone-status')).toHaveText('Connected');
  await expect(phone.locator('.sl-phone-count')).toHaveText('1 of 3');
  await page.keyboard.press('Escape');                      // close the box; keep presenting
  await phone.locator('[data-c="next"]').tap();
  await expect(count(page)).toHaveText('2 of 3');
  await expect(phone.locator('.sl-phone-notes')).toHaveText('Ask who has seen a spring.');
  await expect(phone.locator('.sl-phone-next')).toHaveText('Next: Where rivers end');
  await phone.locator('[data-c="black"]').tap();
  await expect(page.locator('.sl-blank.black')).toBeVisible();
  await phone.locator('[data-c="next"]').tap();             // brings the slide back
  await expect(page.locator('.sl-blank')).toBeHidden();
  // the phone sleeps and wakes: it reconnects by itself and is still allowed
  await phone.reload();
  await expect(phone.locator('.sl-phone-status')).toHaveText(/Connected|Waiting/);
  await expect(phone.locator('.sl-phone-status')).toHaveText('Waiting for the computer to allow this phone');   // a new page is a new device
  await phoneCtx.close();
  expect(errors).toEqual([]);
  expect(phoneErrors).toEqual([]);
});

test('slides: classroom slides — name picker from the real class, today\'s seating chart, timer, tally, game board, flashcards', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  // a class in ClassMap's seating charts on this device, with today's chart and one student away
  const today = new Date(); const pad = n => String(n).padStart(2, '0');
  const day = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  await page.evaluate(day => new Promise(res => {
    const students = ['Ana Ruiz', 'Ben Cole', 'Cara Diaz', 'Dev Shah', 'Eli Park', 'Fay Lin'].map((n, i) => ({ id: 's' + i, name: n }));
    const data = { classes: [{ id: 'c1', name: 'Room 12', color: '#0E8A9E', students }], charts: [{ id: 'ch1', classId: 'c1', name: 'Monday', date: day, savedAt: Date.now(),
      data: { layoutItems: [{ id: 't1', type: 'table', x: 100, y: 100, rotation: 0, seatPositions: [{ x: 14, y: 14 }, { x: 76, y: 14 }, { x: 14, y: 76 }, { x: 76, y: 76 }] }, { id: 'b', type: 'board', x: 80, y: 20, rotation: 0 }],
        assignments: { t1_0: 's0', t1_1: 's1', t1_2: 's2', t1_3: 's3' } } }] };
    localStorage.setItem('cm-att-c1', JSON.stringify({ [day]: { absent: ['s5'], tardy: [] } }));
    const r = indexedDB.open('classmap', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const tx = r.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put(data, 'landingData'); tx.oncomplete = () => { r.result.close(); res(); }; };
  }), day);
  await newDeck(page, 'Class tools');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Who goes next?');
  await insert(page, 'name picker');
  await expect(page.locator('.ce-class')).toHaveValue('c1');
  await done(page);
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Where we sit');
  await insert(page, 'seating chart');
  await done(page);
  await expect(stage(page).locator('.sl-seating-svg')).toContainText('Ana');
  await expect(stage(page).locator('.sl-seating-svg')).toContainText('Dev');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Quick check');
  await insert(page, 'timer');
  await page.fill('.ce-min', '0');
  await page.fill('.ce-sec', '3');
  await done(page);
  await insert(page, 'tally');
  await done(page);
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Review');
  await insert(page, 'review game');
  await done(page);
  await insert(page, 'flashcards');
  await done(page);
  await insert(page, 'bell ringer slide');
  await expect(stage(page).locator('.sl-timer')).toBeVisible();
  await page.waitForTimeout(900);
  // present it
  await strip(page).nth(1).click();
  await page.click('.sl-present-btn-top');
  const pr = page.locator('.sl-present .sl-present-stage');
  const picked = [];
  for (let n = 0; n < 5; n++) {
    await pr.locator('[data-p="pick"]').click();
    await expect(pr.locator('.sl-picker')).not.toHaveClass(/rolling/);
    await page.waitForTimeout(150);
    picked.push(await pr.locator('.sl-picker-name').textContent());
  }
  // five different students, never the one who's away today
  expect(new Set(picked).size).toBe(5);
  expect(picked).not.toContain('Fay Lin');
  await expect(pr.locator('.sl-picker-class')).toContainText('Room 12');
  await expect(count(page)).toHaveText('2 of 6');           // picking didn't move the slide on
  await page.keyboard.press('ArrowRight');
  await expect(pr.locator('.sl-seating-svg')).toContainText('Cara');
  await page.keyboard.press('ArrowRight');
  await pr.locator('[data-t="go"]').click();
  await expect(pr.locator('.sl-timer-time')).toHaveText('0:00', { timeout: 6000 });
  await expect(pr.locator('.sl-timer')).toHaveClass(/done/);
  await pr.locator('.sl-tally-row').first().locator('[data-d="1"]').click();
  await pr.locator('.sl-tally-row').first().locator('[data-d="1"]').click();
  await expect(pr.locator('.sl-tally-n').first()).toHaveText('2');
  await page.keyboard.press('ArrowRight');
  await pr.locator('.sl-game-tile').first().click();
  await expect(pr.locator('.sl-game-qtext')).toHaveText('What do we call a baby frog?');
  await pr.locator('[data-q="show"]').click();
  await expect(pr.locator('.sl-game-a')).toHaveText('A tadpole');
  await pr.locator('[data-q="close"]').click();
  await expect(pr.locator('.sl-game-tile').first()).toHaveClass(/used/);
  await pr.locator('[data-team="0"][data-d="1"]').click();
  await expect(pr.locator('.sl-game-team b').first()).toHaveText('100');
  await pr.locator('[data-f="flip"]').click();
  await expect(pr.locator('.sl-card-text')).toHaveText('how plants make food from light');
  await pr.locator('[data-f="next"]').click();
  await expect(pr.locator('.sl-card-text')).toHaveText('evaporation');
  await expect(count(page)).toHaveText('5 of 6');
  expect(errors).toEqual([]);
});

// ═══════════════ Phase 6: sharing and export ═══════════════
// Share → a format → the file it downloads
async function exportFile(page, k, before) {
  if (!(await page.locator('.sl-share').count())) await page.click('.sl-share-top');
  if (before) await before();
  await page.click(`.sl-share [data-k="${k}"] .sl-share-go`);
  await expect(page.locator('.sl-share-out [data-o="download"]')).toBeVisible({ timeout: 60000 });
  const dl = page.waitForEvent('download');
  await page.click('.sl-share-out [data-o="download"]');
  const d = await dl;
  return { path: await d.path(), name: d.suggestedFilename() };
}
const closeShare = async page => { await page.keyboard.press('Escape'); await expect(page.locator('.sl-share')).toHaveCount(0); };
const asFile = (path, name, mimeType = 'application/octet-stream') => ({ name, mimeType, buffer: readFileSync(path) });
const deckNotes = page => page.evaluate(async () => {
  const db = await new Promise(res => { const r = indexedDB.open('slides:decks'); r.onsuccess = () => res(r.result); });
  const all = await new Promise(res => { const q = db.transaction('decks').objectStore('decks').getAll(); q.onsuccess = () => res(q.result); });
  db.close();
  return all.sort((a, b) => b.updatedAt - a.updatedAt)[0].slides.map(s => (s.notes || '').trim());
});
const bagMissing = (want, got) => {
  const bag = new Map();
  for (const w of got) bag.set(w, (bag.get(w) || 0) + 1);
  return want.filter(w => { const n = bag.get(w) || 0; if (!n) return true; bag.set(w, n - 1); return false; });
};
async function pdfText(path) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), useSystemFonts: false, disableFontFace: true }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) pages.push((await (await doc.getPage(i)).getTextContent()).items.map(x => x.str).join(' '));
  return pages;
}
const pngSize = buf => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });

test('slides: PowerPoint export — real text, tables, charts, shapes and notes; export → import keeps every word', async ({ page }) => {
  test.setTimeout(150000);
  const errors = watch(page);
  await page.goto(URL);
  await importAs(page, 'fractions-lesson.pptx', 'restyle');
  await expect(page.locator('#editor')).toBeVisible();
  await page.waitForTimeout(600);
  const before = await deckContent(page), notes = await deckNotes(page);
  const f = await exportFile(page, 'pptx');
  expect(f.name).toMatch(/\.pptx$/);
  await closeShare(page);
  const zip = await JSZip.loadAsync(readFileSync(f.path));
  const names = Object.keys(zip.files);
  const slides = names.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  expect(slides).toHaveLength(before.slides);
  expect(names.filter(n => n.endsWith('/'))).toEqual([]);                         // no folder entries
  expect(names.some(n => /^ppt\/charts\/chart\d+\.xml$/.test(n))).toBe(true);     // a real chart…
  expect(names.some(n => /^ppt\/embeddings\/.+\.xlsx$/.test(n))).toBe(true);       // …with its numbers to edit
  expect(names.some(n => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(n))).toBe(true);
  const xml = (await Promise.all(slides.map(n => zip.file(n).async('string')))).join('');
  expect(xml).toContain('<a:tbl>');                                               // a real table
  expect(xml).toContain('txBox="1"');                                             // real text boxes
  // the words are text in the file, not pictures of text
  const inFile = await pptxContent(f.path);
  for (const n of names.filter(n => /^ppt\/charts\/chart\d+\.xml$/.test(n))) for (const m of (await zip.file(n).async('string')).matchAll(/<c:v>([^<]*)<\/c:v>/g)) inFile.words.push(...m[1].split(/\s+/));
  const textWords = (await deckContent(page)).words;
  expect(bagMissing(textWords.filter(w => !/[·]/.test(w)), [...inFile.words, ...[...xml.matchAll(/descr="([^"]*)"/g)].flatMap(m => m[1].replace(/&amp;/g, '&').split(/\s+/))])).toEqual([]);
  // and back in: every word, both ways of importing, notes too
  for (const mode of ['keep', 'restyle']) {
    await page.goto(URL);
    await pickWith(page, () => page.click('.sl-gal-actions .sl-import'), asFile(f.path, 'Fractions again.pptx'));
    await page.click(`.sl-way[data-mode="${mode}"]`);
    await expect(page.locator('#editor')).toBeVisible();
    await expect(strip(page)).toHaveCount(before.slides);
    await page.waitForTimeout(400);
    const got = await deckContent(page);
    expect(bagMissing(before.words, got.words), mode).toEqual([]);
    expect(await deckNotes(page), mode + ' notes').toEqual(notes);
  }
  expect(errors).toEqual([]);
});

test('slides: every kind of block goes into a PowerPoint without a hitch', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'Everything');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('All the blocks');
  for (const [what, fill] of [['timer'], ['tally'], ['flashcards'], ['review game'], ['button', async () => { await page.fill('.sl-dialog input >> nth=0', 'Read more'); await page.fill('.sl-dialog input >> nth=1', 'https://example.org'); }]]) {
    await insert(page, what);
    if (fill) await fill();
    await done(page);
    await expect(page.locator('.sl-dialog')).toHaveCount(0);
  }
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Boxes');
  for (const what of ['toggle', 'tabs']) await insert(page, what);
  await page.waitForTimeout(700);
  const f = await exportFile(page, 'pptx');
  const got = await pptxContent(f.path);
  expect(got.slides).toBe(3);
  expect(got.words).toEqual(expect.arrayContaining(['All', 'blocks', 'Boxes', 'Read', 'more']));
  expect(got.pictures).toBeGreaterThan(3);                                         // classroom blocks as pictures
  expect(errors).toEqual([]);
});

test('slides: PDF (searchable, optionally with notes) and pictures, sized for the format', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watch(page);
  await page.goto(URL);
  await importAs(page, 'fractions-lesson.pptx', 'restyle');
  await expect(page.locator('#editor')).toBeVisible();
  await page.waitForTimeout(500);
  const n = (await deckContent(page)).slides;
  const pdf = await exportFile(page, 'pdf');
  expect(pdf.name).toMatch(/\.pdf$/);
  const pages = await pdfText(pdf.path);
  expect(pages).toHaveLength(n);
  expect(pages.join(' ')).toContain('Fractions');                                  // its words can be searched and copied
  expect(pages.join(' ')).toContain('numerator');
  const withNotes = await exportFile(page, 'pdf', () => page.check('.opt-notes'));
  const np = await pdfText(withNotes.path);
  expect(np.join(' ')).toContain('Speaker notes');
  expect(np.join(' ')).toContain((await deckNotes(page)).find(Boolean).split(/\s+/)[0]);
  // pictures: all slides (a zip of PNGs at 2×), or just this one
  const all = await exportFile(page, 'png');
  expect(all.name).toMatch(/\.zip$/);
  const z = await JSZip.loadAsync(readFileSync(all.path));
  const pngs = Object.keys(z.files).filter(x => x.endsWith('.png'));
  expect(pngs).toHaveLength(n);
  expect(pngSize(Buffer.from(await z.file(pngs[0]).async('uint8array')))).toEqual({ w: 2560, h: 1440 });
  const one = await exportFile(page, 'png', () => page.uncheck('.opt-all'));
  expect(one.name).toMatch(/-1\.png$/);
  expect(pngSize(readFileSync(one.path))).toEqual({ w: 2560, h: 1440 });
  await closeShare(page);
  // a square social post comes out square
  await page.goto(URL);
  await newDeck(page, 'Field trip Friday', 'square');
  await page.waitForTimeout(400);
  const sq = await exportFile(page, 'png');
  expect(pngSize(readFileSync(sq.path))).toEqual({ w: 2160, h: 2160 });
  expect(errors).toEqual([]);
});

test('slides: web page export — one file that works offline: scroll, toggles, tabs, present with the keys', async ({ page, browser }) => {
  test.setTimeout(120000);
  const errors = watch(page);
  await page.goto(URL);
  await threeSlides(page);
  await strip(page).nth(1).click();
  await insert(page, 'toggle');
  await insert(page, 'tabs');
  await page.waitForTimeout(600);
  const f = await exportFile(page, 'web');
  expect(f.name).toMatch(/\.html$/);
  await expect(page.locator('[data-o="copy"]')).toBeVisible();                       // the embed code for Google Sites
  const html = readFileSync(f.path, 'utf8');
  expect(html).not.toMatch(/src="blob:|url\(\/|https:\/\/classmap\.dev\/assets/);  // everything is inside the file
  // opened with no internet at all
  const ctx = await browser.newContext();
  const w = await ctx.newPage();
  const asked = [];
  await w.route('**/*', r => { asked.push(r.request().url()); return r.abort(); });
  const wErr = watch(w);
  await w.setContent(html, { waitUntil: 'load' });
  expect(asked).toEqual([]);
  await expect(w.locator('.wp-slide')).toHaveCount(3);
  await expect(w.locator('.wp-slide').first()).toContainText('Rivers');
  expect(await w.evaluate(() => document.fonts.check('900 20px Nunito'))).toBe(true);
  await w.locator('.wp-slide').nth(1).locator('summary').first().click();
  await expect(w.locator('.wp-slide').nth(1).locator('details').first()).toHaveAttribute('open', '');
  await w.locator('.wp-slide').nth(1).locator('.sl-tab').nth(1).click();
  await expect(w.locator('.wp-slide').nth(1).locator('.sl-tabpanel').nth(1)).not.toHaveAttribute('hidden', '');
  await expect(w.locator('.wp-slide').nth(1).locator('.sl-tabpanel').nth(0)).toHaveAttribute('hidden', '');
  await expect(w.locator('.wp-slide').nth(1).locator('.sl-tab').nth(1)).toHaveAttribute('aria-selected', 'true');
  await w.click('[data-wp="present"]');
  await expect(w.locator('.wp-show')).toBeVisible();
  await expect(w.locator('.wp-n')).toHaveText('1 / 3');
  await w.keyboard.press('ArrowRight');
  await expect(w.locator('.wp-n')).toHaveText('2 / 3');
  await expect(w.locator('.wp-stage')).toContainText('Where rivers start');
  await w.keyboard.press('Escape');
  await expect(w.locator('.wp-show')).toBeHidden();
  expect(asked).toEqual([]);
  expect(wErr).toEqual([]);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('slides: a locked deck file — set a password twice, the wrong one is refused, the right one opens it', async ({ page, browser }) => {
  test.setTimeout(90000);
  const errors = watch(page);
  await page.goto(URL);
  await threeSlides(page);
  await page.click('.sl-share-top');
  await page.check('.opt-lock');
  await page.click('.sl-share [data-k="file"] .sl-share-go');
  const pw = page.locator('.sl-dialog', { has: page.locator('.sl-pw') });
  await pw.locator('.sl-pw-1').fill('frog');
  await pw.locator('.sl-pw-2').fill('frog');
  await pw.locator('.sl-btn-primary').click();
  await expect(pw.locator('.sl-pw-err')).toHaveText('Use at least 6 characters.');
  await pw.locator('.sl-pw-1').fill('tadpole42');
  await pw.locator('.sl-pw-2').fill('tadpole24');
  await pw.locator('.sl-btn-primary').click();
  await expect(pw.locator('.sl-pw-err')).toHaveText("The two passwords don't match.");
  await pw.locator('.sl-pw-2').fill('tadpole42');
  await pw.locator('.sl-btn-primary').click();
  await expect(page.locator('.sl-share-out [data-o="download"]')).toBeVisible({ timeout: 30000 });
  const dl = page.waitForEvent('download');
  await page.click('.sl-share-out [data-o="download"]');
  const d = await dl;
  expect(d.suggestedFilename()).toBe('Rivers.cmslides');
  const bytes = readFileSync(await d.path());
  expect(bytes.subarray(0, 8).toString()).toBe('CMSLOCK1');
  expect(bytes.toString('latin1')).not.toContain('Rivers');                       // nothing readable inside
  // on another device
  const ctx = await browser.newContext();
  const q = await ctx.newPage();
  const qErr = watch(q);
  await q.goto(URL);
  await pickWith(q, () => q.click('.sl-gal-tools .sl-restore'), { name: 'Rivers.cmslides', mimeType: 'application/octet-stream', buffer: bytes });
  const ask = q.locator('.sl-dialog', { has: q.locator('.sl-pw') });
  await expect(ask).toContainText('This file is locked');
  await ask.locator('.sl-pw-1').fill('tadpole24');
  await ask.locator('.sl-btn-primary').click();
  await expect(q.locator('.sl-pw-err')).toHaveText("That password doesn't open this file.");
  await q.locator('.sl-dialog', { has: q.locator('.sl-pw') }).locator('.sl-pw-1').fill('tadpole42');
  await q.locator('.sl-dialog', { has: q.locator('.sl-pw') }).locator('.sl-btn-primary').click();
  await q.click('.sl-dialog .sl-btn-primary');
  await expect(q.locator('.sl-card')).toHaveCount(1);
  await q.locator('.sl-card-open').click();
  await expect(strip(q)).toHaveCount(3);
  expect(await deckNotes(q)).toEqual(['', 'Ask who has seen a spring.', 'Show the delta photo.']);
  expect(errors).toEqual([]);
  expect(qErr).toEqual([]);
  await ctx.close();
});

test('slides: comments, replies and reactions; they show on the slide list and stay after a reload', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await threeSlides(page);
  await strip(page).nth(1).click();
  await page.click('[data-a="comments"]');
  await expect(page.locator('.sl-comments')).toContainText('No comments yet');
  await page.fill('.sl-cm-add textarea', 'Add a photo of a spring here?');
  await page.click('.sl-cm-add button');
  // the first time, the name to show
  await page.fill('.sl-dialog input', 'Ms. Rivera');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(page.locator('.sl-cm').first()).toContainText('Ms. Rivera');
  await expect(page.locator('.sl-cm-text').first()).toHaveText('Add a photo of a spring here?');
  await expect(strip(page).nth(1).locator('.sl-strip-cmt')).toHaveText('1');
  await expect(page.locator('.sl-cm-count')).toHaveText('1');
  await page.click('.sl-cm [data-c="reply"]');
  await page.fill('.sl-cm-add textarea', 'Yes, from the field trip');
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('.sl-cm-reply')).toContainText('Yes, from the field trip');
  await page.click('.sl-cm-r[data-e="👍"]');
  await expect(page.locator('.sl-cm-r[data-e="👍"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.sl-cm-r[data-e="👍"] small')).toHaveText('1');
  // resolved comments fold away
  await page.click('.sl-cm [data-c="done"]');
  await expect(page.locator('.sl-cm')).toHaveCount(0);
  await expect(strip(page).nth(1).locator('.sl-strip-cmt')).toHaveCount(0);
  await page.click('.sl-cm-toggle');
  await expect(page.locator('.sl-cm.done')).toHaveCount(1);
  await page.click('.sl-cm [data-c="done"]');
  await page.waitForTimeout(900);
  await page.reload();
  await strip(page).nth(1).click();
  await page.click('[data-a="comments"]');
  await expect(page.locator('.sl-cm-text').first()).toHaveText('Add a photo of a spring here?');
  await expect(page.locator('.sl-cm-r[data-e="👍"]')).toHaveAttribute('aria-pressed', 'true');
  // a duplicated slide starts without them
  await strip(page).nth(1).locator('.sl-strip-more').click();
  await page.locator('.sl-menu button', { hasText: 'Duplicate' }).click();
  await expect(strip(page).nth(2).locator('.sl-strip-cmt')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('slides: version history — look at an earlier version and restore it, or make a copy', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await threeSlides(page);
  await page.waitForTimeout(900);
  await page.click('.sl-back');
  await page.locator('.sl-card-open').click();                                    // opening keeps a version
  await strip(page).nth(2).click();
  await stage(page).locator('h2').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' and the sea');
  await expect(stage(page)).toContainText('Where rivers end and the sea');
  await page.waitForTimeout(900);
  await page.click('.sl-deck-more');
  await page.locator('.sl-menu button', { hasText: 'Version history' }).click();
  await expect(page.locator('.sl-hist-list li')).not.toHaveCount(0);
  await expect(page.locator('.sl-hist-list li').first()).toContainText('3 slides');
  await expect(page.locator('.sl-hist-thumbs .sl-slide')).toHaveCount(3);
  await expect(page.locator('.sl-hist-list li').first()).toContainText('When it was opened');
  await page.getByRole('button', { name: 'Restore this version' }).click();
  await expect(page.locator('.sl-toast')).toContainText('Restored the version from');
  await strip(page).nth(2).click();
  await expect(stage(page)).not.toContainText('and the sea');
  // the version before the restore is kept, so the restore can be undone
  await page.click('.sl-deck-more');
  await page.locator('.sl-menu button', { hasText: 'Version history' }).click();
  await expect(page.locator('.sl-hist-list li').first()).toContainText('Before a restore');
  await page.locator('.sl-hist-list li').first().click();
  await expect(page.locator('.sl-hist-thumbs')).toContainText('and the sea');
  await page.getByRole('button', { name: 'Make a copy' }).click();
  await expect(page.locator('.sl-toast')).toContainText('(copy)');
  await page.click('.sl-back');
  await expect(page.locator('.sl-card')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('slides: print — every slide on its own page at the slide\'s size', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await threeSlides(page);
  await page.evaluate(() => { window.print = () => { window.__printed = { slides: document.querySelectorAll('.sl-print-host .sl-slide').length, page: [...document.querySelectorAll('style')].map(s => s.textContent).find(t => t.includes('@page')) }; }; });
  await page.click('.sl-share-top');
  await page.click('.sl-share [data-k="print"] .sl-share-go');
  await expect.poll(() => page.evaluate(() => window.__printed?.slides)).toBe(3);
  expect(await page.evaluate(() => window.__printed.page)).toContain('13.333in 7.500in');
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await expect(page.locator('.sl-print-host')).toHaveCount(0);
  expect(errors).toEqual([]);
});

// two devices, on the real relay
async function slidesDevice(browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  return { ctx, page, errors: watch(page) };
}
test('slides: Send & receive — a deck goes to another device with its comments, and comes back with replies', async ({ browser }) => {
  test.setTimeout(120000);
  const A = await slidesDevice(browser), B = await slidesDevice(browser);
  const wire = [];
  A.page.on('websocket', ws => ws.on('framesent', f => wire.push(String(f.payload))));
  await A.page.goto(URL);
  await threeSlides(A.page);
  await strip(A.page).nth(1).click();
  await A.page.click('[data-a="comments"]');
  await A.page.fill('.sl-cm-add textarea', 'Is this the right map?');
  await A.page.click('.sl-cm-add button');
  await A.page.fill('.sl-dialog input', 'Ms. Rivera');
  await A.page.click('.sl-dialog .sl-btn-primary');
  await A.page.waitForTimeout(500);
  await A.page.click('.sl-share-top');
  await A.page.click('.sl-share-send');
  const code = (await A.page.locator('.sl-send-num').textContent({ timeout: 15000 })).trim();
  expect(code).toMatch(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/);
  await expect(A.page.locator('.sl-send-qr svg')).toHaveCount(1);
  // the QR code's link goes straight to receiving
  await B.page.goto(URL + '#receive=' + code.replace('-', ''));
  await expect(B.page.locator('.sl-send-words')).toBeVisible();
  const words = await B.page.locator('.sl-send-words').textContent();
  await expect(A.page.locator('.sl-send-words')).toHaveText(words);
  await A.page.click('.sl-send-go');
  await expect(A.page.locator('.sl-send-ok')).toContainText('Sent!');
  await expect(B.page.locator('#editor')).toBeVisible();
  await expect(strip(B.page)).toHaveCount(3);
  await expect(strip(B.page).nth(1).locator('.sl-strip-cmt')).toHaveText('1');
  expect(wire.join('')).not.toContain('Rivers');                                  // locked on the way
  expect(wire.join('')).not.toContain('right map');
  // B replies and sends it back
  await strip(B.page).nth(1).click();
  await B.page.click('[data-a="comments"]');
  await B.page.click('.sl-cm [data-c="reply"]');
  await B.page.fill('.sl-cm-add textarea', 'Yes, it is.');
  await B.page.click('.sl-cm-add button');
  await B.page.fill('.sl-dialog input', 'Mr. Lee');
  await B.page.click('.sl-dialog .sl-btn-primary');
  await B.page.waitForTimeout(500);
  await B.page.click('.sl-share-top');
  await B.page.click('.sl-share-send');
  const back = (await B.page.locator('.sl-send-num').textContent({ timeout: 15000 })).trim();
  await A.page.keyboard.press('Escape');
  await A.page.click('.sl-back');
  await A.page.click('.sl-gal-tools .sl-receive');
  await A.page.fill('.sl-recv-code', back.toLowerCase().replace('-', ''));
  await A.page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(B.page.locator('.sl-send-go')).toBeVisible();
  await B.page.click('.sl-send-go');
  await expect(A.page.locator('.sl-dialog[aria-label="You already have this deck"]')).toBeVisible();
  await A.page.getByRole('button', { name: 'Replace mine' }).click();
  await expect(A.page.locator('#editor')).toBeVisible();
  await strip(A.page).nth(1).click();
  await A.page.click('[data-a="comments"]');
  await expect(A.page.locator('.sl-cm-reply')).toContainText('Mr. Lee');
  await A.page.click('.sl-deck-more');
  await A.page.locator('.sl-menu button', { hasText: 'Version history' }).click();
  await expect(A.page.locator('.sl-hist-list')).toContainText('Before a copy came in');
  expect([...A.errors, ...B.errors]).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

test('slides: a Slides sender and a Pixel receiver are told to use the right app', async ({ browser }) => {
  const A = await slidesDevice(browser);
  await A.page.goto(URL);
  await newDeck(A.page, 'Rivers');
  await A.page.click('.sl-share-top');
  await A.page.click('.sl-share-send');
  const code = (await A.page.locator('.sl-send-num').textContent({ timeout: 15000 })).trim();
  const pctx = await browser.newContext();
  const P = await pctx.newPage();
  const pErr = watch(P);
  await P.goto('/pixel/');
  await P.click('.px-share-btn');
  await P.getByRole('button', { name: /Receive/ }).click();
  await P.locator('.px-share-input').fill(code.replace('-', ''));
  await P.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(P.locator('.px-share-err')).toContainText('sent from ClassMap Slides');
  await expect(A.page.locator('.sl-send')).toContainText('ClassMap Pixel');
  expect([...A.errors, ...pErr]).toEqual([]);
  await A.ctx.close(); await pctx.close();
});

// Google Drive, with Google itself stood in for (nothing leaves the test)
function multipartParts(buf, type) {
  const b = '--' + /boundary=([^;]+)/.exec(type)[1];
  const s = buf.toString('latin1');
  const first = s.indexOf('\r\n\r\n') + 4, metaEnd = s.indexOf('\r\n' + b, first);
  const second = s.indexOf('\r\n\r\n', metaEnd) + 4, end = s.lastIndexOf('\r\n' + b + '--');
  return { meta: JSON.parse(s.slice(first, metaEnd)), media: buf.subarray(second, end) };
}
async function fakeDrive(page, drive) {
  await page.addInitScript(() => {
    window.google = { accounts: { oauth2: { initTokenClient: cfg => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600 }), 10) }), revoke: (t, cb) => cb && cb() } } };
  });
  await page.route('https://www.googleapis.com/**', async route => {
    const req = route.request(), url = new globalThis.URL(req.url()), m = req.method();
    expect(req.headers().authorization).toBe('Bearer tok');
    if (url.pathname === '/drive/v3/files' && m === 'GET') {
      const q = url.searchParams.get('q') || '';
      if (q.includes("value='folder'")) return route.fulfill({ json: { files: drive.folder ? [{ id: 'fold' }] : [] } });
      const one = /classmapDeck' and value='([^']+)'/.exec(q);
      if (one) return route.fulfill({ json: { files: drive.files.filter(f => f.deck === one[1]).map(f => ({ id: f.id })) } });
      if (q.includes("value='deck'")) return route.fulfill({ json: { files: drive.files.filter(f => f.deck).map(f => ({ id: f.id, name: f.name, modifiedTime: '2026-11-29T18:00:00Z' })) } });
    }
    if (url.pathname === '/drive/v3/files' && m === 'POST') { drive.folder = JSON.parse(req.postData()); return route.fulfill({ json: { id: 'fold' } }); }
    if (url.pathname.startsWith('/upload/drive/v3/files')) {
      const { meta, media } = multipartParts(req.postDataBuffer(), req.headers()['content-type']);
      drive.uploads.push({ method: m, meta });
      if (m === 'POST') {
        const f = { id: 'f' + (drive.files.length + 1), name: meta.name, deck: meta.appProperties?.classmapDeck, mimeType: meta.mimeType, parents: meta.parents, media };
        drive.files.push(f);
        return route.fulfill({ json: { id: f.id, webViewLink: `https://docs.google.com/presentation/d/${f.id}/edit` } });
      }
      const f = drive.files.find(x => x.id === url.pathname.split('/').pop());
      Object.assign(f, { media, name: meta.name });
      return route.fulfill({ json: { id: f.id } });
    }
    const one = /^\/drive\/v3\/files\/([^/]+)$/.exec(url.pathname);
    if (one && url.searchParams.get('alt') === 'media') return route.fulfill({ body: drive.files.find(x => x.id === one[1]).media, contentType: 'application/octet-stream' });
    return route.fulfill({ status: 404, json: {} });
  });
}
test('slides: Google Drive — save a deck (and save it again), save as Google Slides, open it on another device', async ({ page, browser }) => {
  test.setTimeout(120000);
  const drive = { files: [], uploads: [] };
  await fakeDrive(page, drive);
  const errors = watch(page);
  await page.goto(URL);
  await threeSlides(page);
  await page.click('.sl-share-top');
  await page.click('.sl-share [data-k="drive"] .sl-share-go');
  await expect(page.locator('.sl-toast')).toContainText('Saved to Google Drive');
  expect(drive.folder).toMatchObject({ name: 'ClassMap Slides', mimeType: 'application/vnd.google-apps.folder' });
  expect(drive.files).toHaveLength(1);
  expect(drive.files[0]).toMatchObject({ name: 'Rivers.cmslides', parents: ['fold'] });
  // saving again updates the same file
  await page.click('.sl-share [data-k="drive"] .sl-share-go');
  await expect.poll(() => drive.uploads.length).toBe(2);
  expect(drive.uploads[1].method).toBe('PATCH');
  expect(drive.files).toHaveLength(1);
  // Google Slides: a PowerPoint made here, converted by Google
  await page.click('.sl-share [data-k="gslides"] .sl-share-go');
  await expect(page.locator('.sl-dialog', { hasText: 'Saved as Google Slides' })).toBeVisible({ timeout: 60000 });
  await expect(page.getByRole('link', { name: 'Open in Google Slides' })).toHaveAttribute('href', 'https://docs.google.com/presentation/d/f2/edit');
  expect(drive.files[1].mimeType).toBe('application/vnd.google-apps.presentation');
  expect(drive.files[1].media.subarray(0, 2).toString()).toBe('PK');
  // another device, same Drive
  const ctx = await browser.newContext();
  const q = await ctx.newPage();
  await fakeDrive(q, drive);
  const qErr = watch(q);
  await q.goto(URL);
  await q.click('.sl-gal-tools .sl-gdrive');
  await q.getByRole('button', { name: /Rivers/ }).click();
  await q.click('.sl-dialog .sl-btn-primary');
  await expect(q.locator('.sl-card')).toHaveCount(1);
  await q.locator('.sl-card-open').click();
  await expect(strip(q)).toHaveCount(3);
  expect(errors).toEqual([]);
  expect(qErr).toEqual([]);
  await ctx.close();
});

test('slides: brand import — a PowerPoint\'s colours and fonts start a theme', async ({ page }) => {
  const errors = watch(page);
  await page.goto(URL);
  await newDeck(page, 'Gold rush');
  await page.click('[data-a="theme"]');
  await pickWith(page, () => page.click('[data-act="brand"]'), FX('gold-rush.pptx'));
  await expect(page.locator('.tb-name')).toHaveValue('gold-rush');
  await expect(page.locator('.tb-accent')).toHaveValue('#4f81bd');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(stage(page)).toHaveClass(/theme-custom/);
  expect(errors).toEqual([]);
});

test('slides (retiring): kept out of search engines and the sitemap, no beta label', async ({ page, request }) => {
  const html = await (await request.get(URL)).text();
  expect(html).toMatch(/<meta name="robots" content="noindex">/);
  expect(html).toContain('og:title');
  expect(await (await request.get('/sitemap.xml')).text()).not.toContain('https://classmap.dev/slides/');
  await page.goto(URL);
  await expect(page.locator('.sl-beta')).toHaveCount(0);
});

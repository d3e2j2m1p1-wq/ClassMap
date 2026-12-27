// The shared catalog (src/site/catalog.js): Grab from in Slides, Send to Slides from Seating, Pixel
// and Library, and Recent in the app bar. Everything stays in this browser.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';

const COVER = readFileSync(new URL('./fixtures/cover.png', import.meta.url)).toString('base64');
const stage = page => page.locator('.sl-stage .sl-slide');
const strip = page => page.locator('.sl-strip-item');
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };

// One of everything, made through each app's own storage: a list and its chart, a deck, a book, Pixel art
async function seed(page) {
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await page.evaluate(() => new Promise(res => {
    const students = ['Ana Ruiz', 'Ben Cole', 'Cara Diaz', 'Dev Shah'].map((n, i) => ({ id: 's' + i, name: n }));
    const data = { classes: [{ id: 'c1', name: 'Room 12', color: '#0E8A9E', students, hardRules: [] }], charts: [{ id: 'ch1', classId: 'c1', name: 'Monday', date: '2026-12-07', savedAt: Date.now(),
      data: { layoutItems: [{ id: 't1', type: 'table', x: 100, y: 100, rotation: 0, seatPositions: [{ x: 14, y: 14 }, { x: 76, y: 14 }, { x: 14, y: 76 }, { x: 76, y: 76 }] }, { id: 'b', type: 'board', x: 80, y: 20, rotation: 0 }],
        assignments: { t1_0: 's0', t1_1: 's1', t1_2: 's2', t1_3: 's3' } } }] };
    const r = indexedDB.open('classmap', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const tx = r.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put(data, 'landingData'); tx.oncomplete = () => { r.result.close(); res(); }; };
  }));
  await page.goto('/library/#/books');
  await page.waitForFunction(() => window.__lib);
  await page.evaluate(async png => {
    const st = window.__lib.store;
    const cover = await st.saveCover(new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))], { type: 'image/png' }));
    await st.saveBook({ title: 'Holes', authors: ['Louis Sachar'], level: 'R', pages: 233, year: 1998, cover });
    await window.__lib.load();
  }, COVER);
  await page.goto('/pixel/?new=1&w=8&h=8&name=Robot');
  await expect(page.locator('.px-name')).toHaveValue('Robot');
  await page.goto('/slides/');
  await page.evaluate(async () => {
    const { newDeck, titleSlide, contentSlide } = await import('/src/slides/model.js');
    const { saveDeck } = await import('/src/slides/store.js');
    const d = newDeck({ title: 'Source' });
    d.slides.push(contentSlide(), titleSlide('Last one'));
    await saveDeck(d);
  });
}
async function newDeck(page, name) {
  await page.goto('/slides/');
  await page.click('.sl-gal-actions .sl-new');
  await page.fill('.sl-nd-name', name);
  await page.click('.sl-format[data-f="slides16"]');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(page.locator('#editor')).toBeVisible();
  await expect(stage(page).locator('.ProseMirror').first()).toBeFocused();     // the new deck's title has the cursor
}
async function grab(page) {
  await page.click('[data-a="insert"]');
  await page.locator('.sl-palette-q').fill('From ClassMap');
  await page.locator('.sl-palette-q').press('Enter');
  await expect(page.locator('.cm-grab')).toBeVisible();
}
const tab = (page, name) => page.locator('.cm-grab').getByRole('tab', { name });

// these walk through several apps in one test: more than the usual 30 s when the computer is busy
test.describe.configure({ timeout: 90_000 });

test('grab from: Slides takes a chart, a list, Pixel art, a book and another deck’s slides', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'en'); } });
  await seed(page);
  await newDeck(page, 'Lesson');
  const pics = () => stage(page).locator('img').count();

  // Seating: the chart (as a picture) and the list, each with its own section
  await grab(page);
  await expect(tab(page, 'Seating charts')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.cm-grab-body h3')).toHaveText(['Seating charts', 'Classes']);
  const chart = page.locator('.cm-grab-card.k-chart');
  await expect(chart).toHaveCount(1);
  await expect(chart.locator('.cm-grab-name')).toHaveText('Monday');
  await expect(chart.locator('.cm-grab-sub')).toContainText('Room 12');
  await expect(chart.locator('img')).toBeVisible();
  await expect(page.locator('.cm-grab-card.k-list .cm-grab-sub')).toHaveText('4 students');
  const before = await pics();
  await chart.click();
  await expect(page.locator('.cm-grab')).toHaveCount(0);
  await expect.poll(pics).toBe(before + 1);

  // the list: a name picker that follows it, or the names as a list
  await grab(page);
  await page.locator('.cm-grab-card.k-list').click();
  await expect(page.locator('.cm-grab-use')).toContainText('Add “Room 12”');
  await page.locator('.cm-grab-btn', { hasText: 'As a name picker' }).click();
  await expect(stage(page).locator('.sl-picker')).toHaveCount(1);
  await grab(page);
  await page.locator('.cm-grab-card.k-list').click();
  await page.locator('.cm-grab-btn', { hasText: 'As a list of names' }).click();
  await expect(stage(page)).toContainText('Ana Ruiz');
  await expect(stage(page)).toContainText('Dev Shah');

  // Pixel art: a crisp picture
  await grab(page);
  await tab(page, 'Pixel').click();
  await expect(page.locator('.cm-grab-card.k-art .cm-grab-name')).toHaveText('Robot');
  await expect(page.locator('.cm-grab-card.k-art .cm-grab-sub')).toHaveText('8 × 8');
  const n = await pics();
  await page.locator('.cm-grab-card.k-art').click();
  await expect.poll(pics).toBe(n + 1);

  // Library: a book slide of its own, with the cover and the facts
  const slides0 = await strip(page).count();
  await grab(page);
  await tab(page, 'Library').click();
  await expect(page.locator('.cm-grab-card.k-book .cm-grab-sub')).toHaveText('Louis Sachar');
  await page.locator('.cm-grab-card.k-book').click();
  await page.locator('.cm-grab-btn', { hasText: 'As a book slide' }).click();
  await expect(strip(page)).toHaveCount(slides0 + 1);
  await expect(stage(page)).toContainText('Holes');
  await expect(stage(page)).toContainText('by Louis Sachar');
  await expect(stage(page)).toContainText('Level: R');
  await expect(stage(page).locator('img')).toHaveCount(1);

  // Slides: another deck's slides are copied in (this deck isn't offered); search narrows the list
  await grab(page);
  await tab(page, 'Slides').click();
  await expect(page.locator('.cm-grab-card.k-deck .cm-grab-name')).toHaveText(['Source']);
  await page.locator('.cm-grab-search input').fill('zzz');
  await expect(page.locator('.cm-grab-note')).toHaveText('Nothing matches “zzz”.');
  await page.locator('.cm-grab-search input').fill('sour');
  await page.locator('.cm-grab-card.k-deck').click();
  await expect(strip(page)).toHaveCount(slides0 + 4);
  await expect(page.locator('.sl-toast')).toContainText('Added 3 slides from “Source”');

  // Escape closes it; the tabs move with the arrow keys
  await grab(page);
  await page.keyboard.press('Shift+Tab');
  await tab(page, 'Seating charts').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'Notes')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('.cm-grab')).toHaveCount(0);

  // it all stays after a reload
  await page.waitForTimeout(900);
  await page.reload();
  await expect(strip(page)).toHaveCount(slides0 + 4);
  expect(errors).toEqual([]);
});

test('grab from in Spanish: every word, and lists in the teacher’s own words', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'es'); localStorage.setItem('cm-terms', JSON.stringify({ list: 'team', people: 'players' })); } });
  await seed(page);
  await newDeck(page, 'Práctica');
  await page.click('[data-a="insert"]');
  await page.locator('.sl-palette-q').fill('De ClassMap');
  await page.locator('.sl-palette-q').press('Enter');
  await expect(page.locator('.cm-grab h2')).toHaveText('De ClassMap');
  await expect(page.locator('.cm-grab [role="tab"]')).toHaveText(['Mapas de asientos', 'Notas', 'Diapositivas', 'Biblioteca', 'Pixel']);
  await expect(page.locator('.cm-grab-body h3')).toHaveText(['Mapas de asientos', 'Equipos']);
  await expect(page.locator('.cm-grab-card.k-list .cm-grab-sub')).toHaveText('4 jugadores');
  await page.locator('.cm-grab-card.k-list').click();
  await expect(page.locator('.cm-grab-btn')).toHaveText(['Como selector de nombres', 'Como lista de nombres']);
  await page.locator('.cm-grab-btn').first().click();
  await expect(stage(page).locator('.sl-picker')).toHaveCount(1);
  expect(await page.evaluate(() => [...(window.__slidesMissing || [])])).toEqual([]);
  expect(errors).toEqual([]);
});

test('send to Slides: a chart from Seating, a book from Library and Pixel art, into a new deck or one you have', async ({ page, context }) => {
  const errors = watch(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'en'); localStorage.setItem('cm-ai', JSON.stringify({ tipSeen: true })); localStorage.setItem('cm-welcome-seen', '1'); } });
  await seed(page);

  // Seating: the chart card's Slides button → a new deck with a slide of the chart
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await page.evaluate(() => window.__cm.goHome());
  await page.locator('.class-item', { hasText: 'Room 12' }).first().click();
  const card = page.locator('.chart-card').first();
  await card.hover();
  await card.locator('.chart-card-slides').click();
  let [tab2] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Slides', exact: true }).click()]);
  await expect(tab2.locator('.sl-take-dlg')).toBeVisible();
  await expect(tab2.locator('.sl-take-dlg')).toContainText('Where should “Monday” go?');
  await expect(tab2.locator('.sl-take-deck b')).toHaveText(['Source']);
  await tab2.locator('.sl-take-dlg .sl-btn-primary').click();          // New deck
  await expect(tab2.locator('#editor')).toBeVisible();
  await expect(tab2.locator('.sl-deck-title')).toHaveValue('Monday');
  await expect(tab2.locator('.sl-strip-item')).toHaveCount(2);
  await expect(stage(tab2).locator('img')).toHaveCount(1);
  await expect(stage(tab2)).toContainText('Monday');
  await tab2.close();

  // Library: the book's page → Send to Slides → the end of a deck you have
  await page.goto('/library/#/books');
  await page.waitForFunction(() => window.__lib);
  await page.locator('.lb-book', { hasText: 'Holes' }).first().click();
  [tab2] = await Promise.all([context.waitForEvent('page'), page.locator('.lb-slides-btn').click()]);
  await tab2.locator('.sl-take-deck', { hasText: 'Source' }).click();
  await expect(tab2.locator('.sl-deck-title')).toHaveValue('Source');
  await expect(tab2.locator('.sl-strip-item')).toHaveCount(4);
  await expect(tab2.locator('.sl-strip-item').last()).toHaveAttribute('aria-current', 'true');
  await expect(stage(tab2)).toContainText('Holes');
  await tab2.close();

  // Pixel: an artwork's menu → Send to Slides
  await page.goto('/pixel/');
  await page.locator('.px-card', { hasText: 'Robot' }).locator('.px-card-more').click();
  [tab2] = await Promise.all([context.waitForEvent('page'), page.locator('.px-menu [data-a="slides"]').click()]);
  await tab2.locator('.sl-take-dlg .sl-btn-primary').click();
  await expect(tab2.locator('.sl-deck-title')).toHaveValue('Robot');
  await expect(stage(tab2).locator('img')).toHaveCount(1);
  // nothing is left behind once it's taken
  expect(await tab2.evaluate(async () => (await import('/src/site/catalog.js')).takeParcel({ wait: 0 }))).toBeNull();
  await tab2.close();
  expect(errors).toEqual([]);
});

test('recent: what was opened in any app, newest first, one tap to open it again', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'en'); localStorage.setItem('cm-ai', JSON.stringify({ tipSeen: true })); localStorage.setItem('cm-welcome-seen', '1'); } });
  await seed(page);
  // nothing yet (making the Pixel art opened it: start from an empty list)
  await page.goto('/slides/');
  await page.evaluate(() => localStorage.removeItem('cm-recent'));
  await page.locator('.sl-appbar .cm-bar-recent').click();
  await expect(page.locator('.cm-bar-rpop')).toContainText('Nothing yet.');
  await page.keyboard.press('Escape');
  await expect(page.locator('.cm-bar-rpop')).toBeHidden();
  // a deck, a book, a chart, then Pixel art
  await page.locator('.sl-card', { hasText: 'Source' }).locator('.sl-card-open').click();
  await expect(page.locator('#editor')).toBeVisible();
  await page.goto('/library/#/books');
  await page.waitForFunction(() => window.__lib);
  await page.locator('.lb-book', { hasText: 'Holes' }).first().click();
  await expect(page.locator('.lb-book-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await page.evaluate(() => window.__cm.goHome());
  await page.locator('.class-item', { hasText: 'Room 12' }).first().click();
  await page.locator('.chart-card').first().click();
  await expect(page.locator('#landing-page')).toBeHidden();
  await page.goto('/pixel/');
  await page.locator('.px-card', { hasText: 'Robot' }).locator('.px-card-open').click();
  await expect(page.locator('.px-name')).toHaveValue('Robot');

  // in Slides, the list has all four, newest first
  await page.goto('/slides/');
  const rbtn = page.locator('.sl-appbar .cm-bar-recent');
  await rbtn.click();
  await expect(rbtn).toHaveAttribute('aria-expanded', 'true');
  const items = page.locator('.cm-bar-rpop .cm-bar-ritem');
  await expect(items.locator('span')).toHaveText(['Robot', 'Room 12 · Monday', 'Holes', 'Source']);
  await expect(items.locator('small')).toHaveText(['Pixel', 'Seating charts', 'Library', 'Slides']);
  // the arrow keys move through it
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  // the chart opens straight away in Seating
  await items.nth(1).click();
  await page.waitForFunction(() => window.__classmapStarted);
  await expect(page.locator('#landing-page')).toBeHidden();
  await expect(page).toHaveURL(/\/app\/$/);
  // the book opens on its page in Library (from Seating's home page, where its app bar is)
  await page.evaluate(() => window.__cm.goHome());
  await page.locator('#cmBar .cm-bar-recent').click();
  await page.locator('.cm-bar-rpop .cm-bar-ritem', { hasText: 'Holes' }).click();
  await expect(page.locator('.lb-book-dialog')).toBeVisible();
  await expect(page.locator('.lb-book-dialog h2')).toHaveText('Holes');

  // something deleted since is dropped from the list when it's tried
  await page.goto('/slides/');
  await page.evaluate(async () => { const { listDecks, deleteDeck } = await import('/src/slides/store.js'); for (const m of await listDecks()) if (m.title === 'Source') await deleteDeck(m.id); });
  await page.locator('.sl-appbar .cm-bar-recent').click();
  await page.locator('.cm-bar-rpop .cm-bar-ritem', { hasText: 'Source' }).click();
  await expect(page.locator('.sl-toast')).toContainText('That deck is no longer on this device.');
  await page.locator('.sl-appbar .cm-bar-recent').click();
  await expect(page.locator('.cm-bar-rpop .cm-bar-ritem span')).not.toContainText(['Source']);

  // on a phone, Recent is in the Apps menu
  await page.setViewportSize({ width: 375, height: 760 });
  await page.keyboard.press('Escape');
  await expect(page.locator('.sl-appbar .cm-bar-recent')).toBeHidden();
  await page.locator('.sl-appbar .cm-bar-menu-btn').click();
  await expect(page.locator('.cm-bar-pop .cm-bar-ritem').first()).toBeVisible();
  await expect(page.locator('.cm-bar-pop a[data-app]')).toHaveCount(4);          // Pixel is retiring: four apps in the menu
  await page.keyboard.press('Escape');

  // Clear the list
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('.sl-appbar .cm-bar-recent').click();
  await page.locator('.cm-bar-rclear').click();
  await expect(page.locator('.cm-bar-rpop')).toContainText('Nothing yet.');
  expect(await page.evaluate(() => localStorage.getItem('cm-recent'))).toBe('[]');
  expect(errors).toEqual([]);
});

test('a Paint picture goes over whole, through Paint’s own renderer, and big ones are scaled down', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/pixel/');
  const r = await page.evaluate(async () => {
    const { createPaint } = await import('/src/pixel/paint/doc.js');
    const { saveArtwork } = await import('/src/pixel/storage/db.js');
    const { artBlob } = await import('/src/site/catalog.js');
    const sizeOf = async blob => { const b = await createImageBitmap(blob); return [b.width, b.height]; };
    const small = createPaint({ name: 'Sky', width: 300, height: 200, background: '#3366ff' });
    const big = createPaint({ name: 'Mural', width: 4000, height: 1000 });
    await saveArtwork(small, ''); await saveArtwork(big, '');
    const a = await artBlob(small.id), b = await artBlob(big.id);
    // the colour of the middle of the small one
    const bmp = await createImageBitmap(a.blob), c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d');
    g.drawImage(bmp, 0, 0);
    return { a: await sizeOf(a.blob), b: await sizeOf(b.blob), type: a.blob.type, alt: a.alt, pixel: a.pixel, px: [...g.getImageData(150, 100, 1, 1).data] };
  });
  expect(r.a).toEqual([300, 200]);
  expect(r.b).toEqual([2400, 600]);
  expect(r.type).toBe('image/png');
  expect(r.alt).toBe('Sky');
  expect(r.pixel).toBe(false);
  expect(r.px).toEqual([0x33, 0x66, 0xff, 255]);
  expect(errors).toEqual([]);
});

// A readable copy of two Notes pages, as ClassMap Notes keeps them (classmap/catalog.ts in the Notes fork)
async function seedNotes(page) {
  await page.evaluate(() => new Promise(res => {
    const r = indexedDB.open('classmap-notes-index', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pages', { keyPath: 'key' });
    r.onsuccess = () => {
      const tx = r.result.transaction('pages', 'readwrite');
      tx.objectStore('pages').put({ key: 'ws1/p1', ws: 'ws1', page: 'p1', notebook: 'Science', title: 'Plants', updatedAt: Date.now(), seen: 1, pictures: 0,
        items: [{ kind: 'h1', text: 'Plants' }, { kind: 'h2', text: 'Roots' }, { kind: 'li', level: 0, text: 'Take in water' }, { kind: 'li', level: 0, text: 'Hold the plant' }, { kind: 'h2', text: 'Leaves' }, { kind: 'p', text: 'Leaves make food from light.' }] });
      tx.objectStore('pages').put({ key: 'ws1/p2', ws: 'ws1', page: 'p2', notebook: 'Science', title: 'Lab partners', updatedAt: Date.now() - 1000, seen: 1, pictures: 0,
        items: [{ kind: 'h1', text: 'Lab partners' }, { kind: 'li', level: 0, text: '☐ Mia Rossi' }, { kind: 'li', level: 0, text: '☑ Ben Ortiz' }, { kind: 'li', level: 0, text: 'Zoe Park' }] });
      tx.oncomplete = () => { r.result.close(); res(); };
    };
  }));
}

test('Notes pages in From ClassMap: as slides in Slides, or their list as a name picker', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'en'); } });
  await seed(page);
  await seedNotes(page);
  await newDeck(page, 'Science');
  await grab(page);
  await expect(page.locator('.cm-grab [role="tab"]')).toHaveText(['Seating charts', 'Notes', 'Slides', 'Library', 'Pixel']);
  await tab(page, 'Notes').click();
  await expect(page.locator('.cm-grab-card.k-page .cm-grab-name')).toHaveText(['Plants', 'Lab partners']);
  await expect(page.locator('.cm-grab-card.k-page .cm-grab-sub').first()).toHaveText('Science');
  await expect(page.locator('.cm-grab-card.k-page .cm-grab-text').first()).toContainText('Roots');
  const n = await strip(page).count();
  await page.locator('.cm-grab-card.k-page', { hasText: 'Plants' }).click();
  await expect(page.locator('.cm-grab-btn')).toHaveText(['As slides', 'Its list as names']);
  await page.locator('.cm-grab-btn', { hasText: 'As slides' }).click();
  await expect.poll(() => strip(page).count()).toBeGreaterThanOrEqual(n + 2);
  await expect(strip(page).filter({ hasText: 'Roots' })).toHaveCount(1);
  await expect(strip(page).filter({ hasText: 'Leaves' })).toHaveCount(1);
  // a list on a page → names typed into a name picker (no check boxes)
  await grab(page);
  await tab(page, 'Notes').click();
  await page.locator('.cm-grab-card.k-page', { hasText: 'Lab partners' }).click();
  await page.locator('.cm-grab-btn', { hasText: 'Its list as names' }).click();
  await expect(stage(page).locator('.sl-picker')).toHaveCount(1);
  const names = await page.evaluate(async () => {
    const { currentDeck } = await import('/src/slides/editor.js');
    return currentDeck().slides.flatMap(s => s.blocks).find(b => b.type === 'picker')?.names;
  });
  expect(names).toBe('Mia Rossi\nBen Ortiz\nZoe Park');
  expect(errors).toEqual([]);
});

test('the From ClassMap page for Notes: what Notes can take, handed back to the page around it', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'en'); } });
  await seed(page);
  await seedNotes(page);
  // a page on the same site that shows /grab/ in a frame, the way Notes does
  await page.goto('/privacy/');
  const open = () => page.evaluate(() => {
    window.__got = undefined;
    const f = document.createElement('iframe');
    f.src = '/grab/?for=notes'; f.id = 'g';
    f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:9999';
    addEventListener('message', e => { if (e.data?.type === 'cm-grab') { window.__got = e.data; f.remove(); } }, { once: true });
    document.body.append(f);
  });
  const frame = page.frameLocator('#g');
  await open();
  // Notes isn't offered to itself
  await expect(frame.locator('.cm-grab [role="tab"]')).toHaveText(['Seating charts', 'Slides', 'Library', 'Pixel']);
  await frame.locator('.cm-grab-card.k-list').click();
  await expect(frame.locator('.cm-grab-btn')).toHaveText(['As a checklist', 'As a list of names']);
  await frame.locator('.cm-grab-btn', { hasText: 'As a checklist' }).click();
  await page.waitForFunction(() => window.__got);
  let got = await page.evaluate(() => ({ ...window.__got.parcel, as: window.__got.as }));
  expect(got).toMatchObject({ type: 'names', as: 'todo', title: 'Room 12', names: ['Ana Ruiz', 'Ben Cole', 'Cara Diaz', 'Dev Shah'] });
  await expect(page.locator('#g')).toHaveCount(0);
  // a deck → an outline of its words
  await open();
  await frame.getByRole('tab', { name: 'Slides' }).click();
  await frame.locator('.cm-grab-card.k-deck').click();
  await page.waitForFunction(() => window.__got);
  got = await page.evaluate(() => window.__got.parcel);
  expect(got.type).toBe('outline');
  expect(got.title).toBe('Source');
  expect(got.items.filter(i => i.kind === 'h2').map(i => i.text)).toEqual(['Source', 'Last one']);
  // a book with its cover; a chart as a picture (a Blob comes through)
  await open();
  await frame.getByRole('tab', { name: 'Library' }).click();
  await frame.locator('.cm-grab-card.k-book').click();
  await expect(frame.locator('.cm-grab-btn')).toHaveText(['With its cover', 'As a picture']);
  await frame.locator('.cm-grab-btn').first().click();
  await page.waitForFunction(() => window.__got);
  got = await page.evaluate(() => ({ type: window.__got.parcel.type, title: window.__got.parcel.title, cover: window.__got.parcel.cover instanceof Blob }));
  expect(got).toEqual({ type: 'book', title: 'Holes', cover: true });
  // closing it hands back nothing
  await open();
  await expect(frame.locator('.cm-grab')).toBeVisible();
  await frame.locator('.cm-grab-search input').press('Escape');
  await page.waitForFunction(() => window.__got);
  expect(await page.evaluate(() => window.__got.parcel)).toBeNull();
  expect(errors).toEqual([]);
});

test('send to Notes: from a chart, a deck and Pixel art, Notes opens and makes a page of it', async ({ page, context }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'en'); localStorage.setItem('cm-ai', JSON.stringify({ tipSeen: true })); localStorage.setItem('cm-welcome-seen', '1'); } });
  await seed(page);
  // Notes (src/notes/, at /notes/ since N8) takes what was sent and opens it as a new page
  const made = async (tab, title, { picture = false, lines = 0 } = {}) => {
    await expect(tab.locator('.nt-title')).toHaveValue(title, { timeout: 15000 });
    if (picture) await expect(tab.locator('.ProseMirror img')).toHaveCount(1);
    if (lines) await expect(tab.locator('.ProseMirror li, .ProseMirror h1, .ProseMirror h2, .ProseMirror h3, .ProseMirror p:not(:empty)')).not.toHaveCount(0);
  };
  // Seating: the chart card asks where to
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await page.evaluate(() => window.__cm.goHome());
  await page.locator('.class-item', { hasText: 'Room 12' }).first().click();
  await page.locator('.chart-card').first().hover();
  await page.locator('.chart-card .chart-card-slides').first().click();
  let [tab2] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Notes', exact: true }).click()]);
  await made(tab2, 'Monday', { picture: true });
  await tab2.close();
  // Slides: the deck menu
  await page.goto('/slides/');
  await page.locator('.sl-card', { hasText: 'Source' }).locator('.sl-card-open').click();
  await page.click('.sl-deck-more');
  // the deck menu is longer than this screen is tall: it scrolls, and its last items can be reached
  const box = await page.locator('.sl-menu').boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(800);
  [tab2] = await Promise.all([context.waitForEvent('page'), page.getByRole('menuitem', { name: 'Send to Notes (as an outline)' }).click()]);
  await made(tab2, 'Source', { lines: 2 });
  await tab2.close();
  // Pixel
  await page.goto('/pixel/');
  await page.locator('.px-card', { hasText: 'Robot' }).locator('.px-card-more').click();
  [tab2] = await Promise.all([context.waitForEvent('page'), page.locator('.px-menu [data-a="notes"]').click()]);
  await made(tab2, 'Robot', { picture: true });
  // a parcel for Notes is never picked up by Slides
  await page.evaluate(async () => { const { putParcel } = await import('/src/site/catalog.js'); await putParcel({ type: 'names', names: ['x'], to: 'notes' }); });
  expect(await page.evaluate(async () => (await import('/src/site/catalog.js')).takeParcel({ wait: 0 }))).toBeNull();
});

test('recent: a Notes page opens at its notebook and page', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'en'); localStorage.setItem('cm-recent', JSON.stringify([{ app: 'notes', kind: 'page', id: 'wsA/pageB', title: 'Plants', at: Date.now() }])); } });
  await page.goto('/slides/');
  await page.locator('.sl-appbar .cm-bar-recent').click();
  const item = page.locator('.cm-bar-rpop .cm-bar-ritem');
  await expect(item.locator('small')).toHaveText('Notes');
  await expect(item.locator('span')).toHaveText('Plants');
  await expect(item).toHaveAttribute('href', '/notes/workspace/wsA/pageB');
});

test('from ClassMap in Seating: names from another list or a Notes page join the roster, without doubles', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'en'); localStorage.setItem('cm-ai', JSON.stringify({ tipSeen: true })); localStorage.setItem('cm-welcome-seen', '1'); } });
  await seed(page);
  await seedNotes(page);
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await page.evaluate(() => window.__cm.goHome());
  await page.fill('#newClassInput', 'Science club');
  await page.locator('#newClassInput').press('Enter');
  await page.locator('.class-item', { hasText: 'Science club' }).first().click();
  await page.locator('.ld-tab[data-tab=roster]').click();
  await page.locator('.ld-grab-btn').click();
  // only lists (no charts), and not the list being filled
  await expect(page.locator('.cm-grab [role="tab"]')).toHaveText(['Seating charts', 'Notes']);
  await expect(page.locator('.cm-grab-body h3')).toHaveText(['Classes']);
  await expect(page.locator('.cm-grab-card .cm-grab-name')).toHaveText(['Room 12']);
  await page.locator('.cm-grab-card.k-list').click();
  await expect(page.locator('#toast')).toContainText('Added 4 students');
  const names = () => page.evaluate(() => window.__cm.store.landingData.classes.find(c => c.name === 'Science club').students.map(s => s.name));
  expect(await names()).toEqual(['Ana Ruiz', 'Ben Cole', 'Cara Diaz', 'Dev Shah']);
  // a list on a Notes page; the check boxes don't come along
  await page.locator('.ld-grab-btn').click();
  await page.locator('.cm-grab').getByRole('tab', { name: 'Notes' }).click();
  await page.locator('.cm-grab-card.k-page', { hasText: 'Lab partners' }).click();
  await expect(page.locator('#toast')).toContainText('Added 3 students');
  expect(await names()).toEqual(['Ana Ruiz', 'Ben Cole', 'Cara Diaz', 'Dev Shah', 'Mia Rossi', 'Ben Ortiz', 'Zoe Park']);
  await page.locator('.ld-grab-btn').click();
  await page.locator('.cm-grab').getByRole('tab', { name: 'Notes' }).click();
  await page.locator('.cm-grab-card.k-page', { hasText: 'Lab partners' }).click();
  await expect(page.locator('#toast')).toContainText('Added 0 students · 3 already in the roster');
  expect(errors).toEqual([]);
});

test('from ClassMap in Library: Pixel art as a book’s cover, made big with sharp pixels', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'en'); } });
  await seed(page);
  await page.goto('/library/#/books');
  await page.waitForFunction(() => window.__lib?.state.books.some(b => b.title === 'Holes'));
  const cover0 = await page.evaluate(() => window.__lib.state.books.find(b => b.title === 'Holes').cover);
  await page.locator('.lb-book', { hasText: 'Holes' }).first().click();
  await page.locator('.lb-book-dialog .sl-btn, .lb-book-dialog button', { hasText: 'Edit' }).last().click();
  await page.locator('.lb-grab').click();
  await expect(page.locator('.cm-grab [role="tab"]')).toHaveText(['Pixel', 'Seating charts']);
  await page.locator('.cm-grab-card.k-art', { hasText: 'Robot' }).click();
  await expect(page.locator('.cm-grab')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => page.evaluate(c => window.__lib.state.books.find(b => b.title === 'Holes').cover !== c, cover0)).toBe(true);
  const size = await page.evaluate(async () => { const { coverBlob } = window.__lib.store; const b = await createImageBitmap(await coverBlob(window.__lib.state.books.find(x => x.title === 'Holes').cover)); return [b.width, b.height]; });
  expect(size).toEqual([600, 600]);            // 8 × 8 pixels, each now 75 × 75
  expect(errors).toEqual([]);
});

test('from ClassMap in Pixel: a chart, a book cover or other art as a reference window', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', 'en'); } });
  await seed(page);
  await page.goto('/pixel/?new=1&w=16&h=16&name=Cat');
  await expect(page.locator('.px-name')).toHaveValue('Cat');
  const grabRef = async (tabName, card) => {
    await page.locator('.px-refs-btn').click();
    await page.locator('.px-menu [data-a="grab"]').click();
    await expect(page.locator('.cm-grab [role="tab"]')).toHaveText(['Pixel', 'Seating charts', 'Library']);
    if (tabName) await page.locator('.cm-grab').getByRole('tab', { name: tabName }).click();
    await page.locator(card).first().click();
    await expect(page.locator('.cm-grab')).toHaveCount(0);
  };
  // the artwork that's open isn't offered as its own reference
  await page.locator('.px-refs-btn').click();
  await page.locator('.px-menu [data-a="grab"]').click();
  await expect(page.locator('.cm-grab-card.k-art .cm-grab-name')).toHaveText(['Robot']);
  await page.keyboard.press('Escape');
  await grabRef(null, '.cm-grab-card.k-art');
  await grabRef('Seating charts', '.cm-grab-card.k-chart');
  await grabRef('Library', '.cm-grab-card.k-book');
  await expect(page.locator('.px-ref')).toHaveCount(3);
  await expect(page.locator('.px-ref-head')).toContainText(['Robot', 'Monday', 'Holes']);
  expect(errors).toEqual([]);
});

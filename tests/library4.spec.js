// ClassMap Library — Phase L4: stats, the Book of the week card, certificates, Book talk slides,
// Send & receive, the guide and the home page
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';

const PNG = readFileSync(new URL('./fixtures/cover.png', import.meta.url));
const CLASSES = [{ id: 'c12', name: 'Room 12', students: [{ id: 's1', name: 'Mia Rossi' }, { id: 's2', name: 'Ben Ortiz' }, { id: 's3', name: 'Zoe Park' }, { id: 's4', name: 'Liam Nguyen' }] }];

async function open(page, { lang = 'en', base = '' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(l => { try { if (!sessionStorage.getItem('lb-init')) { localStorage.setItem('cm-lang', l); sessionStorage.setItem('lb-init', '1'); } } catch {} }, lang);
  await page.goto(base + '/library/#/books');
  await page.waitForFunction(() => window.__lib);
  await page.evaluate(classes => new Promise(res => {
    const r = indexedDB.open('classmap', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const tx = r.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ classes, charts: [] }, 'landingData'); tx.oncomplete = () => { r.result.close(); res(); }; };
  }), CLASSES);
  return errors;
}
// Seeds through the page's own storage (works on the built site too). Dates: days from today
async function seed(page, { books = [], loans = [], logs = [], cover = false }) {
  return page.evaluate(async ({ books, loans, logs, png }) => {
    const st = window.__lib.store;
    const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const pic = png ? await st.saveCover(new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))], { type: 'image/png' })) : null;
    const ids = {};
    for (const b of books) ids[b.title] = (await st.saveBook({ ...b, cover: b.cover ? pic : null })).id;
    for (const l of loans) await st.saveLoan({ ...l, bookId: ids[l.title] || '', due: day(l.due ?? 14), back: l.back ? Date.now() : null, out: Date.now() });
    for (const g of logs) await st.saveLog({ ...g, bookId: ids[g.title] || '', date: g.day || day(g.date ?? 0) });
    await window.__lib.load();
    return ids;
  }, { books, loans, logs, png: cover ? PNG.toString('base64') : '' });
}
const tab = (page, name) => page.getByRole('tab', { name: new RegExp('^' + name) });
// the first day of this month and of last month, as YYYY-MM-DD
const monthDays = page => page.evaluate(() => { const d = new Date(), f = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}-01`; return { thisMonth: f(d.getFullYear(), d.getMonth()), lastMonth: d.getMonth() ? f(d.getFullYear(), d.getMonth() - 1) : f(d.getFullYear() - 1, 11) }; });

test('stats: the class tiles and a student’s tiles add up, and flip over', async ({ page }) => {
  const errors = await open(page);
  const { thisMonth, lastMonth } = await monthDays(page);
  await seed(page, {
    books: [{ title: 'Holes', genres: ['Mystery'] }, { title: 'Frindle', genres: ['Humor'] }, { title: 'Wonder', genres: ['Friendship'], copies: 2 }, { title: 'Dog Man', genres: ['Humor', 'Graphic novels'] }],
    loans: [
      { title: 'Wonder', classId: 'c12', studentId: 's1', name: 'Mia Rossi', due: -2 },
      { title: 'Wonder', classId: 'c12', studentId: 's2', name: 'Ben Ortiz', due: 5 },
      { title: 'Wonder', classId: 'c12', studentId: 's3', name: 'Zoe Park', back: true },
      { title: 'Holes', classId: 'c12', studentId: 's3', name: 'Zoe Park', back: true },
    ],
    logs: [
      { title: 'Frindle', classId: 'c12', studentId: 's1', name: 'Mia Rossi', finished: true, stars: 5, pages: 100, minutes: 60, day: thisMonth },
      { title: 'Dog Man', classId: 'c12', studentId: 's1', name: 'Mia Rossi', finished: true, stars: 4, pages: 50, day: thisMonth },
      { title: 'Holes', classId: 'c12', studentId: 's1', name: 'Mia Rossi', finished: true, stars: 3, pages: 200, minutes: 90, day: lastMonth },
      { title: 'Holes', classId: 'c12', studentId: 's3', name: 'Zoe Park', pages: 30, minutes: 20, day: thisMonth },
    ],
  });
  // the numbers themselves
  const s = await page.evaluate(async () => {
    const { classStats } = await import('/src/library/stats.js');
    const { today } = await import('/src/library/common.js');
    const st = window.__lib.state;
    return classStats(st.classes[0], st, today());
  });
  expect(s).toEqual({ finishedMonth: 2, finishedLastMonth: 1, finishedAll: 3, pagesMonth: 180, minutesMonth: 80, readersMonth: 2, students: 4, out: 2, late: 1,
    mostBorrowed: { title: 'Wonder', n: 3 }, topGenre: { genre: 'Humor', n: 2 } });
  // on the Readers tab
  await tab(page, 'Readers').click();
  const tiles = page.locator('.lb-readers-area > .lb-tiles .lb-tile');
  await expect(tiles.locator('.lb-tile-big')).toHaveText(['2', '180', '2', '2', 'Wonder', 'Humor']);
  await expect(tiles.nth(0).locator('.lb-tile-back')).toHaveText('1 last month · 3 in all');
  await expect(tiles.nth(3).locator('.lb-tile-back')).toHaveText('1 is late');
  await tiles.nth(0).click();
  await expect(tiles.nth(0)).toHaveClass(/flipped/);
  await expect(tiles.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await tiles.nth(0).press('Enter');
  await expect(tiles.nth(0)).not.toHaveClass(/flipped/);
  // Mia's own tiles
  await page.locator('.lb-reader', { hasText: 'Mia' }).click();
  const mine = page.locator('.lb-reader-page .lb-tile');
  await expect(mine.locator('.lb-tile-big')).toHaveText(['3', '150', '60', '★ 4', 'Humor']);
  await expect(mine.nth(0).locator('.lb-tile-back')).toHaveText('2 this month');
  await expect(mine.nth(1).locator('.lb-tile-back')).toHaveText('350 in all');
  expect(errors).toEqual([]);
});

test('the Book of the week card: a 1080 × 1350 picture, with a line from the teacher', async ({ page }) => {
  await open(page);
  await seed(page, { books: [{ title: 'Holes', authors: ['Louis Sachar'], level: 'V', genres: ['Mystery', 'Adventure'], cover: true }], cover: true });
  await page.click('.lb-book');
  await page.click('.lb-card-btn');
  const img = page.locator('.lb-card-img');
  await expect(img).toBeVisible({ timeout: 15000 });
  expect(await img.evaluate(i => [i.naturalWidth, i.naturalHeight])).toEqual([1080, 1350]);
  const first = await img.getAttribute('src');
  await page.fill('.lb-card-note', 'Our class can’t stop reading it!');
  // the picture is drawn again with the line (slow on a busy computer)
  await expect.poll(() => img.getAttribute('src'), { timeout: 15000 }).not.toBe(first);
  const dl = page.waitForEvent('download');
  await page.click('.lb-card-dialog .lb-btn-primary');
  const d = await dl;
  expect(d.suggestedFilename()).toBe('Book of the week - Holes.png');
  const bytes = readFileSync(await d.path());
  expect(bytes.subarray(1, 4).toString()).toBe('PNG');
  expect(bytes.readUInt32BE(16)).toBe(1080);
  expect(bytes.readUInt32BE(20)).toBe(1350);
});

test('a reading certificate prints on one page, even with many books', async ({ page }) => {
  await page.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  await open(page);
  const books = Array.from({ length: 16 }, (_, i) => ({ title: `A Rather Long Book Title Number ${i + 1}` }));
  await seed(page, { books, logs: books.map((b, i) => ({ title: b.title, classId: 'c12', studentId: 's1', name: 'Mia Rossi', finished: true, date: -i })) });
  await tab(page, 'Readers').click();
  await page.locator('.lb-reader', { hasText: 'Mia' }).click();
  await page.click('.lb-cert-btn');
  const cert = page.locator('.lb-cert-dialog .lb-cert');
  await expect(cert.locator('.lb-cert-name')).toHaveText('Mia Rossi');
  await expect(cert.locator('.lb-cert-what')).toHaveText('for finishing 16 books · Room 12');
  await expect(cert.locator('.lb-cert-list li')).toHaveCount(12);
  await expect(cert.locator('.lb-cert-more')).toHaveText('and 4 more');
  await page.click('.lb-cert-dialog .lb-btn-primary');
  expect(await page.evaluate(() => window.__printed)).toBe(1);
  await expect(page.locator('body > .lb-print-only .lb-cert')).toHaveCount(1);
  for (const format of ['Letter', 'A4']) {
    const pdf = (await page.pdf({ format })).toString('latin1');
    expect((pdf.match(/\/Type\s*\/Page\b/g) || []).length, format).toBe(1);
  }
});

test('Book talk slides go straight into ClassMap Slides', async ({ page }) => {
  const errors = await open(page);
  await seed(page, { books: [{ title: 'Holes', authors: ['Louis Sachar'], level: 'V', genres: ['Mystery'], pages: 233, cover: true }], cover: true });
  await page.click('.lb-book');
  await page.click('.lb-talk-btn');
  await expect(page.locator('.lb-dialog')).toContainText('“Book talk: Holes” is in ClassMap Slides now');
  const deck = await page.evaluate(async () => {
    const { listDecks, loadDeck } = await import('/src/slides/store.js');
    const m = (await listDecks()).find(d => d.title === 'Book talk: Holes');
    return loadDeck(m.id);
  });
  expect(deck.slides).toHaveLength(4);
  expect(deck.slides[1].blocks.map(b => b.type)).toEqual(['text', 'image', 'card']);
  expect(deck.slides[2].blocks.map(b => b.type)).toEqual(['text', 'timer']);
  expect(deck.slides[3].blocks.map(b => b.type)).toEqual(['text', 'tally']);
  expect(JSON.stringify(deck.slides[1])).toContain('Level: V');
  await page.click('.lb-dialog .lb-btn-primary');   // Open in Slides
  await page.waitForURL(/\/slides\/#\/deck\//);
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('.sl-strip-item')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('Send & receive: a whole library goes to another device, locked, with its covers and logs', async ({ browser }) => {
  test.setTimeout(90000);
  const W = 'http://127.0.0.1:8799';
  const A = await (await browser.newContext()).newPage(), B = await (await browser.newContext()).newPage();
  const wire = [];
  A.on('websocket', ws => ws.on('framesent', f => wire.push(String(f.payload))));
  await open(A, { base: W });
  await seed(A, {
    books: [{ title: 'Holes', authors: ['Louis Sachar'], cover: true }, { title: 'Frindle', authors: ['Andrew Clements'] }],
    logs: [{ title: 'Holes', classId: 'c12', studentId: 's1', name: 'Mia Rossi', finished: true, pages: 40 }],
    cover: true,
  });
  await A.click('.lb-more');
  await A.getByRole('menuitem', { name: 'Send the library to another device' }).click();
  const code = (await A.locator('.lb-send-num').textContent({ timeout: 15000 })).trim();
  expect(code).toMatch(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/);
  await expect(A.locator('.lb-send-qr svg')).toHaveCount(1);
  // the QR code's link opens Receive with the code
  await open(B, { base: W });
  await B.goto(W + '/library/#receive=' + code.replace('-', ''));
  await expect(B.locator('.lb-send-words')).toBeVisible({ timeout: 15000 });
  const words = await B.locator('.lb-send-words').textContent();
  await expect(A.locator('.lb-send-words')).toHaveText(words);
  await expect(A.locator('.lb-send-peer')).toContainText('wants to receive your library (2 books).');
  await A.click('.lb-send-go');
  await expect(A.locator('.lb-send-ok')).toContainText('Sent!');
  await expect(B.locator('.lb-dialog')).toContainText('It has 2 books. 2 new to this device');
  await B.click('.lb-dialog .lb-btn-primary');
  await expect(B.locator('.lb-book')).toHaveCount(2);
  await expect(B.locator('.lb-book', { hasText: 'Holes' }).locator('.lb-cover')).toHaveClass(/has-pic/);
  expect(await B.evaluate(() => window.__lib.state.logs.map(g => [g.name, g.pages]))).toEqual([['Mia Rossi', 40]]);
  expect(wire.join('')).not.toContain('Holes');          // locked on the way
  expect(wire.join('')).not.toContain('Mia Rossi');
});

test('the home page, the guide and the guides list link to Library', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto('/');
  await expect(page.locator('footer a[href="library/"]')).toHaveCount(1);
  await expect(page.locator('#library .pn-big')).toHaveText('Lend books, and keep track of what you watch.');
  await expect(page.locator('#library a[href="library/#/books"]')).toBeVisible();
  await expect(page.locator('#library a[href="apps/#library"]')).toBeVisible();
  await page.click('#library a[href="guides/classmap-library/"]');
  await expect(page.locator('h1')).toHaveText('ClassMap Library: a guide for teachers');
  await expect(page.locator('.guide-cta a[href="/library/#/books"]')).toBeVisible();
  await page.click('a[href="/privacy/#library"]');
  await expect(page.locator('#library')).toBeVisible();
  await page.goto('/guides/');
  await expect(page.locator('.guide-card[href="classmap-library/"]')).toHaveCount(1);
  // on a phone the header keeps to the logo, Apps and the palette button
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await expect(page.locator('.sh-apps')).toBeVisible();
  await expect(page.locator('.sh-link')).toBeHidden();
  const nav = await page.locator('.sh-bar').boundingBox();
  expect(nav.width).toBeLessThanOrEqual(390);
});

test('Spanish: tiles, card, certificate, book talk and sending are translated', async ({ page }) => {
  await page.addInitScript(() => { window.print = () => {}; });
  await open(page, { lang: 'es' });
  await seed(page, {
    books: [{ title: 'Holes', authors: ['Louis Sachar'], level: 'V', genres: ['Mystery'] }],
    loans: [{ title: 'Holes', classId: 'c12', studentId: 's2', name: 'Ben Ortiz', due: -1 }],
    logs: [{ title: 'Holes', classId: 'c12', studentId: 's1', name: 'Mia Rossi', finished: true, stars: 4 }],
  });
  await page.click('.lb-book');
  await page.click('.lb-card-btn');
  await expect(page.locator('.lb-card-img')).toBeVisible({ timeout: 15000 });   // the picture is drawn on the device
  await page.keyboard.press('Escape');
  await page.click('.lb-book');
  await page.click('.lb-talk-btn');
  await expect(page.locator('.lb-dialog')).toContainText('ya está en ClassMap Slides');
  expect(await page.evaluate(async () => (await (await import('/src/slides/store.js')).listDecks()).map(d => d.title))).toEqual(['Hablemos del libro: Holes']);
  await page.keyboard.press('Escape');
  await tab(page, 'Lectores').click();
  await page.locator('.lb-tile').first().click();
  await page.locator('.lb-reader', { hasText: 'Mia' }).click();
  await page.click('.lb-cert-btn');
  await expect(page.locator('.lb-cert-title')).toHaveText('¡Superlector!');
  await page.click('.lb-cert-dialog .lb-btn-primary');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.click('.lb-more');
  await page.getByRole('menuitem', { name: 'Recibir una biblioteca' }).click();
  await page.fill('.lb-recv-code', 'AB');
  await page.keyboard.press('Enter');
  await expect(page.locator('.lb-recv-out')).toContainText('Los códigos tienen 6');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [...window.__libMissing])).toEqual([]);
});

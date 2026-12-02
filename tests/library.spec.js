// ClassMap Library (classmap.dev/library) — Phase L1: shelves and catalogue
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';

const PAGE = '/library/#/books';

// Open Library's answers, as it sends them (only the parts Library reads)
const CHARLOTTE = {
  'ISBN:9780064400558': {
    title: "Charlotte's Web", authors: [{ name: 'E. B. White' }], publishers: [{ name: 'HarperCollins' }],
    publish_date: '1952', number_of_pages: 184, subjects: [{ name: 'Pigs, juvenile fiction' }, { name: 'Friendship' }, { name: 'Animals' }],
    cover: { medium: 'https://covers.openlibrary.org/b/id/8228691-M.jpg' },
  },
};
const HATCHET = {
  'ISBN:9780439023481': { title: 'The Hunger Games', authors: [{ name: 'Suzanne Collins' }], publish_date: 'September 2008', subjects: [{ name: 'Science fiction' }, { name: 'Adventure stories' }] },
};
const SEARCH = { docs: [
  { title: 'Wonder', author_name: ['R. J. Palacio'], isbn: ['0375869026', '9780375869020'], first_publish_year: 2012, subject: ['Friendship', 'Schools'], cover_i: 7151831 },
  { title: 'Wonder Woman', author_name: ['Someone'], first_publish_year: 2017 },
] };
// a cover picture
const PNG = readFileSync(new URL('./fixtures/cover.png', import.meta.url));

// Open Library as the test wants it: 'ok' (answers), 'blocked' (only ClassMap's worker answers), 'offline' (nothing)
async function openLibrary(page, mode = 'ok') {
  const books = { ...CHARLOTTE, ...HATCHET };
  await page.route('https://openlibrary.org/**', route => {
    if (mode !== 'ok') return route.abort();
    const u = new URL(route.request().url());
    if (u.pathname === '/api/books') {
      const key = u.searchParams.get('bibkeys');
      return route.fulfill({ json: books[key] ? { [key]: books[key] } : {} });
    }
    if (u.pathname === '/search.json') return route.fulfill({ json: SEARCH });
    return route.abort();
  });
  await page.route('https://covers.openlibrary.org/**', route => (mode === 'ok' ? route.fulfill({ body: PNG, contentType: 'image/png' }) : route.abort()));
  await page.route('**/api/books/**', route => {
    if (mode !== 'blocked') return route.abort();
    const p = new URL(route.request().url()).pathname;
    if (p === '/api/books/isbn/9780064400558') return route.fulfill({ json: { book: { title: "Charlotte's Web", subtitle: '', authors: ['E. B. White'], publisher: 'HarperCollins', year: 1952, pages: 184, isbn: '9780064400558', coverId: 8228691, subjects: ['Friendship'] } } });
    if (p.startsWith('/api/books/cover/')) return route.fulfill({ body: PNG, contentType: 'image/png' });
    return route.fulfill({ status: 404, json: { error: 'not found' } });
  });
}

async function open(page, { lang = 'en' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(l => { try { if (!sessionStorage.getItem('lb-init')) { localStorage.setItem('cm-lang', l); sessionStorage.setItem('lb-init', '1'); } } catch {} }, lang);
  await page.goto(PAGE);
  await page.waitForFunction(() => window.__lib);
  return errors;
}
// books straight into storage (faster than the form, for the tests that need a full shelf)
async function seed(page, books) {
  await page.evaluate(async books => {
    const { saveBook } = await import('/src/library/store.js');
    for (const b of books) await saveBook(b);
    await window.__lib.load();
  }, books);
}
const shelfNames = page => page.locator('.lb-shelf h2 span').allTextContents();
const bookTitles = (page, shelf) => page.locator('.lb-shelf').filter({ has: page.locator('h2 span').getByText(shelf, { exact: true }) }).locator('.lb-book-title').allTextContents();

test('an empty library, then a book typed in by hand (keyboard only), kept after a reload', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('.lb-empty h2')).toHaveText('Your shelf is empty');
  await page.locator('.lb-empty .lb-add').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.lb-add-dialog')).toBeVisible();
  await expect(page.locator('.lb-find-q')).toBeFocused();
  await page.keyboard.type('Frog and Toad');
  await page.locator('.lb-by-hand').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.lb-edit-dialog')).toBeVisible();
  await expect(page.locator('.lb-edit [name=title]')).toHaveValue('Frog and Toad');
  await page.locator('.lb-edit [name=authors]').fill('Arnold Lobel');
  await page.locator('.lb-edit [name=level]').fill('K');
  await page.locator('.lb-genre-pick', { hasText: 'Animals' }).click();
  await page.locator('.lb-genre-pick', { hasText: 'Friendship' }).click();
  await page.locator('.lb-genre-pick', { hasText: 'Humor' }).click();
  await page.locator('.lb-genre-pick', { hasText: 'Humor' }).click();   // a second tap takes it off
  await expect(page.locator('.lb-edit [name=genres]')).toHaveValue('Animals, Friendship');
  await expect(page.locator('.lb-genre-pick', { hasText: 'Animals' })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.lb-edit [name=level]').focus();
  await page.keyboard.press('Enter');   // Enter in a field saves
  await expect(page.locator('.lb-toast')).toContainText('is on the shelf');
  await expect(page.locator('.lb-book')).toHaveCount(1);
  await expect(page.locator('.lb-sub')).toHaveText('1 book · 1 copy');
  expect(await shelfNames(page)).toEqual(['L']);   // shelves by the first letter of the author's last name
  await page.reload();
  await page.waitForFunction(() => window.__lib);
  await expect(page.locator('.lb-book-title')).toHaveText('Frog and Toad');
  // a drawn cover (no picture)
  await expect(page.locator('.lb-book .lb-cover-drawn b')).toHaveText('Frog and Toad');
  expect(errors).toEqual([]);
});

test('an ISBN brings the title, author, genres and cover from Open Library', async ({ page }) => {
  await openLibrary(page);
  const errors = await open(page);
  await page.click('.lb-add');
  await page.fill('.lb-find-q', '0-06-440055-7');   // the 10-digit ISBN of the same book
  await page.click('.lb-find-go');
  await expect(page.locator('.lb-edit-dialog')).toBeVisible();
  await expect(page.locator('.lb-edit [name=title]')).toHaveValue("Charlotte's Web");
  await expect(page.locator('.lb-edit [name=authors]')).toHaveValue('E. B. White');
  await expect(page.locator('.lb-edit [name=genres]')).toHaveValue('Animals, Friendship');
  await expect(page.locator('.lb-edit [name=level]')).toBeFocused();   // the one thing left to type
  await expect(page.locator('.lb-edit-pic .lb-cover')).toHaveClass(/has-pic/);
  await page.fill('.lb-edit [name=level]', 'Q');
  await page.click('.lb-edit-dialog .lb-btn-primary');
  await expect(page.locator('.lb-book')).toHaveCount(1);
  await expect(page.locator('.lb-book .lb-cover')).toHaveClass(/has-pic/);
  const b = await page.evaluate(() => window.__lib.state.books[0]);
  expect(b).toMatchObject({ isbn: '9780064400558', year: 1952, pages: 184, publisher: 'HarperCollins', level: 'Q', copies: 1 });
  expect(b.cover).toMatch(/^[0-9a-f]{64}$/);

  // the same book again: one more copy, not a second book
  await page.click('.lb-add');
  await page.fill('.lb-find-q', '978-0-06-440055-8');
  await page.keyboard.press('Enter');
  await expect(page.locator('.lb-dialog')).toContainText('already in the library');
  await page.click('.lb-dialog .lb-btn-primary');
  await expect(page.locator('.lb-book')).toHaveCount(1);
  await expect(page.locator('.lb-copies')).toHaveText('×2');

  // a wrong number is caught before anything is looked up
  await page.click('.lb-add');
  await page.fill('.lb-find-q', '978-0-06-440055-9');
  await page.keyboard.press('Enter');
  await expect(page.locator('.lb-find-out')).toContainText('doesn’t look right');
  expect(errors).toEqual([]);
});

test('when Open Library is blocked, ClassMap’s worker answers; when nothing answers, the book can be typed in', async ({ page }) => {
  await openLibrary(page, 'blocked');
  await open(page);
  await page.click('.lb-add');
  await page.fill('.lb-find-q', '9780064400558');
  await page.click('.lb-find-go');
  await expect(page.locator('.lb-edit [name=title]')).toHaveValue("Charlotte's Web");
  await expect(page.locator('.lb-edit-pic .lb-cover')).toHaveClass(/has-pic/);
  await page.locator('.lb-edit-dialog .lb-dialog-actions').getByRole('button', { name: 'Cancel' }).click();

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await openLibrary(page, 'offline');
  await page.click('.lb-add');
  await page.fill('.lb-find-q', '9780439023481');
  await page.click('.lb-find-go');
  await expect(page.locator('.lb-find-out')).toContainText('Couldn’t reach the book lookup');
  await page.click('.lb-hand-isbn');
  await page.click('.lb-more-fields summary');
  await expect(page.locator('.lb-edit [name=isbn]')).toHaveValue('9780439023481');
});

test('searching by title, and Open Library not knowing an ISBN', async ({ page }) => {
  await openLibrary(page);
  await open(page);
  await page.click('.lb-add');
  await page.fill('.lb-find-q', 'wonder');
  await page.keyboard.press('Enter');
  await expect(page.locator('.lb-result')).toHaveCount(2);
  await expect(page.locator('.lb-result').first()).toBeFocused();
  await expect(page.locator('.lb-result').first()).toContainText('R. J. Palacio · 2012');
  await page.locator('.lb-result').first().click();
  await expect(page.locator('.lb-edit [name=title]')).toHaveValue('Wonder');
  await page.click('.lb-edit-dialog .lb-btn-primary');
  await expect(page.locator('.lb-book-title')).toHaveText('Wonder');
  expect(await page.evaluate(() => window.__lib.state.books[0].isbn)).toBe('9780375869020');

  await page.click('.lb-add');
  await page.fill('.lb-find-q', '9781338878929');
  await page.keyboard.press('Enter');
  await expect(page.locator('.lb-find-out')).toContainText('doesn’t know this ISBN');
});

test('a list of ISBNs goes on the shelf in one go', async ({ page }) => {
  await openLibrary(page);
  await open(page);
  await page.click('.lb-more');
  await page.getByRole('menuitem', { name: 'Add a list of ISBNs' }).click();
  await page.fill('.lb-bulk-text', '9780064400558\n9780439023481\n12345\n9781338878929\n0064400557');
  await page.click('.lb-bulk-dialog .lb-btn-primary');
  await expect(page.locator('.lb-bulk-out')).toContainText('2 books added.');
  const rows = page.locator('.lb-bulk-list li');
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(2)).toContainText('isn’t a valid ISBN');
  await expect(rows.nth(3)).toContainText('not found');
  await expect(rows.nth(4)).toContainText('one more copy of “Charlotte\'s Web”');
  await page.click('.lb-bulk-dialog .lb-dialog-x');
  await expect(page.locator('.lb-book')).toHaveCount(2);
  await expect(page.locator('.lb-sub')).toHaveText('2 books · 3 copies');
});

test('shelves by author, level and genre; sorting; search; favourites', async ({ page }) => {
  const errors = await open(page);
  await seed(page, [
    { title: 'The Lightning Thief', authors: ['Rick Riordan'], level: 'U', genres: ['Fantasy', 'Adventure'], addedAt: 3 },
    { title: 'The Sea of Monsters', authors: ['Rick Riordan'], level: 'U', genres: ['Fantasy'], addedAt: 4 },
    { title: 'A Wrinkle in Time', authors: ["Madeleine L'Engle"], level: 'W', genres: ['Science fiction'], addedAt: 1, favorite: true },
    { title: 'Dog Man', authors: ['Dav Pilkey'], genres: ['Graphic novels', 'Humor'], addedAt: 2 },
    { title: 'Untitled notebook', addedAt: 5 },
  ]);
  // by author: a shelf per letter of the last name, unknown last; the favourite shelf first
  expect(await shelfNames(page)).toEqual(['Favourites', 'L', 'P', 'R', 'Unknown author']);
  // titles sort without "The" / "A"
  expect(await bookTitles(page, 'R')).toEqual(['The Lightning Thief', 'The Sea of Monsters']);
  await page.selectOption('.lb-shelves', 'level');
  expect(await shelfNames(page)).toEqual(['Favourites', 'U', 'W', 'No level']);
  await page.selectOption('.lb-shelves', 'genre');
  expect(await shelfNames(page)).toEqual(['Favourites', 'Adventure', 'Fantasy', 'Graphic novels', 'Humor', 'Science fiction', 'No genre']);
  await page.selectOption('.lb-shelves', 'one');
  await page.selectOption('.lb-sort', 'newest');
  expect(await bookTitles(page, 'All books')).toEqual(['Untitled notebook', 'The Sea of Monsters', 'The Lightning Thief', 'Dog Man', 'A Wrinkle in Time']);
  // the choice is remembered
  await page.reload();
  await page.waitForFunction(() => window.__lib);
  await expect(page.locator('.lb-shelves')).toHaveValue('one');
  await expect(page.locator('.lb-sort')).toHaveValue('newest');
  // search: titles, authors, levels, genres; accents and case don't matter
  await page.keyboard.press('/');
  await expect(page.locator('.lb-q')).toBeFocused();
  await page.keyboard.type('riordan');
  await expect(page.locator('.lb-book')).toHaveCount(2);
  await expect(page.locator('.lb-q')).toBeFocused();
  await page.fill('.lb-q', 'humor');
  await expect(page.locator('.lb-book-title')).toHaveText(['Dog Man']);
  await page.fill('.lb-q', 'zebra');
  await expect(page.locator('.lb-none')).toHaveText('No book matches “zebra”.');
  await page.fill('.lb-q', '');
  await page.click('.lb-fav-only');
  await expect(page.locator('.lb-book-title')).toHaveText(['A Wrinkle in Time']);
  await expect(page.locator('.lb-fav-only')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('a book: copies, favourite, edit, delete', async ({ page }) => {
  await open(page);
  await seed(page, [{ title: 'Holes', authors: ['Louis Sachar'], isbn: '9780440414803', level: 'V', copies: 2, notes: 'Class set in the blue bin' }]);
  await page.click('.lb-book');
  const d = page.locator('.lb-book-dialog');
  await expect(d.locator('.lb-dialog-head h2')).toHaveText('Holes');
  await expect(d).toContainText('Class set in the blue bin');
  await expect(d.locator('.lb-facts')).toContainText('9780440414803');
  await d.locator('.lb-more-copies').click();
  await d.locator('.lb-more-copies').click();
  await d.locator('.lb-less').click();
  await expect(d.locator('.lb-count')).toHaveText('3');
  await d.locator('.lb-star').click();
  await expect(d.locator('.lb-star')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('.lb-copies')).toHaveText(['×3', '×3']);   // on its author's shelf and the favourites
  await expect(page.locator('.lb-shelf-fav .lb-book-title')).toHaveText('Holes');

  // edit: an ISBN already on another book is refused; a title is needed
  await seed(page, [{ title: 'Wayside School', authors: ['Louis Sachar'], isbn: '9780380698714' }]);
  await page.locator('.lb-shelf:not(.lb-shelf-fav) .lb-book', { hasText: 'Holes' }).click();
  await page.click('.lb-book-dialog >> text=Edit');
  await page.fill('.lb-edit [name=isbn]', '9780380698714');
  await page.click('.lb-edit-dialog .lb-btn-primary');
  await expect(page.locator('.lb-err')).toHaveText('“Wayside School” already has this ISBN.');
  await page.fill('.lb-edit [name=isbn]', '0440414806');
  await page.fill('.lb-edit [name=title]', '');
  await page.click('.lb-edit-dialog .lb-btn-primary');
  await expect(page.locator('.lb-err')).toHaveText('A book needs a title.');
  await page.fill('.lb-edit [name=title]', 'Holes (class set)');
  await page.click('.lb-edit-dialog .lb-btn-primary');
  await expect(page.locator('.lb-shelf:not(.lb-shelf-fav) .lb-book-title').first()).toHaveText('Holes (class set)');
  expect(await page.evaluate(() => window.__lib.state.books.find(b => b.title.startsWith('Holes')).isbn)).toBe('9780440414803');

  // delete, after a question
  await page.locator('.lb-shelf:not(.lb-shelf-fav) .lb-book', { hasText: 'Holes' }).click();
  await page.click('.lb-btn-del');
  await page.click('.lb-btn-danger');
  await expect(page.locator('.lb-book')).toHaveCount(1);
  await expect(page.locator('.lb-book-title')).toHaveText('Wayside School');
});

test('a cover photo, and backing up and restoring the library with it', async ({ page }) => {
  await open(page);
  await page.click('.lb-add');
  await page.click('.lb-by-hand');
  await page.fill('.lb-edit [name=title]', 'Our class book');
  const chooser = page.waitForEvent('filechooser');
  await page.click('.lb-photo');
  await (await chooser).setFiles({ name: 'cover.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('.lb-edit-pic .lb-cover')).toHaveClass(/has-pic/);
  await page.click('.lb-edit-dialog .lb-btn-primary');
  await expect(page.locator('.lb-book .lb-cover')).toHaveClass(/has-pic/);
  await seed(page, [{ title: 'Second book', authors: ['B. Writer'] }]);

  await page.click('.lb-more');
  const dl = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Back up the library' }).click();
  const file = await (await dl).path();
  expect((await dl).suggestedFilename()).toMatch(/^Class library \d{4}-\d\d-\d\d\.cmlibrary$/);

  // a fresh device
  await page.evaluate(() => new Promise(r => { const q = indexedDB.deleteDatabase('library:books'); q.onsuccess = q.onerror = q.onblocked = r; }));
  await page.reload();
  await page.waitForFunction(() => window.__lib);
  await expect(page.locator('.lb-empty')).toBeVisible();
  const ch2 = page.waitForEvent('filechooser');
  await page.click('.lb-restore');
  await (await ch2).setFiles(file);
  await expect(page.locator('.lb-dialog')).toContainText('This backup has 2 books. 2 new');
  await page.click('.lb-dialog .lb-btn-primary');
  await expect(page.locator('.lb-toast')).toHaveText('Restored: 2 added, 0 updated.');
  await expect(page.locator('.lb-book')).toHaveCount(2);
  await expect(page.locator('.lb-book', { hasText: 'Our class book' }).locator('.lb-cover')).toHaveClass(/has-pic/);

  // anything else is refused
  await page.click('.lb-more');
  const ch3 = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: 'Restore from a backup' }).click();
  await (await ch3).setFiles({ name: 'x.cmlibrary', mimeType: 'application/json', buffer: Buffer.from('{"kind":"other"}') });
  await expect(page.locator('.lb-toast')).toHaveText('That file isn’t a ClassMap Library backup.');
});

test('scanning a barcode with the camera', async ({ page }) => {
  await openLibrary(page);
  // a stand-in camera and barcode reader (headless browsers have neither)
  await page.addInitScript(() => {
    window.BarcodeDetector = class { constructor() {} async detect() { return [{ rawValue: '9780064400558' }]; } };
    navigator.mediaDevices.getUserMedia = async () => { const c = document.createElement('canvas'); c.width = 64; c.height = 48; c.getContext('2d').fillRect(0, 0, 64, 48); return c.captureStream(5); };
  });
  await open(page);
  await page.click('.lb-add');
  await page.click('.lb-scan-btn');
  await expect(page.locator('.lb-edit [name=title]')).toHaveValue("Charlotte's Web");
});

test('no Scan button without a barcode reader', async ({ page }) => {
  await page.addInitScript(() => { delete window.BarcodeDetector; });
  await open(page);
  await page.click('.lb-add');
  await expect(page.locator('.lb-find-go')).toBeVisible();
  await expect(page.locator('.lb-scan-btn')).toHaveCount(0);
});

test('Spanish: every word on the screens is translated', async ({ page }) => {
  await openLibrary(page);
  await page.addInitScript(() => { window.BarcodeDetector = class { async detect() { return []; } }; });
  await open(page, { lang: 'es' });
  await expect(page.locator('.lb-empty h2')).toHaveText('Tu estante está vacío');
  await page.click('.lb-add');
  await page.fill('.lb-find-q', 'wonder');
  await page.keyboard.press('Enter');
  await expect(page.locator('.lb-result')).toHaveCount(2);
  await page.locator('.lb-result').first().click();
  await page.click('.lb-more-fields summary');
  await expect(page.locator('.lb-edit [name=genres]')).toHaveValue('Amistad');
  await page.click('.lb-edit-dialog .lb-btn-primary');
  await expect(page.locator('.lb-book')).toHaveCount(1);          // saved before the next book goes in
  await seed(page, [{ title: 'Sin autor', genres: ['Mystery'], favorite: true }]);
  await page.selectOption('.lb-shelves', 'genre');
  await expect.poll(() => shelfNames(page)).toEqual(['Favoritos', 'Amistad', 'Misterio']);
  await page.locator('.lb-book').first().click();
  await page.click('.lb-book-dialog >> text=Editar');
  await page.keyboard.press('Escape');
  await page.click('.lb-more');
  await page.keyboard.press('Escape');
  await page.fill('.lb-q', 'zzz');
  await expect(page.locator('.lb-none')).toContainText('Ningún libro');
  expect(await page.evaluate(() => [...window.__libMissing])).toEqual([]);
  // the genre typed in Spanish is kept as Library's own name, so it reads right in English too
  expect(await page.evaluate(() => window.__lib.state.books.find(b => b.title === 'Wonder').genres)).toEqual(['Friendship']);
});

test('ClassMap’s worker: /api/books refuses anything but an ISBN, search words or a cover number', async ({ request }) => {
  const W = 'http://127.0.0.1:8799';
  expect((await request.get(`${W}/api/books/isbn/12345`)).status()).toBe(400);
  expect((await request.get(`${W}/api/books/isbn/9780064400559`)).status()).toBe(400);
  expect((await request.get(`${W}/api/books/search?q=a`)).status()).toBe(400);
  expect((await request.get(`${W}/api/books/search?q=${'x'.repeat(101)}`)).status()).toBe(400);
  expect((await request.get(`${W}/api/books/cover/abc`)).status()).toBe(404);
  expect((await request.get(`${W}/api/books/../share/ABCDEF`)).status()).not.toBe(500);
  const page = await request.get(`${W}/library/`);
  expect(page.status()).toBe(200);
  expect(await page.text()).toContain('ClassMap Library');
});

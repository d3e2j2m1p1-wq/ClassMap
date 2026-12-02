// ClassMap Library — Phase L2: checkouts, late books, reading logs and "Try next"
import { test, expect } from '@playwright/test';

// The seating chart's classes on this device (where the seating app keeps them)
const CLASSES = [
  { id: 'c12', name: 'Room 12', students: [{ id: 's1', name: 'Mia Rossi' }, { id: 's2', name: 'Mia Chen' }, { id: 's3', name: 'Ben Ortiz' }, { id: 's4', name: 'Zoe Park' }] },
  { id: 'c14', name: 'Room 14', students: [{ id: 's9', name: 'Ava Lee' }] },
];

async function open(page, { lang = 'en', classes = CLASSES } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(l => { try { if (!sessionStorage.getItem('lb-init')) { localStorage.setItem('cm-lang', l); sessionStorage.setItem('lb-init', '1'); } } catch {} }, lang);
  await page.goto('/library/#/books');
  await page.waitForFunction(() => window.__lib);
  await page.evaluate(classes => new Promise(res => {
    const r = indexedDB.open('classmap', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const tx = r.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ classes, charts: [] }, 'landingData'); tx.oncomplete = () => { r.result.close(); res(); }; };
  }), classes);
  await page.evaluate(() => window.__lib.load());
  return errors;
}
// books, loans and logs straight into storage. Dates: { due: -3 } = 3 days ago, { date: 0 } = today
async function seed(page, { books = [], loans = [], logs = [] }) {
  return page.evaluate(async ({ books, loans, logs }) => {
    const st = await import('/src/library/store.js');
    const { today, addDays } = await import('/src/library/common.js');
    const ids = {};
    for (const b of books) ids[b.title] = (await st.saveBook(b)).id;
    for (const l of loans) await st.saveLoan({ ...l, bookId: ids[l.title] || '', due: addDays(today(), l.due ?? 14), back: l.back ? Date.now() : null });
    for (const g of logs) await st.saveLog({ ...g, bookId: ids[g.title] || '', date: addDays(today(), g.date ?? 0) });
    await window.__lib.load();
    return ids;
  }, { books, loans, logs });
}
const tab = (page, name) => page.getByRole('tab', { name: new RegExp('^' + name) });

test('check out in three taps; the shelf counts what is out; all copies out', async ({ page }) => {
  const errors = await open(page);
  await seed(page, { books: [{ title: 'Holes', authors: ['Louis Sachar'], copies: 2 }] });
  // 1 the book, 2 Check out, 3 the name
  await page.click('.lb-book');
  await page.click('.lb-lend');
  await expect(page.locator('.lb-lend-dialog .lb-name')).toHaveText(['Ben', 'Mia C.', 'Mia R.', 'Zoe']);   // short names, still unique
  await expect(page.locator('.lb-due-day')).toHaveText(await page.evaluate(async () => { const c = await import('/src/library/common.js'); return c.fmtDay(c.addDays(c.today(), 14)); }));
  await page.click('.lb-name >> text=Mia R.');
  await expect(page.locator('.lb-toast')).toContainText('“Holes” is checked out to Mia.');
  const loan = await page.evaluate(() => window.__lib.state.loans[0]);
  expect(loan).toMatchObject({ classId: 'c12', studentId: 's1', name: 'Mia Rossi', title: 'Holes', back: null });
  await expect(page.locator('.lb-sub')).toHaveText('1 book · 2 copies · 1 checked out');
  await expect(tab(page, 'Checked out').locator('.lb-tab-n')).toHaveText('1');

  // the book's page shows who has it; a second copy to Mia C. (her name is dashed for the other Mia)
  await page.click('.lb-book');
  await expect(page.locator('.lb-avail')).toHaveText('1 of 2 on the shelf');
  await expect(page.locator('.lb-book-dialog .lb-mini-list li')).toContainText('Mia Rossi');
  await page.click('.lb-lend');
  await expect(page.locator('.lb-name >> text=Mia R.')).toHaveAttribute('data-has', '1');
  // a shorter loan this time; remembered for next time
  await page.selectOption('.lb-lend-days', '7');
  await page.click('.lb-name >> text=Mia C.');
  await expect(page.locator('.lb-book.all-out .lb-ribbon')).toHaveText('All out');
  await page.click('.lb-book');
  await expect(page.locator('.lb-lend')).toBeDisabled();
  await expect(page.locator('.lb-avail')).toHaveText('0 of 2 on the shelf');
  expect(await page.evaluate(() => localStorage.getItem('cm-lib-days'))).toBe('7');
  expect(errors).toEqual([]);
});

test('the Checked out tab: late books first, by class, and returning with a log entry', async ({ page }) => {
  await open(page);
  await seed(page, {
    books: [{ title: 'Holes', level: 'V' }, { title: 'Wonder', level: 'V' }, { title: 'Dog Man', copies: 3 }],
    loans: [
      { title: 'Holes', classId: 'c12', studentId: 's3', name: 'Ben Ortiz', due: -3 },
      { title: 'Wonder', classId: 'c14', studentId: 's9', name: 'Ava Lee', due: 2 },
      { title: 'Dog Man', classId: 'c12', studentId: 's4', name: 'Zoe Park', due: 20 },
      { title: 'Dog Man', classId: 'c12', studentId: 's1', name: 'Mia Rossi', due: -10, back: true },   // already back
    ],
  });
  await expect(tab(page, 'Checked out').locator('.lb-tab-n.late')).toHaveText('3');
  await tab(page, 'Checked out').click();
  await expect(page.locator('.lb-out-group h2')).toHaveText(['Late 1', 'Due in the next week 1', 'Later 1']);
  const late = page.locator('.lb-out-group.late .lb-out-row');
  await expect(late).toContainText('Ben Ortiz · Room 12');
  await expect(late.locator('.lb-out-due')).toHaveText('3 days late');
  // one class
  await page.selectOption('.lb-out-class', 'c14');
  await expect(page.locator('.lb-out-row')).toHaveCount(1);
  await expect(page.locator('.lb-out-row')).toContainText('Ava Lee');
  await page.selectOption('.lb-out-class', '');
  // return the late one: finished it, 4 stars → Ben's reading log
  await late.locator('.lb-return-btn').click();
  await expect(page.locator('.lb-return-dialog')).toContainText('From Ben Ortiz. 3 days late');
  await page.check('.lb-finished');
  await page.locator('.lb-return-dialog .lb-stars button').nth(3).click();
  await page.click('.lb-return-dialog .lb-btn-primary');
  await expect(page.locator('.lb-toast')).toHaveText('“Holes” is back on the shelf');
  await expect(page.locator('.lb-out-group.late')).toHaveCount(0);
  await expect(tab(page, 'Checked out').locator('.lb-tab-n')).not.toHaveClass(/late/);
  const log = await page.evaluate(() => window.__lib.state.logs[0]);
  expect(log).toMatchObject({ classId: 'c12', studentId: 's3', title: 'Holes', finished: true, stars: 4 });
  // a return without finishing or stars logs nothing
  await page.locator('.lb-out-row', { hasText: 'Ava Lee' }).locator('.lb-return-btn').click();
  await page.click('.lb-return-dialog .lb-btn-primary');
  await expect(page.locator('.lb-out-row')).toHaveCount(1);
  expect(await page.evaluate(() => window.__lib.state.logs.length)).toBe(1);
});

test('a student who left the class keeps their books and log, under their name', async ({ page }) => {
  await open(page);
  await seed(page, {
    books: [{ title: 'Holes' }],
    loans: [{ title: 'Holes', classId: 'c12', studentId: 'gone', name: 'Sam Gone', due: -1 }],
    logs: [{ title: 'Holes', classId: 'c12', studentId: 'gone', name: 'Sam Gone', pages: 30, date: -2 }],
  });
  await tab(page, 'Checked out').click();
  await expect(page.locator('.lb-out-row')).toContainText('Sam Gone (left the class)');
  await tab(page, 'Readers').click();
  await expect(page.locator('.lb-sub-title')).toHaveText('No longer in this class');
  await page.locator('.lb-reader', { hasText: 'Sam Gone' }).click();
  await expect(page.locator('.lb-reader-dialog .lb-dialog-head h2')).toHaveText('Sam Gone');
  await expect(page.locator('.lb-reader-dialog .lb-mini-list')).toContainText('Holes');
  // the book page too
  await page.keyboard.press('Escape');
  await tab(page, 'Shelves').click();
  await page.click('.lb-book');
  await expect(page.locator('.lb-book-dialog .lb-mini-list')).toContainText('Sam Gone (left the class)');
  // a student whose name changed in the seating chart shows the new name
  await page.keyboard.press('Escape');
  await seed(page, { loans: [{ title: 'x', classId: 'c12', studentId: 's4', name: 'Zoe Old-Name' }] });
  await tab(page, 'Checked out').click();
  await expect(page.locator('.lb-out-row', { hasText: 'Zoe' })).toContainText('Zoe Park');
});

test('readers: the class at a glance, one student’s log, and Try next', async ({ page }) => {
  const errors = await open(page);
  await seed(page, {
    books: [
      { title: 'Frindle', level: 'R', genres: ['Humor'] },
      { title: 'The Wild Robot', level: 'R', genres: ['Science fiction', 'Animals'] },
      { title: 'Hatchet', level: 'S', genres: ['Adventure'] },
      { title: 'Ghost', level: 'T', genres: ['Sports'] },
      { title: 'Out of copies', level: 'R', copies: 0 },
      { title: 'Lunch Lady', genres: ['Graphic novels', 'Humor'] },
    ],
    logs: [
      // Mia read Frindle; Ben read Frindle and then Ghost; Zoe read Lunch Lady
      { title: 'Frindle', classId: 'c12', studentId: 's1', name: 'Mia Rossi', finished: true, stars: 5, date: -1 },
      { title: 'Frindle', classId: 'c12', studentId: 's3', name: 'Ben Ortiz', finished: true, date: -20 },
      { title: 'Ghost', classId: 'c12', studentId: 's3', name: 'Ben Ortiz', finished: true, date: -10 },
      { title: 'Lunch Lady', classId: 'c12', studentId: 's4', name: 'Zoe Park', finished: true, date: -5 },
    ],
    loans: [{ title: 'Hatchet', classId: 'c12', studentId: 's3', name: 'Ben Ortiz', due: 5 }],
  });
  await tab(page, 'Readers').click();
  await expect(page.locator('.lb-reader')).toHaveCount(4);
  const ben = page.locator('.lb-reader', { hasText: 'Ben' });
  await expect(ben.locator('.lb-reader-has')).toHaveText('Hatchet');
  await expect(ben).toContainText('2 finished');
  await page.selectOption('.lb-readers-class', 'c14');
  await expect(page.locator('.lb-reader')).toHaveText([/Ava/]);
  await page.selectOption('.lb-readers-class', 'c12');

  await page.locator('.lb-reader', { hasText: 'Mia R.' }).click();
  const d = page.locator('.lb-reader-dialog');
  await expect(d.locator('.lb-reader-sum')).toHaveText(/1 book finished/);
  // Try next: The Wild Robot (same level R), Ghost (Ben also finished Frindle), Lunch Lady (Humor);
  // not Frindle (read), not Hatchet (no copy on the shelf), not "Out of copies"
  const sug = d.locator('.lb-sug li');
  await expect(sug.locator('.lb-sug-text b')).toHaveText(['The Wild Robot', 'Ghost', 'Lunch Lady']);
  await expect(sug.nth(0)).toContainText('Level R, like their recent books');
  await expect(sug.nth(1)).toContainText('Readers who finished “Frindle” liked it');
  await expect(sug.nth(2)).toContainText('Humor, like books they finished');
  // one tap checks it out to Mia
  await sug.nth(0).locator('.lb-sug-lend').click();
  await expect(d.locator('.lb-mini-list')).toContainText('The Wild Robot');
  await expect(d.locator('.lb-sug-text b')).toHaveText(['Ghost', 'Lunch Lady']);
  // the reading log: a library book picked by title, then any book
  await d.locator('[name=title]').fill('the wild robot');
  await d.locator('[name=pages]').fill('25');
  await d.locator('[name=minutes]').fill('20');
  await d.locator('.lb-log-stars button').nth(2).click();
  await d.locator('[name=minutes]').press('Enter');
  await expect(d.locator('.lb-log li')).toHaveCount(2);
  await expect(d.locator('.lb-log li').first()).toContainText('The Wild Robot');
  await expect(d.locator('.lb-log li').first()).toContainText('25 pages · 20 minutes');
  await expect(d.locator('.lb-log li').first().locator('.lb-log-stars-shown')).toHaveText('★★★');
  await expect(d.locator('[name=title]')).toBeFocused();
  await d.locator('[name=title]').fill('A comic from home');
  await d.locator('[name=finished]').check();
  await d.locator('.lb-log-add').click();
  await expect(d.locator('.lb-log li')).toHaveCount(3);
  const logs = await page.evaluate(() => window.__lib.state.logs.filter(g => g.studentId === 's1').map(g => [g.title, !!g.bookId, g.finished]));
  expect(logs).toEqual(expect.arrayContaining([['The Wild Robot', true, false], ['A comic from home', false, true]]));
  // delete an entry, after a question
  await d.locator('.lb-log li', { hasText: 'A comic from home' }).locator('.lb-log-del').click();
  await page.click('.lb-btn-danger');
  await expect(d.locator('.lb-log li')).toHaveCount(2);
  await d.locator('.lb-btn-primary', { hasText: 'Done' }).click();
  await expect(page.locator('.lb-reader', { hasText: 'Mia R.' })).toContainText('25 pages · 20 min');
  expect(errors).toEqual([]);
});

test('with no classes on the device, a book can be lent to a typed name', async ({ page }) => {
  await open(page, { classes: [] });
  await seed(page, { books: [{ title: 'Holes' }] });
  await page.click('.lb-book');
  await page.click('.lb-lend');
  await expect(page.locator('.lb-lend-dialog')).toContainText('There are no classes on this device yet');
  await expect(page.locator('.lb-lend-name')).toBeFocused();
  await page.fill('.lb-lend-name', 'Mr. Diaz');
  await page.keyboard.press('Enter');
  await expect(page.locator('.lb-toast')).toContainText('checked out to Mr.');
  await tab(page, 'Readers').click();
  await expect(page.locator('.lb-sub-title')).toHaveText('Readers without a class');
  await expect(page.locator('.lb-reader')).toContainText('Mr. Diaz');
});

test('the backup carries checkouts and reading logs', async ({ page }) => {
  await open(page);
  await seed(page, {
    books: [{ title: 'Holes' }],
    loans: [{ title: 'Holes', classId: 'c12', studentId: 's3', name: 'Ben Ortiz' }],
    logs: [{ title: 'Holes', classId: 'c12', studentId: 's3', name: 'Ben Ortiz', pages: 12 }],
  });
  await page.click('.lb-more');
  const dl = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Back up the library' }).click();
  const file = await (await dl).path();
  await page.evaluate(() => new Promise(r => { const q = indexedDB.deleteDatabase('library:books'); q.onsuccess = q.onerror = q.onblocked = r; }));
  await page.reload();
  await page.waitForFunction(() => window.__lib);
  const ch = page.waitForEvent('filechooser');
  await page.click('.lb-restore');
  await (await ch).setFiles(file);
  await page.click('.lb-dialog .lb-btn-primary');
  await expect(page.locator('.lb-sub')).toHaveText('1 book · 1 copy · 1 checked out');
  expect(await page.evaluate(() => window.__lib.state.logs.map(g => g.pages))).toEqual([12]);
});

test('Spanish: checkouts, late books and readers are all translated', async ({ page }) => {
  await open(page, { lang: 'es' });
  await seed(page, {
    books: [{ title: 'Holes', level: 'V', copies: 2 }, { title: 'Wonder', level: 'V' }],
    loans: [{ title: 'Holes', classId: 'c12', studentId: 's3', name: 'Ben Ortiz', due: -2 }],
    logs: [{ title: 'Holes', classId: 'c12', studentId: 's1', name: 'Mia Rossi', finished: true, stars: 3, pages: 10, minutes: 5 }],
  });
  await page.click('.lb-book >> nth=0');
  await page.click('.lb-lend');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await tab(page, 'Prestados').click();
  await expect(page.locator('.lb-out-group h2').first()).toHaveText('Atrasados 1');
  await expect(page.locator('.lb-out-due')).toHaveText('2 días de retraso');
  await page.click('.lb-return-btn');
  await page.keyboard.press('Escape');
  await tab(page, 'Lectores').click();
  await page.locator('.lb-reader', { hasText: 'Mia R.' }).click();
  await expect(page.locator('.lb-sug li')).toContainText('Nivel V, como sus libros recientes');
  await page.locator('.lb-log li .lb-log-del').click();
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [...window.__libMissing])).toEqual([]);
});

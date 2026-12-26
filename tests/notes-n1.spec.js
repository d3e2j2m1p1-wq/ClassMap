// The new ClassMap Notes, N1 (home and lists), at /new-notes/: the home screen (pinned, lists in
// progress, recent), search and the bar at the bottom; lists with headings, one-tap cross-off with
// Undo, the three ways to show checked items, editing, the trash when a list is done, starting again
// with the usual items, and suggestions from past items.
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
  await page.goto('/new-notes/');
  await expect(page.locator('#notes .nt-wrap')).toBeVisible();
  await page.waitForFunction(() => window.__notes);
  return errors;
}
const bar = page => page.locator('.nt-bar-input');
async function type(page, ...lines) { for (const l of lines) { await bar(page).fill(l); await bar(page).press('Enter'); } }
async function newList(page, name, ...lines) {
  await expect(page.locator('.nt-home')).toBeVisible();
  await type(page, '- ' + name);       // from N2 the bar starts a page; a dash first starts a list
  await expect(page.locator('.nt-list-screen')).toBeVisible();
  await type(page, ...lines);
}
const shown = page => page.locator('.nt-list-body').evaluate(b => [...b.querySelectorAll('.nt-heading, .nt-item')].map(e =>
  e.classList.contains('nt-heading') ? '# ' + e.textContent.replace(/\d+|✓/g, '').trim() : e.textContent.trim() + (e.classList.contains('nt-done') ? ' ✓' : '')));
const item = (page, text) => page.locator('.nt-check', { hasText: text });
const settle = page => page.evaluate(() => window.__notes.flushAll());

test('home: start a list from the bar, find it again by name or by what is on it, and Enter opens it instead of making another', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('.nt-empty h1')).toHaveText('Nothing here yet');
  await expect(page.locator('.nt-bar-go')).toContainText('New');       // nothing typed: the + menu (N4)
  await bar(page).fill('Groceries');
  await expect(page.locator('.nt-bar-go')).toContainText('New page');
  await bar(page).fill('- Groceries');
  await expect(page.locator('.nt-bar-go')).toContainText('New list');
  await newList(page, 'Groceries', 'Milk', 'Paper towels');
  await expect(page.locator('.nt-title')).toHaveValue('Groceries');
  await expect(bar(page)).toBeFocused();
  await expect(page.locator('.nt-list-count')).toHaveText('2 left of 2');
  await page.locator('.nt-back').click();
  const card = page.locator('.nt-sec-lists .nt-card', { hasText: 'Groceries' });
  await expect(card).toContainText('2 left · 2 items');
  await expect(card.locator('.nt-card-preview li')).toHaveText(['Milk', 'Paper towels']);
  // search: by what is on the list, and the button says Open for a name that's there
  await bar(page).fill('towel');
  await expect(page.locator('.nt-section-title')).toHaveText('Results for “towel”');
  await expect(page.locator('.nt-card b')).toHaveText(['Groceries']);
  await bar(page).fill('GROCERIES');
  await expect(page.locator('.nt-bar-go')).toContainText('Open');
  await bar(page).press('Enter');
  await expect(page.locator('.nt-check')).toHaveCount(2);
  await page.locator('.nt-back').click();
  await expect(page.locator('.nt-sec-lists .nt-card')).toHaveCount(1);    // home is up (the list had the same typing box)
  await bar(page).fill('zzz');
  await expect(page.locator('.nt-empty')).toContainText('Nothing matches “zzz”');
  await bar(page).press('Escape');
  await expect(page.locator('.nt-card')).toHaveCount(1);
  expect(await page.evaluate(() => window.__notes.listNotes().then(l => l.length))).toBe(1);
  expect(errors).toEqual([]);
});

test('home: pin, rename and move to the trash from a card’s menu (with Undo); a page goes to Recent', async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    const N = window.__notes;
    await N.createNote({ kind: 'list', title: 'Groceries' });
    await N.createNote({ kind: 'list', title: 'Sub plan to-dos' });
    await N.createNote({ kind: 'page', title: 'Old test page' });
  });
  await expect(page.locator('.nt-sec-recent .nt-card b')).toHaveText(['Old test page']);
  await page.locator('.nt-card', { hasText: 'Sub plan' }).locator('.nt-card-more').click();
  await expect(page.locator('.nt-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.nt-menu')).toHaveCount(0);
  await page.locator('.nt-card', { hasText: 'Sub plan' }).locator('.nt-card-more').click();
  await page.locator('.nt-menu-item', { hasText: 'Pin to the top' }).click();
  await expect(page.locator('.nt-sec-pinned .nt-card b')).toHaveText(['Sub plan to-dos']);
  await page.locator('.nt-card', { hasText: 'Groceries' }).locator('.nt-card-more').click();
  await page.locator('.nt-menu-item', { hasText: 'Rename' }).click();
  await page.locator('.nt-dialog .nt-input').fill('Weekly groceries');
  await page.locator('.nt-dialog .nt-input').press('Enter');
  await expect(page.locator('.nt-sec-lists .nt-card b')).toHaveText(['Weekly groceries']);
  await page.locator('.nt-card', { hasText: 'Weekly' }).locator('.nt-card-more').click();
  await page.locator('.nt-menu-item', { hasText: 'Move to the trash' }).click();
  await expect(page.locator('.nt-card', { hasText: 'Weekly' })).toHaveCount(0);
  await page.locator('.nt-toast-btn', { hasText: 'Undo' }).click();
  await expect(page.locator('.nt-card', { hasText: 'Weekly' })).toHaveCount(1);
  // a page opens (N2)
  await page.locator('.nt-card-main', { hasText: 'Old test page' }).click();
  await expect(page.locator('.nt-title')).toHaveValue('Old test page');
  // the preview notice can be hidden for good
  await page.goto('/new-notes/');
  await page.locator('.nt-preview-x').click();
  await expect(page.locator('.nt-preview')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.nt-card').first()).toBeVisible();
  await expect(page.locator('.nt-preview')).toHaveCount(0);
});

test('a list: headings with #, items under the heading tapped last, one tap to cross off, Undo', async ({ page }) => {
  const errors = await open(page);
  await newList(page, 'Groceries', '# Costco', 'Milk', 'Eggs', '# Safeway', 'Bread');
  await expect.poll(() => shown(page)).toEqual(['# Costco', 'Milk', 'Eggs', '# Safeway', 'Bread']);
  // a new heading is where new items go; tap another heading to add there
  await page.locator('.nt-heading-btn', { hasText: 'Costco' }).click();
  await expect(page.locator('.nt-under')).toContainText('Costco');
  await type(page, 'Paper towels');
  await expect.poll(() => shown(page)).toEqual(['# Costco', 'Milk', 'Eggs', 'Paper towels', '# Safeway', 'Bread']);
  await page.locator('.nt-under').click();
  await type(page, 'Stamps');
  await expect.poll(() => shown(page).then(x => x.at(-1))).toBe('Stamps');
  // the heading button instead of #
  await page.locator('.nt-bar-mode').click();
  await expect(bar(page)).toHaveAttribute('placeholder', 'Add a heading');
  await type(page, 'Pasta Alfredo');
  await type(page, 'Parmesan');
  await expect.poll(() => shown(page).then(x => x.slice(-2))).toEqual(['# Pasta Alfredo', 'Parmesan']);
  // cross off, Undo, and back again with a second tap
  await item(page, 'Eggs').click();
  await expect(item(page, 'Eggs')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.nt-toast-text')).toHaveText('Crossed off “Eggs”');
  await expect(page.locator('.nt-list-count')).toHaveText('5 left of 6');
  await page.locator('.nt-toast-btn', { hasText: 'Undo' }).click();
  await expect(item(page, 'Eggs')).toHaveAttribute('aria-pressed', 'false');
  await item(page, 'Milk').click();
  await item(page, 'Milk').click();
  await expect(item(page, 'Milk')).toHaveAttribute('aria-pressed', 'false');
  // all of it is saved
  await settle(page);
  await page.reload();
  await expect.poll(() => shown(page)).toEqual(['# Costco', 'Milk', 'Eggs', 'Paper towels', '# Safeway', 'Bread', 'Stamps', '# Pasta Alfredo', 'Parmesan']);
  expect(errors).toEqual([]);
});

test('checked items: cross off in place, sink to the bottom, or vanish with “Show 2 checked”', async ({ page }) => {
  await open(page);
  await newList(page, 'Groceries', 'Milk', 'Eggs', 'Bread', 'Apples');
  await item(page, 'Milk').click();
  await item(page, 'Bread').click();
  await expect.poll(() => shown(page)).toEqual(['Milk ✓', 'Eggs', 'Bread ✓', 'Apples']);
  const choose = async label => { await page.locator('.nt-list-more').click(); await page.locator('.nt-menu-item', { hasText: label }).click(); };
  await choose('Cross off and sink to the bottom');
  await expect.poll(() => shown(page)).toEqual(['Eggs', 'Apples', 'Milk ✓', 'Bread ✓']);
  await choose('Vanish');
  await expect.poll(() => shown(page)).toEqual(['Eggs', 'Apples']);
  await page.locator('.nt-show-checked').click();
  await expect.poll(() => shown(page)).toEqual(['Eggs', 'Apples', 'Milk ✓', 'Bread ✓']);
  await page.locator('.nt-show-checked', { hasText: 'Hide checked' }).click();
  expect(await page.evaluate(() => localStorage.getItem('cm-notes-checked'))).toBe('hide');
  await page.reload();
  await expect(page.locator('.nt-show-checked')).toHaveText('Show 2 checked');
  await page.locator('.nt-list-more').click();
  await expect(page.locator('.nt-menu-item[aria-checked="true"] span')).toHaveText('Vanish');
  await page.locator('.nt-menu-item', { hasText: 'Uncheck everything' }).click();
  await expect.poll(() => shown(page)).toEqual(['Milk', 'Eggs', 'Bread', 'Apples']);
});

test('editing: rename and delete items (Undo puts them back), delete a heading but keep its items, a long press starts editing', async ({ page }) => {
  await open(page);
  await newList(page, 'Groceries', '# Costco', 'Milk', 'Egs', '# Safeway', 'Bread');
  await page.locator('.nt-edit').click();
  await expect(page.locator('.nt-edit')).toHaveText('Done');
  const edit = text => page.locator('.nt-item-edit').filter({ has: page.locator(`xpath=self::*[@value="${text}"]`) });
  await edit('Egs').fill('Eggs');
  await edit('Egs').press('Enter');
  await page.locator('.nt-item-del[aria-label="Delete “Milk”"]').click();
  await expect(page.locator('.nt-toast-text')).toHaveText('Deleted “Milk”');
  await page.locator('.nt-toast-btn', { hasText: 'Undo' }).click();
  await page.locator('.nt-item-del[aria-label="Delete heading “Safeway”"]').click();
  await expect(page.locator('.nt-toast-text')).toHaveText('Heading deleted. Its items stay.');
  await page.locator('.nt-edit').click();
  await expect.poll(() => shown(page)).toEqual(['# Costco', 'Milk', 'Eggs', 'Bread']);
  // a long press on an item starts editing it
  const box = await item(page, 'Bread').boundingBox();
  await page.mouse.move(box.x + 40, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
  await expect(page.locator('.nt-item-edit[value="Bread"]')).toBeFocused();
  await expect(page.locator('.nt-item-edit')).toHaveCount(4);
  await page.keyboard.press('Escape');
  await expect.poll(() => shown(page)).toEqual(['# Costco', 'Milk', 'Eggs', 'Bread']);    // the long press didn't cross it off
});

test('done: the list goes to the trash a moment after the last cross-off; Undo brings it back, Start again brings the usual items', async ({ page }) => {
  await open(page);
  await newList(page, 'Groceries', '# Costco', 'Milk', '# Safeway', 'Bread');
  await item(page, 'Milk').click();
  await item(page, 'Bread').click();
  await expect(page.locator('.nt-toast-text')).toHaveText('“Groceries” is done and in the trash', { timeout: 5000 });
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.locator('.nt-card')).toHaveCount(0);
  await expect(page.locator('.nt-trash-link .nt-count')).toHaveText('1');
  await page.locator('.nt-toast-btn', { hasText: 'Undo' }).click();
  await expect(page.locator('.nt-title')).toHaveValue('Groceries');
  // uncrossing one before the moment is up keeps it
  await item(page, 'Bread').click();
  await item(page, 'Bread').click();
  await page.waitForTimeout(300);
  await item(page, 'Bread').click();
  await page.waitForTimeout(2500);
  await expect(page.locator('.nt-title')).toHaveValue('Groceries');
  await item(page, 'Bread').click();
  await page.locator('.nt-toast-btn', { hasText: 'Start again' }).click();
  await expect(page.locator('.nt-title')).toHaveValue('Groceries');
  await expect.poll(() => shown(page)).toEqual(['# Costco', 'Milk', '# Safeway', 'Bread']);
  const notes = await page.evaluate(async () => ({ live: (await window.__notes.listNotes()).map(n => n.title), trash: (await window.__notes.listNotes({ trashed: true })).map(n => n.title) }));
  expect(notes).toEqual({ live: ['Groceries'], trash: ['Groceries'] });
});

test('usual items: a new list with the same name offers them; with “keep”, a finished list stays with Start again', async ({ page }) => {
  await open(page);
  await newList(page, 'Groceries', 'Milk', 'Bread', 'Eggs');
  for (const x of ['Milk', 'Bread', 'Eggs']) await item(page, x).click();
  await expect(page).toHaveURL(/#\/$/, { timeout: 5000 });
  await newList(page, 'groceries');
  await page.locator('.nt-add-usual', { hasText: 'Add your usual 3 items' }).click();
  await expect.poll(() => shown(page)).toEqual(['Milk', 'Bread', 'Eggs']);
  // keep finished lists (the Settings screen comes in N3)
  await page.evaluate(() => localStorage.setItem('cm-notes-done', 'keep'));
  for (const x of ['Milk', 'Bread', 'Eggs']) await item(page, x).click();
  await expect(page.locator('.nt-done-card')).toContainText('All done!');
  await page.waitForTimeout(2200);
  await expect(page.locator('.nt-title')).toHaveValue('groceries');
  await page.locator('.nt-back').click();
  await expect(page.locator('.nt-sec-recent .nt-card')).toContainText('All done');
});

test('suggestions: items added before come back while typing, and go under the same heading as last time', async ({ page }) => {
  await open(page);
  await newList(page, 'Groceries', '# Costco', 'Paper towels', 'Parmesan', '# Safeway', 'Pasta');
  await page.locator('.nt-back').click();
  await newList(page, 'Party', '# Costco');
  await page.locator('.nt-under').click();         // not under Costco: the suggestion picks its own heading
  await bar(page).fill('pa');
  await expect(page.locator('.nt-chip')).toHaveText(['Pasta', 'Parmesan', 'Paper towels']);    // used as often: the latest first
  await page.locator('.nt-chip', { hasText: 'Paper towels' }).click();
  await expect(bar(page)).toHaveValue('');
  await expect.poll(() => shown(page)).toEqual(['# Costco', 'Paper towels']);
  await bar(page).fill('pa');
  await expect(page.locator('.nt-chip')).toHaveText(['Pasta', 'Parmesan']);     // not what's on the list already
  await page.locator('.nt-chip', { hasText: 'Pasta' }).click();
  await expect.poll(() => shown(page)).toEqual(['# Costco', 'Paper towels', 'Pasta']);    // no Safeway heading here: last
});

test('a list opened and left with no name and nothing on it is not kept; one with a name is', async ({ page }) => {
  await open(page);
  const id = await page.evaluate(() => window.__notes.createNote({ kind: 'list' }).then(n => n.id));
  await page.goto(`/new-notes/#/list/${id}`);
  await expect(page.locator('.nt-title')).toHaveAttribute('placeholder', 'Untitled list');
  await page.locator('.nt-back').click();
  await expect(page.locator('.nt-empty h1')).toHaveText('Nothing here yet');
  expect(await page.evaluate(() => Promise.all([window.__notes.listNotes(), window.__notes.listNotes({ trashed: true })]).then(([a, b]) => a.length + b.length))).toBe(0);
  await newList(page, 'Party');
  await page.locator('.nt-back').click();
  await expect(page.locator('.nt-card')).toContainText('Empty list');
});

test('the same list open in two tabs stays the same', async ({ page, context }) => {
  await open(page);
  await newList(page, 'Groceries', 'Milk', 'Eggs');
  const url = page.url();
  const other = await context.newPage();
  await other.goto(url);
  await expect(other.locator('.nt-check')).toHaveCount(2);
  await item(page, 'Milk').click();
  await expect(item(other, 'Milk')).toHaveAttribute('aria-pressed', 'true');
  await type(other, 'Bread');
  await expect(item(page, 'Bread')).toBeVisible();
});

test('Spanish: home, a list, its menu and messages, with nothing missing', async ({ page }) => {
  const errors = await open(page, { lang: 'es' });
  await expect(bar(page)).toHaveAttribute('placeholder', 'Busca o nombra una página nueva (- para una lista)');
  await newList(page, 'Compras', '# Costco', 'Leche', 'Huevos');
  await expect(page.locator('.nt-list-count')).toHaveText('Faltan 2 de 2');
  await item(page, 'Leche').click();
  await expect(page.locator('.nt-toast-text')).toHaveText('Tachaste «Leche»');
  await page.locator('.nt-list-more').click();
  await expect(page.locator('.nt-menu-title')).toHaveText('Lo tachado');
  await page.keyboard.press('Escape');
  await page.locator('.nt-edit').click();
  await expect(page.locator('.nt-edit')).toHaveText('Listo');
  await page.locator('.nt-edit').click();
  await bar(page).fill('le');
  await page.locator('.nt-back').click();
  await expect(page.locator('.nt-section-title')).toHaveText('Listas en curso');
  await expect(page.locator('.nt-card small')).toHaveText('Falta 1 · 2 cosas');
  expect(await page.evaluate(() => [...window.__notesMissing])).toEqual([]);
  expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
  test.use(PHONE);
  test('home and a list fit the screen, every button 44 px, the bar at the bottom; a long press edits', async ({ page }) => {
    const errors = await open(page);
    await page.evaluate(async () => {
      const N = window.__notes;
      for (const t of ['Groceries', 'Sub plan to-dos for the Friday when I’m out at the district training', 'Party']) await N.createNote({ kind: 'list', title: t });
    });
    await expect(page.locator('.nt-card')).toHaveCount(3);
    expect(await noSideways(page)).toBe(true);
    expect(await smallTargets(page, '#notes')).toEqual([]);
    const barBox = await page.locator('.nt-bar').boundingBox();
    expect(barBox.y + barBox.height).toBeGreaterThan(844 - 60);
    await page.locator('.nt-card-main', { hasText: 'Groceries' }).tap();
    await type(page, '# Costco', 'Milk', 'A very long item name that has to wrap onto a second line on a phone', '# Safeway', 'Bread');
    await bar(page).fill('mi');
    expect(await noSideways(page)).toBe(true);
    expect(await smallTargets(page, '#notes')).toEqual([]);
    await bar(page).fill('');
    await item(page, 'Milk').tap();
    await expect(item(page, 'Milk')).toHaveAttribute('aria-pressed', 'true');
    const toast = await page.locator('.nt-toast').boundingBox();
    expect(toast.x).toBeGreaterThanOrEqual(0);
    expect(toast.x + toast.width).toBeLessThanOrEqual(390);
    expect(toast.y + toast.height).toBeLessThanOrEqual((await page.locator('.nt-bar').boundingBox()).y);
    await page.locator('.nt-list-more').tap();
    const menu = await page.locator('.nt-menu').boundingBox();
    expect(menu.x).toBeGreaterThanOrEqual(0);
    expect(menu.x + menu.width).toBeLessThanOrEqual(390);
    expect(await smallTargets(page, '.nt-menu')).toEqual([]);
    expect(errors).toEqual([]);
  });
});

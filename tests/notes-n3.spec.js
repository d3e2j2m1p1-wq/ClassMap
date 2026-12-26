// The new ClassMap Notes, N3 (tidy-up and settings), at /new-notes/: same-name stacks, "Open your
// Groceries list" while typing, Archive, tidy-up (off, ask, automatic), optional folders, the
// first-run setup and the Settings screen with search. Done when a year of fake notes still gives
// a calm home screen.
import { test, expect } from '@playwright/test';
import fs from 'fs';
import { PHONE, noSideways, smallTargets } from './phone-checks.js';

const DAY = 864e5, MONTH = 30.44 * DAY;
async function open(page, { lang = 'en', init = {}, setup = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(([l, kv, setup]) => {
    if (sessionStorage.getItem('t')) return;
    sessionStorage.setItem('t', '1');
    localStorage.setItem('cm-lang', l);
    localStorage.setItem('cm-notes-preview-hidden', '1');
    if (!setup) localStorage.setItem('cm-notes-setup-done', '1');
    for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v);
  }, [lang, init, setup]);
  await page.goto('/new-notes/');
  await expect(page.locator('#notes .nt-wrap')).toBeVisible();
  await page.waitForFunction(() => window.__notes);
  return errors;
}
// notes made straight in the store: [title, kind, { daysAgo, pinned, total, left, folder }]
const make = (page, list) => page.evaluate(async ([list, DAY]) => {
  const N = window.__notes, ids = [];
  for (const [title, kind = 'page', o = {}] of list) {
    const n = await N.createNote({ kind, title });
    const at = Date.now() - (o.daysAgo || 0) * DAY;
    await N.updateNote(n.id, { createdAt: at, updatedAt: at, openedAt: at, pinned: !!o.pinned, total: o.total || 0, left: o.left || 0, folder: o.folder || '' }, { touch: false });
    ids.push(n.id);
  }
  return ids;
}, [list, DAY]);
const bar = page => page.locator('.nt-bar-input');
const titles = (page, sec) => page.locator(`.nt-sec-${sec} .nt-card b`).allTextContents();

test('the first-run setup: shown once, its choices are kept, Skip keeps the defaults', async ({ page }) => {
  const errors = await open(page, { setup: true });
  await expect(page.locator('.nt-setup')).toBeVisible();
  await expect(page.locator('.nt-setup legend')).toHaveText(['Checked items', 'When everything on a list is crossed off', 'New notes start as', 'Notes you haven’t opened in a while']);
  await page.locator('.nt-setup .nt-seg-opt', { hasText: 'A list' }).click();
  await page.locator('.nt-setup .nt-seg-opt', { hasText: 'Vanish' }).click();
  await page.locator('.nt-setup-done').click();
  await expect(page.locator('.nt-setup')).toHaveCount(0);
  await expect(bar(page)).toHaveAttribute('placeholder', 'Search, or name a new list');
  expect(await page.evaluate(() => [localStorage.getItem('cm-notes-newKind'), localStorage.getItem('cm-notes-checked')])).toEqual(['list', 'hide']);
  await page.reload();
  await expect(page.locator('#notes .nt-wrap')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator('.nt-setup')).toHaveCount(0);
  // Enter now starts a list
  await bar(page).fill('Groceries');
  await expect(page.locator('.nt-bar-go')).toContainText('New list');
  expect(errors).toEqual([]);
});

test('Settings: grouped as the plan says, found by searching, saved at once', async ({ page }) => {
  const errors = await open(page);
  await make(page, [['Groceries', 'list', { total: 2, left: 1 }], ['Sub plan']]);
  await page.locator('.nt-foot-link', { hasText: 'Settings' }).click();
  await expect(page).toHaveURL(/#\/settings$/);
  await expect(page.locator('.nt-set-group .nt-section-title')).toHaveText(['Home', 'Lists', 'Writing', 'Kinds of note', 'Boards and live', 'Tidy-up', 'Trash', 'Folders', 'Saving', 'Language and look']);
  // search by name, by a choice, or by another word for it
  await page.locator('.nt-search-input').fill('trash');
  await expect(page.locator('.nt-set-row legend b, .nt-set-row .nt-set-text b')).toHaveText(['When everything on a list is crossed off', 'Empty the trash after']);
  await page.locator('.nt-search-input').fill('font');
  await expect(page.locator('.nt-set-row legend b')).toHaveText(['Text size']);
  await page.locator('.nt-search-input').fill('zebra');
  await expect(page.locator('.nt-empty')).toContainText('No setting matches “zebra”.');
  await page.locator('.nt-search-input').fill('');
  // changes are saved at once and reach the home screen
  await page.locator('.nt-seg-opt', { hasText: 'Rows' }).click();
  await page.locator('label[for="nt-set-showRecent"]').click();
  await page.locator('.nt-seg-opt', { hasText: 'Large' }).click();
  await page.locator('.nt-seg-opt', { hasText: '30 days' }).click();
  expect(await page.evaluate(() => [localStorage.getItem('cm-notes-layout'), localStorage.getItem('cm-notes-showRecent'), localStorage.getItem('cm-notes-trash-days')])).toEqual(['rows', 'false', '30']);
  await expect(page.locator('body')).toHaveClass(/nt-text-large/);
  await page.locator('.nt-back').click();
  await expect(page.locator('.nt-home')).toHaveClass(/nt-layout-rows/);
  await expect(page.locator('.nt-sec-recent')).toHaveCount(0);
  await expect(page.locator('.nt-sec-lists .nt-card')).toHaveCount(1);
  // one kind of note always stays on
  await page.goto('/new-notes/#/settings');
  await page.locator('label[for="nt-set-kindBoard"]').click();       // boards (N4) count as a kind too
  await page.locator('label[for="nt-set-kindList"]').click();
  await expect(page.locator('#nt-set-kindPage')).toBeDisabled();
  await expect(page.locator('#nt-set-dash')).toHaveCount(0);       // no lists: no "- " shortcut
  await page.locator('label[for="nt-set-kindList"]').click();
  await expect(page.locator('#nt-set-kindPage')).toBeEnabled();
  await page.locator('label[for="nt-set-kindBoard"]').click();
  expect(errors).toEqual([]);
});

test('stacks: notes with the same name are one card; it opens to all of them; Settings can turn stacks off', async ({ page }) => {
  await open(page);
  await make(page, [['Sub plan', 'page', { daysAgo: 14 }], ['Sub plan', 'page', { daysAgo: 7 }], ['sub plan', 'page', { daysAgo: 1 }], ['Sub plan', 'list'], ['Unit 4']]);
  const stack = page.locator('.nt-stack');
  await expect(stack).toHaveCount(1);
  await expect(stack.locator('.nt-stack-count')).toHaveText('×3');
  await expect(stack.locator('small')).toHaveText('3 pages · newest yesterday');
  await expect(page.locator('.nt-card')).toHaveCount(3);          // the stack, the list called Sub plan, Unit 4
  await stack.locator('.nt-card-main').click();
  await expect(page.locator('.nt-h1')).toHaveText('sub plan');
  await expect(page.locator('.nt-hint')).toHaveText('3 pages with this name');
  await expect(page.locator('.nt-row b')).toHaveCount(3);
  await expect(page.locator('.nt-row b').first()).toHaveText('yesterday');
  await page.locator('.nt-row-link').first().click();
  await expect(page.locator('.nt-title')).toHaveValue('sub plan');
  // search folds them too
  await page.goto('/new-notes/');
  await bar(page).fill('sub');
  await expect(page.locator('.nt-sec-results .nt-stack-count')).toHaveText('×3');
  await page.evaluate(() => localStorage.setItem('cm-notes-stacks', 'false'));
  await bar(page).fill('');
  await page.reload();
  await expect(page.locator('.nt-stack')).toHaveCount(0);
  await expect(page.locator('.nt-card')).toHaveCount(5);
});

test('typing a name offers the notes that start with it: “Open your Groceries list”', async ({ page }) => {
  await open(page);
  await make(page, [['Groceries', 'list', { total: 3, left: 3 }], ['Grading notes'], ['Party', 'list']]);
  await bar(page).fill('gr');
  await expect(page.locator('.nt-open-chip')).toHaveText(['Open your Grading notes page', 'Open your Groceries list']);
  await bar(page).fill('- gr');
  await expect(page.locator('.nt-open-chip')).toHaveText(['Open your Groceries list']);     // a dash: lists only
  await page.locator('.nt-open-chip').click();
  await expect(page.locator('.nt-title')).toHaveValue('Groceries');
  expect(await page.evaluate(() => window.__notes.listNotes().then(l => l.length))).toBe(3);
});

test('Archive: a note leaves the home screen (Undo), search still finds it, and opening it brings it back', async ({ page }) => {
  await open(page);
  await make(page, [['Field trip'], ['Book list']]);
  await page.locator('.nt-card', { hasText: 'Field trip' }).locator('.nt-card-more').click();
  await page.locator('.nt-menu-item', { hasText: 'Archive' }).click();
  await expect(page.locator('.nt-toast-text')).toHaveText('“Field trip” is in the archive');
  await expect(page.locator('.nt-card b')).toHaveText(['Book list']);
  await expect(page.locator('.nt-foot-link', { hasText: 'Archive' }).locator('.nt-count')).toHaveText('1');
  await bar(page).fill('field');
  await expect(page.locator('.nt-card small')).toContainText('Archived');
  await expect(page.locator('.nt-open-chip')).toHaveText(['Open your Field trip page · archived']);
  await bar(page).fill('');
  await page.locator('.nt-foot-link', { hasText: 'Archive' }).click();
  await expect(page.locator('.nt-row b')).toHaveText(['Field trip']);
  await page.locator('.nt-row-link').click();
  await expect(page.locator('.nt-title')).toHaveValue('Field trip');
  await page.locator('.nt-back').click();
  await expect(page.locator('.nt-card b')).toHaveText(['Field trip', 'Book list']);
  // Bring back, and Move to the trash, from the Archive
  await page.locator('.nt-card', { hasText: 'Book list' }).locator('.nt-card-more').click();
  await page.locator('.nt-menu-item', { hasText: 'Archive' }).click();
  await page.goto('/new-notes/#/archive');
  await page.locator('.nt-unarchive').click();
  await expect(page.locator('.nt-empty')).toHaveText('Nothing in the archive.');
});

test('tidy-up, Ask me: one line about old notes; Tidy up archives the ticked ones; Not now waits; pins never move', async ({ page }) => {
  await open(page);
  await make(page, [['Old one', 'page', { daysAgo: 120 }], ['Old two', 'page', { daysAgo: 150 }], ['Old but pinned', 'page', { daysAgo: 200, pinned: true }], ['New', 'page', { daysAgo: 3 }]]);
  await expect(page.locator('.nt-tidy p')).toHaveText('2 notes haven’t been opened in 3 months.');
  await page.locator('.nt-tidy-go').click();
  await expect(page.locator('.nt-tidy-list label')).toHaveCount(2);
  await page.locator('.nt-tidy-list label', { hasText: 'Old one' }).locator('input').uncheck();
  await expect(page.locator('.nt-dialog .nt-btn-primary')).toHaveText('Archive 1');
  await page.locator('.nt-dialog .nt-btn-primary').click();
  await expect(page.locator('.nt-toast-text')).toHaveText('Moved 1 note to the archive');
  await expect(page.locator('.nt-tidy')).toHaveCount(0);          // and it waits two weeks before asking again
  expect(await page.evaluate(() => window.__notes.listNotes().then(l => l.filter(n => n.archivedAt).map(n => n.title)))).toEqual(['Old two']);
  await page.evaluate(() => localStorage.removeItem('cm-notes-tidy-snooze'));
  await page.reload();
  await expect(page.locator('.nt-tidy p')).toHaveText('1 note hasn’t been opened in 3 months.');
  await page.locator('.nt-tidy-later').click();
  await expect(page.locator('.nt-tidy')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.nt-card').first()).toBeVisible();
  await expect(page.locator('.nt-tidy')).toHaveCount(0);
  // with 6 months, nothing is old enough
  await page.evaluate(() => { localStorage.removeItem('cm-notes-tidy-snooze'); localStorage.setItem('cm-notes-tidyAfter', '6'); });
  await page.reload();
  await expect(page.locator('.nt-card').first()).toBeVisible();
  await expect(page.locator('.nt-tidy')).toHaveCount(0);
});

test('tidy-up, Automatic: old notes go to the archive when Notes opens, with Undo', async ({ page }) => {
  await open(page, { init: { 'cm-notes-tidy': 'auto', 'cm-notes-tidyAfter': '1' } });
  await make(page, [['Old', 'page', { daysAgo: 45 }], ['Pinned', 'page', { daysAgo: 45, pinned: true }], ['New', 'page', { daysAgo: 2 }]]);
  await page.reload();
  await expect(page.locator('.nt-toast-text')).toHaveText('Moved 1 note you hadn’t opened in a while to the archive');
  await expect(page.locator('.nt-card b')).toHaveText(['Pinned', 'New']);
  await page.locator('.nt-toast-btn', { hasText: 'Undo' }).click();
  await expect(page.locator('.nt-card b')).toHaveText(['Pinned', 'New', 'Old']);
});

test('folders (off until turned on): make one, move notes in, the chips filter, a new note goes in the chosen folder', async ({ page }) => {
  await open(page);
  await make(page, [['Period 2 seating'], ['Period 3 seating'], ['Groceries', 'list', { total: 1, left: 1 }]]);
  await page.locator('.nt-card', { hasText: 'Period 2' }).locator('.nt-card-more').click();
  await expect(page.locator('.nt-menu-item', { hasText: 'Move to a folder' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/new-notes/#/settings');
  await page.locator('label[for="nt-set-folders"]').click();
  await page.locator('.nt-folder-new').click();
  await page.locator('.nt-dialog .nt-input').fill('Period 2');
  await page.locator('.nt-dialog .nt-input').press('Enter');
  await expect(page.locator('.nt-set-folders .nt-row b')).toHaveText(['Period 2']);
  await page.locator('.nt-back').click();
  await page.locator('.nt-card', { hasText: 'Period 2 seating' }).locator('.nt-card-more').click();
  await page.locator('.nt-menu-item', { hasText: 'Move to a folder' }).click();
  await page.locator('.nt-folder-pick label', { hasText: 'Period 2' }).click();
  await page.locator('.nt-dialog .nt-btn-primary').click();
  await expect(page.locator('.nt-toast-text')).toHaveText('Moved to Period 2');
  await page.locator('.nt-folder-chip', { hasText: 'Period 2' }).click();
  await expect(page.locator('.nt-card b')).toHaveText(['Period 2 seating']);
  await bar(page).fill('Period 2 notes');
  await bar(page).press('Enter');
  await expect(page.locator('.nt-title')).toHaveValue('Period 2 notes');
  await page.locator('.nt-back').click();
  await expect(page.locator('.nt-card b')).toHaveText(['Period 2 notes', 'Period 2 seating']);
  await page.locator('.nt-folder-chip', { hasText: 'All' }).click();
  await expect(page.locator('.nt-card')).toHaveCount(4);
});

test('done when: a year of fake notes still gives a calm home screen', async ({ page }) => {
  await open(page);
  await page.addScriptTag({ content: fs.readFileSync(new URL('./notes-year.js', import.meta.url), 'utf8') });
  expect(await page.evaluate(() => window.__makeYear())).toBeGreaterThan(120);
  await page.reload();
  await expect(page.locator('.nt-card').first()).toBeVisible();
  // a short screen: two pins, a few lists, twelve in Recent, the rest folded into stacks or behind Show all
  expect(await titles(page, 'pinned')).toEqual(['Book list', 'Lab safety']);
  expect((await titles(page, 'lists')).length).toBeLessThanOrEqual(8);
  expect(await page.locator('.nt-sec-recent .nt-card').count()).toBe(12);
  await expect(page.locator('.nt-sec-recent .nt-show-all')).toBeVisible();
  await expect(page.locator('.nt-stack', { hasText: 'Sub plan' }).locator('.nt-stack-count')).toHaveText('×52');
  expect(await page.locator('.nt-card').count()).toBeLessThanOrEqual(22);
  // and one line offers to tidy the old ones away
  await expect(page.locator('.nt-tidy p')).toContainText('haven’t been opened in 3 months.');
  await page.locator('.nt-tidy-go').click();
  await page.locator('.nt-dialog .nt-btn-primary').click();
  await expect(page.locator('.nt-tidy')).toHaveCount(0);
  expect(await page.locator('.nt-card').count()).toBeLessThanOrEqual(22);
  expect(await noSideways(page)).toBe(true);
});

test('Spanish: Settings, the setup, Archive and tidy-up, with nothing missing', async ({ page }) => {
  const errors = await open(page, { lang: 'es', setup: true });
  await expect(page.locator('.nt-setup h2')).toHaveText('Prepara Notas a tu manera');
  await page.locator('.nt-setup-skip').click();
  await make(page, [['Viejo', 'page', { daysAgo: 120 }], ['Plan', 'page'], ['Plan', 'page']]);
  await page.reload();
  await expect(page.locator('.nt-tidy p')).toHaveText('1 nota lleva 3 meses sin abrirse.');
  await expect(page.locator('.nt-stack small')).toContainText('2 páginas');
  await expect(page.locator('.nt-foot-link')).toHaveText(['Archivo', 'Papelera', 'Ajustes']);
  await page.locator('.nt-card', { hasText: 'Viejo' }).locator('.nt-card-more').click();
  await page.locator('.nt-menu-item', { hasText: 'Archivar' }).click();
  await page.goto('/new-notes/#/archive');
  await expect(page.locator('.nt-h1')).toHaveText('Archivo');
  await page.goto('/new-notes/#/settings');
  await expect(page.locator('.nt-set-group .nt-section-title').first()).toHaveText('Inicio');
  await page.locator('.nt-search-input').fill('papelera');
  await expect(page.locator('.nt-set-row legend b')).toHaveText(['Cuando todo en una lista está tachado', 'Vaciar la papelera después de']);
  await page.locator('.nt-search-input').fill('');
  await page.locator('label[for="nt-set-folders"]').click();
  await expect(page.locator('.nt-folder-new')).toContainText('Carpeta nueva');
  expect(await page.evaluate(() => [...window.__notesMissing])).toEqual([]);
  expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
  test.use(PHONE);
  test('the setup and Settings fit the screen, every choice 44 px to tap', async ({ page }) => {
    const errors = await open(page, { setup: true });
    await expect(page.locator('.nt-setup')).toBeVisible();
    expect(await smallTargets(page, '.nt-setup')).toEqual([]);
    const box = await page.locator('.nt-setup').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await page.locator('.nt-setup-done').tap();
    await page.goto('/new-notes/#/settings');
    await page.locator('label[for="nt-set-folders"]').tap();
    expect(await noSideways(page)).toBe(true);
    expect(await smallTargets(page, '.nt-settings-body')).toEqual([]);
    expect(errors).toEqual([]);
  });
});

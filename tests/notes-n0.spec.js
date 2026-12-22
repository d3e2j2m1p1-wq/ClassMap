// The new ClassMap Notes, N0 (the groundwork), at the hidden address /new-notes/: the empty app with
// the shared app bar, light and dark, the colour themes, Spanish and the phone layout; every note
// saved on the device as a Yjs document; the trash that empties after 7 days; and opening offline.
import { test, expect } from '@playwright/test';
import { PHONE, noSideways, smallTargets, smallInputs } from './phone-checks.js';

const BUILT = 'http://127.0.0.1:8799';   // the built site (wrangler dev, started by playwright.config.js)
const DAY = 24 * 60 * 60 * 1000;

async function open(page, { lang = 'en', init = {}, url = '/new-notes/' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(([l, kv]) => {
    if (sessionStorage.getItem('t')) return;
    sessionStorage.setItem('t', '1');
    localStorage.setItem('cm-lang', l);
    localStorage.setItem('cm-notes-setup-done', '1');      // the first-run setup (N3) has its own test
    for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v);
  }, [lang, init]);
  await page.goto(url);
  await expect(page.locator('#notes .nt-wrap')).toBeVisible();
  await page.waitForFunction(() => window.__notes);
  return errors;
}
// from N1 the home screen has cards; each card's ⋯ has Move to the trash
async function trashFromHome(page, name, tap = false) {
  const more = page.locator('.nt-card', { hasText: name }).locator('.nt-card-more');
  await (tap ? more.tap() : more.click());
  await page.locator('.nt-menu-item', { hasText: 'Move to the trash' }).click();
}
const make = (page, title, kind = 'page') => page.evaluate(([title, kind]) => window.__notes.createNote({ title, kind }).then(n => n.id), [title, kind]);

test('the empty app: the shared bar with Notes marked, the preview notice, nothing yet, the trash, kept out of search', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('.nt-appbar.cm-bar')).toBeVisible();
  await expect(page.locator('.cm-bar-apps [aria-current="page"]')).toHaveAttribute('data-app', 'notes');
  await expect(page.locator('.nt-banner')).toContainText('This is the new Notes, still being built');
  await expect(page.locator('.nt-banner .nt-open-old')).toHaveAttribute('href', '/notes/');
  await expect(page.locator('.nt-empty h1')).toHaveText('Nothing here yet');
  await expect(page.locator('.nt-trash-link')).toBeVisible();
  await expect(page.locator('#themeBtn')).toBeVisible();
  await expect(page.locator('#cmBoot:not([data-done])')).toHaveCount(0);   // the loader is down (or already gone)
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page).toHaveTitle('ClassMap Notes (preview)');
  // not listed: not in the sitemap, the apps menu or the home page
  const sitemap = await (await page.request.get('/sitemap.xml')).text();
  expect(sitemap).not.toContain('new-notes');
  expect(await page.locator('.cm-bar a[href*="new-notes"]').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('every note is a Yjs document on the device: changes are saved, survive a reload, fold into one, and reach another tab', async ({ page, context }) => {
  await open(page);
  const id = await make(page, 'Groceries', 'list');
  // write into the document, then leave the page before the save timer would run
  await page.evaluate(async id => {
    const h = await window.__notes.openDoc(id);
    const items = h.doc.getArray('items');
    items.push(['Milk']); items.push(['Eggs']); items.push(['Bread']);
    window.__h = h;
  }, id);
  await page.evaluate(() => window.__notes.flushAll());
  await page.reload();
  await page.waitForFunction(() => window.__notes);
  const back = await page.evaluate(async id => {
    const h = await window.__notes.openDoc(id);
    const out = h.doc.getArray('items').toArray();
    await h.close();      // closing folds the updates into the saved document
    return out;
  }, id);
  expect(back).toEqual(['Milk', 'Eggs', 'Bread']);
  const stored = await page.evaluate(id => new Promise(res => {
    const r = indexedDB.open('cm-notes');
    r.onsuccess = () => {
      const t = r.result.transaction(['docs', 'updates', 'notes']);
      const out = {};
      t.objectStore('docs').get(id).onsuccess = e => { out.doc = e.target.result.state instanceof Uint8Array; };
      t.objectStore('updates').index('note').count(id).onsuccess = e => { out.updates = e.target.result; };
      t.objectStore('notes').get(id).onsuccess = e => { out.note = e.target.result; };
      t.oncomplete = () => { r.result.close(); res(out); };
    };
  }), id);
  expect(stored.doc).toBe(true);
  expect(stored.updates).toBe(0);
  expect(stored.note).toMatchObject({ kind: 'list', title: 'Groceries', trashedAt: 0, pinned: false });

  // the same note open in two tabs stays the same
  const other = await context.newPage();
  await other.goto('/new-notes/');
  await other.waitForFunction(() => window.__notes);
  await other.evaluate(async id => { window.__h = await window.__notes.openDoc(id); }, id);
  await page.evaluate(async id => { window.__h = await window.__notes.openDoc(id); window.__h.doc.getArray('items').push(['Apples']); await window.__h.flush(); }, id);
  await expect.poll(() => other.evaluate(() => window.__h.doc.getArray('items').toArray())).toEqual(['Milk', 'Eggs', 'Bread', 'Apples']);
  // and a note added in one tab shows up in the other's list
  await page.evaluate(() => window.__notes.createNote({ title: 'From the first tab' }));
  await expect(other.locator('.nt-card b', { hasText: 'From the first tab' })).toBeVisible();
});

test('the trash: move a note there, see how long it has, restore it, delete it now, empty the trash (both ask first)', async ({ page }) => {
  const errors = await open(page);
  for (const n of ['Test note 1', 'Test note 2', 'Test note 3']) await make(page, n, 'list');
  await expect(page.locator('.nt-card')).toHaveCount(3);
  await trashFromHome(page, 'Test note 2');
  await expect(page.locator('.nt-toast-text')).toHaveText('“Test note 2” is in the trash');
  await expect(page.locator('.nt-card')).toHaveCount(2);
  await expect(page.locator('.nt-trash-link .nt-count')).toHaveText('1');

  await page.locator('.nt-trash-link').click();
  await expect(page).toHaveURL(/#\/trash$/);
  await expect(page.locator('.nt-hint')).toHaveText('Things you delete stay here for 7 days, then they’re gone for good.');
  await expect(page.locator('.nt-row .nt-left')).toHaveText('Gone in 7 days');
  await page.locator('.nt-restore').click();
  await expect(page.locator('.nt-empty')).toHaveText('The trash is empty.');
  await expect(page.locator('.nt-empty-trash')).toBeDisabled();

  await page.locator('.nt-back').click();
  for (const n of ['Test note 1', 'Test note 2']) { await trashFromHome(page, n); await expect(page.locator('.nt-card', { hasText: n })).toHaveCount(0); }
  await page.locator('.nt-trash-link').click();
  await expect(page.locator('.nt-row')).toHaveCount(2);
  // Delete now: Cancel keeps it
  await page.locator('.nt-row', { hasText: 'Test note 1' }).locator('.nt-delete').click();
  await expect(page.locator('.nt-dialog h2')).toHaveText('Delete “Test note 1” now?');
  await expect(page.locator('.nt-dialog .nt-btn').first()).toBeFocused();    // Cancel, not Delete
  await page.keyboard.press('Escape');
  await expect(page.locator('.nt-dialog')).toHaveCount(0);
  await expect(page.locator('.nt-row')).toHaveCount(2);
  await page.locator('.nt-row', { hasText: 'Test note 1' }).locator('.nt-delete').click();
  await page.locator('.nt-dialog .nt-btn-danger').click();
  await expect(page.locator('.nt-row')).toHaveCount(1);
  // Empty trash
  await page.locator('.nt-empty-trash').click();
  await expect(page.locator('.nt-dialog-body')).toHaveText('1 thing will be gone for good. This can’t be undone.');
  await page.locator('.nt-dialog .nt-btn-danger').click();
  await expect(page.locator('.nt-empty')).toHaveText('The trash is empty.');
  const left = await page.evaluate(() => window.__notes.listNotes().then(l => l.map(n => n.title)));
  expect(left).toEqual(['Test note 3']);
  // gone for good means gone from the database too
  const counts = await page.evaluate(() => new Promise(res => {
    const r = indexedDB.open('cm-notes');
    r.onsuccess = () => {
      const t = r.result.transaction(['notes', 'docs']), out = {};
      t.objectStore('notes').count().onsuccess = e => { out.notes = e.target.result; };
      t.objectStore('docs').count().onsuccess = e => { out.docs = e.target.result; };
      t.oncomplete = () => { r.result.close(); res(out); };
    };
  }));
  expect(counts).toEqual({ notes: 1, docs: 1 });
  expect(errors).toEqual([]);
});

test('the trash empties itself after 7 days (or the days chosen), and never deletes a note that is not in it', async ({ page }) => {
  await open(page);
  const ids = {};
  for (const [name, ago] of [['Eight days', 8], ['Six days', 6], ['Kept', 0]]) {
    ids[name] = await make(page, name);
    if (ago) await page.evaluate(([id, at]) => window.__notes.updateNote(id, { trashedAt: at }, { touch: false }), [ids[name], Date.now() - ago * DAY]);
  }
  expect(await page.evaluate(id => window.__notes.deleteForever(id), ids.Kept)).toBe(false);
  await page.reload();              // opening Notes clears out what's been there too long
  await page.locator('.nt-trash-link').click();
  await expect(page.locator('.nt-row')).toHaveCount(1);
  await expect(page.locator('.nt-row b')).toHaveText('Six days');
  await expect(page.locator('.nt-row .nt-left')).toHaveText(/Gone (tomorrow|in 2 days)/);
  // with the trash set to 30 days, an 8-day-old note stays
  const kept = await make(page, 'Thirty');
  await page.evaluate(([id, at]) => { localStorage.setItem('cm-notes-trash-days', '30'); return window.__notes.updateNote(id, { trashedAt: at }, { touch: false }); }, [kept, Date.now() - 8 * DAY]);
  expect(await page.evaluate(() => window.__notes.purgeTrash())).toBe(0);
  await page.reload();
  await expect(page.locator('.nt-hint')).toHaveText('Things you delete stay here for 30 days, then they’re gone for good.');
  await expect(page.locator('.nt-row')).toHaveCount(2);
  expect(await page.evaluate(() => window.__notes.listNotes().then(l => l.map(n => n.title)))).toEqual(['Kept']);
});

test('Spanish: every word on screen, with nothing missing', async ({ page }) => {
  const errors = await open(page, { lang: 'es' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('.nt-empty h1')).toHaveText('Todavía no hay nada');
  await expect(page.locator('.cm-bar-apps [aria-current="page"]')).toHaveText('Notas');
  await make(page, 'Nota de prueba 1', 'list');
  await expect(page.locator('.nt-card b')).toHaveText('Nota de prueba 1');
  await page.locator('.nt-card-more').click();
  await page.locator('.nt-menu-item', { hasText: 'Mover a la papelera' }).click();
  await expect(page.locator('.nt-toast-text')).toHaveText('«Nota de prueba 1» está en la papelera');
  await page.locator('.nt-trash-link').click();
  await expect(page.locator('.nt-h1')).toHaveText('Papelera');
  await expect(page.locator('.nt-left')).toHaveText('Desaparece en 7 días');
  await page.locator('.nt-delete').click();
  await expect(page.locator('.nt-dialog h2')).toHaveText('¿Borrar «Nota de prueba 1» ya?');
  await page.locator('.nt-dialog .nt-btn-danger').click();
  await expect(page.locator('.nt-empty')).toHaveText('La papelera está vacía.');
  await page.evaluate(() => { window.__notes.t('Offline'); window.__notes.t('No internet. Everything still works and is saved on this device.'); });
  expect(await page.evaluate(() => [...window.__notesMissing])).toEqual([]);
  expect(errors).toEqual([]);
});

test('light and dark, and the colour themes from “Make it yours”', async ({ page }) => {
  await open(page, { init: { classmap_theme: 'dark', 'cm-site-theme': 'dusk' } });
  await expect(page.locator('body')).not.toHaveClass(/\blight\b/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dusk');
  const top = () => page.locator('.nt-top').evaluate(e => getComputedStyle(e).backgroundColor);
  expect(await top()).toBe('rgb(46, 34, 47)');       // Dusk, dark
  await page.locator('#themeBtn').click();
  await expect(page.locator('body')).toHaveClass(/\blight\b/);
  await expect.poll(top).toBe('rgb(75, 57, 76)');    // Dusk, light
  expect(await page.evaluate(() => localStorage.getItem('classmap_theme'))).toBe('light');
  await page.evaluate(() => localStorage.setItem('cm-site-theme', 'classmap'));
  await page.reload();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
  await expect.poll(top).toBe('rgb(14, 138, 158)');  // ClassMap, light
});

test.describe('on a phone', () => {
  test.use(PHONE);
  test('the empty app and the trash fit the screen, with 44 px buttons and the apps in the Apps menu', async ({ page }) => {
    const errors = await open(page);
    await expect(page.locator('.nt-brand > span')).toBeHidden();
    await expect(page.locator('.nt-brand em')).toBeVisible();
    await expect(page.locator('.cm-bar-menu-btn')).toBeVisible();
    await expect(page.locator('.cm-bar-apps')).toBeHidden();
    expect(await noSideways(page)).toBe(true);
    expect(await smallTargets(page, '#notes')).toEqual([]);
    for (const n of ['Test note 1', 'Test note 2']) await make(page, n, 'list');
    await page.evaluate(() => window.__notes.createNote({ kind: 'list', title: 'A sub plan with a very long name that has to fit on a phone screen somehow' }));
    await expect(page.locator('.nt-card')).toHaveCount(3);
    for (let i = 3; i > 0; i--) { await trashFromHome(page, (await page.locator('.nt-card b').first().textContent()), true); await expect(page.locator('.nt-card')).toHaveCount(i - 1); }
    await page.locator('.nt-trash-link').tap();
    await expect(page.locator('.nt-row')).toHaveCount(3);
    expect(await noSideways(page)).toBe(true);
    expect(await smallTargets(page, '#notes')).toEqual([]);
    expect(await smallInputs(page)).toEqual([]);
    await page.locator('.nt-empty-trash').tap();
    expect(await smallTargets(page, '.nt-dialog')).toEqual([]);
    const box = await page.locator('.nt-dialog').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(errors).toEqual([]);
  });
});

// The built site, as it is served: the service worker keeps a copy, so the second open needs no internet
for (const [where, use] of [['a laptop', {}], ['a phone', PHONE]]) {
  test.describe(`offline on ${where}`, () => {
    test.use({ ...use, baseURL: BUILT });
    test(`the empty app opens with no internet on ${where}, and a note made offline is still there after a reload`, async ({ page, context }) => {
      test.setTimeout(60000);
      const errors = await open(page);
      // the first visit: the service worker starts and keeps a copy of the page and its files
      await page.waitForFunction(() => navigator.serviceWorker.controller);
      await expect.poll(() => page.evaluate(async () => {
        const c = await caches.open('classmap-v3');
        const keys = (await c.keys()).map(r => new URL(r.url).pathname);
        return keys.includes('/new-notes/') && keys.some(k => k.endsWith('.js')) && keys.some(k => k.endsWith('.css'));
      }), { timeout: 15000 }).toBe(true);
      await page.waitForTimeout(500);   // the last files land in the cache
      await context.setOffline(true);
      await page.reload();
      await expect(page.locator('.nt-empty h1')).toHaveText('Nothing here yet');
      await expect(page.locator('.nt-offline')).toBeVisible();
      await page.locator('.nt-bar-input').fill('- Groceries');
      await page.locator('.nt-bar-input').press('Enter');
      await expect(page.locator('.nt-list-screen')).toBeVisible();
      await page.locator('.nt-bar-input').fill('Milk');
      await page.locator('.nt-bar-input').press('Enter');
      await expect(page.locator('.nt-check')).toHaveText('Milk');
      await page.reload();
      await expect(page.locator('.nt-check')).toHaveText('Milk');
      await page.goto(BUILT + '/new-notes/');
      await expect(page.locator('.nt-card b')).toHaveText('Groceries');
      await context.setOffline(false);
      await expect(page.locator('.nt-offline')).toBeHidden();
      expect(errors).toEqual([]);
    });
  });
}

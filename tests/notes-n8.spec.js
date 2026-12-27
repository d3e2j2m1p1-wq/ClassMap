// ClassMap Notes, N8 (swap): the new Notes is /notes/. The AFFiNE fork's addresses still work
// (/notes/workspace/<notebook>/<page> opens the note that page became, bringing it over first),
// the old hidden address /new-notes/ goes on to /notes/, the fork's offline worker removes itself,
// what other apps sent to the old Notes (#cm-take) still arrives, and the fork's own readable copies
// go once their pages have come over. Done when /notes serves the new app and nobody's notes were lost.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { writeOld } from './notes-old.js';

test.describe.configure({ timeout: 60_000 });
const PNG = [...fs.readFileSync(new URL('./fixtures/sunset.png', import.meta.url))];
const BUILT = 'http://127.0.0.1:8799';       // the built site, served by the Worker (wrangler dev)

async function prep(page, old = true) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(o => {
    if (sessionStorage.getItem('t')) return;
    sessionStorage.setItem('t', '1');
    localStorage.setItem('cm-lang', 'en');
    localStorage.setItem('cm-notes-setup-done', '1');
    if (o) localStorage.setItem('affine-local-workspace', JSON.stringify(['ws1', 'ws2']));
  }, old);
  return errors;
}

test('the built site: /notes/ is Notes, and an old Notes address opens the note that page became', async ({ page }) => {
  const errors = await prep(page);
  await writeOld(page, PNG, BUILT + '/notes/join/');
  // the fork's own readable copy of a page (the other apps' From ClassMap reads these)
  await page.evaluate(() => new Promise(res => {
    const r = indexedDB.open('classmap-notes-index', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pages', { keyPath: 'key' });
    r.onsuccess = () => { const tx = r.result.transaction('pages', 'readwrite'); tx.objectStore('pages').put({ key: 'ws1/p1', ws: 'ws1', page: 'p1', notebook: 'My notes', title: 'Sub plan', updatedAt: 1, items: [], pictures: [] }); tx.oncomplete = () => { r.result.close(); res(); }; };
  }));
  // a bookmark to the old whiteboard
  await page.goto(BUILT + '/notes/workspace/ws1/p2');
  await expect(page.locator('.nt-stage')).toBeVisible({ timeout: 20000 });
  await expect(page).toHaveURL(/\/notes\/#\/board\/[a-z0-9]+$/);
  await expect(page.locator('.nt-title')).toHaveValue('Seating ideas');
  await expect(page.locator('.nt-sticky')).toHaveText(['Groups of four', 'Quiet corner']);
  expect(await page.evaluate(async () => (await window.__notes.allNotes()).length)).toBe(5);
  // the old Notes' other addresses: the home screen (no copies made)
  await page.goto(BUILT + '/notes/workspace/ws1/all');
  await expect(page).toHaveURL(BUILT + '/notes/#/');
  await expect(page.locator('.nt-card', { hasText: 'Sub plan' })).toBeVisible();
  await expect(page).toHaveTitle('ClassMap Notes');
  expect(await page.evaluate(async () => (await window.__notes.allNotes()).length)).toBe(5);
  // the fork's copy of the sub plan is gone; Notes' own copy is there
  await expect.poll(() => page.evaluate(() => new Promise(res => {
    const r = indexedDB.open('classmap-notes-index', 1);
    r.onsuccess = () => { const q = r.result.transaction('pages').objectStore('pages').getAll(); q.onsuccess = () => { r.result.close(); res(q.result.filter(p => p.title === 'Sub plan').map(p => p.key.split('/')[0])); }; };
  })), { timeout: 10000 }).toEqual(['nn']);
  // a file that isn't there is still not found (only page addresses get Notes)
  expect((await page.request.get(BUILT + '/notes/nothing.js')).status()).toBe(404);
  expect(errors).toEqual([]);
});

test('the old Notes’ offline worker removes itself and its saved copy of the old app', async ({ page }) => {
  await prep(page, false);
  await page.goto(BUILT + '/notes/');
  await page.waitForFunction(() => window.__notes);
  const left = await page.evaluate(async () => {
    const c = await caches.open('classmap-notes-0123abcd');
    await c.put('/notes/old.js', new Response('old'));
    await navigator.serviceWorker.register('/notes/notes-sw.js', { scope: '/notes/' });
    for (let i = 0; i < 50; i++) {
      await new Promise(r => setTimeout(r, 100));
      const regs = (await navigator.serviceWorker.getRegistrations()).filter(r => new URL(r.scope).pathname === '/notes/');
      if (!regs.length && !(await caches.has('classmap-notes-0123abcd'))) return 'gone';
    }
    return 'still there';
  });
  expect(left).toBe('gone');
});

test('the old hidden address goes on to /notes/, and what was sent to the old Notes still arrives', async ({ page }) => {
  const errors = await prep(page, false);
  await page.goto('/new-notes/#/settings');
  await expect(page).toHaveURL(/\/notes\/#\/settings$/);
  await expect(page.locator('.nt-set-group').first()).toBeVisible();
  await page.goto('/new-notes/join/#ABC234');
  await expect(page).toHaveURL(/\/notes\/join\/#ABC234$/);
  await expect(page.locator('.nt-join-code')).toHaveValue('ABC-234');
  // a tab opened by "Send to Notes" before the swap went to /notes/#cm-take
  await page.goto('/notes/');
  await page.waitForFunction(() => window.__notes);
  await page.evaluate(async () => {
    const { putParcel } = await import('/src/site/catalog.js');
    await putParcel({ type: 'outline', title: 'Volcanoes', items: [{ kind: 'h2', text: 'Kinds' }, { kind: 'li', level: 0, text: 'Shield' }], to: 'notes' });
    location.hash = '#cm-take';
  });
  await expect(page.locator('.nt-title')).toHaveValue('Volcanoes', { timeout: 15000 });
  await expect(page.locator('.ProseMirror li')).toHaveText('Shield');
  // Send to Notes now opens /notes/#take
  expect(await page.evaluate(async () => (await import('/src/site/catalog.js')).recentHref({ app: 'notes', kind: 'new', id: 'abc123' }))).toBe('/notes/#/open/abc123');
  expect(errors).toEqual([]);
});

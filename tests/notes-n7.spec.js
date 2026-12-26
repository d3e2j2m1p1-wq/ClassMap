// The new ClassMap Notes, N7 (moving over), at /new-notes/: the first time it opens, the notes the
// old Notes (the AFFiNE fork at /notes) kept in this browser come over, read straight from its
// IndexedDB, with nothing leaving the device. Done when a real AFFiNE workspace converts with
// nothing lost that people use: here, pretend notebooks built the way AFFiNE keeps them
// (tests/affine-fixture.js) with writing of every kind, a whiteboard, a picture, folders, a favorite,
// the trash, a starter template and a second notebook.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

test.describe.configure({ timeout: 60_000 });   // long tests, several screens each

const PNG = [...fs.readFileSync(new URL('./fixtures/sunset.png', import.meta.url))];

async function prep(page, { lang = 'en', old = true } = {}) {
  const errors = [], away = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('request', r => { const u = new URL(r.url()); if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && !u.protocol.startsWith('data') && !u.protocol.startsWith('blob')) away.push(r.url()); });
  await page.addInitScript(([l, o]) => {
    if (sessionStorage.getItem('t')) return;
    sessionStorage.setItem('t', '1');
    localStorage.setItem('cm-lang', l);
    localStorage.setItem('cm-notes-preview-hidden', '1');
    localStorage.setItem('cm-notes-setup-done', '1');
    if (o) localStorage.setItem('affine-local-workspace', JSON.stringify(['ws1', 'ws2']));
  }, [lang, old]);
  return { errors, away };
}
// The old Notes' notebooks, written into IndexedDB the way AFFiNE's web storage keeps them
async function writeOld(page, png) {
  await page.goto('/new-notes/join/');      // any page of the site, before the new Notes opens
  await page.evaluate(async png => {
    const F = await import('/tests/affine-fixture.js');
    const put = (nb, blobs = {}) => new Promise((res, rej) => {
      const r = indexedDB.open('local:workspace:' + nb.id, 4);
      r.onupgradeneeded = () => {
        const db = r.result;
        db.createObjectStore('snapshots', { keyPath: 'docId' });
        db.createObjectStore('updates', { keyPath: ['docId', 'createdAt'] }).createIndex('docId', 'docId');
        db.createObjectStore('blobs', { keyPath: 'key' });
        db.createObjectStore('blobData', { keyPath: 'key' });
        db.createObjectStore('clocks', { keyPath: 'docId' });
      };
      r.onsuccess = () => {
        const db = r.result, tx = db.transaction(['snapshots', 'updates', 'blobs', 'blobData'], 'readwrite');
        let n = 0;
        for (const [docId, doc] of Object.entries(nb.docs)) {
          const u = F.update(doc);
          // most documents as a snapshot; one as a snapshot plus later updates, as AFFiNE leaves them
          tx.objectStore('snapshots').put({ docId, bin: u, createdAt: new Date(), updatedAt: new Date() });
          if (docId === 'p1') tx.objectStore('updates').put({ docId, bin: u, createdAt: new Date(Date.now() + ++n) });
        }
        for (const [key, data] of Object.entries(blobs)) {
          tx.objectStore('blobs').put({ key, mime: 'image/png', size: data.length, createdAt: new Date(), deletedAt: null });
          tx.objectStore('blobData').put({ key, data });
        }
        tx.oncomplete = () => { db.close(); res(); };
        tx.onerror = () => rej(tx.error);
      };
      r.onerror = () => rej(r.error);
    });
    await put(F.sampleNotebook(), { img1: new Uint8Array(png) });
    await put(F.secondNotebook());
  }, png);
}
const editor = page => page.locator('.nt-page-body .ProseMirror');
const oldCounts = page => page.evaluate(() => new Promise(res => {
  const r = indexedDB.open('local:workspace:ws1');
  r.onsuccess = () => { const db = r.result, tx = db.transaction(['snapshots', 'updates', 'blobData'], 'readonly'); const out = {}; let k = 0;
    for (const s of ['snapshots', 'updates', 'blobData']) { const q = tx.objectStore(s).count(); q.onsuccess = () => { out[s] = q.result; if (++k === 3) { db.close(); res(out); } }; } };
}));

test('the first open brings in the old Notes: writing, a whiteboard, pictures, links, folders, a favorite, the trash', async ({ page }) => {
  const { errors, away } = await prep(page);
  await writeOld(page, PNG);
  const before = await oldCounts(page);
  await page.goto('/new-notes/');
  await expect(page.locator('.nt-toast')).toContainText('Brought in 5 notes from the old Notes.', { timeout: 20000 });
  // folders came along (Science, and a second notebook's name), so they're on
  await expect(page.locator('.nt-card', { hasText: 'Sub plan' })).toBeVisible();
  const notes = await page.evaluate(async () => (await window.__notes.allNotes()).map(n => ({ title: n.title, kind: n.kind, pinned: n.pinned, folder: n.folder, trash: !!n.trashedAt, created: n.createdAt })).sort((a, b) => a.title.localeCompare(b.title)));
  expect(notes).toEqual([
    { title: 'Club ideas', kind: 'page', pinned: false, folder: 'Club', trash: false, created: 1700000000000 },
    { title: 'Lesson plan', kind: 'page', pinned: false, folder: 'Templates', trash: false, created: 1700000050000 },
    { title: 'Old stuff', kind: 'page', pinned: false, folder: 'My notes', trash: true, created: 1700000200000 },
    { title: 'Seating ideas', kind: 'board', pinned: false, folder: 'Science', trash: false, created: 1700000100000 },
    { title: 'Sub plan', kind: 'page', pinned: true, folder: 'Science', trash: false, created: 1700000000000 },
  ]);
  expect(await page.evaluate(() => localStorage.getItem('cm-notes-folders'))).toBe('true');
  // the sub plan: every kind of writing, the picture, and the link to the whiteboard
  await page.locator('.nt-card', { hasText: 'Sub plan' }).click();
  const ed = editor(page);
  await expect(ed.locator('h1')).toHaveText('Period 2');
  await expect(ed.locator('p strong')).toHaveText('the war');
  await expect(page.locator('.ProseMirror > ul:not([data-type]) > li')).toHaveCount(2);
  await expect(ed.locator('ul:not([data-type]) li li')).toHaveText('5 minutes');
  await expect(ed.locator('ul[data-type="taskList"] > li')).toHaveCount(2);
  expect(await ed.locator('ul[data-type="taskList"] > li').first().getAttribute('data-checked')).toBe('true');
  await expect(ed.locator('ol > li')).toHaveText('Pages 4 to 6');
  await expect(ed.locator('blockquote')).toHaveText('Be kind');
  await expect(ed.locator('table tr')).toHaveCount(2);
  await expect(ed.locator('table th').first()).toHaveText('Name');
  await expect(ed.locator('hr')).toHaveCount(1);
  await expect.poll(() => ed.locator('img').evaluate(i => i.naturalWidth)).toBeGreaterThan(0);
  const link = ed.locator('a', { hasText: 'Seating ideas' });
  await expect(link).toHaveAttribute('href', /^#\/open\/[a-z0-9]+$/);
  await page.goto('/new-notes/' + await link.getAttribute('href'));
  // the whiteboard: sticky notes, a shape with its words, the pen, an arrow, text and the picture
  await expect(page.locator('.nt-stage')).toBeVisible();
  await expect(page.locator('.nt-sticky')).toHaveText(['Groups of four', 'Quiet corner']);
  await expect(page.locator('.nt-btext')).toHaveText(['Library', 'Front of the room']);
  await expect(page.locator('.nt-strokes .nt-ink')).toHaveCount(1);
  await expect(page.locator('.nt-shapes .nt-shape')).toHaveCount(2);
  await expect.poll(() => page.locator('.nt-bimg img').evaluate(i => i.naturalWidth)).toBeGreaterThan(0);
  // its page side kept the writing beside the board
  await page.locator('.nt-board-more').click();
  await page.locator('.nt-menu-item', { hasText: 'Flip to a page' }).click();
  await expect(editor(page)).toContainText('Notes beside the board');
  // the old Notes' trash went to the trash
  await page.goto('/new-notes/#/trash');
  await expect(page.locator('main')).toContainText('Old stuff');
  // and the old Notes is untouched, with nothing sent anywhere
  expect(await oldCounts(page)).toEqual(before);
  expect(away).toEqual([]);
  expect(errors).toEqual([]);
});

test('once only: a reload brings nothing twice; Settings brings in what was written there since', async ({ page }) => {
  await prep(page);
  await writeOld(page, PNG);
  await page.goto('/new-notes/');
  await expect(page.locator('.nt-toast')).toContainText('Brought in 5 notes', { timeout: 20000 });
  await page.reload();
  await page.waitForFunction(() => window.__notes);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(async () => (await window.__notes.allNotes()).length)).toBe(5);
  // a new page in the old Notes
  await page.evaluate(async () => {
    const F = await import('/tests/affine-fixture.js');
    const Y = F.Y;
    const read = store => new Promise(res => { const r = indexedDB.open('local:workspace:ws1'); r.onsuccess = () => { const q = r.result.transaction(store).objectStore(store).get('ws1'); q.onsuccess = () => { r.result.close(); res(q.result); }; }; });
    const snap = await read('snapshots');
    const root = new Y.Doc(); Y.applyUpdate(root, snap.bin);
    const m = new Y.Map(); root.getMap('meta').get('pages').push([m]); m.set('id', 'p9'); m.set('title', 'Field trip'); m.set('createDate', 1700000900000);
    const page9 = F.bsPage(add => { add('pg', 'affine:page', { title: { text: 'Field trip' } }, ['n']); add('n', 'affine:note', { displayMode: 'both' }, ['p']); add('p', 'affine:paragraph', { type: 'text', text: { text: 'Bring a lunch' } }); });
    await new Promise(res => { const r = indexedDB.open('local:workspace:ws1'); r.onsuccess = () => { const tx = r.result.transaction('snapshots', 'readwrite'); tx.objectStore('snapshots').put({ docId: 'ws1', bin: Y.encodeStateAsUpdate(root), createdAt: new Date(), updatedAt: new Date() }); tx.objectStore('snapshots').put({ docId: 'p9', bin: F.update(page9), createdAt: new Date(), updatedAt: new Date() }); tx.oncomplete = () => { r.result.close(); res(); }; }; });
  });
  await page.goto('/new-notes/#/settings');
  await page.locator('[data-act="oldnotes"]').click();
  await expect(page.locator('.nt-toast')).toContainText('Brought in 1 note from the old Notes.');
  await page.locator('[data-act="oldnotes"]').click();
  await expect(page.locator('.nt-toast')).toContainText('Everything from the old Notes is already here.');
  expect(await page.evaluate(async () => (await window.__notes.allNotes()).map(n => n.title).sort())).toEqual(['Club ideas', 'Field trip', 'Lesson plan', 'Old stuff', 'Seating ideas', 'Sub plan']);
});

test('no old Notes on this device: nothing happens, and Settings doesn’t offer it', async ({ page }) => {
  await prep(page, { old: false });
  await page.goto('/new-notes/');
  await page.waitForFunction(() => window.__notes);
  await page.waitForTimeout(1500);
  await expect(page.locator('.nt-toast', { hasText: 'old Notes' })).toHaveCount(0);
  await page.goto('/new-notes/#/settings');
  await expect(page.locator('[data-act="oldnotes"]')).toHaveCount(0);
  // and looking made no database for the old Notes
  expect(await page.evaluate(async () => (await indexedDB.databases()).map(d => d.name).filter(n => n.startsWith('local:')))).toEqual([]);
});

test('in Spanish', async ({ page }) => {
  await prep(page, { lang: 'es' });
  await writeOld(page, PNG);
  await page.goto('/new-notes/');
  await expect(page.locator('.nt-toast')).toContainText('Se trajeron 5 notas de las Notas anteriores.', { timeout: 20000 });
  await page.goto('/new-notes/#/settings');
  await expect(page.locator('.nt-set-group', { hasText: 'Traer notas de las Notas anteriores' })).toBeVisible();
  expect(await page.evaluate(() => [...window.__notesMissing])).toEqual([]);
});

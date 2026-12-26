// The new ClassMap Notes, N6 (connected), at /new-notes/: From ClassMap (a seating chart or a class
// list into a page, a list or a board), Send to Slides, Recent, a readable copy for the other apps,
// what other apps send (#take), a copy in Google Drive when turned on, and Export everything.
// Done when a seating chart lands in a page and a Drive copy round-trips.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import JSZip from 'jszip';

test.describe.configure({ timeout: 60_000 });   // long tests, several screens each

const PNG = fs.readFileSync(new URL('./fixtures/sunset.png', import.meta.url));

async function prep(page, { lang = 'en' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(l => {
    if (sessionStorage.getItem('t')) return;
    sessionStorage.setItem('t', '1');
    localStorage.setItem('cm-lang', l);
    localStorage.setItem('cm-notes-preview-hidden', '1');
    localStorage.setItem('cm-notes-setup-done', '1');
  }, lang);
  return errors;
}
// a class and a seating chart, as Seating charts keeps them
async function seedSeating(page) {
  await page.evaluate(() => new Promise(res => {
    const students = ['Ana Ruiz', 'Ben Cole', 'Cara Diaz', 'Dev Shah'].map((name, i) => ({ id: 's' + i, name }));
    const data = { classes: [{ id: 'c1', name: 'Room 12', color: '#0E8A9E', students, hardRules: [] }], charts: [{ id: 'ch1', classId: 'c1', name: 'Monday', date: '2026-12-07', savedAt: Date.now(),
      data: { layoutItems: [{ id: 't1', type: 'table', x: 100, y: 100, rotation: 0, seatPositions: [{ x: 14, y: 14 }, { x: 76, y: 14 }, { x: 14, y: 76 }, { x: 76, y: 76 }] }, { id: 'b', type: 'board', x: 80, y: 20, rotation: 0 }],
        assignments: { t1_0: 's0', t1_1: 's1', t1_2: 's2', t1_3: 's3' } } }] };
    const r = indexedDB.open('classmap', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const tx = r.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put(data, 'landingData'); tx.oncomplete = () => { r.result.close(); res(); }; };
  }));
}
async function open(page) {
  await page.goto('/new-notes/');
  await page.waitForFunction(() => window.__notes);
}
async function newNote(page, kind, title) {
  await page.locator('.nt-bar-go').click();
  await page.locator('.nt-menu-item').nth({ page: 0, list: 1, board: 2 }[kind]).click();
  if (kind === 'board') await page.locator('[data-tpl="blank"]').click();
  await page.locator('.nt-title').fill(title);
  await page.locator('.nt-title').press('Tab');
}
const editor = page => page.locator('.nt-page-body .ProseMirror');
async function pageWithPicture(page, title = 'Field trip') {
  await newNote(page, 'page', title);
  await editor(page).click();
  await page.keyboard.type('Bring a lunch');
  await page.locator('.nt-file').setInputFiles({ name: 'sunset.png', mimeType: 'image/png', buffer: PNG });
  await expect(editor(page).locator('img')).toHaveCount(1);
  await expect.poll(() => editor(page).locator('img').evaluate(i => i.naturalWidth)).toBeGreaterThan(0);
}
const menuItem = (page, name) => page.locator('.nt-menu-item', { hasText: name });

test('From ClassMap: a seating chart lands in a page; a class list as a checklist, in a list, and as sticky notes on a board', async ({ page }) => {
  const errors = await prep(page);
  await open(page);
  await seedSeating(page);
  await newNote(page, 'page', 'Sub plan');
  await editor(page).click();
  // the / menu: the class as a checklist
  await page.keyboard.type('/classmap');
  await expect(page.locator('.nt-menu-item', { hasText: 'From ClassMap…' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.cm-grab [role="tab"]')).toHaveText(['Seating charts', 'Slides', 'Library']);
  await page.locator('.cm-grab-card.k-list', { hasText: 'Room 12' }).click();
  await page.locator('[data-use="todo"]').click();
  await expect(editor(page).locator('ul[data-type="taskList"] li p')).toHaveText(['Ana Ruiz', 'Ben Cole', 'Cara Diaz', 'Dev Shah']);
  await expect(editor(page).locator('h3')).toHaveText('Room 12');
  // ⋯ → Add from ClassMap…: the seating chart, as a picture
  await page.locator('.nt-page-more').click();
  await menuItem(page, 'Add from ClassMap…').click();
  await page.locator('.cm-grab-card.k-chart', { hasText: 'Monday' }).click();
  await expect(page.locator('.cm-grab')).toHaveCount(0);
  await expect(editor(page).locator('img')).toHaveCount(1);
  await expect.poll(() => editor(page).locator('img').evaluate(i => i.naturalWidth)).toBeGreaterThan(0);
  // and it's saved with the page
  await page.reload();
  await expect(editor(page).locator('img')).toHaveCount(1);
  await expect(editor(page).locator('ul[data-type="taskList"] li p')).toHaveCount(4);
  // a list: the names as items, under the class's name
  await page.goto('/new-notes/#/');
  await newNote(page, 'list', 'Field trip forms');
  await page.locator('.nt-list-more, .nt-icon-btn[aria-label="List options"]').first().click();
  await menuItem(page, 'Add names from ClassMap…').click();
  await page.locator('.cm-grab-card.k-list', { hasText: 'Room 12' }).click();
  await expect(page.locator('.nt-toast')).toContainText('Added 4 names');
  await expect(page.locator('.nt-item .nt-item-text')).toHaveText(['Ana Ruiz', 'Ben Cole', 'Cara Diaz', 'Dev Shah']);
  // a board: one sticky note each, and the chart as a picture
  await page.goto('/new-notes/#/');
  await newNote(page, 'board', 'Groups');
  await page.locator('.nt-board-more').click();
  await menuItem(page, 'Add from ClassMap…').click();
  await page.locator('.cm-grab-card.k-list', { hasText: 'Room 12' }).click();
  await expect(page.locator('.nt-sticky')).toHaveText(['Ana Ruiz', 'Ben Cole', 'Cara Diaz', 'Dev Shah']);
  await page.locator('.nt-board-more').click();
  await menuItem(page, 'Add from ClassMap…').click();
  await page.locator('.cm-grab-card.k-chart').click();
  await expect(page.locator('.nt-bimg img')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('Recent, and a readable copy the other apps grab from', async ({ page }) => {
  await prep(page);
  await open(page);
  await newNote(page, 'page', 'Lab partners');
  await editor(page).click();
  await page.keyboard.type('Pairs');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- Mia Rossi');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Zoe Park');
  const id = await page.evaluate(() => location.hash.split('/')[2].replace('?new', ''));
  // Recent, in the app bar: its link finds the note whatever kind it is now
  await page.waitForTimeout(3000);     // Recent takes the new name with the next background update
  await page.locator('.cm-bar-recent').click();
  const link = page.locator('.cm-bar-ritem', { hasText: 'Lab partners' });
  await expect(link).toHaveAttribute('href', '/new-notes/#/open/' + id);
  await page.keyboard.press('Escape');
  // the other apps see the page (Seating takes its list as names, Slides as slides)
  await expect.poll(() => page.evaluate(async () => {
    const { listItems, toParcel } = await import('/src/site/catalog.js');
    const it = (await listItems('notes')).find(x => x.title === 'Lab partners');
    return it ? (await toParcel(it, 'names')).names : null;
  }), { timeout: 10000 }).toEqual(['Mia Rossi', 'Zoe Park']);
  await page.locator('.nt-page-more').click();
  await menuItem(page, 'Flip to a board').click();
  await expect(page.locator('.nt-stage')).toBeVisible();
  await page.goto('/new-notes/#/');
  await page.goto('/new-notes/#/open/' + id);
  await expect(page).toHaveURL(new RegExp('#/board/' + id + '$'));
  // in the trash: out of Recent and out of the other apps' reach
  await page.locator('.nt-board-more').click();
  await menuItem(page, 'Flip to a page').click();
  await page.locator('.nt-page-more').click();
  await menuItem(page, 'Move to the trash').click();
  await expect.poll(() => page.evaluate(async () => {
    const { listItems, listRecent } = await import('/src/site/catalog.js');
    return [(await listItems('notes')).some(x => x.title === 'Lab partners'), listRecent().some(r => r.title === 'Lab partners')];
  }), { timeout: 10000 }).toEqual([false, false]);
});

test('Send to Slides: a page becomes slides; and what another app sends becomes a page', async ({ page, context }) => {
  await prep(page);
  await open(page);
  await newNote(page, 'page', 'The water cycle');
  await editor(page).click();
  await page.keyboard.type('Evaporation');
  await page.locator('[data-tool="style"]').click();
  await menuItem(page, 'Heading').first().click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- The sun warms the water');
  await page.locator('.nt-page-more').click();
  const [slides] = await Promise.all([context.waitForEvent('page'), menuItem(page, 'Send to Slides').click()]);
  await slides.waitForLoadState();
  await expect(slides.locator('.sl-dialog')).toContainText('Where should “The water cycle” go?', { timeout: 20000 });
  await slides.locator('.sl-dialog .sl-btn-primary').click();
  await expect(slides.locator('#editor')).toBeVisible();
  await expect.poll(() => slides.evaluate(async () => {
    const { listDecks, loadDeck } = await import('/src/slides/store.js');
    const m = (await listDecks()).find(d => d.title === 'The water cycle');
    if (!m) return '';
    const { slideText } = await import('/src/slides/model.js');
    return (await loadDeck(m.id)).slides.map(slideText).join(' | ');
  }), { timeout: 10000 }).toContain('Evaporation');
  // #take: an outline left for Notes (Slides' Send to Notes) becomes a page
  await page.evaluate(async () => {
    const { putParcel } = await import('/src/site/catalog.js');
    await putParcel({ type: 'outline', title: 'Fractions', items: [{ kind: 'h2', text: 'Halves' }, { kind: 'li', level: 0, text: 'One of two parts' }], to: 'notes' });
    location.hash = '#take';
  });
  await expect(page.locator('.nt-title')).toHaveValue('Fractions', { timeout: 15000 });
  await expect(editor(page).locator('h2')).toHaveText('Halves');
  await expect(editor(page).locator('li')).toHaveText('One of two parts');
});

// A pretend Google: sign-in and Drive, shared by two devices (two browser contexts)
function fakeDrive() {
  const files = new Map();
  let n = 0, clock = 0;
  const meta = f => ({ id: f.id, modifiedTime: 't' + f.modified, trashed: false });
  return {
    files,
    byName: name => [...files.values()].find(f => f.name === name),
    async install(context) {
      await context.addInitScript(() => {
        window.google = { accounts: { oauth2: {
          initTokenClient: cfg => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600 }), 10) }),
          revoke: (t, cb) => cb && cb(),
        } } };
      });
      await context.route('https://www.googleapis.com/**', async route => {
        const req = route.request(), url = new URL(req.url()), m = req.method();
        if (url.pathname === '/oauth2/v3/userinfo') return route.fulfill({ json: { email: 'teacher@example.com' } });
        if (url.pathname === '/drive/v3/files' && m === 'GET') {
          const q = url.searchParams.get('q') || '', name = /name='([^']+)'/.exec(q)?.[1], folder = /folder/.test(q);
          return route.fulfill({ json: { files: [...files.values()].filter(f => f.name === name && (!folder || f.mimeType === 'application/vnd.google-apps.folder')).map(meta) } });
        }
        if (url.pathname === '/drive/v3/files' && m === 'POST') {
          const info = JSON.parse(req.postData() || '{}'), f = { id: 'd' + (++n), ...info, body: null, modified: ++clock };
          files.set(f.id, f);
          return route.fulfill({ json: { id: f.id } });
        }
        const up = url.pathname.match(/^\/upload\/drive\/v3\/files\/([^/]+)$/);
        if (up && m === 'PATCH') { const f = files.get(up[1]); f.body = req.postDataBuffer(); f.modified = ++clock; return route.fulfill({ json: meta(f) }); }
        const one = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
        if (one && m === 'GET') {
          const f = files.get(decodeURIComponent(one[1]));
          if (!f) return route.fulfill({ status: 404, json: {} });
          if (url.searchParams.get('alt') === 'media') return route.fulfill({ body: f.body || Buffer.from(''), contentType: f.mimeType || 'application/octet-stream' });
          return route.fulfill({ json: meta(f) });
        }
        return route.fulfill({ status: 400, json: {} });
      });
    },
  };
}
async function turnOnDrive(page) {
  await page.goto('/new-notes/#/settings');
  const sw = page.locator('#nt-set-drive');
  await expect(page.locator('.nt-set-group', { hasText: 'Saving' })).toContainText('Keep a copy in Google Drive');
  await sw.click();
  await expect(page.locator('.nt-toast')).toContainText('Your notes are in Google Drive now.', { timeout: 15000 });
  await expect(sw).toBeChecked();
}
const syncNow = page => page.evaluate(() => window.__notes.driveSync({ tap: true }));

test('a Drive copy round-trips: a second device gets everything, pictures too, and both keep up', async ({ browser }) => {
  const drive = fakeDrive();
  const a = await browser.newContext(), b = await browser.newContext();
  await drive.install(a); await drive.install(b);
  const pa = await a.newPage(), pb = await b.newPage();
  await prep(pa); await prep(pb);
  await open(pa);
  await pageWithPicture(pa);
  await pa.goto('/new-notes/#/');
  await newNote(pa, 'list', 'Groceries');
  await pa.locator('.nt-bar-input').fill('Milk');
  await pa.locator('.nt-bar-input').press('Enter');
  await turnOnDrive(pa);
  // in Drive: one file with every note, and the picture in its folder
  const saved = JSON.parse(drive.byName('ClassMap Notes.json').body.toString());
  expect(saved.notes.map(x => x.note.title).sort()).toEqual(['Field trip', 'Groceries']);
  expect(drive.byName('ClassMap Notes pictures').mimeType).toBe('application/vnd.google-apps.folder');
  expect(Object.values(saved.files).every(f => drive.files.get(f.drive)?.body?.length > 100)).toBe(true);
  await expect(pa.locator('.cm-gpill')).toBeVisible();
  // the second device turns it on and gets everything
  await open(pb);
  await expect(pb.locator('.nt-card')).toHaveCount(0);
  await turnOnDrive(pb);
  expect(drive.files.size).toBe(3);      // the same file and folder, nothing made twice
  await pb.goto('/new-notes/#/');
  await expect(pb.locator('.nt-card', { hasText: 'Field trip' })).toBeVisible();
  await expect(pb.locator('.nt-card', { hasText: 'Groceries' })).toContainText('Milk');
  await pb.locator('.nt-card', { hasText: 'Field trip' }).click();
  await expect(editor(pb)).toContainText('Bring a lunch');
  await expect.poll(() => editor(pb).locator('img').evaluate(i => i.naturalWidth)).toBeGreaterThan(0);
  // a change on the second device reaches the first
  await editor(pb).click();
  await pb.keyboard.press('End');
  await pb.keyboard.type(' and water');
  await pb.locator('.nt-title').fill('Field trip, Friday');
  await pb.locator('.nt-title').press('Tab');
  expect(await syncNow(pb)).toBe(true);
  expect(await syncNow(pa)).toBe(true);
  await pa.goto('/new-notes/#/');
  await pa.locator('.nt-card', { hasText: 'Field trip, Friday' }).click();
  await expect(editor(pa)).toContainText('Bring a lunch and water');
  // deleted for good on one device: gone on the other too
  await pa.goto('/new-notes/#/');
  await pa.evaluate(async () => { const n = (await window.__notes.listNotes()).find(x => x.title === 'Groceries'); await window.__notes.trashNote(n.id); await window.__notes.deleteForever(n.id); });
  expect(await syncNow(pa)).toBe(true);
  expect(await syncNow(pb)).toBe(true);
  await pb.goto('/new-notes/#/');
  await expect(pb.locator('.nt-card', { hasText: 'Field trip' })).toBeVisible();
  await expect(pb.locator('.nt-card', { hasText: 'Groceries' })).toHaveCount(0);
  await a.close(); await b.close();
});

test('Export everything, and bring the backup back on another device', async ({ browser }) => {
  const a = await browser.newContext({ acceptDownloads: true }), b = await browser.newContext();
  const pa = await a.newPage(), pb = await b.newPage();
  await prep(pa); await prep(pb);
  await open(pa);
  await pageWithPicture(pa, 'Sub plan');
  await pa.goto('/new-notes/#/');
  await newNote(pa, 'list', 'Groceries');
  await pa.locator('.nt-bar-input').fill('Milk');
  await pa.locator('.nt-bar-input').press('Enter');
  await pa.goto('/new-notes/#/settings');
  const [dl] = await Promise.all([pa.waitForEvent('download'), pa.locator('[data-act="export"]').click()]);
  expect(dl.suggestedFilename()).toMatch(/^ClassMap Notes \d{4}-\d\d-\d\d\.zip$/);
  const file = test.info().outputPath('backup.zip');
  await dl.saveAs(file);
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const names = Object.keys(zip.files);
  expect(names).toContain('ClassMap Notes backup.json');
  expect(names).toContain('Pages/Sub plan.md');
  expect(names).toContain('Lists/Groceries.txt');
  expect(names.filter(n => n.startsWith('pictures/') && !n.endsWith('/')).length).toBe(1);
  expect(await zip.file('Pages/Sub plan.md').async('string')).toContain('# Sub plan\n\nBring a lunch');
  expect(await zip.file('Lists/Groceries.txt').async('string')).toContain('- [ ] Milk');
  // another device: Bring back a backup
  await pb.goto('/new-notes/#/settings');
  const [chooser] = await Promise.all([pb.waitForEvent('filechooser'), pb.locator('[data-act="import"]').click()]);
  await chooser.setFiles(file);
  await expect(pb.locator('.nt-toast')).toContainText('Brought back: 2 new, 0 updated');
  await pb.goto('/new-notes/#/');
  await pb.locator('.nt-card', { hasText: 'Sub plan' }).click();
  await expect.poll(() => editor(pb).locator('img').evaluate(i => i.naturalWidth)).toBeGreaterThan(0);
  // the same backup again changes nothing
  await pb.goto('/new-notes/#/settings');
  const [again] = await Promise.all([pb.waitForEvent('filechooser'), pb.locator('[data-act="import"]').click()]);
  await again.setFiles(file);
  await expect(pb.locator('.nt-toast')).toContainText('Everything in that backup is already here.');
  await a.close(); await b.close();
});

test('Settings → Saving, in Spanish, with every phrase in Spanish', async ({ page }) => {
  await prep(page, { lang: 'es' });
  await page.goto('/new-notes/#/settings');
  const group = page.locator('.nt-set-group').filter({ has: page.locator('.nt-section-title', { hasText: /^Guardar$/ }) });
  await expect(group).toContainText('Guardar una copia en Google Drive');
  await expect(group).toContainText('Exportar todo');
  await expect(group).toContainText('Recuperar una copia de seguridad');
  await page.locator('.nt-search-input').fill('copia de seguridad');
  await expect(page.locator('.nt-set-group')).toHaveCount(1);
  expect(await page.evaluate(() => [...window.__notesMissing])).toEqual([]);
});

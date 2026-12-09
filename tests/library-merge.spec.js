// ClassMap Library: one app (the collection and the Class shelf), Google Drive sync, light / dark,
// your own files in the add pop-ups (this computer, a folder, Google Drive, a link), and no links
// to streaming or store sites.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';

const PAGE = '/library/';
const PNG = readFileSync(new URL('./fixtures/cover.png', import.meta.url));
const navTo = (page, name) => page.locator(`nav[aria-label="Sections"] a:has-text("${name}"), nav[aria-label="Shortcuts"] a[aria-label="${name}"]`).first().click();

async function open(page, { meta = {} } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/api/vetro/title-meta**', route => route.fulfill({ json: { description: null, bannerUrl: null, status: null, isFinishedAiring: false, totalEpisodes: null, averageScore: null, seasons: [], nextAiring: null, externalLinks: [], ...meta } }));
  await page.goto(PAGE + '#/');
  await expect(page.getByRole('heading', { name: 'Collection', exact: true })).toBeVisible({ timeout: 20000 });
  return errors;
}
async function starters(page) {
  await page.getByRole('button', { name: 'Load 4 starter titles' }).click();
  await expect(page.getByText(/4 titles/)).toBeVisible();
}

// A pretend Google: sign-in, Drive (one sync file, and files to pick) and the Picker
async function fakeGoogle(page, { picks = [], files = {} } = {}) {
  const drive = { file: null, modified: 0, uploads: 0 };
  await page.addInitScript(picks => {
    window.__picks = picks;
    window.__testPicker = true;
    window.google = { accounts: { oauth2: {
      initTokenClient: cfg => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600 }), 10) }),
      revoke: (t, cb) => cb && cb(),
    } } };
    window.gapi = { load: (n, cb) => cb() };
    const chain = extra => { const o = new Proxy({}, { get: (_, k) => (k in extra ? extra[k] : () => o) }); return o; };
    window.google.picker = {
      ViewId: { DOCS: 'docs' }, Action: { PICKED: 'picked', CANCEL: 'cancel' }, Feature: { MULTISELECT_ENABLED: 'multi' },
      DocsView: function () { return chain({}); },
      PickerBuilder: function () {
        let cb;
        const b = chain({ setCallback: f => { cb = f; return b; }, build: () => ({ setVisible: () => setTimeout(() => cb({ action: 'picked', docs: window.__picks }), 10) }) });
        return b;
      },
    };
  }, picks);
  await page.route('https://www.googleapis.com/**', async route => {
    const req = route.request(), url = req.url(), m = req.method();
    const meta = () => ({ id: 'f1', modifiedTime: 't' + drive.modified });
    if (url.includes('/oauth2/v3/userinfo')) return route.fulfill({ json: { email: 'teacher@example.com' } });
    if (url.includes('/upload/drive/v3/files') && (m === 'POST' || m === 'PATCH')) {
      const body = req.postData();
      drive.file = m === 'POST' ? JSON.parse(body.split('\r\n\r\n')[2].split('\r\n--')[0]) : JSON.parse(body);
      drive.modified++; drive.uploads++;
      return route.fulfill({ json: meta() });
    }
    const pick = url.match(/\/drive\/v3\/files\/(pick\w+)\?alt=media/);
    if (pick) return route.fulfill({ body: files[pick[1]] || Buffer.from('x'), contentType: 'application/octet-stream' });
    if (url.includes('/drive/v3/files/f1?alt=media')) return route.fulfill({ json: drive.file });
    if (url.includes('/drive/v3/files?q=')) return route.fulfill({ json: { files: drive.file ? [meta()] : [] } });
    if (url.includes('/drive/v3/files/f1')) return route.fulfill({ json: drive.file ? meta() : {} });
    return route.fulfill({ status: 404, body: '' });
  });
  return drive;
}

test('Google Drive sync: the collection and the Class shelf go up; other devices\' changes and deletions come down', async ({ page }) => {
  test.setTimeout(90000);
  const drive = await fakeGoogle(page);
  const errors = await open(page);
  await starters(page);
  // a title in the secret folder stays on this device
  await page.locator('[data-testid=title-list] a', { hasText: 'Severance' }).click();
  await page.getByRole('button', { name: 'Move to the secret folder' }).click();
  await navTo(page, 'Collection');
  // a book on the Class shelf
  await navTo(page, 'Books');
  await page.locator('.lb-add').first().click();
  await page.getByRole('button', { name: 'Type it in yourself' }).click();
  await page.locator('.lb-edit input[name="title"]').fill('Wonder');
  await page.getByRole('button', { name: 'Add to the shelf' }).click();
  await expect(page.locator('.lb-book', { hasText: 'Wonder' })).toBeVisible();

  // turn sync on
  await page.locator('.cm-gpill').click();
  await expect(page.locator('.cm-gpill')).toHaveAttribute('data-kind', 'synced');
  await expect(page.locator('.cm-gpill')).toHaveAttribute('aria-label', /Synced · teacher@example\.com/);
  expect(drive.uploads).toBe(1);
  expect(drive.file.app).toBe('classmap-library');
  const names = drive.file.collection.titles.map(t => t.title);
  expect(names).toEqual(expect.arrayContaining(['SPY x FAMILY', 'Dune: Part Two']));
  expect(names).not.toContain('Severance');
  expect(drive.file.classroom.books.map(b => b.title)).toEqual(['Wonder']);

  // a change here goes up by itself a few seconds later
  await page.locator('.lb-add').first().click();
  await page.getByRole('button', { name: 'Type it in yourself' }).click();
  await page.locator('.lb-edit input[name="title"]').fill('Holes');
  await page.getByRole('button', { name: 'Add to the shelf' }).click();
  await expect.poll(() => drive.file.classroom.books.map(b => b.title).sort(), { timeout: 15000 }).toEqual(['Holes', 'Wonder']);

  // another device: a new title, a new book, Dune deleted, Wonder deleted
  const later = Date.now() + 60000;
  const spy = drive.file.collection.titles.find(t => t.title === 'SPY x FAMILY');
  const dune = drive.file.collection.titles.find(t => t.title === 'Dune: Part Two');
  const wonder = drive.file.classroom.books.find(b => b.title === 'Wonder');
  drive.file = {
    ...drive.file,
    collection: { ...drive.file.collection, titles: [...drive.file.collection.titles.filter(t => t.id !== dune.id), { ...spy, id: 'remote-title', title: 'Remote Show', mediaType: 'ANIME', updatedAt: later }] },
    collectionGone: { titles: { [dune.id]: later } },
    classroom: { ...drive.file.classroom, books: [...drive.file.classroom.books.filter(b => b.id !== wonder.id), { ...wonder, id: 'remote-book', title: 'Frindle', updatedAt: later }] },
    classroomGone: { books: { [wonder.id]: later } },
  };
  drive.modified++;
  await page.locator('.cm-gpill').click();
  await page.locator('[data-gp="sync"]').click();
  await expect(page.locator('.lb-book', { hasText: 'Frindle' })).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.lb-book', { hasText: 'Wonder' })).toHaveCount(0);
  await navTo(page, 'Collection');
  await expect(page.getByText('Remote Show').first()).toBeVisible();
  await expect(page.getByTestId('title-list').getByText('Dune: Part Two')).toHaveCount(0);

  // deleting here leaves a note, so other devices delete it too
  const holes = await page.evaluate(async () => { const { listBooks } = window.__lib.store; return (await listBooks()).find(b => b.title === 'Holes').id; });
  await page.evaluate(id => window.__lib.store.deleteBook(id), holes);
  await expect.poll(() => drive.file.classroomGone?.books?.[holes] > 0, { timeout: 15000 }).toBe(true);
  expect(drive.file.classroom.books.map(b => b.title)).not.toContain('Holes');

  // after a reload Google needs one tap again
  await page.reload();
  await expect(page.locator('.cm-gpill')).toHaveAttribute('data-kind', 'reconnect');
  await page.locator('.cm-gpill').click();
  await page.locator('[data-gp="connect"]').click();
  await expect(page.locator('.cm-gpill')).toHaveAttribute('data-kind', 'synced');
  // Settings: stop syncing
  await page.goto(PAGE + '#/settings');
  await expect(page.getByText('teacher@example.com')).toBeVisible();
  await page.getByText('Stop syncing').click();
  await expect(page.getByRole('button', { name: 'Sync with Google Drive' }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('the add pop-up takes your own files: manga pictures from this computer, videos and a link for an anime', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await open(page);
  // a manga with two pictures
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByPlaceholder(/Frieren/).fill('My Manga');
  await page.getByRole('button', { name: 'Manga', exact: true }).click();
  const files = page.getByTestId('attach-files');
  await expect(files).toContainText('CBZ, ZIP or PDF');
  let ch = page.waitForEvent('filechooser');
  await files.getByRole('button', { name: 'This computer' }).click();
  await (await ch).setFiles([{ name: 'p1.png', mimeType: 'image/png', buffer: PNG }, { name: 'p2.png', mimeType: 'image/png', buffer: PNG }]);
  await expect(files.getByRole('list', { name: 'Picked files' })).toContainText('2 files');
  await page.getByRole('button', { name: 'Add to Collection' }).click();
  await expect(page.getByText('With 1 chapter, kept on this device')).toBeVisible();
  await page.locator('[data-testid=title-list] a', { hasText: 'My Manga' }).click();
  await expect(page.getByTestId('manga-files').locator('[data-chapter]')).toHaveCount(1);
  await expect(page.getByTestId('manga-files')).toContainText('2 pictures');

  // an anime with an episode file and a link to stream another
  await navTo(page, 'Collection');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByPlaceholder(/Frieren/).fill('My Show');
  await expect(files).toContainText('Episodes or the movie');
  ch = page.waitForEvent('filechooser');
  await files.getByRole('button', { name: 'This computer' }).click();
  await (await ch).setFiles([{ name: 'My Show - 01.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not really a video') }, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }]);
  await files.getByRole('button', { name: 'A link' }).click();
  await files.getByLabel('Video link').fill('https://videos.example.org/my-show-episode-02.mp4');
  await files.getByLabel('Video link').press('Enter');
  await expect(files.getByRole('list', { name: 'Picked files' }).locator('li')).toHaveCount(2);   // the text file was left out
  await page.getByRole('button', { name: 'Add to Collection' }).click();
  await expect(page.getByText('With 1 video and 1 link, kept on this device')).toBeVisible();
  await page.locator('[data-testid=title-list] a', { hasText: 'My Show' }).click();
  const vids = page.getByTestId('video-files');
  await expect(vids.locator('[data-video]')).toHaveCount(2);
  await expect(vids).toContainText('Episode 1');
  await expect(vids).toContainText('Episode 2');
  await vids.getByRole('button', { name: 'Play Episode 1' }).click();
  await expect.poll(() => page.evaluate(() => document.querySelector('video')?.src || '')).toMatch(/^blob:/);
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

test('files from Google Drive: in the add pop-up, on a manga\'s page, and for a book\'s audiobook on the Class shelf', async ({ page }) => {
  test.setTimeout(60000);
  await fakeGoogle(page, {
    picks: [{ id: 'pick1', name: 'Show S01E03.mp4', mimeType: 'video/mp4' }],
    files: { pick1: Buffer.from('video bytes'), pick2: PNG, pick3: Buffer.from('audio bytes') },
  });
  const errors = await open(page);
  await starters(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByPlaceholder(/Frieren/).fill('Drive Show');
  const files = page.getByTestId('attach-files');
  await files.getByRole('button', { name: 'Google Drive' }).click();
  await expect(files.getByRole('list', { name: 'Picked files' })).toContainText('Show S01E03.mp4');
  await page.getByRole('button', { name: 'Add to Collection' }).click();
  await page.locator('[data-testid=title-list] a', { hasText: 'Drive Show' }).click();
  await expect(page.getByTestId('video-files')).toContainText('S1 · Episode 3');

  // a manga's chapters from Drive
  await page.evaluate(() => { window.__picks = [{ id: 'pick2', name: 'page.png', mimeType: 'image/png' }]; });
  await navTo(page, 'Collection');
  await page.locator('[data-testid=title-list] a', { hasText: 'SPY x FAMILY' }).click();
  await page.getByTestId('manga-files').getByRole('button', { name: 'From Google Drive' }).click();
  await expect(page.getByTestId('manga-files').locator('[data-chapter]')).toHaveCount(1);

  // a new book on the Class shelf, with its audiobook from Drive
  await page.evaluate(() => { window.__picks = [{ id: 'pick3', name: 'Chapter 1.mp3', mimeType: 'audio/mpeg' }]; });
  await navTo(page, 'Books');
  await page.locator('.lb-add').first().click();
  await page.getByRole('button', { name: 'Type it in yourself' }).click();
  await page.locator('.lb-edit input[name="title"]').fill('Hatchet');
  await page.locator('.lb-att[data-from="drive"]').click();
  await expect(page.locator('.lb-att-sum')).toContainText('1 audio file ready');
  await page.getByRole('button', { name: 'Add to the shelf' }).click();
  await expect(page.locator('.lb-book', { hasText: 'Hatchet' })).toBeVisible();
  await expect(page.locator('.lb-book', { hasText: 'Hatchet' }).locator('.lb-has-audio')).toBeVisible({ timeout: 15000 });
  expect(errors).toEqual([]);
});

test('a new Class shelf book can bring its audiobook from this computer', async ({ page }) => {
  const errors = await open(page);
  await navTo(page, 'Books');
  await page.locator('.lb-add').first().click();
  await page.getByRole('button', { name: 'Type it in yourself' }).click();
  await page.locator('.lb-edit input[name="title"]').fill('Frindle');
  const ch = page.waitForEvent('filechooser');
  await page.locator('.lb-att[data-from="files"]').click();
  await (await ch).setFiles([{ name: '01 Chapter One.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('a') }, { name: '02 Chapter Two.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('b') }]);
  await expect(page.locator('.lb-att-sum')).toContainText('2 audio files ready');
  await page.getByRole('button', { name: 'Add to the shelf' }).click();
  await page.locator('.lb-book', { hasText: 'Frindle' }).click();
  await expect(page.locator('.lb-audio-sum')).toContainText('2 chapters', { timeout: 15000 });
  expect(errors).toEqual([]);
});

test('no links to streaming or store sites on a title\'s page', async ({ page }) => {
  const errors = await open(page, { meta: { externalLinks: [{ label: 'Crunchyroll', url: 'https://www.crunchyroll.com/x' }, { label: 'Netflix', url: 'https://www.netflix.com/title/1' }] } });
  await starters(page);
  for (const name of ['Severance', 'SPY x FAMILY']) {
    await page.locator('[data-testid=title-list] a', { hasText: name }).click();
    await expect(page.getByRole('heading', { name: new RegExp(name.split(' ')[0]) }).first()).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.getByText(/Crunchyroll|Netflix|MANGA Plus|VIZ|BOOK☆WALKER/)).toHaveCount(0);
    await expect(page.locator('main a[target="_blank"]')).toHaveCount(0);
    await navTo(page, 'Collection');
  }
  expect(errors).toEqual([]);
});

// ClassMap Library: your own files follow you through your own Google Drive.
// The list of files syncs; a file on another device shows as such; "Keep in Google Drive" copies
// a title's files into a Library folder in Drive; any device can then get them with a tap.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import JSZip from 'jszip';

const PAGE = '/library/';
const PNG = readFileSync(new URL('./fixtures/cover.png', import.meta.url));
const navTo = (page, name) => page.locator(`nav[aria-label="Sections"] a:has-text("${name}"), nav[aria-label="Shortcuts"] a[aria-label="${name}"]`).first().click();
async function cbz(n = 3) {
  const z = new JSZip();
  for (let i = 1; i <= n; i++) z.file(`page ${i}.png`, PNG);
  return Buffer.from(await z.generateAsync({ type: 'uint8array' }));
}

async function open(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/api/vetro/title-meta**', route => route.fulfill({ json: { description: null, bannerUrl: null, status: null, isFinishedAiring: false, totalEpisodes: null, averageScore: null, seasons: [], nextAiring: null, externalLinks: [] } }));
  await page.goto(PAGE);
  await expect(page.getByRole('heading', { name: 'Collection', exact: true })).toBeVisible({ timeout: 20000 });
  return errors;
}

// One pretend Google Drive, shared by every device in a test
function newDrive(files = {}) { return { file: null, modified: 0, blobs: { ...files }, folder: null, made: [], trashed: [], uploads: {} }; }
async function fakeGoogle(page, drive, picks = []) {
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
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Location' };
    const meta = () => ({ id: 'f1', modifiedTime: 't' + drive.modified });
    if (url.includes('/oauth2/v3/userinfo')) return route.fulfill({ json: { email: 'teacher@example.com' } });
    // a file going up: start, then the bytes
    if (url.includes('/upload/drive/v3/files') && url.includes('uploadType=resumable') && m === 'POST' && !url.includes('upload_id')) {
      const n = Object.keys(drive.uploads).length + 1;
      drive.uploads['u' + n] = JSON.parse(req.postData());
      return route.fulfill({ status: 200, headers: { ...cors, Location: `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=u${n}` }, body: '' });
    }
    const up = url.match(/upload_id=(u\d+)/);
    if (up && m === 'PUT') {
      const id = 'kept' + up[1].slice(1);
      drive.blobs[id] = req.postDataBuffer();
      drive.made.push({ id, ...drive.uploads[up[1]] });
      return route.fulfill({ headers: cors, json: { id } });
    }
    // the sync file
    if (url.includes('/upload/drive/v3/files') && (m === 'POST' || m === 'PATCH')) {
      const body = req.postData();
      drive.file = m === 'POST' ? JSON.parse(body.split('\r\n\r\n')[2].split('\r\n--')[0]) : JSON.parse(body);
      drive.modified++;
      return route.fulfill({ json: meta() });
    }
    // Library's folder
    if (url.includes('/drive/v3/files?q=') && decodeURIComponent(url).includes('vnd.google-apps.folder')) return route.fulfill({ json: { files: drive.folder ? [{ id: drive.folder }] : [] } });
    if (/\/drive\/v3\/files\?fields=id$/.test(url) && m === 'POST') { drive.folder = 'fold1'; return route.fulfill({ json: { id: 'fold1' } }); }
    // a file into the bin
    const bin = url.match(/\/drive\/v3\/files\/(\w+)\?fields=id$/);
    if (bin && m === 'PATCH') { drive.trashed.push(bin[1]); return route.fulfill({ json: { id: bin[1] } }); }
    if (url.includes('/drive/v3/files/f1?alt=media')) return route.fulfill({ json: drive.file });
    const media = url.match(/\/drive\/v3\/files\/(\w+)\?alt=media/);
    if (media && drive.blobs[media[1]]) return route.fulfill({ body: drive.blobs[media[1]], contentType: 'application/octet-stream' });
    if (url.includes('/drive/v3/files?q=')) return route.fulfill({ json: { files: drive.file ? [meta()] : [] } });
    if (url.includes('/drive/v3/files/f1')) return route.fulfill({ json: drive.file ? meta() : {} });
    return route.fulfill({ status: 404, body: '' });
  });
}
async function device(browser, drive, picks) {
  const page = await (await browser.newContext()).newPage();
  await fakeGoogle(page, drive, picks);
  const errors = await open(page);
  return { page, errors };
}
const syncOn = async page => {
  await page.getByRole('button', { name: 'Sync with Google Drive' }).click();
  await expect(page.locator('.cm-sync')).toHaveAttribute('aria-label', /Saved to Google Drive/, { timeout: 15000 });
};
const syncNow = async page => {
  await page.locator('.cm-sync').click();
  await expect(page.locator('.cm-sync')).toHaveAttribute('aria-label', /Saved to Google Drive/, { timeout: 15000 });
};
const openTitle = (page, name) => page.locator('[data-testid=title-list] a', { hasText: name }).click();

test('manga chapters: the list syncs, Keep in Google Drive copies them, another device gets and reads them, deleting follows', async ({ browser }) => {
  test.setTimeout(120000);
  const drive = newDrive();
  const { page: A, errors: errA } = await device(browser, drive);
  await A.getByRole('button', { name: 'Load 4 Starter Titles' }).click();
  await syncOn(A);
  await openTitle(A, 'SPY x FAMILY');
  const ch = A.waitForEvent('filechooser');
  await A.getByTestId('manga-files').getByRole('button', { name: 'Add files' }).click();
  await (await ch).setFiles([{ name: 'Chapter 1.cbz', mimeType: 'application/zip', buffer: await cbz(3) }]);
  await expect(A.getByTestId('manga-files').locator('[data-chapter]')).toHaveCount(1);
  // the chapter's details go up by themselves (not the file)
  await expect.poll(() => drive.file?.files?.manga?.length, { timeout: 15000 }).toBe(1);
  expect(drive.file.files.manga[0]).not.toHaveProperty('files');
  expect(drive.made).toHaveLength(0);

  // the phone: the chapter shows, and says where it is
  const { page: B, errors: errB } = await device(browser, drive);
  await syncOn(B);
  await openTitle(B, 'SPY x FAMILY');
  const panelB = B.getByTestId('manga-files');
  await expect(panelB.locator('[data-chapter]')).toHaveCount(1);
  await expect(panelB.locator('[data-chapter]')).toContainText('On another device');
  await expect(B.getByTestId('cloud-away')).toContainText('1 chapter on another device. To get it here, turn on Keep in Google Drive on that device.');
  await panelB.getByRole('button', { name: 'Chapter 1: on another device' }).click();
  await expect(B.getByText('This chapter is on another device')).toBeVisible();

  // the computer: Keep in Google Drive → a copy goes into Library's folder
  await A.getByRole('switch', { name: /Keep in Google Drive/ }).check();
  await expect.poll(() => drive.made.length, { timeout: 20000 }).toBe(1);
  expect(drive.made[0]).toMatchObject({ name: 'Chapter 1.cbz', parents: ['fold1'] });
  await expect.poll(() => drive.file.files.manga[0].drive, { timeout: 15000 }).toEqual({ ids: ['kept1'], ours: true });
  expect(drive.file.keep).toEqual([expect.objectContaining({ id: expect.any(String), kind: 'manga', on: true })]);

  // the phone: in Google Drive now; Get, then read
  await syncNow(B);
  await expect(B.getByTestId('cloud-away')).toContainText('1 chapter in Google Drive');
  await expect(B.getByRole('switch', { name: /Keep in Google Drive/ })).toBeChecked();   // the switch synced too
  await B.getByTestId('cloud-bar').getByRole('button', { name: 'Get it' }).click();
  await expect(B.getByText('Got 1 chapter from Google Drive')).toBeVisible();
  await expect(B.getByTestId('cloud-away')).toHaveCount(0);
  await B.getByRole('link', { name: 'Read Chapter 1' }).click();
  await expect(B.getByTestId('reader-page')).toHaveText('1 / 3', { timeout: 20000 });
  await expect(B.getByTestId('reader-img')).toBeVisible();
  await B.keyboard.press('Escape');

  // deleting on the computer: Library's copy goes in Drive's bin, and the phone deletes it too
  await A.getByRole('button', { name: 'Delete Chapter 1' }).click();
  await expect.poll(() => drive.trashed, { timeout: 20000 }).toEqual(['kept1']);
  await expect.poll(() => Object.keys(drive.file.filesGone?.manga || {}).length, { timeout: 15000 }).toBe(1);
  await syncNow(B);
  await expect(B.getByTestId('manga-files').locator('[data-chapter]')).toHaveCount(0);
  expect(errA).toEqual([]);
  expect(errB).toEqual([]);
});

test('files picked from Drive need no copy; a link works everywhere; a Class shelf audiobook kept in Drive plays on the other device', async ({ browser }) => {
  test.setTimeout(120000);
  const drive = newDrive({ pick1: Buffer.from('video bytes') });
  const { page: A, errors: errA } = await device(browser, drive, [{ id: 'pick1', name: 'Show S01E03.mp4', mimeType: 'video/mp4' }]);
  await A.getByRole('button', { name: 'Load 4 Starter Titles' }).click();
  await syncOn(A);
  // a video picked from Drive, and a link
  await openTitle(A, 'Severance');
  const vids = A.getByTestId('video-files');
  await vids.getByRole('button', { name: 'From Google Drive' }).click();
  await expect(vids.locator('[data-video]')).toHaveCount(1);
  await expect(vids).toContainText('in Google Drive');
  await vids.getByRole('button', { name: 'A link' }).click();
  await A.getByLabel('Video link').fill('https://videos.example.org/severance-04.mp4');
  await A.getByLabel('Video link').press('Enter');
  await expect(vids.locator('[data-video]')).toHaveCount(2);
  // a Class shelf book with its audio from this computer, kept in Drive
  await navTo(A, 'Class shelf');
  await A.locator('.lb-add').first().click();
  await A.getByRole('button', { name: 'Type it in yourself' }).click();
  await A.locator('.lb-edit input[name="title"]').fill('Hatchet');
  const ch = A.waitForEvent('filechooser');
  await A.locator('.lb-att[data-from="files"]').click();
  await (await ch).setFiles([{ name: '01 Chapter One.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('audio one') }]);
  await A.getByRole('button', { name: 'Add to the shelf' }).click();
  await A.locator('.lb-book', { hasText: 'Hatchet' }).click();
  await expect(A.locator('.lb-audio-sum')).toContainText('1 chapter', { timeout: 15000 });
  await A.locator('.lb-audio-keep input').check();
  await A.keyboard.press('Escape');
  await expect.poll(() => drive.made.map(f => f.name), { timeout: 25000 }).toEqual(['01 Chapter One.mp3']);   // only the audio: the video was in Drive already
  await expect.poll(() => drive.file.files.audio?.[0]?.drive?.ours, { timeout: 15000 }).toBe(true);
  await expect.poll(() => drive.file.files.video?.length, { timeout: 15000 }).toBe(2);

  // the other device
  const { page: B, errors: errB } = await device(browser, drive);
  await syncOn(B);
  await openTitle(B, 'Severance');
  const vidsB = B.getByTestId('video-files');
  await expect(vidsB.locator('[data-video]')).toHaveCount(2);
  await expect(vidsB.getByRole('button', { name: 'Play Episode 4' })).toBeVisible();          // the link plays as it is
  await vidsB.getByRole('button', { name: 'Get S1 · Episode 3 from Google Drive' }).click();   // the Drive file: one tap, then it plays
  await expect.poll(() => B.evaluate(() => document.querySelector('video')?.src || ''), { timeout: 15000 }).toMatch(/^blob:/);
  await B.keyboard.press('Escape');
  await expect(vidsB.getByRole('button', { name: 'Play S1 · Episode 3' })).toBeVisible();
  // the audiobook: in Drive, then Listen
  await navTo(B, 'Class shelf');
  await B.locator('.lb-book', { hasText: 'Hatchet' }).click();
  await expect(B.locator('.lb-audio-away')).toContainText('The audio is in Google Drive');
  await expect(B.locator('.lb-listen')).toHaveCount(0);
  await B.locator('.lb-audio-get').click();
  await expect(B.locator('.lb-listen')).toBeVisible({ timeout: 15000 });
  expect(await B.evaluate(async () => { const s = await import('/src/library/store.js'); const b = (await s.listBooks()).find(x => x.title === 'Hatchet'); const [t] = await s.listTracks(b.id); return (await s.getAudio(t.id))?.size; })).toBe(9);
  expect(errA).toEqual([]);
  expect(errB).toEqual([]);
});

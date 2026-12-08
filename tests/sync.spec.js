// Seating charts + Google Drive: two devices with different lists never lose any.
// Same-name lists, and lists changed on both, are asked about (Merge, Keep both, one side), with Compare;
// a copy from before every sync is kept on the device (⚙ → Before sync) and can be brought back.
import { test, expect } from '@playwright/test';

const st = (id, name) => ({ id, name, gender: null });

// A pretend Google Drive holding one ClassMap file
async function fakeDrive(page, file = null) {
  const drive = { file, modified: file ? 1 : 0, uploads: 0 };
  await page.addInitScript(() => {
    window.google = { accounts: { oauth2: {
      initTokenClient: cfg => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: 'tok', expires_in: 3600 }), 10) }),
      revoke: (t, cb) => cb && cb(),
    } } };
  });
  await page.route('https://www.googleapis.com/**', async route => {
    const req = route.request(), url = req.url(), m = req.method();
    const meta = () => ({ id: 'f1', modifiedTime: 't' + drive.modified });
    if (url.includes('/oauth2/v3/userinfo')) return route.fulfill({ json: { email: 'me@example.com' } });
    if (url.includes('/upload/drive/v3/files') && (m === 'POST' || m === 'PATCH')) {
      const body = req.postData();
      drive.file = m === 'POST' ? JSON.parse(body.split('\r\n\r\n')[2].split('\r\n--')[0]) : JSON.parse(body);
      drive.modified++; drive.uploads++;
      return route.fulfill({ json: meta() });
    }
    if (url.includes('alt=media')) return route.fulfill({ json: drive.file });
    if (url.includes('/drive/v3/files?q=')) return route.fulfill({ json: { files: drive.file ? [meta()] : [] } });
    if (url.includes('/drive/v3/files/f1')) return route.fulfill({ json: drive.file ? meta() : {} });
    return route.fulfill({ status: 404, body: '' });
  });
  return drive;
}
async function open(page, classes = [], charts = []) {
  await page.addInitScript(([cls, chs]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('cm-welcome-seen', '1');
    localStorage.setItem('cm-lang', 'en');
    localStorage.setItem('cm-device-name', 'Laptop');
    localStorage.setItem('classmap_data', JSON.stringify({ classes: cls, charts: chs, updatedAt: Date.now() }));
  }, [classes, charts]);
  await page.goto('/app/');
  await page.waitForFunction(() => window.__cm && window.__classmapStarted);
}
const names = page => page.evaluate(() => window.__cm.store.landingData.classes.map(c => c.name).sort());
const ipadFile = extra => ({ updatedAt: Date.now() + 5000, deleted: [], ...extra });

test('two devices with different lists: signing in keeps both, even after a restored backup', async ({ page }) => {
  const drive = await fakeDrive(page, ipadFile({ classes: [{ id: 'ip1', name: 'Choir', students: [st('c1', 'Lia')], hardRules: [], changedAt: 1, changedOn: 'iPad' }], charts: [] }));
  await open(page);
  await page.evaluate(() => { document.getElementById('newClassInput').value = 'Soccer'; window.__cm.addLandingClass(); });
  // what used to wipe the other device: a backup restored on this one
  await page.evaluate(() => { window.__cm.store.landingData.replacedAt = Date.now(); });
  await page.getByRole('button', { name: /Sign in with Google/ }).click();
  await expect(page.locator('.sync-pill')).toContainText('Saved to Drive');
  await expect(page.locator('.cm-sync-overlay')).toHaveCount(0);           // nothing to ask: different names
  expect(await names(page)).toEqual(['Choir', 'Soccer']);
  expect(drive.file.classes.map(c => c.name).sort()).toEqual(['Choir', 'Soccer']);
  // the list made here says where it was changed
  expect(drive.file.classes.find(c => c.name === 'Soccer').changedOn).toBe('Laptop');
});

test('the same name on both: Compare shows who differs, Merge makes one list and moves the chart over', async ({ page }) => {
  const drive = await fakeDrive(page, ipadFile({
    classes: [{ id: 'ip3', name: 'Period 3', students: [st('t1', 'Ana'), st('t2', 'Cy')], hardRules: [{ type: 'apart', studentA: 'Ana', studentB: 'Cy' }], changedAt: 5, changedOn: 'iPad' }],
    charts: [{ id: 'chi', classId: 'ip3', name: 'Monday', savedAt: 5, date: '2026-12-07', data: { layoutItems: [], assignments: { seatA: 't1', seatB: 't2' } } }] }));
  await open(page, [{ id: 'lp3', name: 'Period 3', students: [st('s1', 'Ana'), st('s2', 'Ben')], hardRules: [] }]);
  await page.getByRole('button', { name: /Sign in with Google/ }).click();
  const dlg = page.locator('.cm-sync-card');
  await expect(dlg.getByRole('heading', { name: 'Sync found classes to check' })).toBeVisible();
  await expect(dlg.locator('.cm-sync-item small').first()).toHaveText('Two classes with the same name');
  await expect(dlg.locator('.cm-sync-side').nth(1)).toContainText('from iPad');
  // nothing has changed yet
  expect(await names(page)).toEqual(['Period 3']);
  const uploadsBefore = drive.uploads;
  // Compare
  await dlg.locator('summary', { hasText: 'Compare' }).click();
  await expect(dlg.locator('.cm-sync-diff').nth(0)).toContainText('Ben');
  await expect(dlg.locator('.cm-sync-diff').nth(1)).toContainText('Cy');
  await expect(dlg.locator('.cm-sync-diffs')).toContainText('Rules only on Google Drive: 1');
  await expect(dlg.locator('[role=radio][data-v="merge"]')).toHaveAttribute('aria-checked', 'true');
  expect(drive.uploads).toBe(uploadsBefore);
  await dlg.getByRole('button', { name: 'Apply' }).click();
  await expect(page.locator('.cm-sync-overlay')).toHaveCount(0);
  await expect(page.locator('.sync-pill')).toContainText('Saved to Drive');
  const ld = await page.evaluate(() => window.__cm.store.landingData);
  expect(ld.classes.map(c => c.name)).toEqual(['Period 3']);
  const merged = ld.classes[0];
  expect(merged.students.map(s => s.name).sort()).toEqual(['Ana', 'Ben', 'Cy']);
  expect(merged.hardRules).toHaveLength(1);
  // Drive's chart now belongs to the merged list, with Ana in her seat under this list's id for her
  const ch = ld.charts.find(c => c.id === 'chi');
  expect(ch.classId).toBe('lp3');
  expect(ch.data.assignments.seatA).toBe('s1');
  expect(drive.file.classes.map(c => c.name)).toEqual(['Period 3']);
  // the copy from before is kept, and can be brought back
  await page.locator('#homeMore .gear-btn').click();
  await page.getByRole('menuitem', { name: /Before sync/ }).click();
  const before = page.locator('.cm-sync-card');
  await expect(before.locator('.cm-sync-snap')).toHaveCount(1);
  await expect(before.locator('.cm-sync-snap')).toContainText('Before syncing with Google Drive');
  await before.locator('.cm-sync-bring').click();
  await expect.poll(() => names(page)).toEqual(['Period 3', expect.stringMatching(/^Period 3 \(/)]);
});

test('Not now changes nothing; the Drive button asks again; Keep both renames Drive\'s, and isn\'t asked again', async ({ page }) => {
  const drive = await fakeDrive(page, ipadFile({ classes: [{ id: 'ip3', name: 'Period 3', students: [st('t1', 'Cy')], hardRules: [], changedAt: 5 }], charts: [] }));
  await open(page, [{ id: 'lp3', name: 'Period 3', students: [st('s1', 'Ben')], hardRules: [] }]);
  await page.getByRole('button', { name: /Sign in with Google/ }).click();
  await page.locator('.cm-sync-card').getByRole('button', { name: 'Not now' }).click();
  await expect(page.locator('.sync-pill')).toHaveClass(/waiting/);
  expect(await names(page)).toEqual(['Period 3']);
  expect(drive.file.classes.map(c => c.students[0].name)).toEqual(['Cy']);
  // going home again doesn't nag
  await page.evaluate(() => window.__cm.syncOnHome?.());
  await page.waitForTimeout(400);
  await expect(page.locator('.cm-sync-overlay')).toHaveCount(0);
  // the Drive button asks again
  await page.locator('.sync-pill .g-btn').click();
  await page.locator('.sync-menu .sync-main').click();
  const dlg = page.locator('.cm-sync-card');
  await dlg.locator('[role=radio][data-v="both"]').click();
  await dlg.getByRole('button', { name: 'Apply' }).click();
  await expect(page.locator('.sync-pill')).toContainText('Saved to Drive');
  expect(await names(page)).toEqual(['Period 3', 'Period 3 (Google Drive)']);
  // another sync: the two are known to be different lists now
  drive.modified++;
  await page.evaluate(() => { window.driveSyncNow(); });
  await page.waitForTimeout(500);
  await expect(page.locator('.cm-sync-overlay')).toHaveCount(0);
  expect(await names(page)).toEqual(['Period 3', 'Period 3 (Google Drive)']);
});

test('a list changed on both devices since the last sync is asked about; changed on one side only is not', async ({ page }) => {
  const drive = await fakeDrive(page);
  await open(page, [{ id: 'x', name: 'Band', students: [st('b1', 'Zoe')], hardRules: [] }]);
  await page.getByRole('button', { name: /Sign in with Google/ }).click();
  await expect(page.locator('.sync-pill')).toContainText('Saved to Drive');
  // only the iPad changes it: taken without asking
  const later = Date.now() + 60000;
  drive.file = { ...drive.file, updatedAt: later, classes: [{ ...drive.file.classes[0], students: [st('b1', 'Zoe'), st('b2', 'Max')], changedAt: later, changedOn: 'iPad' }] };
  drive.modified++;
  await page.evaluate(() => { window.driveSyncNow(); });
  await expect.poll(() => page.evaluate(() => window.__cm.store.landingData.classes[0].students.length)).toBe(2);
  await expect(page.locator('.cm-sync-overlay')).toHaveCount(0);
  // now both change it
  await page.evaluate(() => { const c = window.__cm.store.landingData.classes[0]; c.students.push({ id: 'b3', name: 'Lu', gender: null }); window.__cm.saveLandingData(); });
  const later2 = Date.now() + 120000;
  drive.file = { ...drive.file, updatedAt: later2, classes: [{ ...drive.file.classes[0], students: [...drive.file.classes[0].students, st('b4', 'Ivy')], changedAt: later2, changedOn: 'iPad' }] };
  drive.modified++;
  await page.evaluate(() => { window.driveSyncNow(); });
  const dlg = page.locator('.cm-sync-card');
  await expect(dlg.locator('.cm-sync-item small').first()).toHaveText('Changed on both devices');
  await expect(dlg.locator('[role=radio][data-v="both"]')).toHaveCount(0);
  await dlg.getByRole('button', { name: 'Apply' }).click();
  await expect.poll(() => page.evaluate(() => window.__cm.store.landingData.classes[0].students.map(s => s.name).sort())).toEqual(['Ivy', 'Lu', 'Max', 'Zoe']);
});

test('Spanish, and your own words: the window reads "equipos" for teams', async ({ page }) => {
  await fakeDrive(page, ipadFile({ classes: [{ id: 'ip3', name: 'Periodo 3', students: [st('t1', 'Cy')], hardRules: [], changedAt: 5 }], charts: [] }));
  await page.addInitScript(() => { if (!sessionStorage.getItem('w')) { sessionStorage.setItem('w', '1'); localStorage.setItem('cm-terms', JSON.stringify({ list: 'team', people: 'players' })); } });
  await open(page, [{ id: 'lp3', name: 'Periodo 3', students: [st('s1', 'Ben')], hardRules: [] }]);
  await page.evaluate(() => window.__cm.setLanguage('es'));
  await page.getByRole('button', { name: /Google/ }).first().click();
  const dlg = page.locator('.cm-sync-card');
  await expect(dlg.locator('h2')).toHaveText('La sincronización encontró equipos para revisar');
  await expect(dlg.locator('[data-v="both"] b')).toHaveText('Dejar los dos equipos');
  await expect(dlg.locator('.cm-sync-name').first()).toHaveText('Periodo 3');
});

test('an older "ClassMap data.json" from Google Drive can be restored like a backup', async ({ page }) => {
  await open(page, [{ id: 'now1', name: 'Today', students: [], hardRules: [] }]);
  const old = { classes: [{ id: 'old1', name: 'Lost list', students: [st('o1', 'Eva')], hardRules: [] }], charts: [], updatedAt: 1 };
  await page.locator('#restoreFile').setInputFiles({ name: 'ClassMap data.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(old)) });
  await page.getByRole('button', { name: 'Replace everything' }).click();
  await expect.poll(() => names(page)).toEqual(['Lost list']);
  // and today's list waits in Before sync
  await page.locator('#homeMore .gear-btn').click();
  await page.getByRole('menuitem', { name: /Before sync/ }).click();
  await expect(page.locator('.cm-sync-snap')).toContainText('Before restoring a backup');
  await page.locator('.cm-sync-bring').click();
  await expect.poll(() => names(page)).toEqual(['Lost list', 'Today']);
});

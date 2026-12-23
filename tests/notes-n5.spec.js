// The new ClassMap Notes, N5 (live boards), at /new-notes/: a board goes live over ClassMap's relay
// (direct connection first), guests join from the plain join page (/new-notes/join/) with a code or
// QR code and no account. The host picks whether guests edit or add things for approval; what a
// guest adds offline comes back in a frame for approval; cursors show; class mode (sticky notes
// only, Lock the board, Follow me) works.
// Done when a phone and a laptop draw on one board, and the relay kept nothing.
// Needs the local Worker (wrangler dev on 8799), which playwright.config.js starts.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { PHONE, noSideways, smallTargets, smallInputs } from './phone-checks.js';

test.describe.configure({ timeout: 90_000 });

async function prep(page, { lang = 'en', direct = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(([l, d]) => {
    if (sessionStorage.getItem('t')) return;
    sessionStorage.setItem('t', '1');
    localStorage.setItem('cm-lang', l);
    localStorage.setItem('cm-notes-preview-hidden', '1');
    localStorage.setItem('cm-notes-setup-done', '1');
    if (!d) localStorage.setItem('cm-notes-live-direct', 'off');     // through ClassMap's relay
  }, [lang, direct]);
  return errors;
}
async function hostBoard(page, tpl = 'kwl', opts = {}) {
  const errors = await prep(page, opts);
  await page.goto('/new-notes/');
  await page.waitForFunction(() => window.__notes);
  await page.locator('.nt-bar-go').click();
  await page.locator('.nt-menu-item').nth(2).click();
  await page.locator(`[data-tpl="${tpl}"]`).click();
  await expect(page.locator('.nt-stage')).toBeVisible();
  return errors;
}
// Go live: returns the code
async function goLive(page, { kind = 'people', mode = null, name = 'Ms. Ruiz', keep = false } = {}) {
  await page.locator('.nt-board-live').click();
  await page.locator(`input[name="ntLiveKind"][value="${kind}"]`).check();
  await page.locator('.nt-live-name').fill(name);
  if (mode) await page.locator(`input[name="ntLiveMode"][value="${mode}"]`).check();
  if (keep) await page.locator('.nt-live-keep').check();
  await page.locator('.nt-dialog .nt-btn-primary').click();
  const code = page.locator('.nt-live-panel .nt-live-big-code');
  await expect(code).toHaveText(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/, { timeout: 15000 });
  return (await code.textContent()).replace('-', '');
}
// A guest joins (the join page, the code after #) and the host lets them in: returns both check words
async function join(host, guest, code, name = 'Ben') {
  await guest.goto('/new-notes/join/#' + code);
  await expect(guest.locator('.nt-join-code')).toHaveValue(code.slice(0, 3) + '-' + code.slice(3));
  await guest.locator('.nt-join-name').fill(name);
  await guest.locator('.nt-join-go').click();
  const words = guest.locator('.nt-join-words');
  await expect(words).toHaveText(/\w+ \w+/, { timeout: 15000 });
  const row = host.locator('.nt-live-person', { hasText: name }).filter({ has: host.locator('.nt-live-words') });
  await expect(row).toBeVisible({ timeout: 15000 });
  const both = [await words.textContent(), await row.locator('.nt-live-words').textContent()];
  await row.locator('[data-lp="in"]').click();
  await expect(guest.locator('.nt-stage')).toBeVisible({ timeout: 15000 });
  return both;
}
async function P(page, x, y) {
  const b = await page.locator('.nt-stage').boundingBox();
  return [b.x + x * b.width / 2560, b.y + y * b.height / 1440];
}
async function drawLine(page, x0, y0, x1, y1) {
  const [a, b] = await P(page, x0, y0), [c, d] = await P(page, x1, y1);
  await page.mouse.move(a, b); await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(a + (c - a) * i / 8, b + (d - b) * i / 8);
  await page.mouse.up();
}
async function addSticky(page, x, y, text) {
  await page.locator('[data-btool="sticky"]').click();
  const [a, b] = await P(page, x, y);
  await page.mouse.click(a, b);
  await page.keyboard.type(text);
  await page.keyboard.press('Escape');
}
const strokes = page => page.locator('.nt-strokes .nt-ink');

test('a phone and a laptop draw on one board, through ClassMap: check words, approval, cursors, edit mode', async ({ browser }) => {
  const hc = await browser.newContext(), gc = await browser.newContext({ ...PHONE });
  const host = await hc.newPage(), guest = await gc.newPage();
  const hostErrors = await hostBoard(host), guestErrors = await prep(guest);
  const code = await goLive(host);
  await expect(host.locator('.nt-board-live')).toHaveClass(/nt-is-live/);
  await expect(host.locator('.nt-live-qr svg')).toBeVisible();
  // both screens show the same two check words before the host lets anyone in
  const [gw, hw] = await join(host, guest, code);
  expect(gw).toBe(hw);
  await expect(guest.locator('.nt-title')).toHaveValue('KWL chart');
  await expect(guest.locator('.nt-sticky')).toHaveCount(3);
  await expect(guest.locator('.nt-live-chip')).toHaveText('Through ClassMap');
  await expect(host.locator('.nt-live-person', { hasText: 'Ben' }).locator('.nt-live-status')).toHaveText('Through ClassMap');
  // with approval (the default): what Ben adds waits in a frame with his name
  await expect(guest.locator('.nt-live-banner')).toContainText('What you add waits for Ms. Ruiz to approve it.');
  await addSticky(guest, 1300, 700, 'From Ben');
  await expect(host.locator('.nt-wait-frame')).toContainText('Ben · waiting for approval');
  await expect(host.locator('.nt-sticky.nt-wait')).toHaveText('From Ben');
  await expect(host.locator('.nt-live-panel')).toContainText('Ben added 1 thing');
  await expect(host.locator('.nt-board-live .nt-live-badge')).toHaveText('1');
  await expect(guest.locator('.nt-wait-frame')).toContainText('Ben · waiting for approval');
  // he can't move the teacher's notes
  await guest.locator('[data-btool="select"]').click();
  const teacher = guest.locator('.nt-sticky').first();
  const box = await teacher.boundingBox();
  await guest.mouse.move(box.x + 20, box.y + 20); await guest.mouse.down(); await guest.mouse.move(box.x + 120, box.y + 60); await guest.mouse.up();
  await expect(guest.locator('.nt-toast')).toContainText('Only Ms. Ruiz can change what was already there.');
  await host.locator('.nt-live-panel [data-lp="approve"]').click();
  await expect(host.locator('.nt-wait-frame')).toHaveCount(0);
  await expect(guest.locator('.nt-sticky', { hasText: 'From Ben' })).not.toHaveClass(/nt-wait/);
  // the note itself keeps what's on the live board
  const saved = await host.evaluate(async () => {
    const id = location.hash.split('/')[2];
    await window.__notes.flushAll();
    const h = await window.__notes.openDoc(id);
    const out = [...h.doc.getMap('board').values()].map(m => m.get('text')).filter(Boolean);
    await h.close();
    return out;
  });
  expect(saved).toContain('From Ben');
  // cursors, with names
  const [hx, hy] = await P(host, 600, 600);
  await host.mouse.move(hx, hy); await host.mouse.move(hx + 10, hy + 5);
  await expect(guest.locator('.nt-cursor', { hasText: 'Ms. Ruiz' })).toBeVisible();
  const [gx, gy] = await P(guest, 1800, 400);
  await guest.mouse.move(gx, gy); await guest.mouse.move(gx + 4, gy + 4);
  await expect(host.locator('.nt-cursor', { hasText: 'Ben' })).toBeVisible();
  // Edit the board: both draw, and each sees the other's drawing
  await host.locator('input[name="ntLivePanelMode"][value="edit"]').check();
  await expect(guest.locator('.nt-live-banner')).toBeHidden();
  await guest.locator('[data-btool="pen"]').click();
  await drawLine(guest, 300, 900, 900, 1100);
  await host.locator('[data-btool="pen"]').click();
  await drawLine(host, 1500, 900, 2200, 1200);
  await expect(strokes(host)).toHaveCount(2);
  await expect(strokes(guest)).toHaveCount(2);
  // and now he may move the teacher's note
  const xOf = page => page.evaluate(() => { const el = document.querySelector('.nt-sticky'); return parseFloat(el.style.left); });
  const before = await xOf(host);
  await guest.locator('[data-btool="select"]').click();
  const b2 = await guest.locator('.nt-sticky').first().boundingBox();
  await guest.mouse.move(b2.x + 20, b2.y + 20); await guest.mouse.down(); await guest.mouse.move(b2.x + 60, b2.y + 20, { steps: 4 }); await guest.mouse.up();
  await expect.poll(() => xOf(host)).toBeGreaterThan(before + 50);
  expect([...hostErrors, ...guestErrors]).toEqual([]);
  await hc.close(); await gc.close();
});

test('direct first: two computers connect directly when the network lets them', async ({ browser }) => {
  const hc = await browser.newContext(), gc = await browser.newContext();
  const host = await hc.newPage(), guest = await gc.newPage();
  await hostBoard(host, 'blank', { direct: true });
  await prep(guest, { direct: true });
  const code = await goLive(host, { mode: 'edit' });
  await join(host, guest, code);
  // a direct connection where the browsers allow it; through ClassMap otherwise (both work the same)
  await expect(guest.locator('.nt-live-chip')).toHaveText(/Direct|Through ClassMap/);
  await guest.locator('[data-btool="pen"]').click();
  await drawLine(guest, 300, 300, 900, 500);
  await expect(strokes(host)).toHaveCount(1);
  await hc.close(); await gc.close();
});

test('offline: a guest keeps adding things, and they come back in a frame for approval', async ({ browser }) => {
  const hc = await browser.newContext(), gc = await browser.newContext({ ...PHONE });
  const host = await hc.newPage(), guest = await gc.newPage();
  await hostBoard(host, 'blank'); await prep(guest);
  const code = await goLive(host, { mode: 'edit' });
  await join(host, guest, code, 'Ana');
  await guest.evaluate(() => window.__join.dropFor(5000));
  await expect(guest.locator('.nt-live-banner')).toContainText('You’re offline. You can keep adding things');
  await expect(guest.locator('.nt-live-chip')).toHaveText('Offline');
  await addSticky(guest, 800, 500, 'Made offline');
  await expect(guest.locator('.nt-sticky.nt-wait')).toHaveText('Made offline');
  await expect(host.locator('.nt-sticky')).toHaveCount(0);
  // back: it reaches the host, waiting, even though everyone can edit
  await expect(host.locator('.nt-wait-frame')).toContainText('Ana · added offline · waiting for approval', { timeout: 20000 });
  await expect(guest.locator('.nt-live-banner')).toBeHidden();
  await expect(host.locator('.nt-live-panel')).toContainText('(offline)');
  // Approve on the frame itself
  await host.locator('.nt-wait-btn', { hasText: 'Approve' }).click();
  await expect(host.locator('.nt-sticky.nt-wait')).toHaveCount(0);
  await expect(guest.locator('.nt-sticky')).not.toHaveClass(/nt-wait/);
  await hc.close(); await gc.close();
});

test('a class: sticky notes only, Let everyone in, Lock the board, Follow me', async ({ browser }) => {
  const hc = await browser.newContext();
  const host = await hc.newPage();
  await hostBoard(host, 'parking');
  const code = await goLive(host, { kind: 'class' });
  await expect(host.locator('input[name="ntLivePanelMode"][value="stickies"]')).toBeChecked();
  const kids = [];
  for (const name of ['Ava', 'Leo']) {
    const c = await browser.newContext({ ...PHONE }), p = await c.newPage();
    await prep(p);
    await p.goto('/new-notes/join/#' + code);
    await p.locator('.nt-join-name').fill(name);
    await p.locator('.nt-join-go').click();
    await expect(p.locator('.nt-join-words')).toBeVisible({ timeout: 15000 });
    kids.push({ c, p });
  }
  await host.locator('[data-lp="allin"]').click();
  for (const { p } of kids) await expect(p.locator('.nt-stage')).toBeVisible({ timeout: 15000 });
  await expect(host.locator('.nt-live-h3', { hasText: 'On the board (2)' })).toBeVisible();
  const ava = kids[0].p;
  // students have Select and Sticky note only
  await expect(ava.locator('.nt-board-tools [data-btool]:visible')).toHaveCount(2);
  await expect(ava.locator('[data-bact="picture"]')).toBeHidden();
  await addSticky(ava, 1200, 900, 'Why is the sky blue?');
  await expect(host.locator('.nt-wait-frame')).toContainText('Ava · waiting for approval');
  await expect(kids[1].p.locator('.nt-sticky', { hasText: 'Why is the sky blue?' })).toBeVisible();
  await host.locator('.nt-live-panel [data-lp="approve"]').click();
  // Lock the board
  await host.locator('[data-lp="lock"]').check();
  await expect(ava.locator('.nt-live-banner')).toContainText('Ms. Ruiz locked the board.');
  await expect(ava.locator('.nt-board-tools')).toBeHidden();
  await host.locator('[data-lp="lock"]').uncheck();
  await expect(ava.locator('.nt-board-tools')).toBeVisible();
  // Follow me: their screens zoom and scroll with the teacher's
  await host.locator('[data-lp="follow"]').check();
  await expect(ava.locator('.nt-live-banner')).toContainText('Following Ms. Ruiz’s screen.');
  await host.locator('[data-bact="zoom"]').click();
  await expect(ava.locator('.nt-zoom-label')).toHaveText('150%');
  await ava.locator('[data-banner="stop"]').click();
  await expect(ava.locator('[data-banner="follow"]')).toBeVisible();
  await host.locator('[data-bact="zoom"]').click();
  await expect(host.locator('.nt-zoom-label')).toHaveText('200%');
  await expect(ava.locator('.nt-zoom-label')).toHaveText('150%');
  await expect(kids[1].p.locator('.nt-zoom-label')).toHaveText('200%');
  for (const { c } of kids) await c.close();
  await hc.close();
});

test('ending: guests may keep a copy; the code stops working, and the relay kept nothing', async ({ browser }) => {
  const hc = await browser.newContext(), gc = await browser.newContext({ ...PHONE });
  const host = await hc.newPage(), guest = await gc.newPage();
  await hostBoard(host, 'kwl'); await prep(guest);
  const code = await goLive(host, { mode: 'edit', keep: true });
  await join(host, guest, code);
  await addSticky(guest, 1500, 1000, 'Ben’s idea');
  await expect(host.locator('.nt-sticky', { hasText: 'Ben’s idea' })).toBeVisible();
  await host.locator('[data-lp="end"]').click();
  await host.locator('.nt-dialog .nt-btn-danger').click();
  await expect(host.locator('.nt-board-live')).not.toHaveClass(/nt-is-live/);
  await expect(host.locator('.nt-live-panel')).toHaveCount(0);
  await expect(host.locator('.nt-sticky', { hasText: 'Ben’s idea' })).toBeVisible();
  await expect(guest.locator('h1')).toHaveText('The live board has ended');
  await guest.locator('.nt-join-keep').click();
  await guest.locator('a', { hasText: 'Open it in Notes' }).click();
  await expect(guest.locator('.nt-sticky')).toHaveCount(4);
  await expect(guest.locator('.nt-title')).toHaveValue('KWL chart');
  // the code is gone: nobody can join with it now
  const late = await (await browser.newContext()).newPage();
  await prep(late);
  await late.goto('/new-notes/join/#' + code);
  await late.locator('.nt-join-name').fill('Late');
  await late.locator('.nt-join-go').click();
  await expect(late.locator('.nt-banner-warn')).toContainText('That code isn’t active');
  // and the relay keeps nothing: its live rooms only pass messages along, with no storage
  const worker = fs.readFileSync(new URL('../worker/index.js', import.meta.url), 'utf8');
  const room = worker.slice(worker.indexOf('export class ShareRoom'));
  expect(/\bstorage\b|\bput\(|\.sql\b|\bKV\b/.test(room)).toBe(false);
  await hc.close(); await gc.close();
});

test('the join page on a phone, in Spanish: big enough to tap, nothing sideways, every phrase in Spanish', async ({ browser }) => {
  const hc = await browser.newContext(), gc = await browser.newContext({ ...PHONE });
  const host = await hc.newPage(), guest = await gc.newPage();
  await hostBoard(host, 'brainstorm', { lang: 'es' }); await prep(guest, { lang: 'es' });
  await guest.goto('/new-notes/join/');
  await expect(guest.locator('h1')).toHaveText('Unirse a una pizarra en vivo');
  expect(await noSideways(guest)).toBe(true);
  expect(await smallTargets(guest, '#join')).toEqual([]);
  expect(await smallInputs(guest)).toEqual([]);
  await guest.locator('.nt-join-go').click();
  await expect(guest.locator('.nt-toast')).toContainText('El código tiene 6 letras y números.');
  const code = await goLive(host, { mode: 'approve', name: 'Sra. Ruiz' });
  await join(host, guest, code, 'Beto');
  await expect(guest.locator('.nt-live-banner')).toContainText('Lo que agregues espera a que Sra. Ruiz lo apruebe.');
  expect(await noSideways(guest)).toBe(true);
  expect(await smallTargets(guest, '.nt-board-top', ['.nt-title'])).toEqual([]);
  await addSticky(guest, 2000, 1100, 'Hola');
  await expect(host.locator('.nt-wait-frame')).toContainText('Beto · esperando aprobación');
  expect(await host.evaluate(() => [...window.__notesMissing])).toEqual([]);
  expect(await guest.evaluate(() => [...window.__notesMissing])).toEqual([]);
  await hc.close(); await gc.close();
});

test('Settings → Boards and live: who can edit, and cursors', async ({ page }) => {
  await prep(page);
  await page.goto('/new-notes/#/settings');
  const group = page.locator('.nt-set-group', { hasText: 'Boards and live' });
  await expect(group).toContainText('On a live board, guests can');
  await expect(group).toContainText('Show where others are pointing');
  await group.locator('input[value="anyone"]').check();
  expect(await page.evaluate(() => localStorage.getItem('cm-notes-liveEdit'))).toBe('anyone');
  await page.locator('.nt-search-input').fill('cursors');
  await expect(page.locator('.nt-set-group')).toHaveCount(1);
  // the new default when going live
  await page.goto('/new-notes/');
  await page.locator('.nt-bar-go').click();
  await page.locator('.nt-menu-item').nth(2).click();
  await page.locator('[data-tpl="blank"]').click();
  await page.locator('.nt-board-live').click();
  await expect(page.locator('input[name="ntLiveMode"][value="edit"]')).toBeChecked();
});

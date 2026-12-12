// Seating on a phone (the phone kit, src/site/phone; plan batch P2): a slim top bar, the tabs at the
// bottom, the room with nothing over it, the Auto-Assign line, and sheets to seat people by tapping.
import { test, expect } from '@playwright/test';
import { PHONE, noSideways, smallTargets, smallInputs, shows, settledBox } from './phone-checks.js';

async function open(page, { lang } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(l => {
    localStorage.setItem('cm-ai', JSON.stringify({ tipSeen: true }));
    if (l && !sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', l); }
  }, lang || null);
  await page.goto('/app/');
  await page.waitForFunction(() => window.__cm && window.__classmapStarted);
  return errors;
}
// A class of 14 and a chart with six tables of four (wider than a phone); `seat` of them seated
async function chart(page, { seat = 12, rule = false } = {}) {
  await page.evaluate(([n, rule]) => {
    const cm = window.__cm;
    document.getElementById('newClassInput').value = 'Period 3';
    cm.addLandingClass();
    const cls = cm.store.landingData.classes[0];
    'Liam,Owen,Ana,Sofia,Jayden,Mia,Noah,Emma,Lucas,Ava,Ethan,Zoe,Leo,Ivy'.split(',').forEach((name, i) => cls.students.push({ id: 's' + i, name, gender: 'none' }));
    if (rule) cls.hardRules.push({ type: 'separate', studentA: 'Liam', studentB: 'Owen' });
    cm.store.activeClassId = cls.id;
    cm.saveLandingData();
    cm.createNewChart();
    const T = (id, x, y) => ({ id, type: 'table', x, y, rotation: 0, groups: 1, groupShift: 0, seatPositions: [{ x: 14, y: 14 }, { x: 76, y: 14 }, { x: 14, y: 76 }, { x: 76, y: 76 }] });
    cm.state.layoutItems.push(T('a', 80, 120), T('b', 300, 120), T('c', 520, 120), T('d', 80, 330), T('e', 300, 330), T('f', 520, 330));
    const seats = cm.getAllSeats();
    cm.state.students.slice(0, n).forEach((s, i) => { cm.state.assignments[seats[i].seatId] = s.id; });
    cm.renderLayoutCanvas();
  }, [seat, rule]);
  await page.locator('.tab-btn[data-panel=assign]').click();
}
const assigned = (page, id) => page.evaluate(id => Object.entries(window.__cm.state.assignments).find(([, s]) => s === id)?.[0] || null, id);

test.use(PHONE);

test('the chart screen: Home, the name, Undo and ⋯ on top; the four tabs at the bottom; nothing over the room', async ({ page }) => {
  const errors = await open(page);
  await chart(page);
  // the top bar: only Home, the name, Undo and ⋯ show
  for (const sel of ['.hb-home', '#classNameInput', '#undoBtn', '#moreDD > .hbtn']) await expect(page.locator(`header ${sel}`)).toBeVisible();
  for (const sel of ['#redoBtn', '[onclick="printChart()"].hbtn', '.hb-send', '.hb-theme']) await expect(page.locator(`header ${sel}`)).toBeHidden();
  // the tabs sit along the bottom, with icons
  for (const tab of ['roster', 'rules', 'layout', 'assign']) {
    const b = await page.locator(`.tab-btn[data-panel=${tab}]`).boundingBox();
    expect(b.y).toBeGreaterThan(844 - 90);
    await expect(page.locator(`.tab-btn[data-panel=${tab}] svg`)).toBeVisible();
  }
  await expect(page.locator('header .tab-bar')).toHaveAttribute('role', 'tablist');
  await expect(page.locator('.tab-btn[data-panel=assign]')).toHaveAttribute('aria-selected', 'true');
  for (const tab of ['roster', 'rules', 'layout', 'assign']) {
    await page.locator(`.tab-btn[data-panel=${tab}]`).click();
    expect(await noSideways(page), tab).toBe(true);
    expect(await smallTargets(page, 'header'), tab).toEqual([]);
    expect(await smallInputs(page), tab).toEqual([]);
  }
  // the room's middle is the room: no card, no bubble over it
  expect(await shows(page, 195, 380, '#assignMain')).toBe(true);
  await expect(page.locator('.ai-bubble')).toBeHidden();
  expect(await smallTargets(page, '#assignFloatPanel')).toEqual([]);
  expect(errors).toEqual([]);
});

test('the room opens readable: seats are 36 px or more, starting where the tables start', async ({ page }) => {
  await open(page);
  await chart(page);
  const seat = await page.locator('#assignCanvas .seat-chip').first().boundingBox();
  expect(seat.width).toBeGreaterThanOrEqual(35);
  expect(seat.x).toBeGreaterThanOrEqual(0);
  expect(seat.x).toBeLessThan(40);
  // Fit by hand still shows the whole room
  await page.locator('#panel-assign .zoom-bar .zoom-pct').tap();
  const last = await page.locator('#assignCanvas .seat-chip').last().boundingBox();
  expect(last.x + last.width).toBeLessThanOrEqual(390);
});

test('the Auto-Assign line: how the rules stand and how many are seated; it swipes open and shut', async ({ page }) => {
  await open(page);
  await chart(page, { rule: true });          // Liam and Owen share table A: the rule is broken
  const peek = page.locator('#assignPeek');
  await expect(peek).toContainText('1 rule not kept');
  await expect(peek).toContainText('12 of 14 seated');
  await expect(page.locator('#assignFloatPanel')).toHaveClass(/collapsed/);
  const head = page.locator('#assignFloatPanel .assign-float-header');
  const h = await settledBox(head);                       // the sheet slides as it folds: aim where it stops
  const x = h.x + 60, y = h.y + h.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 80, { steps: 6 }); await page.mouse.up();
  await expect(page.locator('#assignFloatPanel')).not.toHaveClass(/collapsed/);       // a swipe up opens it (and isn't also a tap)
  const h2 = await settledBox(head);
  await page.mouse.move(x, h2.y + 20); await page.mouse.down(); await page.mouse.move(x, h2.y + 120, { steps: 6 }); await page.mouse.up();
  await expect(page.locator('#assignFloatPanel')).toHaveClass(/collapsed/);
  await page.locator('#assignFloatPanel .assign-peek-btns .btn-primary').tap();    // Auto-Assign from the line
  await expect(peek).toContainText('Every rule kept ✓');
  await expect(peek).toContainText('14 of 14 seated');
});

test('tap a seated person: a sheet to move them, unseat them or pin them', async ({ page }) => {
  await open(page);
  await chart(page);
  const liamSeat = await assigned(page, 's0');
  await page.locator(`#assignCanvas .seat-chip[data-seat-id="${liamSeat}"]`).tap();
  const sheet = page.locator('.ph-seat-sheet');
  await expect(sheet.locator('.ph-sheet-title')).toHaveText('Liam');
  await expect(sheet).not.toHaveAttribute('aria-modal', 'true');      // the room stays usable
  // Pin, and the button says Unpin
  await sheet.getByRole('button', { name: '📌 Pin' }).tap();
  expect(await page.evaluate(() => window.__cm.state.pins)).toContain('s0');
  await expect(sheet.getByRole('button', { name: 'Unpin' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Unpin' }).tap();
  // a table with room, from the list: table D is the fourth in reading order
  await expect(sheet.getByRole('button', { name: /Table 4/ })).toContainText('4 empty');
  await sheet.getByRole('button', { name: /Table 4/ }).tap();
  await expect(sheet).toHaveCount(0);
  expect(await assigned(page, 's0')).toBe('d_0');
  // tap Liam, then an empty seat in the room: he moves there and the sheet goes
  await page.locator('#assignCanvas .seat-chip[data-seat-id="d_0"]').tap();
  await expect(page.locator('.ph-seat-sheet .ph-sheet-title')).toHaveText('Liam');
  await page.locator('#assignCanvas .seat-chip[data-seat-id="d_1"]').tap();
  expect(await assigned(page, 's0')).toBe('d_1');
  await expect(page.locator('.ph-seat-sheet')).toHaveCount(0);
  // tap Liam, then Zoe (c_3): they swap
  await page.locator('#assignCanvas .seat-chip[data-seat-id="d_1"]').tap();
  await expect(page.locator('.ph-seat-sheet .ph-sheet-title')).toHaveText('Liam');   // a tap is told from a drag first
  await page.locator('#assignCanvas .seat-chip[data-seat-id="c_3"]').tap();
  await expect.poll(() => assigned(page, 's0')).toBe('c_3');          // a tap is handled just after the browser's click
  expect(await assigned(page, 's11')).toBe('d_1');
  await expect(page.locator('.ph-seat-sheet')).toHaveCount(0);
  // Unseat
  await page.locator('#assignCanvas .seat-chip[data-seat-id="c_3"]').tap();
  await page.locator('.ph-seat-sheet').getByRole('button', { name: 'Unseat' }).tap();
  expect(await assigned(page, 's0')).toBeNull();
  await expect(page.locator('.ph-seat-sheet')).toHaveCount(0);
  await expect(page.locator('#assignPeek')).toContainText('11 of 14 seated');   // Liam out; Zoe still in
});

test('tap an empty seat: "Who sits here?" lists who has no seat, then everyone else', async ({ page }) => {
  await open(page);
  await chart(page);                          // Leo and Ivy have no seat
  await page.locator('#assignCanvas .seat-chip[data-seat-id="f_3"]').tap();
  const sheet = page.locator('.ph-sheet[aria-modal="true"]');
  await expect(sheet.locator('.ph-sheet-title')).toHaveText('Who sits here?');
  await expect(sheet.locator('.ph-row-group').first()).toHaveText('Not seated yet');
  await expect(sheet.locator('.ph-row')).toHaveCount(14);
  await expect(sheet.locator('.ph-row').first()).toHaveText('Ivy');
  await expect(sheet.locator('.ph-row', { hasText: 'Liam' })).toContainText('Table 1');
  await sheet.locator('.ph-row', { hasText: 'Ivy' }).tap();
  expect(await assigned(page, 's13')).toBe('f_3');
  await expect(page.locator('.ph-sheet')).toHaveCount(0);
  // Escape, and a tap outside, close it without seating anyone
  await page.locator('#assignCanvas .seat-chip[data-seat-id="f_2"]').tap();
  await expect(page.locator('.ph-sheet')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.ph-sheet')).toHaveCount(0);
  await page.locator('#assignCanvas .seat-chip[data-seat-id="f_2"]').tap();
  await page.locator('.ph-sheet-backdrop').click({ position: { x: 20, y: 120 } });
  await expect(page.locator('.ph-sheet')).toHaveCount(0);
  expect(await page.evaluate(() => window.__cm.state.assignments.f_2)).toBeUndefined();
});

test('⋯ opens above the list sheet, every item can be tapped, and the share suggestion waits there', async ({ page }) => {
  await open(page);
  await chart(page);
  await page.locator('#assignFloatPanel .assign-peek-btns .btn-ghost').tap();       // the list sheet
  await expect(page.locator('#classSidePanel .csp-row')).toHaveCount(14);
  await page.locator('[aria-label="More options"]').click();
  const items = page.locator('.more-menu .tm-item:visible');
  const last = items.last();
  await last.scrollIntoViewIfNeeded();
  const b = await last.boundingBox();
  expect(await shows(page, b.x + b.width / 2, b.y + b.height / 2, '.more-menu')).toBe(true);
  for (const it of await items.all()) expect((await it.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 300);
  // a clean Auto-Assign suggests sending the chart: a dot on ⋯ and the words in the menu, no card
  await page.locator('#classSidePanel .assign-float-header').tap();
  await page.evaluate(() => window.autoAssign());
  await expect(page.locator('#moreDD > .hbtn')).toHaveClass(/ph-dot/, { timeout: 5000 });
  await expect(page.locator('#shareCard')).toHaveCount(0);
  await page.locator('[aria-label="More options"]').click();
  await expect(page.locator('#shareTip')).toContainText('Every rule kept ✓');
  await page.locator('#shareTip').getByRole('button', { name: 'Not now' }).click();
  await expect(page.locator('#shareTip')).toHaveCount(0);
  await expect(page.locator('#moreDD > .hbtn')).not.toHaveClass(/ph-dot/);
});

test('Layout: a table’s groups and the Table tool’s sizes open as sheets at the bottom', async ({ page }) => {
  await open(page);
  await chart(page);
  await page.locator('.tab-btn[data-panel=layout]').click();
  // the Table tool's menu steps out of the sideways toolbar and sits at the bottom, full width
  await page.locator('#tableToolDD .tool-dd-caret').tap();
  const menu = page.locator('.tool-menu.ph-moved');
  await expect(menu).toBeVisible();
  const m = await menu.boundingBox();
  expect(m.width).toBeGreaterThanOrEqual(388);
  expect(m.y + m.height).toBeGreaterThan(844 - 100);
  await menu.locator('.tm-chip', { hasText: '6' }).tap();
  expect(await page.evaluate(() => window.__cm.state.tableDefaults.seats)).toBe(6);
  await page.mouse.click(200, 300);
  await expect(page.locator('.tool-menu.ph-moved')).toHaveCount(0);
  await expect(page.locator('#tableToolDD .tool-menu')).toHaveCount(1);       // back in its place
  // a table's label: its groups
  await page.locator('#layoutCanvas [title="Split this table into groups"]').first().tap();
  const fm = page.locator('.float-menu');
  await expect(fm).toBeVisible();
  expect((await fm.boundingBox()).width).toBeGreaterThanOrEqual(388);
  await fm.locator('.tm-item', { hasText: 'Solo' }).tap();
  expect(await page.evaluate(() => window.__cm.state.layoutItems.find(i => i.id === 'a').groups)).toBe('solo');
});

test('Spanish: the tabs, the Auto-Assign line and the sheets', async ({ page }) => {
  await open(page, { lang: 'es' });
  await chart(page);
  for (const tab of ['roster', 'rules', 'layout', 'assign']) {        // longer words still fit
    await page.locator(`.tab-btn[data-panel=${tab}]`).click();
    expect(await noSideways(page), tab).toBe(true);
  }
  await expect(page.locator('.tab-btn[data-panel=roster]')).toHaveText('Nombres');
  await expect(page.locator('#assignPeek')).toHaveText('12 de 14 con asiento');
  await page.locator('#assignCanvas .seat-chip[data-seat-id="a_0"]').tap();
  await expect(page.locator('.ph-seat-sheet')).toContainText('Quitar del asiento');
  await expect(page.locator('.ph-seat-sheet')).toContainText('Asientos vacíos');
  await expect(page.locator('.ph-seat-sheet .ph-row').first()).toContainText('Mesa 4');
  await page.locator('.ph-seat-sheet .ph-sheet-x').tap();
  await page.locator('#assignCanvas .seat-chip[data-seat-id="f_3"]').tap();
  await expect(page.locator('.ph-sheet[aria-modal="true"] .ph-sheet-title')).toHaveText('¿Quién se sienta aquí?');
  await expect(page.locator('.ph-row-group').first()).toHaveText('Todavía sin asiento');
});

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, userAgent: undefined, deviceScaleFactor: 1 });
  test('nothing changes: the tabs stay in the header, words only, and seats keep their tap buttons', async ({ page }) => {
    await open(page);
    await chart(page);
    const b = await page.locator('.tab-btn[data-panel=assign]').boundingBox();
    expect(b.y).toBeLessThan(60);
    await expect(page.locator('header .tab-bar')).not.toHaveClass(/ph-tabbar/);
    await expect(page.locator('.tab-btn[data-panel=assign] svg')).toBeHidden();
    await expect(page.locator('#assignPeek')).toBeHidden();
    await page.locator('#assignCanvas .seat-chip[data-seat-id="c_0"]').click();
    await expect(page.locator('.ph-sheet')).toHaveCount(0);
    await expect(page.locator('.seat-unseat-btn')).toBeVisible();
  });
});

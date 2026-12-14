// ClassMap Pixel: Send & receive (two separate browsers = two devices; relay = the local Worker)
import { test, expect } from '@playwright/test';

const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };

async function pixelDevice(browser, art = []) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = watch(page);
  await page.goto('/pixel/');
  for (const name of art) {
    await page.click('.px-new');
    await page.fill('.px-na-name', name);
    await page.click('.px-dialog .px-btn-primary');
    await expect(page.locator('#editor')).toBeVisible();
    await page.click('.px-back');
    await expect(page.locator('#gallery')).toBeVisible();
  }
  return { ctx, page, errors };
}
async function getCode(page) {
  const code = (await page.locator('.px-share-code').textContent()).trim();
  expect(code).toMatch(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/);
  return code;
}
async function receive(page, code) {
  await page.click('.px-share-btn');
  await page.getByRole('button', { name: /Receive/ }).click();
  await page.locator('.px-share-input').fill(code.toLowerCase().replace('-', ''));
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
}

test('pixel: artwork goes to another device, locked, with matching check words, and opens there', async ({ browser }) => {
  const A = await pixelDevice(browser, ['Robot Zebulon', 'Castle']), B = await pixelDevice(browser);
  const wire = [];
  A.page.on('websocket', ws => ws.on('framesent', f => wire.push(String(f.payload))));

  // from the artwork's menu: that one is ticked, the other isn't
  const card = A.page.locator('.px-card', { hasText: 'Robot Zebulon' });
  await card.locator('.px-card-more').click();
  await A.page.getByRole('button', { name: 'Send to another device…' }).click();
  await expect(A.page.locator('.px-share-row', { hasText: 'Robot Zebulon' }).locator('input')).toBeChecked();
  await expect(A.page.locator('.px-share-row', { hasText: 'Castle' }).locator('input')).not.toBeChecked();
  await A.page.getByRole('button', { name: 'Get a code' }).click();
  const code = await getCode(A.page);
  await expect(A.page.locator('.px-share-qr svg')).toHaveCount(1);

  await receive(B.page, code);
  await expect(A.page.locator('.px-share-words')).toBeVisible();
  await expect(B.page.locator('.px-share-words')).toBeVisible();
  expect(await A.page.locator('.px-share-words').textContent()).toBe(await B.page.locator('.px-share-words').textContent());

  await A.page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(B.page.locator('.px-dialog')).toContainText('1 new artwork will be added');
  await B.page.locator('.px-dialog').getByRole('button', { name: 'Add' }).click();
  await expect(A.page.locator('.px-share-ok')).toContainText('Sent');
  // one artwork opens straight away
  await expect(B.page.locator('#editor')).toBeVisible();
  await expect(B.page.locator('.px-name')).toHaveValue('Robot Zebulon');
  // the relay never saw the artwork, not even its name
  expect(wire.length).toBeGreaterThan(2);
  expect(wire.join('\n')).not.toContain('Zebulon');
  expect([...A.errors, ...B.errors]).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

test('pixel: send from the editor; sending again only updates when newer; the link opens Receive', async ({ browser }) => {
  test.setTimeout(60000);        // two devices and two connections through the relay
  const A = await pixelDevice(browser, ['Mushroom']), B = await pixelDevice(browser);
  await A.page.locator('.px-card-open').first().click();
  await expect(A.page.locator('#editor')).toBeVisible();
  await A.page.click('.px-send-btn');
  const code = await getCode(A.page);

  // the QR code's link: …/pixel/#receive=CODE goes straight to receiving
  await B.page.goto('/pixel/#receive=' + code.replace('-', ''));
  await expect(B.page.locator('.px-share-input')).toHaveValue(code);
  await expect(A.page.locator('.px-share-words')).toBeVisible();
  await A.page.getByRole('button', { name: 'Send', exact: true }).click();
  await B.page.locator('.px-dialog').getByRole('button', { name: 'Add' }).click();
  await expect(B.page.locator('.px-name')).toHaveValue('Mushroom');
  await expect(B.page).not.toHaveURL(/receive=/);

  // the same artwork again, unchanged: nothing to add
  await A.page.locator('.px-dialog-x').click();
  await A.page.click('.px-back');
  await A.page.locator('.px-card-more').first().click();
  await A.page.getByRole('button', { name: 'Send to another device…' }).click();
  await A.page.getByRole('button', { name: 'Get a code' }).click();
  const again = await getCode(A.page);
  await B.page.click('.px-back');
  await receive(B.page, again);
  await expect(A.page.locator('.px-share-words')).toBeVisible();     // connected: Send is ready
  await A.page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(B.page.locator('.px-toast')).toContainText('already have this artwork');
  expect([...A.errors, ...B.errors]).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

test('pixel: a seating chart sender and a Pixel receiver are told to use the right app', async ({ browser }) => {
  // seating charts sends a class…
  const sctx = await browser.newContext();
  const S = await sctx.newPage();
  const sErr = watch(S);
  await S.goto('/app/');
  await S.waitForFunction(() => window.__cm && window.__classmapStarted);
  await S.evaluate(() => { const cm = window.__cm; document.getElementById('newClassInput').value = 'Period 1'; cm.addLandingClass();
    cm.store.landingData.classes[0].students.push({ id: 's1', name: 'Ana Ruiz', gender: null, tags: [] }); cm.saveLandingData(); cm.showLanding(); });
  await S.getByRole('button', { name: /Send or receive classes/ }).click();
  await S.locator('#shPickSend').click();
  await S.locator('#shGo').click();
  const code = (await S.locator('.sh-code').textContent()).trim();

  // …and someone types the code into Pixel
  const P = await pixelDevice(browser);
  await receive(P.page, code);
  await expect(P.page.locator('.px-share-err')).toContainText('sent from ClassMap seating charts');
  await expect(S.locator('#shareDialog')).toContainText('receiving in ClassMap Pixel');
  await expect(S.locator('#shareDialog')).toContainText('choose Send → Receive at the top');
  expect([...sErr, ...P.errors]).toEqual([]);
  await sctx.close(); await P.ctx.close();
});

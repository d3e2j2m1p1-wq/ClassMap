// ClassMap Slides 19: edit a deck together, live, through ClassMap's relay (locked end to end)
import { test, expect } from '@playwright/test';

const URL = '/slides/';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const stage = page => page.locator('.sl-stage');
const saved = (page, id) => page.evaluate(async id => (await (await import('/src/slides/store.js')).loadDeck(id)), id);
const deckId = page => page.evaluate(() => location.hash.split('/').pop());
const named = page => page.locator('.sl-dialog input[type="text"]').last();
const ok = page => page.locator('.sl-dialog .sl-btn-primary').last();

async function person(browser, lang = 'en') {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(l => { localStorage.setItem('cm-welcome-seen', '1'); if (l !== 'en') localStorage.setItem('cm-lang', l); }, lang);
  return { ctx, page, errors };
}
// Ana makes a deck and starts Edit together; Ben opens the link
async function together(browser, { langB = 'en', setup } = {}) {
  const A = await person(browser), B = await person(browser, langB);
  await A.page.goto(URL);
  await A.page.click('.sl-gal-actions .sl-new');
  await A.page.fill('.sl-nd-name', 'Plants');
  await A.page.click('.sl-format[data-f="slides16"]');
  await A.page.click('.sl-dialog .sl-btn-primary');
  await expect(A.page.locator('#editor')).toBeVisible();
  if (setup) await setup(A.page);
  await A.page.click('.sl-share-top');
  await A.page.click('[data-k="together"]');
  await named(A.page).fill('Ana');
  await ok(A.page).click();
  await expect(A.page.locator('.sl-co-url')).toBeVisible();
  const link = await A.page.inputValue('.sl-co-url');
  await ok(A.page).click();
  B.sockets = [];
  B.page.on('websocket', ws => B.sockets.push(ws.url()));
  await B.page.goto(link);
  await named(B.page).fill('Ben');
  await ok(B.page).click();
  await expect(B.page.locator('#editor')).toBeVisible({ timeout: 15000 });
  await expect(A.page.locator('.sl-co-people .sl-co-face')).toHaveCount(2);
  await expect(B.page.locator('.sl-co-people .sl-co-face')).toHaveCount(2);
  return { A, B, link, id: await deckId(A.page) };
}

test('two teachers on one deck: slides and words go both ways, each keeps a copy, and the secret stays in the link', async ({ browser }) => {
  const { A, B, link, id } = await together(browser);
  expect(link).toMatch(/\/slides\/#co=[23456789A-Z]{6}-[\w-]{20,}$/);
  // Ben has the same deck, saved on his device too
  expect(await deckId(B.page)).toBe(id);
  await expect(stage(B.page)).toContainText('Plants');
  // Ben adds a slide and types: Ana sees it
  await B.page.click('[data-a="add-slide"]');
  await B.page.keyboard.type('Roots drink water');
  await expect(A.page.locator('.sl-strip-item')).toHaveCount(2);
  await A.page.locator('.sl-strip-item').nth(1).click();
  await expect(stage(A.page)).toContainText('Roots drink water');
  // Ana renames the deck and adds speaker notes: Ben sees both
  await A.page.fill('.sl-deck-title', 'Plants unit');
  await A.page.locator('.sl-deck-title').blur();
  await expect(B.page.locator('.sl-deck-title')).toHaveValue('Plants unit');
  // both keep their own copy
  await expect.poll(async () => (await saved(B.page, id))?.slides.length).toBe(2);
  await expect.poll(async () => (await saved(B.page, id))?.title).toBe('Plants unit');
  // the relay is told only the room's code, never the secret after it
  const [code, secret] = link.split('#co=')[1].split(/-(.+)/);
  expect(B.sockets.some(u => u.includes(code) && u.includes('kind=live'))).toBe(true);
  expect(B.sockets.some(u => u.includes(secret))).toBe(false);
  expect(A.errors).toEqual([]);
  expect(B.errors).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

test('typing at the same time on one slide: nobody loses their words or their cursor; a block someone is in is theirs', async ({ browser }) => {
  const { A, B } = await together(browser);
  // Ana is in the title; Ben sees it marked with her name and can't type in it
  await stage(A.page).locator('.ProseMirror').first().click();
  await A.page.keyboard.press('End');
  await expect(stage(B.page).locator('.sl-co-locked')).toHaveCount(1);
  await expect(stage(B.page).locator('.sl-co-tag')).toHaveText('Ana');
  // Ben adds a text box on the same slide and types, while Ana keeps typing
  await B.page.click('[data-a="add-text"]');
  for (const [a, b] of [[' and', 'Sun'], [' flowers', 'light'], ['!', ' helps']]) {
    await A.page.keyboard.type(a, { delay: 20 });
    await B.page.keyboard.type(b, { delay: 20 });
  }
  await expect(stage(A.page)).toContainText('Plants and flowers!');
  await expect(stage(A.page)).toContainText('Sunlight helps');
  await expect(stage(B.page)).toContainText('Plants and flowers!');
  await expect(stage(B.page)).toContainText('Sunlight helps');
  // Ana's cursor is still in her title
  await A.page.keyboard.type(' Yay');
  await expect(stage(A.page).locator('.ProseMirror').first()).toHaveText('Plants and flowers! Yay');
  // the dots on the slide strip show where the other person is
  await expect(A.page.locator('.sl-strip-item').first().locator('.sl-co-dots i')).toHaveCount(1);
  expect(A.errors).toEqual([]);
  expect(B.errors).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

test('pictures go along; Undo takes back only your own change; name lists stay on each computer', async ({ browser }) => {
  const { A, B, id } = await together(browser, {
    setup: async page => {
      // a name picker with typed names: they must never leave Ana's computer
      await page.evaluate(() => { window.__noAnim = true; });
      await page.click('[data-a="add-slide"]');
      await page.click('[data-a="insert"]');
      await page.keyboard.type('name picker');
      await page.keyboard.press('Enter');
      await page.locator('.sl-dialog textarea').fill('Lucia\nMateo\nZoe');
      await page.click('.sl-dialog .sl-btn-primary');
      await page.locator('.sl-strip-item').first().click();
    },
  });
  // Ana adds a picture: Ben gets the picture itself, not just its name
  const chooser = A.page.waitForEvent('filechooser');
  await A.page.click('[data-a="add-image"]');
  await (await chooser).setFiles({ name: 'leaf.png', mimeType: 'image/png', buffer: PNG });
  await expect(stage(B.page).locator('img')).toHaveCount(1);
  await expect.poll(() => B.page.evaluate(async () => {
    const img = document.querySelector('.sl-stage img');
    return !!img && img.complete && img.naturalWidth > 0;
  }), { timeout: 10000 }).toBe(true);
  // Ben types on slide 1, then Ana types too; Ben's Undo takes back only his words
  await B.page.click('[data-a="add-text"]');
  await B.page.keyboard.type('From Ben');
  await A.page.click('[data-a="add-text"]');
  await A.page.keyboard.type('From Ana');
  await expect(stage(B.page)).toContainText('From Ana');
  await B.page.waitForTimeout(900);
  await B.page.locator('.sl-undo').click();
  await expect(stage(A.page)).not.toContainText('From Ben');
  await expect(stage(A.page)).toContainText('From Ana');
  await expect(stage(B.page)).toContainText('From Ana');
  // the name picker came across, without its names
  const picker = d => d.slides.flatMap(s => s.blocks).find(b => b.type === 'picker');
  expect(picker(await saved(B.page, id)).names || '').toBe('');
  expect(picker(await saved(A.page, id)).names).toBe('Lucia\nMateo\nZoe');
  expect(A.errors).toEqual([]);
  expect(B.errors).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

test('stopping: the others are told and keep their copy; a dead link says so', async ({ browser }) => {
  const { A, B, link, id } = await together(browser);
  await A.page.locator('.sl-co-people').click();
  await expect(A.page.locator('.sl-co-list li')).toHaveCount(2);
  await A.page.getByRole('button', { name: 'Stop editing together' }).click();
  await expect(A.page.locator('.sl-co-people')).toHaveCount(0);
  await expect(B.page.locator('.sl-toast')).toContainText('Editing together has ended');
  await expect(B.page.locator('.sl-co-people')).toHaveCount(0);
  expect((await saved(B.page, id)).title).toBe('Plants');
  // after it stops, the link no longer opens anything
  const C = await person(browser);
  await C.page.goto(link);
  await named(C.page).fill('Cy');
  await ok(C.page).click();
  await expect(C.page.locator('.sl-toast')).toContainText("isn't open right now");
  await A.ctx.close(); await B.ctx.close(); await C.ctx.close();
});

test('Spanish: joining and the people panel', async ({ browser }) => {
  const { A, B } = await together(browser, { langB: 'es' });
  await expect(B.page.locator('.sl-co-people')).toHaveAttribute('title', /Editando juntos/);
  await B.page.locator('.sl-co-people').click();
  await expect(B.page.locator('.sl-dialog')).toContainText('Quién está aquí');
  await expect(B.page.getByRole('button', { name: 'Salir' })).toBeVisible();
  expect(await B.page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

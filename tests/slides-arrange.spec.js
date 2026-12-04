// ClassMap Slides 12: Layers (order, names, hide, lock), groups, lining up, the right-click menu,
// copy and paste of blocks, zoom, rulers and the minimap
import { test, expect } from '@playwright/test';
import JSZip from 'jszip';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };
const layers = page => page.locator('.sl-layers');

// A freeform slide: a title and three shapes (back to front: tt, a, b, c)
async function arrangeDeck(page, extra = '') {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  const id = await page.evaluate(async extra => {
    const { newDeck, textBlock } = await import('/src/slides/model.js');
    const { docFromLines } = await import('/src/slides/pptx.js');
    const { saveDeck } = await import('/src/slides/store.js');
    const d = newDeck({ title: 'Arrange' });
    const title = textBlock(docFromLines([{ kind: 'h1', content: [{ type: 'text', text: 'Planets' }] }])); title.id = 'tt'; title.box = { x: 80, y: 40, w: 600, r: 0 };
    const sh = (id, kind, x, y, w, fill) => ({ id, type: 'shape', shape: kind, fill, line: null, lw: 2, ar: 1, size: 's', box: { x, y, w, r: 0 } });
    d.slides = [{ id: 's1', notes: '', free: true, blocks: [title, sh('a', 'ellipse', 100, 260, 200, 'teal'), sh('b', 'heart', 420, 300, 160, 'coral'), sh('c', 'star5', 760, 280, 220, 'amber')] },
      { id: 's2', notes: '', free: true, blocks: [] }];
    if (extra) new Function('d', extra)(d);
    await saveDeck(d);
    return d.id;
  }, extra);
  await page.goto(URL + '#/deck/' + id);
  await expect(page.locator('#editor')).toBeVisible();
  return id;
}
const saved = (page, id) => page.evaluate(async id => (await (await import('/src/slides/store.js')).loadDeck(id)), id);
const order = async (page, id) => (await saved(page, id)).slides[0].blocks.map(b => b.id);
const settle = page => page.waitForTimeout(900);

test('Layers: front at the top, pick, rename, move with Alt + arrows, hide (not in Present) and lock', async ({ page }) => {
  const errors = watch(page);
  const id = await arrangeDeck(page);
  await page.click('[data-a="layers"]');
  await expect(layers(page).locator('.sl-ly-name')).toHaveText(['Star', 'Heart', 'Circle', 'Planets']);
  // pick from the list: the frame goes round it on the slide
  await layers(page).locator('[data-pick="b"]').click();
  await expect(page.locator('.sl-free-layer .sl-frame')).toBeVisible();
  await expect(layers(page)).toContainText('Arrange: Heart');
  // rename
  await layers(page).locator('[data-pick="b"]').dblclick();
  await layers(page).locator('.sl-ly-rename').fill('Earth');
  await layers(page).locator('.sl-ly-rename').press('Enter');
  await expect(layers(page).locator('[data-pick="b"]')).toHaveText('Earth');
  // Alt + ↑ brings it forward, past the star
  await layers(page).locator('[data-pick="b"]').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect(layers(page).locator('.sl-ly-name')).toHaveText(['Earth', 'Star', 'Circle', 'Planets']);
  await settle(page);
  expect(await order(page, id)).toEqual(['tt', 'a', 'c', 'b']);
  // hide the circle: faint while editing, gone in Present and the slide list
  await layers(page).locator('[data-hide="a"]').click();
  await expect(page.locator('.sl-stage [data-id="a"]')).toHaveClass(/sl-is-hidden/);
  await expect(page.locator('.sl-strip [data-id="a"]')).toHaveCount(0);
  // lock the star: no frame, so it can't be moved
  await layers(page).locator('[data-lock="c"]').click();
  await layers(page).locator('[data-pick="c"]').click();
  await expect(page.locator('.sl-free-layer .sl-frame')).toHaveCount(0);
  await expect(layers(page)).toContainText('Locked: unlock it to move it.');
  await settle(page);
  const s = (await saved(page, id)).slides[0];
  expect(s.blocks.find(b => b.id === 'b').name).toBe('Earth');
  expect(s.blocks.find(b => b.id === 'a').hide).toBe(true);
  expect(s.blocks.find(b => b.id === 'c').lock).toBe(true);
  await page.click('.sl-present-btn-top');
  await expect(page.locator('.sl-present .sl-pwrap').first().locator('[data-id="b"]')).toBeVisible();
  await expect(page.locator('.sl-present .sl-pwrap').first().locator('[data-id="a"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Undo brings the lock off, then the hide
  await page.locator('.sl-stage').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await expect(layers(page).locator('[data-lock="c"]')).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});

test('groups move together; line up, spread out, position and lining up on the slide', async ({ page }) => {
  const errors = watch(page);
  const id = await arrangeDeck(page);
  await page.click('[data-a="layers"]');
  for (const x of ['a', 'b']) await layers(page).locator(`[data-check="${x}"]`).check();
  await expect(layers(page)).toContainText('2 chosen');
  await layers(page).locator('[data-act="group"]').click();
  await expect(layers(page).locator('.sl-ly-grp')).toHaveCount(1);
  await expect(layers(page).locator('.sl-ly-grp .sl-ly-item')).toHaveCount(2);
  // drag the circle: the heart comes along
  await layers(page).locator('[data-pick="a"]').click();
  await expect(page.locator('.sl-free-layer .sl-group-box')).toBeVisible();
  const grip = page.locator('.sl-free-layer .sl-grip');
  const g = await grip.boundingBox();
  await page.mouse.move(g.x + 12, g.y + g.height / 2);              // the left of the grip (the turn handle sits over its middle on small blocks)
  await page.mouse.down();
  await page.mouse.move(g.x + 52, g.y + g.height / 2 + 30, { steps: 6 });
  await page.mouse.up();
  await settle(page);
  let s = (await saved(page, id)).slides[0];
  const A = s.blocks.find(b => b.id === 'a').box, B = s.blocks.find(b => b.id === 'b').box;
  expect(A.x - 100).toBeGreaterThan(20);
  expect(B.x - 420).toBe(A.x - 100);                 // same move for both
  expect(B.y - 300).toBe(A.y - 260);
  expect(s.blocks.find(b => b.id === 'a').group).toBe(s.blocks.find(b => b.id === 'b').group);
  // the group on the slide: to the left edge, as one
  await layers(page).locator('[data-slide-align="left"]').click();
  await settle(page);
  s = (await saved(page, id)).slides[0];
  expect(Math.min(s.blocks.find(b => b.id === 'a').box.x, s.blocks.find(b => b.id === 'b').box.x)).toBe(0);
  expect(s.blocks.find(b => b.id === 'b').box.x - s.blocks.find(b => b.id === 'a').box.x).toBe(320);
  // ungroup from the group row
  await layers(page).locator('.sl-ly-grp [data-ungroup]').click();
  await expect(layers(page).locator('.sl-ly-grp')).toHaveCount(0);
  // three ticked: tops lined up, then spread out across
  for (const x of ['a', 'b', 'c']) await layers(page).locator(`[data-check="${x}"]`).check();
  await layers(page).locator('[data-many="top"]').click();
  await layers(page).locator('[data-spread="h"]').click();
  await settle(page);
  s = (await saved(page, id)).slides[0];
  const [a, b, c] = ['a', 'b', 'c'].map(k => s.blocks.find(x => x.id === k).box);
  expect(new Set([a.y, b.y, c.y]).size).toBe(1);
  expect(Math.abs((b.x - (a.x + a.w)) - (c.x - (b.x + b.w)))).toBeLessThanOrEqual(1);
  // position fields
  await layers(page).locator('[data-act="clear"]').click();
  await layers(page).locator('[data-pick="c"]').click();
  await layers(page).locator('[data-pos="x"]').fill('500');
  await layers(page).locator('[data-pos="x"]').press('Tab');
  await layers(page).locator('[data-pos="r"]').fill('15');
  await layers(page).locator('[data-pos="r"]').press('Tab');
  await settle(page);
  expect((await saved(page, id)).slides[0].blocks.find(x => x.id === 'c').box).toMatchObject({ x: 500, r: 15 });
  expect(errors).toEqual([]);
});

test('right-click menu: duplicate, copy and paste onto another slide, front and back, delete a group', async ({ page }) => {
  const errors = watch(page);
  const id = await arrangeDeck(page, `d.slides[0].blocks[1].group = 'g1'; d.slides[0].blocks[2].group = 'g1';`);
  const menuItem = name => page.locator('.sl-menu').getByRole('menuitem', { name, exact: true });
  // the star: send it to the back
  await page.locator('.sl-stage [data-id="c"]').click({ button: 'right' });
  await menuItem('Send to back').click();
  await settle(page);
  expect(await order(page, id)).toEqual(['c', 'tt', 'a', 'b']);
  // duplicate it: a copy 24 px down and right
  await page.locator('.sl-stage [data-id="c"]').click({ button: 'right' });
  await menuItem('Duplicate').click();
  await settle(page);
  let s = (await saved(page, id)).slides[0];
  expect(s.blocks).toHaveLength(5);
  const copy = s.blocks.at(-1);
  expect(copy.shape).toBe('star5');
  expect(copy.box).toMatchObject({ x: 784, y: 304 });
  // copy the group, paste it on slide 2 from the slide's own menu
  await page.locator('.sl-stage [data-id="a"]').click({ button: 'right' });
  await menuItem('Copy').click();
  await page.locator('.sl-strip-list li').nth(1).click();
  await page.locator('.sl-stage .sl-slide').click({ button: 'right', position: { x: 300, y: 200 } });
  await menuItem('Paste').click();
  await settle(page);
  const s2 = (await saved(page, id)).slides[1];
  expect(s2.blocks.map(b => b.shape)).toEqual(['ellipse', 'heart']);
  expect(s2.blocks[0].group).toBeTruthy();
  expect(s2.blocks[0].group).toBe(s2.blocks[1].group);
  expect(s2.blocks[0].group).not.toBe('g1');                 // a new group, not the old one
  // delete the group from its menu
  await page.locator('.sl-stage [data-id="' + s2.blocks[0].id + '"]').click({ button: 'right' });
  await menuItem('Delete group').click();
  await settle(page);
  expect((await saved(page, id)).slides[1].blocks).toHaveLength(0);
  // Ctrl + D duplicates the picked block too
  await page.locator('.sl-strip-list li').first().click();
  await page.click('[data-a="layers"]');
  await layers(page).locator('[data-pick="tt"]').click();
  await page.locator('.sl-stage').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await layers(page).locator('[data-pick="c"]').click();
  await page.keyboard.press('Control+d');
  await settle(page);
  expect((await saved(page, id)).slides[0].blocks).toHaveLength(6);
  expect(errors).toEqual([]);
});

test('zoom, rulers and the minimap: the buttons, Ctrl + wheel and Ctrl + 0; rulers stay on after a reload', async ({ page }) => {
  const errors = watch(page);
  await arrangeDeck(page);
  const pct = page.locator('.sl-vb-pct');
  const fit = parseInt(await pct.textContent(), 10);
  await page.click('[data-v="in"]');
  await page.click('[data-v="in"]');
  await expect.poll(async () => Math.abs(parseInt(await pct.textContent(), 10) - fit * 1.5)).toBeLessThanOrEqual(1.5);
  await expect(page.locator('.sl-minimap')).toBeVisible();
  await expect(page.locator('.sl-minimap .sl-thumb')).toHaveCount(1);
  // drag in the minimap to look at the right of the slide
  const mm = await page.locator('.sl-minimap').boundingBox();
  const before = await page.locator('.sl-stage').evaluate(s => s.scrollLeft);
  await page.mouse.click(mm.x + mm.width - 4, mm.y + mm.height / 2);
  expect(await page.locator('.sl-stage').evaluate(s => s.scrollLeft)).toBeGreaterThan(before);
  await page.keyboard.press('Control+0');
  await expect(page.locator('.sl-minimap')).toHaveCount(0);
  await expect.poll(async () => parseInt(await pct.textContent(), 10)).toBe(fit);
  // Ctrl + wheel
  await page.locator('.sl-stage').hover();
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect.poll(async () => Math.abs(parseInt(await pct.textContent(), 10) - fit * 1.25)).toBeLessThanOrEqual(1.5);
  // rulers, with the picked block marked
  await page.click('.sl-vb-rulers');
  await expect(page.locator('.sl-ruler-top')).toBeVisible();
  await expect(page.locator('.sl-ruler-left')).toBeVisible();
  await page.reload();
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('.sl-ruler-top')).toBeVisible();
  await expect(page.locator('.sl-vb-rulers')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('hidden blocks stay out of PowerPoint and the web page; names, locks and groups survive a reload', async ({ page }) => {
  const errors = watch(page);
  const id = await arrangeDeck(page, `const [tt, a, b, c] = d.slides[0].blocks; a.hide = true; b.name = 'Earth'; c.lock = true; tt.group = 'gx'; b.group = 'gx';`);
  const out = await page.evaluate(async id => {
    const d = await (await import('/src/slides/store.js')).loadDeck(id);
    const { deckWebPage } = await import('/src/slides/webpage.js');
    const { deckPPTX } = await import('/src/slides/export.js');
    const html = await deckWebPage(d, { t: s => s });
    const bytes = new Uint8Array(await (await deckPPTX(d)).arrayBuffer());
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { html, pptx: btoa(bin), d };
  }, id);
  expect(out.html).not.toContain('data-id="a"');
  expect(out.html).toContain('data-id="b"');
  const zip = await JSZip.loadAsync(Buffer.from(out.pptx, 'base64'));
  const xml = await zip.file('ppt/slides/slide1.xml').async('string');
  expect((xml.match(/prst="ellipse"/g) || []).length).toBe(0);
  expect(xml).toContain('prst="heart"');
  const b = out.d.slides[0].blocks;
  expect(b.find(x => x.id === 'b')).toMatchObject({ name: 'Earth', group: 'gx' });
  expect(b.find(x => x.id === 'c').lock).toBe(true);
  // a group of one isn't kept
  const fixed = await page.evaluate(async () => {
    const { fixDeck } = await import('/src/slides/model.js');
    return fixDeck({ title: 'x', slides: [{ blocks: [{ type: 'text', doc: { type: 'doc', content: [] }, group: 'solo', name: '  Hi  ', hide: 'yes' }] }] }).slides[0].blocks[0];
  });
  expect(fixed.group).toBeUndefined();
  expect(fixed.hide).toBeUndefined();
  expect(fixed.name).toBe('Hi');
  expect(errors).toEqual([]);
});

test('Spanish: Layers, the slide menu and the zoom bar are translated', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await arrangeDeck(page);
  await page.click('[data-a="layers"]');
  await expect(layers(page)).toContainText('Capas');
  await expect(layers(page)).toContainText('Lo de delante arriba');
  await page.locator('.sl-stage [data-id="c"]').click({ button: 'right' });
  await expect(page.locator('.sl-menu')).toContainText('Duplicar');
  await expect(page.locator('.sl-menu')).toContainText('Enviar al fondo');
  await page.keyboard.press('Escape');
  await expect(page.locator('.sl-vb-rulers')).toHaveText('Reglas');
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
});

// ClassMap Slides 10: the Style panel, new shapes, lines with ends, connectors, fills, text effects,
// curved text, presets, font pairings and the bundled fonts
import { test, expect } from '@playwright/test';
import JSZip from 'jszip';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };

// A freeform slide saved straight into this browser: a title, a speech bubble, a cloud and a heart.
// extra(d) can change the deck before it's saved.
async function styleDeck(page, extra = '') {
  await page.goto(URL);
  const id = await page.evaluate(async extra => {
    const { newDeck, textBlock } = await import('/src/slides/model.js');
    const { docFromLines } = await import('/src/slides/pptx.js');
    const { saveDeck } = await import('/src/slides/store.js');
    const tx = s => [{ type: 'text', text: s }];
    const d = newDeck({ title: 'Styles' });
    const title = textBlock(docFromLines([{ kind: 'h1', content: tx('Water Cycle') }]));
    title.id = 'tt'; title.box = { x: 340, y: 30, w: 600, r: 0 };
    const shape = (id, kind, x, y, w) => ({ id, type: 'shape', shape: kind, fill: 'accent', line: null, lw: 2, ar: 1.6, size: 's', box: { x, y, w, r: 0 } });
    d.slides = [{ id: crypto.randomUUID(), notes: '', free: true, blocks: [title, shape('sa', 'speech', 80, 260, 300), shape('sc', 'cloud', 860, 230, 320), shape('sh', 'heart', 560, 420, 160)] }];
    if (extra) new Function('d', extra)(d);
    await saveDeck(d);
    return d.id;
  }, extra);
  await page.goto(URL + '#/deck/' + id);
  await expect(page.locator('#editor')).toBeVisible();
  return id;
}
const saved = (page, id) => page.evaluate(async id => (await (await import('/src/slides/store.js')).loadDeck(id)), id);
const panel = page => page.locator('.sl-style-panel');

test('Style panel: font pairings for the deck, then a preset, a font, an effect and a curve on the title; it saves and Undo works', async ({ page }) => {
  const errors = watch(page);
  const id = await styleDeck(page);
  await page.click('[data-a="style"]');
  await expect(panel(page)).toBeVisible();
  // nothing picked: fonts for the whole deck
  await expect(panel(page)).toContainText('Fonts for this deck');
  await panel(page).locator('[data-pair="Storybook"]').click();
  await expect(panel(page).locator('[data-pair="Storybook"]')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await saved(page, id)).fonts).toBeTruthy();
  const fonts = (await saved(page, id)).fonts;
  await expect.poll(() => page.locator('.sl-stage h1').evaluate(h => getComputedStyle(h).fontFamily)).toContain(fonts.h);
  // the title: a preset, then its own font and an effect
  await page.locator('.sl-stage [data-id="tt"]').click();
  await expect(panel(page)).toContainText('Text presets');
  await panel(page).locator('[data-preset="Neon sign"]').click();
  await expect(page.locator('.sl-stage [data-id="tt"] .sl-fx-neon, .sl-stage .sl-fx-neon[data-id="tt"]')).toHaveCount(1);
  await panel(page).locator('[data-font="Bebas Neue"]').click();
  await expect.poll(() => page.locator('.sl-stage h1').evaluate(h => getComputedStyle(h).fontFamily)).toContain('Bebas Neue');
  await panel(page).locator('[data-fx="outline"]').click();
  await expect(page.locator('.sl-stage .sl-fx-outline')).toHaveCount(1);
  // text on an arc
  const curve = panel(page).locator('[data-r="curve"]');
  await curve.fill('40');
  await curve.dispatchEvent('change');
  await expect(page.locator('.sl-stage svg.sl-curve textPath')).toHaveText('Water Cycle');
  // Undo takes the curve away, Redo brings it back
  await page.locator('.sl-stage').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('Control+z');
  await expect(page.locator('.sl-stage svg.sl-curve')).toHaveCount(0);
  await page.keyboard.press('Control+y');
  await expect(page.locator('.sl-stage svg.sl-curve')).toHaveCount(1);
  await page.waitForTimeout(900);
  const d = await saved(page, id);
  const tt = d.slides[0].blocks.find(b => b.id === 'tt');
  expect(tt.style).toMatchObject({ font: 'Bebas Neue', curve: 40, fx: { k: 'outline' } });
  expect(d.fonts).toEqual(fonts);
  // "Use the theme's fonts" puts the deck back
  await page.click('[data-a="style"]');
  await page.click('[data-a="style"]');
  await page.locator('.sl-stage').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('Escape');
  await expect(panel(page).locator('[data-pair=""]')).toBeVisible();
  await panel(page).locator('[data-pair=""]').click();
  await expect.poll(async () => (await saved(page, id)).fonts ?? null).toBeNull();
  expect(errors).toEqual([]);
});

test('shapes: fills (gradient, pattern), borders, shadow and see-through; Reset the look', async ({ page }) => {
  const errors = watch(page);
  const id = await styleDeck(page);
  await page.click('[data-a="style"]');
  await page.locator('.sl-stage [data-id="sa"]').click();
  await panel(page).locator('[data-fillk="linear"]').click();
  await expect(page.locator('.sl-stage [data-id="sa"] svg linearGradient')).toHaveCount(1);
  await panel(page).locator('[data-f2="coral"]').click();
  await panel(page).locator('[data-fillk="pattern"]').click();
  await expect(page.locator('.sl-stage [data-id="sa"] svg pattern')).toHaveCount(1);
  await panel(page).locator('[data-pat="stripes"]').click();
  await panel(page).locator('[data-bdc="ink"]').click();
  await panel(page).locator('[data-bdd="dashed"]').click();
  await expect(page.locator('.sl-stage [data-id="sa"] svg [stroke-dasharray]').first()).toBeVisible();
  await panel(page).locator('[data-sh="lift"]').click();
  await expect(page.locator('.sl-stage .sl-sh-lift')).toHaveCount(1);
  const op = panel(page).locator('[data-r="op"]');
  await op.fill('50');
  await op.dispatchEvent('change');
  await page.waitForTimeout(900);
  const sa = (await saved(page, id)).slides[0].blocks.find(b => b.id === 'sa');
  expect(sa.style).toMatchObject({ fill: { k: 'pattern', p: 'stripes', c2: 'coral' }, bd: { c: 'ink', d: 'dashed' }, sh: 'lift', op: 0.5 });
  await panel(page).locator('[data-act="reset"]').click();
  await expect(page.locator('.sl-stage .sl-sh-lift')).toHaveCount(0);
  await page.waitForTimeout(900);
  expect((await saved(page, id)).slides[0].blocks.find(b => b.id === 'sa').style).toBeUndefined();
  expect(errors).toEqual([]);
});

test('Insert: new shapes, a line with two arrows, and a connector that follows what it joins', async ({ page }) => {
  const errors = watch(page);
  const id = await styleDeck(page);
  for (const w of ['Thought bubble', 'Six-point star', 'Line with two arrows']) {
    await page.click('[data-a="insert"]');
    await page.keyboard.type(w);
    await page.keyboard.press('Enter');
  }
  await expect(page.locator('.sl-stage .sl-shape')).toHaveCount(6);
  await expect(page.locator('.sl-stage svg marker')).toHaveCount(2);
  // the connector: from the speech bubble to the cloud, an elbow
  await page.click('[data-a="insert"]');
  await page.keyboard.type('Connector');
  await page.keyboard.press('Enter');
  const dlg = page.locator('.sl-dialog');
  await expect(dlg).toContainText('Route');
  await dlg.locator('.cn-from').selectOption('sa');
  await dlg.locator('.cn-to').selectOption('sc');
  await dlg.locator('.cn-route').selectOption('elbow');
  await dlg.getByRole('button', { name: 'Done' }).click();
  const path = page.locator('.sl-stage .sl-connector path.sl-cn-line');
  await expect(path).toHaveAttribute('d', /^M/);
  const before = await path.getAttribute('d');
  // move the cloud: the connector follows
  await page.waitForTimeout(900);
  await page.evaluate(async id => {
    const { loadDeck, saveDeck } = await import('/src/slides/store.js');
    const d = await loadDeck(id);
    d.slides[0].blocks.find(b => b.id === 'sc').box.y = 520;
    await saveDeck(d);
  }, id);
  await page.reload();
  await expect(page.locator('#editor')).toBeVisible();
  await expect.poll(() => path.getAttribute('d')).not.toBe(before);
  const cn = (await saved(page, id)).slides[0].blocks.find(b => b.type === 'connector');
  expect(cn).toMatchObject({ from: 'sa', to: 'sc', route: 'elbow', head: 'arrow' });
  // deleting what it joins takes the connector with it
  const cloud = page.locator('.sl-stage [data-id="sc"]').first();
  await cloud.click();
  await page.click('.sl-tb-text [data-a="block-menu"]');
  await page.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await expect(page.locator('.sl-stage [data-id="sc"]')).toHaveCount(0);
  await expect(page.locator('.sl-stage .sl-connector')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('present and exports: curved text and connectors show; PowerPoint gets styled blocks as pictures; the web page carries the fonts', async ({ page, context }) => {
  const errors = watch(page);
  await styleDeck(page, `
    const [tt, sa] = d.slides[0].blocks;
    tt.style = { font: 'Bebas Neue', fx: { k: 'neon', c: 'teal', a: 60 }, curve: 40 };
    sa.style = { fill: { k: 'linear', c: 'teal', c2: 'coral', a: 135 }, sh: 'lift' };
    d.slides[0].blocks.push({ id: 'cn', type: 'connector', from: 'sa', to: 'sc', route: 'curve', head: 'arrow', tail: 'none', line: 'ink', lw: 4 });
    d.fonts = { h: 'Abril Fatface', b: 'Lora' };`);
  await page.click('.sl-present-btn-top');
  await expect(page.locator('.sl-present .sl-pwrap svg.sl-curve')).toBeVisible();
  await expect(page.locator('.sl-present .sl-pwrap .sl-curve text')).toHaveCSS('font-family', /Bebas Neue/);
  await expect(page.locator('.sl-present .sl-pwrap .sl-connector path.sl-cn-line')).toHaveAttribute('d', /^M/);
  // the straight words are hidden behind the arc
  const straight = await page.locator('.sl-present .sl-pwrap .sl-curved h1').evaluate(h => getComputedStyle(h).opacity);
  expect(straight).toBe('0');
  await page.keyboard.press('Escape');
  const out = await page.evaluate(async () => {
    const id = location.hash.split('/').pop();
    const d = await (await import('/src/slides/store.js')).loadDeck(id);
    const { deckWebPage } = await import('/src/slides/webpage.js');
    const { deckPPTX } = await import('/src/slides/export.js');
    const html = await deckWebPage(d, { t: s => s });
    const pptx = await deckPPTX(d);
    const bytes = new Uint8Array(await pptx.arrayBuffer());
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { html, pptx: btoa(bin) };
  });
  expect(out.html).toContain('Bebas Neue');
  expect(out.html).toContain('Abril Fatface');
  const zip = await JSZip.loadAsync(Buffer.from(out.pptx, 'base64'));
  const xml = await zip.file('ppt/slides/slide1.xml').async('string');
  expect((xml.match(/<p:pic>/g) || []).length).toBeGreaterThanOrEqual(3);   // title, bubble, connector
  // the page on its own, offline
  const wp = await context.newPage();
  const wpErrors = watch(wp);
  await wp.setContent(out.html);
  await expect(wp.locator('svg.sl-curve').first()).toBeAttached();
  expect([...errors, ...wpErrors]).toEqual([]);
});

test('Spanish: the Style panel, the new shapes and the connector dialog are translated', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await styleDeck(page);
  await page.click('[data-a="style"]');
  await expect(panel(page)).toContainText('Fuentes de esta presentación');
  await page.locator('.sl-stage [data-id="tt"]').click();
  await expect(panel(page)).toContainText('Efecto de texto');
  await expect(panel(page).locator('[data-preset="Neon sign"]')).toContainText('Letrero de neón');
  await page.locator('.sl-stage [data-id="sh"]').click();
  await expect(panel(page)).toContainText('Relleno');
  await page.click('[data-a="insert"]');
  await expect(page.locator('.sl-palette')).toContainText('Bocadillo');
  await page.keyboard.type('Conector');
  await page.keyboard.press('Enter');
  await expect(page.locator('.sl-dialog')).toContainText('Recorrido');
  await page.keyboard.press('Escape');
  const missing = await page.evaluate(() => [...window.__slidesMissing]);
  expect(missing).toEqual([]);
});

// ClassMap Slides 21: accessibility tools: contrast measured on the drawn slide, reading order, high contrast
import { test, expect } from '@playwright/test';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };
const stage = page => page.locator('.sl-stage');
const saved = (page, id) => page.evaluate(async id => (await (await import('/src/slides/store.js')).loadDeck(id)), id);

// A freeform slide: the body was added before the title (so it reads body first), a pale note on a
// pale box, and dark words on a dark picture
async function a11yDeck(page, lang = 'en') {
  await page.addInitScript(l => { localStorage.setItem('cm-welcome-seen', '1'); if (l !== 'en') localStorage.setItem('cm-lang', l); }, lang);
  await page.goto(URL);
  const id = await page.evaluate(async () => {
    const { newDeck, textBlock } = await import('/src/slides/model.js');
    const { docFromLines } = await import('/src/slides/pptx.js');
    const { saveDeck, putAsset } = await import('/src/slides/store.js');
    const c = new OffscreenCanvas(400, 200); const g = c.getContext('2d'); g.fillStyle = '#1B1B2F'; g.fillRect(0, 0, 400, 200);
    const dark = await putAsset(await c.convertToBlob({ type: 'image/png' }));
    const d = newDeck({ title: 'Readable' });
    const tx = (id, kind, words, box, style) => { const b = textBlock(docFromLines([{ kind, content: [{ type: 'text', text: words }] }])); b.id = id; b.box = box; if (style) b.style = style; return b; };
    d.slides = [
      { id: 's1', notes: '', free: true, blocks: [
        tx('body', 'p', 'Plants need light, water and air.', { x: 80, y: 300, w: 700, r: 0 }),
        tx('ttl', 'h1', 'What plants need', { x: 80, y: 60, w: 900, r: 0 }),
        tx('pale', 'p', 'This pale note is hard to read', { x: 80, y: 520, w: 700, r: 0 }, { fill: { k: 'color', c: '#F2F2F2' }, tc: '#C8C8C8' }),
      ] },
      { id: 's2', notes: '', free: true, blocks: [
        { id: 'pic', type: 'image', asset: dark, alt: 'Night sky', size: 'l', box: { x: 40, y: 40, w: 1200, r: 0 } },
        tx('night', 'h2', 'Words on a dark picture', { x: 100, y: 100, w: 900, r: 0 }),
      ] },
    ];
    await saveDeck(d);
    return d.id;
  });
  await page.goto(URL + '#/deck/' + id);
  await expect(page.locator('#editor')).toBeVisible();
  return id;
}
async function deckCheck(page) {
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: /Deck check|Revisar la presentación/ }).click();
  const dlg = page.locator('.sl-check-dialog');
  await expect(dlg.locator('.sl-check-group').first()).toBeVisible({ timeout: 20000 });
  return dlg;
}

test('contrast is measured on the drawn slide (colour boxes and pictures count), and fixed in a tap', async ({ page }) => {
  const errors = watch(page);
  const id = await a11yDeck(page);
  const dlg = await deckCheck(page);
  const group = dlg.locator('.sl-check-group', { hasText: 'Words that are hard to read' });
  await expect(group.locator('li')).toHaveCount(2);
  await expect(group).toContainText('“This pale note is hard to read”');
  await expect(group).toContainText('“Words on a dark picture”');
  await expect(group.locator('li').first()).toContainText(/Contrast 1\.\d:1, but words this size need (3|4\.5):1/);
  // fix both: black words on the pale box, white words on the dark picture
  await group.locator('[data-fix]').first().click();
  await expect(group.locator('li')).toHaveCount(1);
  await group.locator('[data-fix]').first().click();
  await expect(dlg.locator('.sl-check-group', { hasText: 'Words that are hard to read' })).toHaveCount(0);
  await expect.poll(async () => { const d = await saved(page, id); return [d.slides[0].blocks.find(b => b.id === 'pale').style.tc, d.slides[1].blocks.find(b => b.id === 'night').style?.tc]; }).toEqual(['#000000', '#FFFFFF']);
  expect(errors).toEqual([]);
});

test('every built-in theme passes the contrast check on a plain slide', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  const bad = await page.evaluate(async () => {
    const { THEMES } = await import('/src/slides/themes.js');
    const { newDeck, textBlock } = await import('/src/slides/model.js');
    const { docFromLines } = await import('/src/slides/pptx.js');
    const { stage } = await import('/src/slides/export.js');
    const { contrastOf } = await import('/src/slides/deckcheck.js');
    const tx = s => [{ type: 'text', text: s }];
    const out = [];
    for (const th of THEMES) {
      const d = newDeck({ title: 'Theme ' + th.name });
      d.theme = th.id;
      d.slides.push({ id: 'b', notes: '', blocks: [textBlock(docFromLines([{ kind: 'h2', content: tx('Plants') }, { kind: 'p', content: tx('Roots drink water from the soil.') }, { kind: 'li', level: 0, content: tx('Leaves make food') }]))] });
      const st = await stage(d);
      try { for (const it of st.shells) for (const c of await contrastOf(it.shell)) out.push(`${th.id}: ${c.text} ${c.ratio.toFixed(2)}`); } finally { st.done(); }
    }
    return out;
  });
  expect(bad).toEqual([]);
});

test('reading order: Deck check spots it, the numbers show it, and the slide is read in the order set', async ({ page }) => {
  const errors = watch(page);
  const id = await a11yDeck(page);
  const dlg = await deckCheck(page);
  const group = dlg.locator('.sl-check-group', { hasText: 'Slides that may be read in the wrong order' });
  await expect(group.locator('li')).toHaveCount(1);
  await group.locator('[data-fix]').click();
  await expect(dlg.locator('.sl-check-group', { hasText: 'Slides that may be read in the wrong order' })).toHaveCount(0);
  await dlg.locator('.sl-dialog-actions').getByRole('button', { name: 'Close' }).click();
  await expect.poll(async () => (await saved(page, id)).slides[0].read).toEqual(['ttl', 'body', 'pale']);
  // in the page: reading order; in front and behind: the layers, as before
  const order = () => page.evaluate(() => [...document.querySelectorAll('.sl-stage .sl-slide > .sl-free[data-id]')].map(e => [e.dataset.id, e.style.zIndex]));
  await expect.poll(order).toEqual([['ttl', '2'], ['body', '1'], ['pale', '3']]);
  // the Reading order window: move the note up, then back to the layers
  await page.click('[data-v="order"]');
  await expect(page.locator('.sl-ro-list li')).toHaveCount(3);
  await expect(stage(page).locator('.sl-ro-badge')).toHaveCount(3);
  await expect(page.locator('.sl-ro-list li').first()).toContainText('What plants need');
  await page.locator('.sl-ro-list li').nth(2).locator('[data-ro="up"]').click();
  await expect.poll(async () => (await saved(page, id)).slides[0].read).toEqual(['ttl', 'pale', 'body']);
  await expect(stage(page).locator('.sl-free[data-id="pale"] .sl-ro-badge')).toHaveText('2');
  await page.getByRole('button', { name: 'Same as the layers' }).click();
  await expect.poll(async () => (await saved(page, id)).slides[0].read).toBeUndefined();
  await page.getByRole('button', { name: 'Done' }).click();
  // the numbers stay while Reading order is on
  await expect(stage(page).locator('.sl-ro-badge')).toHaveCount(3);
  await page.click('[data-v="order"]');
  await expect(stage(page).locator('.sl-ro-badge')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('high contrast: a preview while editing, and a switch while presenting (C) that this device remembers', async ({ page }) => {
  const errors = watch(page);
  await a11yDeck(page);
  const bg = () => page.evaluate(() => getComputedStyle(document.querySelector('.sl-stage .sl-slide')).backgroundColor);
  expect(await bg()).not.toBe('rgb(0, 0, 0)');
  await page.click('[data-v="hc"]');
  await expect(page.locator('[data-v="hc"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await bg()).toBe('rgb(0, 0, 0)');
  // the pale note's own colour gives way to white
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.sl-stage [data-id="pale"] p')).color)).toBe('rgb(255, 255, 255)');
  await page.click('[data-v="hc"]');
  expect(await bg()).not.toBe('rgb(0, 0, 0)');
  // presenting
  await page.click('.sl-present-btn-top');
  const ov = page.locator('.sl-present');
  await expect(ov).toBeVisible();
  await expect(ov).not.toHaveClass(/sl-hc/);
  await page.keyboard.press('c');
  await expect(ov).toHaveClass(/sl-hc/);
  await expect(ov.locator('[data-a="contrast"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.sl-present .sl-slide')).backgroundColor)).toBe('rgb(0, 0, 0)');
  await page.keyboard.press('Escape');
  await page.click('.sl-present-btn-top');
  await expect(page.locator('.sl-present')).toHaveClass(/sl-hc/);
  await page.locator('.sl-present [data-a="contrast"]').click();
  await expect(page.locator('.sl-present')).not.toHaveClass(/sl-hc/);
  expect(await page.evaluate(() => localStorage.getItem('slides:hc'))).toBe('0');
  expect(errors).toEqual([]);
});

test('Spanish: the accessibility tools', async ({ page }) => {
  await a11yDeck(page, 'es');
  const dlg = await deckCheck(page);
  await expect(dlg).toContainText('Palabras difíciles de leer');
  await expect(dlg).toContainText('Diapositivas que pueden leerse en otro orden');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-v="order"]')).toHaveText('Orden de lectura');
  await expect(page.locator('[data-v="hc"]')).toHaveText('Alto contraste');
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
});

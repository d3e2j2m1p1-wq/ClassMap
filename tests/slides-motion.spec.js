// ClassMap Slides 9: animations, transitions, Magic Move, auto-advance, music and sounds
import { test, expect } from '@playwright/test';
import JSZip from 'jszip';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };
const strip = page => page.locator('.sl-strip-item');

// A deck saved straight into this browser: a title slide, then "Parts of a plant" (three bullets and a
// star), then a copy of it (for Magic Move). extra(d) can change it before it's saved.
async function plantDeck(page, extra = '') {
  await page.goto(URL);
  const id = await page.evaluate(async extra => {
    const { newDeck, textBlock, cloneSlide } = await import('/src/slides/model.js');
    const { docFromLines } = await import('/src/slides/pptx.js');
    const { saveDeck } = await import('/src/slides/store.js');
    const tx = s => [{ type: 'text', text: s }];
    const d = newDeck({ title: 'Plants' });
    const tb = textBlock(docFromLines([{ kind: 'h2', content: tx('Parts of a plant') }, ...['Roots', 'Stem', 'Leaves'].map(x => ({ kind: 'li', level: 0, content: tx(x) }))]));
    const star = { id: crypto.randomUUID(), type: 'shape', shape: 'star5', fill: 'accent', line: null, lw: 2, ar: 1, size: 's' };
    d.slides.push({ id: crypto.randomUUID(), notes: '', blocks: [tb, star] });
    d.slides.push(cloneSlide(d.slides[1]));
    if (extra) new Function('d', extra)(d);
    await saveDeck(d);
    return d.id;
  }, extra);
  await page.goto(URL + '#/deck/' + id);
  await expect(page.locator('#editor')).toBeVisible();
  return id;
}
const items = page => page.locator('.sl-present .sl-pwrap:last-of-type li');
const shown = page => items(page).evaluateAll(ls => ls.map(l => getComputedStyle(l).visibility === 'visible'));
const still = page => expect.poll(() => page.evaluate(() => document.getAnimations().filter(a => a.effect?.target?.closest?.('.sl-present-stage')).length), { timeout: 8000 }).toBe(0);

test('Animate panel: add effects, the order shows on the slide, transition and next slide; it all saves and Undo works', async ({ page }) => {
  const errors = watch(page);
  const id = await plantDeck(page);
  await strip(page).nth(1).click();
  await page.click('[data-a="motion"]');
  const panel = page.locator('.sl-motion');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.sl-mo-empty')).toBeVisible();
  // the text: points one at a time, from the left
  await panel.locator('[data-f="pick"]').selectOption({ label: 'Parts of a plant' });
  await panel.locator('[data-add="in"]').click();
  await expect(panel.locator('.sl-mo-item')).toHaveCount(1);
  await panel.locator('.sl-mo-item').first().locator('[data-k="by"]').check();
  await panel.locator('.sl-mo-item').first().locator('[data-k="fx"]').selectOption('from-left');
  // the star: a ta-da right after
  await panel.locator('[data-f="pick"]').selectOption({ label: 'Star' })   // shapes are named by kind (Slides 12);
  await panel.locator('[data-add="em"]').click();
  const second = panel.locator('.sl-mo-item').nth(1);
  await second.locator('[data-k="fx"]').selectOption('tada');
  await second.locator('[data-k="start"]').selectOption('after');
  // numbers on the blocks while the panel is open
  await expect(page.locator('.sl-stage [data-anim-n="1"]')).toHaveCount(1);
  await expect(page.locator('.sl-stage [data-anim-n="2"]')).toHaveCount(1);
  // how the slide comes in, and moving on by itself
  await panel.locator('[data-f="tr-kind"]').selectOption('push-left');
  await panel.locator('[data-f="advance"]').selectOption('10');
  await expect(strip(page).nth(1).locator('.sl-strip-mo')).toHaveCount(1);
  // the order can change; one effect can go
  await second.locator('[data-m="up"]').click();
  await expect(panel.locator('.sl-mo-item').first()).toHaveClass(/k-em/);
  await page.keyboard.press('Control+z');
  await expect(panel.locator('.sl-mo-item').first()).toHaveClass(/k-in/);
  // saved in the deck
  await page.waitForTimeout(900);
  const s = await page.evaluate(async id => (await (await import('/src/slides/store.js')).loadDeck(id)).slides[1], id);
  expect(s.anims.map(a => [a.kind, a.fx, a.start, a.by || ''])).toEqual([['in', 'from-left', 'click', 'para'], ['em', 'tada', 'after', '']]);
  expect(s.transition).toEqual({ kind: 'push-left', speed: 'normal' });
  expect(s.advance).toBe(10);
  // closing the panel takes the numbers away
  await page.click('[data-a="motion"]');
  await expect(page.locator('.sl-stage [data-anim-n]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('present: points come one click at a time (the title stays), back undoes a step, Magic Move to a copy', async ({ page }) => {
  const errors = watch(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });     // quick fades: the steps are what's tested
  await plantDeck(page, `
    const s = d.slides[1], [tb, star] = s.blocks;
    s.anims = [{ id: 'a', block: tb.id, kind: 'in', fx: 'rise', start: 'click', speed: 'normal', by: 'para' },
               { id: 'b', block: star.id, kind: 'em', fx: 'tada', start: 'after', speed: 'normal' }];
    d.slides[2].transition = { kind: 'morph', speed: 'normal' };`);
  // a copy keeps its original's Magic Move key, and its own ids
  const keys = await page.evaluate(async () => {
    const id = location.hash.split('/').pop();
    const d = await (await import('/src/slides/store.js')).loadDeck(id);
    return [d.slides[1].blocks.map(b => b.mm || b.id), d.slides[2].blocks.map(b => b.mm), d.slides[2].blocks.map(b => b.id)];
  });
  expect(keys[1]).toEqual(keys[0]);
  expect(keys[2]).not.toEqual(keys[0]);
  await strip(page).nth(1).click();
  await page.click('.sl-present-btn-top');
  await expect(page.locator('.sl-present-count')).toHaveText('2 of 3');
  await expect(page.locator('.sl-present .sl-pwrap h2')).toBeVisible();
  expect(await shown(page)).toEqual([false, false, false]);
  await page.keyboard.press('ArrowRight');
  await still(page);
  expect(await shown(page)).toEqual([true, false, false]);
  await page.keyboard.press('ArrowRight'); await still(page);
  await page.keyboard.press('ArrowRight'); await still(page);
  expect(await shown(page)).toEqual([true, true, true]);
  await expect(page.locator('.sl-present-count')).toHaveText('2 of 3');
  // the steps are done: the next click moves on, with Magic Move (both slides show the same pieces)
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.sl-present-count')).toHaveText('3 of 3');
  await still(page);
  await expect(page.locator('.sl-pwrap')).toHaveCount(1);
  const mm = await page.locator('.sl-pwrap [data-mm]').evaluateAll(es => es.map(e => e.dataset.mm));
  expect(mm).toEqual(keys[0]);
  // back: the slide before, all its steps done; back again: one step undone
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.sl-present-count')).toHaveText('2 of 3');
  expect(await shown(page)).toEqual([true, true, true]);
  await page.keyboard.press('ArrowLeft');
  expect(await shown(page)).toEqual([true, true, false]);
  await page.keyboard.press('Escape');
  await expect(page.locator('.sl-present')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('present: a slide that starts by itself, a transition, and moving on after a few seconds', async ({ page }) => {
  const errors = watch(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await plantDeck(page, `
    const s = d.slides[1], [tb] = s.blocks;
    s.anims = [{ id: 'a', block: tb.id, kind: 'in', fx: 'fade', start: 'with', speed: 'fast' }];
    s.transition = { kind: 'wipe-right', speed: 'fast' };
    s.advance = 1;`);
  await strip(page).first().click();
  await page.click('.sl-present-btn-top');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.sl-present-count')).toHaveText('2 of 3');
  // the text came in on its own (it starts "with" the slide), then the slide moved on after a second
  await expect(page.locator('.sl-present-count')).toHaveText('3 of 3', { timeout: 6000 });
  expect(errors).toEqual([]);
});

test('sounds: the library is served, the picker searches and plays, a button plays a sound, slide music loops', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => {
    window.__played = [];
    const A = window.Audio;
    window.Audio = function (src) { const a = new A(src); window.__played.push(src); a.play = () => Promise.resolve(); return a; };
  });
  await plantDeck(page, `
    d.slides[1].blocks.push({ id: 'snd', type: 'button', label: 'Right!', look: 'solid', href: '', slide: '', sound: 'success' });
    d.slides[1].music = { id: 'rainy-window', vol: 0.5 };`);
  for (const f of ['/sounds/sfx/drum-roll.mp3', '/sounds/music/rainy-window.mp3']) {
    const r = await page.request.get(f);
    expect(r.status()).toBe(200);
    expect((await r.body()).length).toBeGreaterThan(5000);
  }
  // the picker: groups, search, listen, choose
  await strip(page).nth(1).click();
  await page.click('[data-a="motion"]');
  await page.click('.sl-motion [data-a="tr-sound"]');
  const dlg = page.locator('.sl-snd-dialog');
  await expect(dlg).toBeVisible();
  await dlg.locator('[data-g="answers"]').click();
  expect(await dlg.locator('.sl-snd-row[data-id]:not([data-id=""])').count()).toBeGreaterThan(5);
  await dlg.locator('.sl-snd-q').fill('drum');
  await expect(dlg.locator('.sl-snd-row[data-id="drum-roll"]')).toBeVisible();
  await dlg.locator('[data-play="drum-roll"]').click();
  expect(await page.evaluate(() => window.__played.at(-1))).toContain('/sounds/sfx/drum-roll.mp3');
  await dlg.locator('.sl-snd-row[data-id="drum-roll"]').click();
  await dlg.locator('.sl-btn-primary').click();
  await expect(page.locator('.sl-motion [data-a="tr-sound"]')).toContainText('Drum Roll');
  // presenting: the music starts; the button plays its sound
  await page.evaluate(() => { window.__played = []; });
  await page.click('.sl-present-btn-top');
  await expect.poll(() => page.evaluate(() => window.__played)).toContain('/sounds/music/rainy-window.mp3');
  await page.locator('.sl-present [data-sound="success"]').click();
  await expect.poll(() => page.evaluate(() => window.__played)).toContain('/sounds/sfx/success.mp3');
  await expect(page.locator('.sl-present-count')).toHaveText('2 of 3');     // the button didn't move the slide on
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

test('Preview plays the slide in the editor; "Bring everything in" sets up the steps', async ({ page }) => {
  const errors = watch(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await plantDeck(page);
  await strip(page).nth(1).click();
  await page.click('[data-a="motion"]');
  await page.click('.sl-motion [data-a="build"]');
  await expect(page.locator('.sl-mo-item')).toHaveCount(2);
  await expect(page.locator('.sl-mo-item').first().locator('[data-k="by"]')).toBeChecked();
  await page.click('.sl-motion [data-a="preview"]');
  const pv = page.locator('.sl-mo-prev');
  await expect(pv).toBeVisible();
  await expect(pv.locator('.sl-mo-prev-n')).toHaveText(/Click 4 of 4/, { timeout: 15000 });
  await pv.locator('[data-p="close"]').click();
  await expect(pv).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('exports: the web page plays the steps and carries its sounds; PowerPoint gets the transitions', async ({ page, context }) => {
  const errors = watch(page);
  await plantDeck(page, `
    const s = d.slides[1], [tb] = s.blocks;
    s.anims = [{ id: 'a', block: tb.id, kind: 'in', fx: 'rise', start: 'click', speed: 'fast', by: 'para' }];
    s.transition = { kind: 'push-left', speed: 'fast', sound: 'whoosh-fast' };
    s.advance = 30;
    d.slides[2].transition = { kind: 'morph', speed: 'normal' };`);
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
  expect(out.html).toContain('data-motion=');
  expect(out.html).toMatch(/"whoosh-fast":"data:audio\/mpeg;base64,/);
  // PowerPoint: push with the slide's speed and timing; Magic Move becomes a fade
  const zip = await JSZip.loadAsync(Buffer.from(out.pptx, 'base64'));
  expect(await zip.file('ppt/slides/slide2.xml').async('string')).toContain('<p:transition spd="fast" advTm="30000"><p:push dir="l"/></p:transition>');
  expect(await zip.file('ppt/slides/slide3.xml').async('string')).toContain('<p:transition spd="med"><p:fade/></p:transition>');
  expect(await zip.file('ppt/slides/slide1.xml').async('string')).not.toContain('p:transition');
  // the page on its own, offline: Present steps through the points
  const wp = await context.newPage();
  const wpErrors = watch(wp);
  await wp.emulateMedia({ reducedMotion: 'reduce' });
  await wp.setContent(out.html);
  await wp.click('[data-wp="present"]');
  await wp.keyboard.press('ArrowRight');
  await expect(wp.locator('.wp-n')).toHaveText('2 / 3');
  const vis = () => wp.locator('.wp-show .sl-pwrap:last-child li').evaluateAll(ls => ls.map(l => getComputedStyle(l).visibility === 'visible'));
  await expect.poll(vis).toEqual([false, false, false]);
  await expect.poll(() => wp.evaluate(() => document.getAnimations().length)).toBe(0);     // the push is over
  await wp.keyboard.press('ArrowRight');
  await expect.poll(vis).toEqual([true, false, false]);
  await wp.keyboard.press('ArrowLeft');
  await expect.poll(vis).toEqual([false, false, false]);
  expect([...errors, ...wpErrors]).toEqual([]);
});

test('Spanish: the Animate panel and the sound picker are translated', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await plantDeck(page);
  await strip(page).nth(1).click();
  await page.click('[data-a="motion"]');
  const panel = page.locator('.sl-motion');
  await expect(panel.locator('h3')).toHaveText('Animar');
  await expect(panel.locator('[data-f="tr-kind"] option[value="morph"]')).toHaveText('Movimiento mágico');
  await panel.locator('[data-add="in"]').click();
  await expect(panel.locator('.sl-mo-item [data-k="start"] option[value="after"]')).toHaveText('Después de la anterior');
  await panel.locator('[data-a="music"]').click();
  await expect(page.locator('.sl-snd-dialog')).toContainText('Ventana con lluvia');
  const missing = await page.evaluate(() => [...window.__slidesMissing]);
  expect(missing).toEqual([]);
});

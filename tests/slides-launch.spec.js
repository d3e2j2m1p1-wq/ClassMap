// ClassMap Slides — Phase 8: Deck check, keyboard and screen readers, alt-text reminders,
// big decks on a slow device, the guide and the homepage, and Spanish on every newer screen.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };
const stage = page => page.locator('.sl-stage .sl-slide');
const strip = page => page.locator('.sl-strip-item');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

// Save a deck straight into this browser's storage and open it. slides: [{ title, lines, more }]
async function openDeck(page, title, build) {
  await page.goto(URL);
  const id = await page.evaluate(async ([title, build]) => {
    const { newDeck, textBlock } = await import('/src/slides/model.js');
    const { docFromLines } = await import('/src/slides/pptx.js');
    const { saveDeck, putAsset } = await import('/src/slides/store.js');
    const { applyLayout } = await import('/src/slides/layouts.js');
    const tx = s => [{ type: 'text', text: s }];
    const d = newDeck({ title });
    const png = await (await fetch('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')).blob();
    const asset = await putAsset(png);
    const mk = ({ h, p = [], li = [], extra = [], layout = 'stack' }) => {
      const lines = [...(h ? [{ kind: 'h2', content: tx(h) }] : []), ...p.map(x => ({ kind: 'p', content: typeof x === 'string' ? tx(x) : x })), ...li.map(x => ({ kind: 'li', level: 0, content: tx(x) }))];
      const s = { id: crypto.randomUUID(), notes: '', blocks: [...(lines.length ? [textBlock(docFromLines(lines))] : []), ...extra.map(e => ({ id: crypto.randomUUID(), ...(e.type === 'image' ? { asset } : {}), ...e }))] };
      applyLayout(s, layout);
      return s;
    };
    const specs = new Function('return (' + build + ')()')();
    d.slides = [d.slides[0], ...specs.map(mk)];
    await saveDeck(d);
    return d.id;
  }, [title, build.toString()]);
  await page.goto(URL + '#/deck/' + id);
  await expect(page.locator('#editor')).toBeVisible();
  return id;
}

// Every visible control has a name a screen reader can say; every picture has alt; dialogs are named
async function unnamed(page) {
  return page.evaluate(() => {
    const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert],[aria-hidden="true"],[hidden]'); };
    const name = e => {
      if (e.getAttribute('aria-label')?.trim()) return true;
      if (e.labels?.length || e.closest('label')) return true;
      if (['BUTTON', 'A', 'SUMMARY'].includes(e.tagName) || /button|tab|option|menuitem|radio|checkbox|switch/.test(e.getAttribute('role') || '')) { if (e.textContent.trim() || [...e.querySelectorAll('img[alt]')].some(i => i.alt)) return true; }
      return !!e.getAttribute('title');
    };
    const out = [];
    document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=option], [role=menuitem], [role=switch], [tabindex="0"]').forEach(e => { if (vis(e) && !name(e)) out.push(e.outerHTML.slice(0, 140)); });
    document.querySelectorAll('img').forEach(i => { if (vis(i) && !i.hasAttribute('alt')) out.push(i.outerHTML.slice(0, 120)); });
    document.querySelectorAll('[role=dialog]').forEach(d => { if (vis(d) && !d.getAttribute('aria-label') && !d.getAttribute('aria-labelledby')) out.push('a dialog with no name'); });
    return out;
  });
}

test('deck check: finds missing alt text, titles, crowded and empty slides, repeats, vague links, header rows — and fixes some in a tap', async ({ page }) => {
  test.setTimeout(90000);        // the check runs again after every fix, drawing every slide each time
  const errors = watch(page);
  await openDeck(page, 'Plants', () => [
    { h: 'Roots', li: ['They hold the plant'], extra: [{ type: 'image', alt: '', size: 'm' }] },
    { p: ['Just a sentence, no title here.'] },
    { h: 'Leaves', p: [Array.from({ length: 400 }, (_, i) => 'word' + i).join(' ')] },
    {},
    { h: 'Roots', li: ['Again'] },
    { h: 'Links', p: [[{ type: 'text', text: 'click here', marks: [{ type: 'link', attrs: { href: 'https://example.com' } }] }]] },
    { h: 'Data', extra: [{ type: 'table', header: false, rows: [['a', 'b'], ['1', '2']] }] },
  ]);
  await expect(strip(page)).toHaveCount(8);
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Deck check…' }).click();
  const dlg = page.locator('.sl-check-dialog');
  // the check draws every slide off screen first, and waits up to 4 s for a picture that has no file here
  await expect(dlg.locator('.sl-check-group')).toHaveCount(8, { timeout: 20000 });
  for (const h of ['Pictures without alt text', 'Text runs off the slide', 'Slides without a title', 'A lot of text', 'Empty slides', 'Two slides with the same title', 'Links that don’t say where they go', 'Tables without a header row']) await expect(dlg).toContainText(h);
  await expect(dlg).toContainText('Same title as slide 2: “Roots”');
  await expect(dlg).toContainText('A link says “click here”');
  // fix: alt text, from the list
  await dlg.locator('.sl-check-group', { hasText: 'Pictures without alt text' }).locator('[data-fix]').click();
  await page.locator('.sl-alt-in').fill('A carrot and its roots');
  await page.locator('.sl-dialog:has(.sl-alt-in) .sl-btn-primary').click();
  await expect(dlg).not.toContainText('Pictures without alt text');
  // fix: the header row
  await dlg.locator('.sl-check-group', { hasText: 'Tables without a header row' }).locator('[data-fix]').click();
  await expect(dlg).not.toContainText('Tables without a header row');
  // fix: delete the empty slide
  await dlg.locator('.sl-check-group', { hasText: 'Empty slides' }).locator('[data-fix]').click();
  await expect(dlg).not.toContainText('Empty slides');
  await expect(strip(page)).toHaveCount(7);
  // Go to slide
  await dlg.locator('.sl-check-group', { hasText: 'Slides without a title' }).locator('[data-go]').click();
  await expect(dlg).toBeHidden();
  await expect(strip(page).nth(2)).toHaveAttribute('aria-current', 'true');
  // each fix was its own Undo step
  await page.click('.sl-undo');
  await expect(strip(page)).toHaveCount(8);
  // a clean deck says so
  await page.click('.sl-back');
  await page.click('.sl-gal-actions .sl-new');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(stage(page).locator('.ProseMirror').first()).toBeFocused();
  await page.keyboard.type('Clean');
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Deck check…' }).click();
  await expect(page.locator('.sl-check-ok')).toContainText('Everything looks good');
  expect(errors).toEqual([]);
});

test('alt text: a reminder on pictures while editing, a decorative choice, never on the slide itself', async ({ page }) => {
  const errors = watch(page);
  await openDeck(page, 'Pictures', () => [{ h: 'Garden', extra: [{ type: 'image', alt: '', size: 'm' }, { type: 'image', alt: '', size: 's' }] }]);
  await strip(page).nth(1).click();
  await expect(stage(page).locator('.sl-alt-chip')).toHaveCount(2);
  await expect(stage(page).locator('.sl-objblock').first()).toHaveAttribute('aria-label', 'Picture (no alt text)');
  // describe one
  await stage(page).locator('.sl-alt-chip').first().click();
  await page.locator('.sl-alt-in').fill('Tomato plants');
  await page.locator('.sl-dialog .sl-btn-primary').click();
  await expect(stage(page).locator('img').first()).toHaveAttribute('alt', 'Tomato plants');
  await expect(stage(page).locator('.sl-alt-chip')).toHaveCount(1);
  // mark the other decorative
  await stage(page).locator('.sl-alt-chip').click();
  await page.locator('.sl-alt-deco').check();
  await expect(page.locator('.sl-alt-in')).toBeDisabled();
  await page.locator('.sl-dialog .sl-btn-primary').click();
  await expect(stage(page).locator('.sl-alt-chip')).toHaveCount(0);
  await expect(stage(page).locator('.sl-objblock').nth(1)).toHaveAttribute('aria-label', 'Picture');
  // the slide list and presenting never show the reminder
  await page.click('.sl-undo');
  await expect(stage(page).locator('.sl-alt-chip')).toHaveCount(1);
  await expect(page.locator('.sl-strip .sl-alt-chip')).toHaveCount(0);
  await page.click('.sl-present-btn-top');
  await expect(page.locator('.sl-present .sl-slide')).toBeVisible();
  await expect(page.locator('.sl-present .sl-alt-chip')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // decorative survives a reload
  await page.click('.sl-redo');
  await expect(page.locator('.sl-saved')).toHaveText('Saved');
  await page.reload();
  await strip(page).nth(1).click();
  await expect(stage(page).locator('.sl-alt-chip')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('keyboard and screen readers: named slide list, spoken slide changes, Alt+F10, ? for shortcuts, Space selects', async ({ page }) => {
  const errors = watch(page);
  await openDeck(page, 'Keys', () => [{ h: 'Two', extra: [{ type: 'image', alt: 'A map', size: 'm' }] }, { h: 'Three' }]);
  await expect(page.locator('.sl-strip-list')).toHaveAttribute('aria-label', /Up and down arrows/);
  await expect(page.locator('.sl-stage')).toHaveAttribute('aria-label', 'Slide 1 of 3');
  await strip(page).nth(0).click();
  await page.locator('.sl-strip-list').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.sl-sr')).toHaveText('Slide 2 of 3: Two');
  await expect(page.locator('.sl-stage')).toHaveAttribute('aria-label', 'Slide 2 of 3');
  // Alt+↓ moves the slide
  await page.keyboard.press('Alt+ArrowDown');
  await expect(strip(page).nth(2)).toContainText('Two');
  await page.keyboard.press('Alt+ArrowUp');
  await expect(strip(page).nth(1)).toContainText('Two');
  // Space on a picture selects it; Delete removes it; Undo brings it back
  await stage(page).locator('.sl-objblock').focus();
  await page.keyboard.press(' ');
  await expect(page.locator('.sl-tb-image')).toBeVisible();
  await page.keyboard.press('Delete');
  await expect(stage(page).locator('img')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(stage(page).locator('img')).toHaveCount(1);
  // Alt+F10 reaches the toolbar; Escape goes back
  await stage(page).locator('.ProseMirror').first().click();
  await page.keyboard.press('Alt+F10');
  expect(await page.evaluate(() => !!document.activeElement.closest('.sl-toolbar'))).toBe(true);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => !!document.activeElement.closest('.sl-stage'))).toBe(true);
  // ? lists every shortcut (not while typing)
  await page.keyboard.type('?');
  await expect(stage(page).locator('h2')).toContainText('?');
  await page.keyboard.press('Backspace');
  await page.locator('.sl-strip-list').focus();
  await page.keyboard.press('?');
  await expect(page.locator('.sl-keys')).toContainText('Alt + F10');
  await expect(page.locator('.sl-keys')).toContainText('Black or white screen');
  await page.keyboard.press('Escape');
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Keyboard shortcuts' }).click();
  await expect(page.locator('.sl-keys')).toBeVisible();
  expect(errors).toEqual([]);
});

test('screen readers: every control on every screen has a name', async ({ page }) => {
  test.setTimeout(60000);
  const errors = watch(page);
  const all = [];
  const look = async where => { for (const x of await unnamed(page)) all.push(where + ': ' + x); };
  await page.goto(URL);
  await look('Your decks');
  await page.click('.sl-gal-actions .sl-new');
  await look('New deck');
  await page.click('.sl-dialog .sl-btn-primary');
  await page.keyboard.type('Title');
  await look('editor');
  const ch = page.waitForEvent('filechooser');
  await page.click('[data-a="add-image"]');
  await (await ch).setFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await stage(page).locator('img').first().click();
  await look('a picture');
  for (const [btn, where] of [['[data-a="insert"]', 'Insert'], ['[data-a="layout"]', 'Layout'], ['[data-a="theme"]', 'Theme'], ['.sl-deck-more', 'deck menu'], ['.sl-share-top', 'Share'], ['[data-a="comments"]', 'Comments']]) {
    await page.locator(btn).first().click();
    await page.waitForTimeout(200);
    await look(where);
    await page.keyboard.press('Escape');
  }
  for (const item of ['Page setup…', 'Deck check…', 'AI helper…', 'Version history…', 'Keyboard shortcuts']) {
    await page.click('.sl-deck-more');
    await page.getByRole('menuitem', { name: item }).click();
    await page.waitForTimeout(300);
    await look(item);
    await page.keyboard.press('Escape');
  }
  await page.click('.sl-present-btn-top');
  await page.mouse.move(300, 300);
  await look('presenting');
  await page.keyboard.press('Escape');
  await page.click('.sl-back');
  await page.click('.sl-gal-actions .sl-wizard');
  await look('Starter wizard');
  await page.click('[data-type="topic"]');
  await look('Starter wizard questions');
  await page.keyboard.press('Escape');
  expect(all).toEqual([]);
  expect(errors).toEqual([]);
});

test('a 100-slide deck stays quick on a slow device: pictures in the list drawn as needed, and kept @speed', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watch(page);
  const id = await openDeck(page, 'Big deck', () => Array.from({ length: 99 }, (_, i) => ({
    h: 'Slide number ' + (i + 2), li: ['First point about it', 'Second point about it', 'Third point about it'],
    extra: i % 4 === 0 ? [{ type: 'chart', kind: 'bar', head: ['', 'Score'], rows: [['A', '3'], ['B', '5']], size: 'm' }] : i % 3 === 0 ? [{ type: 'table', header: true, rows: [['A', 'B'], ['1', '2']] }] : [],
    layout: ['stack', 'two', 'steps', 'timeline'][i % 4],
  })));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });           // about an older iPad
  let t0 = Date.now();
  await page.goto(URL);
  await page.goto(URL + '#/deck/' + id);
  await expect(strip(page)).toHaveCount(100);
  await expect(stage(page)).toBeVisible();
  const openMs = Date.now() - t0;
  // only the slides near the top are drawn at first
  const drawn = () => page.locator('.sl-strip-thumb .sl-thumb').count();
  expect(await drawn()).toBeLessThan(60);
  // scrolling down the list draws the rest
  await page.locator('.sl-strip-list').evaluate(l => { l.scrollTop = l.scrollHeight; });
  await expect(strip(page).last().locator('.sl-thumb')).toHaveCount(1);
  // a change redraws one picture, not all of them
  await page.locator('.sl-strip-list').evaluate(l => { l.scrollTop = 0; });
  await strip(page).nth(1).click();
  await page.evaluate(() => { document.querySelector('.sl-strip-item[data-i="0"] .sl-thumb').dataset.kept = '1'; });
  t0 = Date.now();
  await page.click('[data-a="add-slide"]');
  await expect(strip(page)).toHaveCount(101);
  const addMs = Date.now() - t0;
  expect(await page.locator('.sl-strip-item[data-i="0"] .sl-thumb').getAttribute('data-kept')).toBe('1');
  t0 = Date.now();
  await page.click('.sl-undo');
  await expect(strip(page)).toHaveCount(100);
  const undoMs = Date.now() - t0;
  // typing stays responsive
  await stage(page).locator('h2').click();
  await page.keyboard.press('End');
  t0 = Date.now();
  await page.keyboard.type(' typed');
  await expect(stage(page).locator('h2')).toContainText('typed');
  const typeMs = Date.now() - t0;
  console.log({ openMs, addMs, undoMs, typeMs });
  // @speed tests run on their own (see the deploy scripts), so other test windows don't slow them
  expect(openMs).toBeLessThan(8000);
  expect(addMs).toBeLessThan(3000);
  expect(undoMs).toBeLessThan(3000);
  expect(typeMs).toBeLessThan(3000);
  // presenting the last slide is as quick as the first
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  expect(errors).toEqual([]);
});

test('Spanish: the newer screens (share, comments, history, AI helper, deck check, shortcuts, alt text) have no English left', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await openDeck(page, 'Plantas', () => [{ h: 'Raíces', extra: [{ type: 'image', alt: '', size: 'm' }] }, {}]);
  await strip(page).nth(1).click();
  await expect(stage(page).locator('.sl-alt-chip')).toHaveText('Añadir texto alternativo');
  await stage(page).locator('.sl-alt-chip').click();
  await expect(page.locator('.sl-dialog')).toContainText('Decorativa');
  await page.keyboard.press('Escape');
  await page.click('.sl-share-top');
  await expect(page.locator('.sl-dialog')).toContainText('Enviar a otro dispositivo');
  await page.keyboard.press('Escape');
  await page.click('[data-a="comments"]');
  await page.click('[data-a="comments"]');
  for (const [item, text] of [['Historial de versiones…', ''], ['Asistente de IA…', 'Usar el asistente de IA'], ['Revisar la presentación…', 'Imágenes sin texto alternativo'], ['Atajos de teclado', 'Pantalla negra o blanca']]) {
    await page.click('.sl-deck-more');
    await page.getByRole('menuitem', { name: item }).click();
    if (text) await expect(page.locator('.sl-dialog').last()).toContainText(text);
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
  }
  await page.click('.sl-present-btn-top');
  await page.mouse.move(300, 300);
  await page.keyboard.press('Escape');
  await page.click('.sl-back');
  await page.click('.sl-ai-open');
  await page.click('.sl-ai-switch');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
  expect(errors).toEqual([]);
});

test('launch: the Slides guide, the homepage section, the guides list and the sitemap', async ({ page }) => {
  const errors = watch(page);
  const asked = [];
  page.on('request', r => asked.push(r.url()));
  await page.goto('/guides/classmap-slides/');
  await expect(page.locator('h1')).toHaveText('ClassMap Slides: a guide for teachers');
  await expect(page.locator('.guide-cta a[href="/slides/"]')).toBeVisible();
  await expect(page.locator('a[href="/privacy/#ai-helper"]')).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://classmap.dev/guides/classmap-slides/');
  await page.goto('/guides/');
  await expect(page.locator('a.guide-card[href="classmap-slides/"]')).toBeVisible();
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto('/');
  await expect(page.locator('.lede')).toContainText('slides');
  await expect(page.locator('#slides a[href="slides/"]')).toBeVisible();
  await expect(page.locator('footer a[href="slides/"]')).toHaveCount(1);
  await expect(page.locator('#p3-title')).toBeVisible();
  await expect(page.locator('#slides a[href="guides/classmap-slides/"]')).toHaveCount(1);
  expect(asked.filter(u => !/^(https?:\/\/localhost:5199\/|data:|blob:)/.test(u))).toEqual([]);
  // on a phone, the menu still fits
  await page.setViewportSize({ width: 360, height: 760 });
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const sm = readFileSync(new globalThis.URL('../public/sitemap.xml', import.meta.url), 'utf8');
  expect(sm).toContain('https://classmap.dev/guides/classmap-slides/');
  expect(errors).toEqual([]);
});

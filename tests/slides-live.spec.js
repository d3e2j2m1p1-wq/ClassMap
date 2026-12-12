// ClassMap Slides 15: questions and reactions from the class (through the relay, locked), zoom on a
// spot, rehearse timings, play by itself, and the teleprompter
import { test, expect } from '@playwright/test';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };

async function deck(page, extra = '') {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  const id = await page.evaluate(async extra => {
    const { newDeck, textBlock } = await import('/src/slides/model.js');
    const { docFromLines } = await import('/src/slides/pptx.js');
    const { saveDeck } = await import('/src/slides/store.js');
    const d = newDeck({ title: 'Volcanoes' });
    const tb = h => textBlock(docFromLines([{ kind: 'h1', content: [{ type: 'text', text: h }] }]));
    d.slides = ['Volcanoes', 'Magma', 'Lava'].map((h, n) => ({ id: 's' + n, notes: n === 1 ? 'Magma is melted rock under the ground.\n'.repeat(30) : '', blocks: [tb(h)] }));
    if (extra) new Function('d', extra)(d);
    await saveDeck(d);
    return d.id;
  }, extra);
  await page.goto(URL + '#/deck/' + id);
  await expect(page.locator('#editor')).toBeVisible();
  return id;
}
const saved = (page, id) => page.evaluate(async id => (await (await import('/src/slides/store.js')).loadDeck(id)), id);

test('questions and reactions: a student joins with the code, reacts, asks, votes; the teacher shows and answers', async ({ page, browser }) => {
  const errors = watch(page);
  await deck(page);
  await page.click('.sl-present-btn-top');
  await page.click('.sl-present-bar [data-a="ask"]');
  const panel = page.locator('.sl-aud');
  await expect(panel.locator('.sl-aud-code')).toHaveText(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/, { timeout: 15000 });
  await expect(panel.locator('.sl-aud-qr svg')).toBeVisible();
  await expect(panel).toContainText('gone when you stop presenting');
  const code = (await panel.locator('.sl-aud-code').textContent()).replace('-', '');
  // two students
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const [a, b] = [await ctx.newPage(), await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()];
  const aErr = watch(a), bErr = watch(b);
  await a.goto(URL + '#ask=' + code);
  await b.goto(URL + '#ask=' + code);
  await expect(a.locator('.sl-ask-status')).toHaveText('Connected');
  await expect(b.locator('.sl-ask-status')).toHaveText('Connected');
  await expect(panel.locator('.sl-aud-n')).toHaveText('2 connected');
  await expect(a.locator('.sl-ask-slide')).toHaveText('Slide 1 of 3: Volcanoes');
  // the slide moves on: the students see it
  await page.keyboard.press('ArrowRight');
  await expect(a.locator('.sl-ask-slide')).toHaveText('Slide 2 of 3: Magma');
  // a reaction floats up on the big screen
  await a.locator('[data-e="🎉"]').click();
  await expect(page.locator('.sl-react-fly')).toHaveText('🎉');
  // a question, with a name; another without
  await a.locator('.sl-ask-form textarea').fill('Is magma hotter than lava?');
  await a.locator('.sl-ask-form input').fill('Ana');
  await a.locator('.sl-ask-form button').click();
  await expect(a.locator('.sl-ask-sent')).toHaveText('Sent. Thank you!');
  await b.locator('.sl-ask-form textarea').fill('Can a volcano go back to sleep?');
  await b.locator('.sl-ask-form button').click();
  await expect(panel.locator('.sl-aud-list li')).toHaveCount(2);
  await expect(page.locator('.sl-present-bar [data-a="ask"]')).toHaveAttribute('data-n', '2');
  // the second question gets a vote from the first student, so it goes to the top
  await expect(a.locator('.sl-ask-list li')).toHaveCount(2);
  await a.locator('.sl-ask-list li', { hasText: 'go back to sleep' }).locator('[data-v]').click();
  await expect(panel.locator('.sl-aud-list li').first()).toContainText('Can a volcano go back to sleep?');
  await expect(panel.locator('.sl-aud-list li').first().locator('.sl-aud-votes')).toHaveText('2');
  await expect(panel.locator('.sl-aud-list li').nth(1)).toContainText('Ana');
  await expect(panel.locator('.sl-aud-list li').first()).toContainText('Anonymous');
  // show one on the big screen, then mark it answered
  await panel.locator('.sl-aud-list li').first().getByRole('button', { name: 'Show' }).click();
  await expect(page.locator('.sl-aud-shown')).toContainText('Can a volcano go back to sleep?');
  await panel.locator('.sl-aud-list li').first().getByRole('button', { name: 'Answered' }).click();
  await expect(panel.locator('.sl-aud-list li')).toHaveCount(1);
  await expect(b.locator('.sl-ask-list li')).toHaveCount(1);
  // questions off: the students' form goes
  await panel.locator('[data-allow="ask"]').uncheck();
  await expect(a.locator('.sl-ask-form')).toBeHidden();
  await expect(a.locator('.sl-ask-list')).toContainText('Questions are off right now.');
  await page.keyboard.press('Escape');                       // the shown question
  await page.keyboard.press('Escape');                       // the panel
  await expect(panel).toHaveCount(0);
  await page.keyboard.press('Escape');                       // stop presenting: the room closes
  await expect(page.locator('.sl-present')).toHaveCount(0);
  await expect(a.locator('.sl-ask-status')).not.toHaveText('Connected', { timeout: 10000 });
  expect([...errors, ...aErr, ...bErr]).toEqual([]);
});

test('the relay never sees a question: what goes over the wire is locked', async ({ page, browser }) => {
  await deck(page);
  await page.click('.sl-present-btn-top');
  await page.click('.sl-present-bar [data-a="ask"]');
  await expect(page.locator('.sl-aud-code')).toHaveText(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/, { timeout: 15000 });
  const code = (await page.locator('.sl-aud-code').textContent()).replace('-', '');
  const st = await (await browser.newContext()).newPage();
  const frames = [];
  st.on('websocket', ws => ws.on('framesent', f => frames.push(String(f.payload))));
  await st.goto(URL + '#ask=' + code);
  await expect(st.locator('.sl-ask-status')).toHaveText('Connected');
  await st.locator('.sl-ask-form textarea').fill('Secret question about pumice');
  await st.locator('.sl-ask-form button').click();
  await expect(page.locator('.sl-aud-list li')).toContainText('Secret question about pumice');
  expect(frames.length).toBeGreaterThan(1);
  expect(frames.some(f => f.includes('pumice'))).toBe(false);
  expect(frames.some(f => f.includes('"t":"box"'))).toBe(true);
});

test('zoom in on a spot: Z, click, click again', async ({ page }) => {
  const errors = watch(page);
  await deck(page);
  await page.click('.sl-present-btn-top');
  await page.keyboard.press('z');
  await expect(page.locator('.sl-present-bar [data-a="zoom"]')).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.click(400, 300);
  await expect(page.locator('.sl-present-stage')).toHaveClass(/sl-zoomed/);
  await expect(page.locator('.sl-present-count')).toHaveText('1 of 3');           // a click zooms; it doesn't move on
  await page.mouse.click(400, 300);
  await expect(page.locator('.sl-present-stage')).not.toHaveClass(/sl-zoomed/);
  await page.keyboard.press('z');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.sl-present-count')).toHaveText('2 of 3');
  expect(errors).toEqual([]);
});

test('rehearse timings: a timer while presenting, then keep each slide\'s time as its auto-advance', async ({ page }) => {
  const errors = watch(page);
  const id = await deck(page);
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Rehearse timings…' }).click();
  await expect(page.locator('.sl-rehearse')).toBeVisible();
  await expect(page.locator('.rh-slide')).toHaveText('0:02', { timeout: 5000 });
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.rh-slide')).toHaveText('0:01', { timeout: 5000 });
  await page.locator('.rh-pause').click();
  await page.waitForTimeout(1500);                                               // paused: not counted
  await page.locator('.rh-pause').click();
  await page.keyboard.press('Escape');
  const dlg = page.locator('.sl-rh-done');
  await expect(dlg).toContainText('You took 0:0');
  await expect(dlg.locator('tr')).toHaveCount(4);
  await page.getByRole('button', { name: 'Keep these timings' }).click();
  await expect(page.locator('.sl-toast')).toContainText('Timings kept');
  await page.waitForTimeout(900);
  const d = await saved(page, id);
  expect(d.slides[0].advance).toBeGreaterThanOrEqual(2);
  expect(d.slides[0].advance).toBeLessThanOrEqual(3);
  expect(d.slides[1].advance).toBeGreaterThanOrEqual(1);
  expect(d.slides[1].advance).toBeLessThanOrEqual(2);
  expect(d.slides[2].advance).toBeUndefined();                                    // skipped: still a click
  // the Animate panel shows a time that isn't in its usual list
  await page.locator('.sl-strip-list li').first().click();
  await page.click('[data-a="motion"]');
  await expect(page.locator('.sl-motion [data-f="advance"]')).toHaveValue(String(d.slides[0].advance));
  expect(errors).toEqual([]);
});

test('play by itself: every slide for its time, steps too, then round again', async ({ page }) => {
  const errors = watch(page);
  await deck(page, `d.slides[1].advance = 1;`);
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Play by itself…' }).click();
  await page.locator('.kz-s').selectOption('3');
  await page.getByRole('button', { name: 'Start' }).click();
  const count = page.locator('.sl-present-count');
  await expect(count).toHaveText('1 of 3');
  await expect(page.locator('.sl-present')).toHaveClass(/auto/);
  // Slide 2 is up for only 1 s: checking now and then can miss it, so the page writes down each change
  await page.evaluate(() => {
    const el = document.querySelector('.sl-present-count');
    window.__seen = [[el.textContent, performance.now()]];
    new MutationObserver(() => { const last = window.__seen.at(-1); if (last[0] !== el.textContent) window.__seen.push([el.textContent, performance.now()]); })
      .observe(el, { childList: true, characterData: true, subtree: true });
  });
  await expect.poll(() => page.evaluate(() => window.__seen.map(s => s[0]).join('|')), { timeout: 12000 })
    .toContain('1 of 3|2 of 3|3 of 3|1 of 3');                                   // every slide, then round again
  const seen = await page.evaluate(() => window.__seen);
  const at = n => seen.findIndex(s => s[0] === n);
  const secs = (a, b) => (seen[b][1] - seen[a][1]) / 1000;
  expect(secs(at('2 of 3'), at('3 of 3'))).toBeGreaterThan(0.6);                // slide 2: its own 1 s
  expect(secs(at('2 of 3'), at('3 of 3'))).toBeLessThan(2.2);
  expect(secs(at('3 of 3'), at('3 of 3') + 1)).toBeGreaterThan(2.4);             // slide 3: the 3 s for all
  await page.keyboard.press('Escape');
  await expect(page.locator('.sl-present')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('teleprompter: big notes that scroll by themselves, faster, mirrored, and follow the slides', async ({ page, context }) => {
  const errors = watch(page);
  const id = await deck(page);
  const pv = await context.newPage();
  const pvErr = watch(pv);
  await pv.goto(URL + '#presenter=' + id);
  await pv.getByRole('button', { name: 'Teleprompter' }).click();
  const tp = pv.locator('.sl-tp');
  await expect(tp).toBeVisible();
  await expect(tp.locator('.sl-tp-text')).toHaveText('No notes for this slide.');
  await pv.keyboard.press('ArrowRight');
  await expect(tp.locator('.sl-tp-text')).toContainText('Magma is melted rock');
  await expect(tp.locator('.sl-tp-count')).toHaveText('2 of 3');
  await pv.keyboard.press('ArrowUp');
  await pv.keyboard.press('ArrowUp');
  await expect(tp.locator('.sl-tp-speed')).toHaveText('Speed 4');
  await expect.poll(() => tp.locator('.sl-tp-scroll').evaluate(e => e.scrollTop), { timeout: 5000 }).toBeGreaterThan(20);
  await pv.keyboard.press('s');
  await expect(tp.locator('.sl-tp-speed')).toHaveText('Stopped');
  await tp.getByRole('button', { name: 'Mirror' }).click();
  await expect(tp.locator('.sl-tp-scroll')).toHaveClass(/mirror/);
  await tp.getByRole('button', { name: 'Bigger notes' }).click();
  await expect(tp.locator('.sl-tp-text')).toHaveCSS('font-size', '54px');
  // the settings stay for next time
  expect(JSON.parse(await pv.evaluate(() => localStorage.getItem('slides:prompter')))).toEqual({ speed: 4, size: 54, mirror: true });
  await pv.keyboard.press('Escape');
  await expect(tp).toBeHidden();
  expect([...errors, ...pvErr]).toEqual([]);
});

test('Spanish: the student page, the class panel and the new menu items are translated', async ({ page, browser }) => {
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await deck(page);
  await page.click('.sl-deck-more');
  await expect(page.getByRole('menuitem', { name: 'Ensayar los tiempos…' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Reproducir sola…' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.click('.sl-present-btn-top');
  await page.click('.sl-present-bar [data-a="ask"]');
  await expect(page.locator('.sl-aud')).toContainText('Preguntas y reacciones');
  await expect(page.locator('.sl-aud-code')).toHaveText(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/, { timeout: 15000 });
  const code = (await page.locator('.sl-aud-code').textContent()).replace('-', '');
  const st = await (await browser.newContext()).newPage();
  await st.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await st.goto(URL + '#ask=' + code);
  await expect(st.locator('.sl-ask')).toContainText('Pregunta y reacciona');
  await expect(st.locator('.sl-ask-status')).toHaveText('Conectado');
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
  expect(await st.evaluate(() => [...window.__slidesMissing])).toEqual([]);
});

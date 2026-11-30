// ClassMap Slides — the optional AI helper (Phase 7). A test engine stands in for the model:
// a fake of the browser's built-in AI (the Prompt API), and a fake WebLLM for the downloaded
// model. Every action must give changes that are previewed, accepted and undone, and the page
// must ask nothing but this site.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import { modelUpstream } from '../worker/models.js';
import { WRITING } from '../src/slides/aitasks.js';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };
const stage = page => page.locator('.sl-stage .sl-slide');
const strip = page => page.locator('.sl-strip-item');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

// ── The test engine: answers each task in the shape it asks for, from its input ──
function engine() {
  const answer = text => {
    const task = (text.match(/^TASK: (\S+)/m) || [])[1] || '';
    const input = JSON.parse(text.slice(text.indexOf('INPUT:\n') + 7));
    (window.__aiLog ||= []).push({ task, input });
    const [kind, action] = task.split(':');
    const L = input.lines || [];
    switch (kind) {
      case 'rewrite':
        if (action === 'shorter') return { lines: L.slice(0, 2).map(l => 'Short: ' + l) };
        if (action === 'longer') return { lines: [...L, 'One more useful detail'] };
        return { lines: L.map(l => `[${action}] ${l}`) };
      case 'regenerate': return { lines: L.map(l => 'Fresh: ' + l) };
      case 'continue': return { lines: ['Next idea written by the helper'] };
      case 'outline': return { slides: [{ title: input.topic, points: ['A first look'] }, { title: 'What is ' + input.topic, points: ['Point one', 'Point two'] }, { title: 'Why it matters', points: ['A reason'] }] };
      case 'summarise': return { title: 'Summary deck', slides: [{ title: 'Main idea one', points: ['Fact A', 'Fact B'] }, { title: 'Main idea two', points: ['Fact C'] }] };
      case 'change':
        if (/timeline/i.test(input.request)) return { change: 'layout', layout: 'timeline' };
        if (/split/i.test(input.request)) return { change: 'split', first: L.slice(0, 2), second: [L[0] + ' (part 2)', ...L.slice(2)] };
        return { change: 'none', reply: 'I can only change the layout or split a slide.' };
      case 'style': return /ocean/i.test(input.style) ? { theme: 'ocean' } : { theme: 'custom', background: '#101820', text: '#F2AA4C', accent: '#F2AA4C', titleFont: 'Lexend', bodyFont: 'Atkinson Hyperlegible' };
      case 'notes': return { notes: input.slides.map(s => ({ n: s.n, text: 'Say: ' + (s.lines[0] || 'hello') })) };
      case 'questions': return { questions: [{ q: 'What is evaporation?', a: 'Water turning into vapour' }, { q: 'Where do clouds come from?', a: 'Condensation' }] };
      case 'vocab': return { cards: [{ term: 'Evaporation', meaning: 'Liquid to gas' }, { term: 'Condensation', meaning: 'Gas to liquid' }] };
      case 'exit': return { questions: ['Name one stage', 'What makes rain?', 'Draw the cycle'] };
      case 'student': return { lines: L.map(l => 'Easy: ' + l) };
      case 'review': return { findings: [{ slide: 2, kind: 'clarity', note: 'Say what “vapour” means.' }, { slide: 3, kind: 'order', note: 'This could come first.' }] };
      case 'alt': return { alt: 'A drawing of the water cycle' };
      case 'screenshot': return { slides: [{ title: 'From the picture', points: ['Line one', 'Line two'] }] };
    }
    return {};
  };
  window.__aiAnswer = answer;
  const mode = window.__engine || 'chrome';
  if (mode === 'chrome') {
    Object.defineProperty(window, 'LanguageModel', { configurable: true, writable: true, value: {
      availability: async () => localStorage.getItem('test:lm') || 'available',
      params: async () => ({ defaultTopK: 3, maxTopK: 8, defaultTemperature: 1, maxTemperature: 2 }),
      create: async (o = {}) => {
        (window.__aiSystem ||= []).push(o.initialPrompts?.[0]?.content || '');
        if (localStorage.getItem('test:lm') === 'downloadable') o.monitor?.({ addEventListener: (n, f) => { f({ loaded: 0.5 }); f({ loaded: 1 }); } });
        return {
          prompt: async msg => { const text = typeof msg === 'string' ? msg : msg[0].content[0].value; if (typeof msg !== 'string') window.__aiImage = msg[0].content[1].value instanceof Blob; return JSON.stringify(answer(text)); },
          destroy() {},
        };
      },
    } });
  } else {
    Object.defineProperty(window, 'LanguageModel', { configurable: true, writable: true, value: undefined });
    const gpu = mode === 'webllm' ? { requestAdapter: async () => ({ features: new Set(['shader-f16']) }) } : undefined;
    Object.defineProperty(Navigator.prototype, 'gpu', { configurable: true, get: () => gpu });
    window.__slidesWebLLM = {
      hasModelInCache: async () => localStorage.getItem('test:have') === '1',
      deleteModelAllInfoInCache: async () => { localStorage.removeItem('test:have'); window.__deleted = true; },
      CreateMLCEngine: async (id, { appConfig, initProgressCallback }) => {
        window.__webllm = { id, appConfig };
        for (const p of [0.1, 0.4, 0.8]) { initProgressCallback({ progress: p, text: 'Fetching' }); await new Promise(r => setTimeout(r, 150)); }
        localStorage.setItem('test:have', '1');
        return { unload: async () => {}, chat: { completions: { create: async ({ messages, response_format }) => { window.__schemaSent = !!response_format?.schema; return { choices: [{ message: { content: '```json\n' + JSON.stringify(answer(messages[1].content)) + '\n```' } }] }; } } } };
      },
    };
  }
}
async function setup(page, { on = true, mode = 'chrome', instr = '' } = {}) {
  await page.addInitScript(([on, mode, instr]) => {
    window.__engine = mode;
    if (on && !sessionStorage.getItem('test:set')) { localStorage.setItem('slides:ai', JSON.stringify({ on: true, instr })); sessionStorage.setItem('test:set', '1'); }
  }, [on, mode, instr]);
  await page.addInitScript(engine);
  const asked = [];
  page.on('request', r => asked.push(r.url()));
  return asked;
}
const onlyThisSite = asked => asked.filter(u => !/^(https?:\/\/localhost:5199\/|data:|blob:)/.test(u));

// A deck: a title slide, and two slides with a heading and points
async function deck(page) {
  await page.goto(URL);
  await page.click('.sl-gal-actions .sl-new');
  await page.fill('.sl-nd-name', 'Water cycle');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(stage(page).locator('.ProseMirror').first()).toBeFocused();
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Evaporation');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- Water warms up');
  await page.keyboard.press('Enter');
  await page.keyboard.type('It rises as vapour');
  await page.click('[data-a="add-slide"]');
  await page.keyboard.type('Condensation');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- Clouds form');
  await expect(strip(page)).toHaveCount(3);
  await strip(page).nth(1).click();
  await expect(stage(page)).toContainText('Evaporation');
}
async function ai(page, label) {
  await page.click('[data-a="ai"]');
  await page.locator('.sl-palette-list button', { hasText: label }).first().click();
}
const preview = page => page.locator('.sl-ai-preview-dialog');
async function apply(page) {
  await expect(preview(page)).toBeVisible();
  await preview(page).locator('.sl-ai-apply').click();
  await expect(preview(page)).toBeHidden();
}
const undo = page => page.click('.sl-undo');

test('AI helper: off by default — no button, no Summarise, no AI outline, nothing asked of the model', async ({ page }) => {
  const errors = watch(page);
  const asked = await setup(page, { on: false });
  await deck(page);
  await expect(page.locator('[data-a="ai"]')).toBeHidden();
  // +++ is just text
  await stage(page).locator('li').last().click();
  await page.keyboard.press('End');
  await page.keyboard.type(' +++');
  await expect(stage(page)).toContainText('vapour +++');
  await page.click('.sl-deck-more');
  await page.locator('.sl-menu button', { hasText: 'Add slides from text…' }).click();
  await expect(page.locator('.ps-text')).toBeVisible();
  await expect(page.locator('[data-mode="ai"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.ps-text')).toHaveCount(0);
  await page.click('.sl-back');
  await page.click('.sl-gal-actions .sl-wizard');
  await page.click('[data-type="topic"]');
  await expect(page.locator('.wz-ai')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // the settings: the switch is off
  await page.click('.sl-ai-open');
  await expect(page.locator('.sl-ai-switch')).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('.sl-ai-more')).toBeHidden();
  expect(await page.evaluate(() => window.__aiLog?.length || 0)).toBe(0);
  expect(asked.filter(u => /\/models\//.test(u))).toEqual([]);
  expect(onlyThisSite(asked)).toEqual([]);
  expect(errors).toEqual([]);
});

test('AI helper: turning it on shows the built-in AI and the editor button; standing instructions are used', async ({ page }) => {
  const errors = watch(page);
  await setup(page, { on: false });
  await page.goto(URL);
  await page.click('.sl-ai-open');
  await page.click('.sl-ai-switch');
  await expect(page.locator('.sl-ai-engine')).toContainText('built into this browser');
  await page.fill('.sl-ai-instr', 'My class is 4th grade.');
  await page.click('.sl-ai-dialog .sl-dialog-actions .sl-btn-primary');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('slides:ai')))).toEqual({ on: true, instr: 'My class is 4th grade.' });
  await page.click('.sl-gal-actions .sl-new');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(stage(page).locator('.ProseMirror').first()).toBeFocused();
  await page.keyboard.type('Plants');
  await expect(page.locator('[data-a="ai"]')).toBeVisible();
  await ai(page, 'Make it simpler');
  await apply(page);
  await expect(stage(page).locator('h1')).toHaveText('[simpler] Plants');
  expect((await page.evaluate(() => window.__aiSystem)).at(-1)).toContain('My class is 4th grade.');
  // turning it off hides the button again
  await page.click('.sl-deck-more');
  await page.locator('.sl-menu button', { hasText: 'AI helper…' }).click();
  await page.click('.sl-ai-switch');
  await page.click('.sl-ai-dialog .sl-dialog-actions .sl-btn-primary');
  await expect(page.locator('[data-a="ai"]')).toBeHidden();
  expect(errors).toEqual([]);
});

test('AI helper: every writing action is previewed, applied, flagged "check facts", and one Undo reverses it', async ({ page }) => {
  test.setTimeout(60000);
  const errors = watch(page);
  const asked = await setup(page);
  await deck(page);
  const before = await stage(page).innerText();
  for (const [action, label] of WRITING) {
    const text = action === 'translate' ? 'Translate into Spanish' : label;
    await ai(page, text);
    if (action === 'level') await page.locator('.sl-menu button', { hasText: 'Grade 6–8' }).click();
    await expect(preview(page).locator('.sl-ai-before')).toContainText('Water warms up');
    await expect(preview(page).locator('.sl-ai-check')).toContainText('Check facts before you teach');
    await apply(page);
    const after = { shorter: 'Short: Evaporation', longer: 'One more useful detail' }[action] || `[${action}] Evaporation`;
    await expect(stage(page)).toContainText(after);
    await expect(page.locator('.sl-ai-flag')).toBeVisible();
    await undo(page);
    await expect(stage(page)).not.toContainText(after);
    expect(await stage(page).innerText()).toBe(before);
    await expect(page.locator('.sl-ai-flag')).toBeHidden();
  }
  // the reading level asked for the grade chosen
  expect((await page.evaluate(() => window.__aiLog)).some(x => x.task === 'rewrite:level')).toBe(true);
  // the list stays a list
  await ai(page, 'Improve the writing');
  await apply(page);
  await expect(stage(page).locator('h2')).toHaveText('[improve] Evaporation');
  await expect(stage(page).locator('ul li')).toHaveCount(2);
  // checking the facts clears the flag (and that's undoable too)
  await page.click('.sl-ai-checked');
  await expect(page.locator('.sl-ai-flag')).toBeHidden();
  // Discard changes nothing
  await ai(page, 'Make it shorter');
  await preview(page).locator('.sl-btn', { hasText: 'Discard' }).click();
  await expect(stage(page)).not.toContainText('Short:');
  expect(onlyThisSite(asked)).toEqual([]);
  expect(errors).toEqual([]);
});

test('AI helper: new words, +++ to keep writing, say it in words (timeline, split), describe a style', async ({ page }) => {
  test.setTimeout(60000);
  const errors = watch(page);
  const asked = await setup(page);
  await deck(page);
  // regenerate: same layout, same theme, new words
  await ai(page, 'New words for this slide');
  await apply(page);
  await expect(stage(page).locator('h2')).toHaveText('Fresh: Evaporation');
  await expect(stage(page).locator('ul li')).toHaveCount(2);
  await undo(page);
  await expect(stage(page).locator('h2')).toHaveText('Evaporation');
  // +++ at the end of a line
  await stage(page).locator('li').last().click();
  await page.keyboard.press('End');
  await page.keyboard.type('+++');
  await expect(preview(page)).toBeVisible();
  await expect(preview(page).locator('.sl-ai-after')).toContainText('Next idea written by the helper');
  await apply(page);
  await expect(stage(page).locator('ul li')).toHaveCount(3);
  await expect(stage(page)).not.toContainText('+++');
  await undo(page);
  await expect(stage(page).locator('ul li')).toHaveCount(2);
  await expect(stage(page)).not.toContainText('Next idea');
  // "make this a timeline" → the layout changes
  await ai(page, 'Say what to change');
  await page.fill('.sl-dialog input', 'make this a timeline');
  await page.keyboard.press('Enter');
  await expect(preview(page)).toContainText('Timeline');
  await expect(preview(page).locator('.sl-thumb')).toHaveCount(1);
  await apply(page);
  await expect(stage(page)).toHaveClass(/l-timeline|timeline/);
  await undo(page);
  await expect(stage(page)).not.toHaveClass(/timeline/);
  // "split into two slides" → two slides
  await ai(page, 'Say what to change');
  await page.fill('.sl-dialog input', 'split into two slides');
  await page.keyboard.press('Enter');
  await expect(preview(page).locator('.sl-ai-change')).toHaveCount(2);
  await apply(page);
  await expect(strip(page)).toHaveCount(4);
  await expect(strip(page).nth(2)).toContainText('Evaporation (part 2)');
  await undo(page);
  await expect(strip(page)).toHaveCount(3);
  // something it can't do: an answer, no change
  await ai(page, 'Say what to change');
  await page.fill('.sl-dialog input', 'add a video');
  await page.keyboard.press('Enter');
  await expect(preview(page)).toContainText('I can only change the layout');
  await preview(page).locator('.sl-btn-primary').click();
  // describe a style → a theme, then a custom one that's still readable
  await ai(page, 'Describe a style');
  await page.fill('.sl-dialog input', 'calm ocean colours');
  await page.keyboard.press('Enter');
  await expect(preview(page)).toContainText('Ocean');
  await apply(page);
  await expect(stage(page)).toHaveClass(/theme-ocean/);
  await ai(page, 'Describe a style');
  await page.fill('.sl-dialog input', 'gold on black, easy to read');
  await page.keyboard.press('Enter');
  await apply(page);
  await expect(stage(page)).toHaveClass(/theme-custom/);
  await undo(page);
  await expect(stage(page)).toHaveClass(/theme-ocean/);
  await undo(page);
  await expect(stage(page)).toHaveClass(/theme-paper/);
  expect(onlyThisSite(asked)).toEqual([]);
  expect(errors).toEqual([]);
});

test('AI helper: teaching extras — notes, review questions, vocabulary cards, exit ticket, a student version', async ({ page }) => {
  test.setTimeout(60000);
  const errors = watch(page);
  const asked = await setup(page);
  await deck(page);
  await page.click('[data-a="notes"]');
  // notes for this slide
  await ai(page, 'Speaker notes for this slide');
  await apply(page);
  await expect(page.locator('.sl-notes-text')).toHaveValue('Say: Evaporation');
  await undo(page);
  await expect(page.locator('.sl-notes-text')).toHaveValue('');
  // notes for every slide: one change each, one Undo for all
  await ai(page, 'Speaker notes for every slide');
  await expect(preview(page).locator('.sl-ai-change')).toHaveCount(3);
  await preview(page).locator('input[data-i="0"]').uncheck();      // not the title slide
  await apply(page);
  await strip(page).nth(2).click();
  await expect(page.locator('.sl-notes-text')).toHaveValue('Say: Condensation');
  await strip(page).nth(0).click();
  await expect(page.locator('.sl-notes-text')).toHaveValue('');
  await undo(page);
  await strip(page).nth(2).click();
  await expect(page.locator('.sl-notes-text')).toHaveValue('');
  // review questions: a new slide, answers in its notes
  await ai(page, 'Review questions');
  await expect(preview(page).locator('.sl-thumb')).toHaveCount(1);
  await apply(page);
  await expect(strip(page)).toHaveCount(4);
  await expect(stage(page)).toContainText('What is evaporation?');
  await expect(page.locator('.sl-notes-text')).toHaveValue(/Water turning into vapour/);
  await undo(page);
  await expect(strip(page)).toHaveCount(3);
  // vocabulary cards: a flashcards block
  await ai(page, 'Vocabulary cards');
  await apply(page);
  await expect(strip(page)).toHaveCount(4);
  await expect(stage(page).locator('.sl-cards')).toBeVisible();
  await expect(stage(page)).toContainText('Evaporation');
  await undo(page);
  // exit ticket: three questions and a timer
  await ai(page, 'Exit ticket');
  await apply(page);
  await expect(stage(page)).toContainText('What makes rain?');
  await expect(stage(page).locator('ol li')).toHaveCount(3);
  await undo(page);
  await expect(strip(page)).toHaveCount(3);
  // a student version: a copy opens with the changes; this deck stays as it was
  await strip(page).nth(2).click();
  await page.fill('.sl-notes-text', 'Answer: clouds');
  await ai(page, 'Student version');
  await expect(preview(page)).toContainText('a copy of the deck');
  await preview(page).locator('.sl-ai-apply').click();
  await expect(page.locator('.sl-deck-title')).toHaveValue('Water cycle (student version)');
  await expect(stage(page)).toContainText('Easy:');
  await strip(page).nth(2).click();
  await expect(page.locator('.sl-notes-text')).toHaveValue('');
  await undo(page);
  await expect(stage(page)).not.toContainText('Easy:');
  await expect(page.locator('.sl-notes-text')).toHaveValue('Answer: clouds');
  await page.click('.sl-back');
  await expect(page.locator('.sl-card')).toHaveCount(2);
  expect(onlyThisSite(asked)).toEqual([]);
  expect(errors).toEqual([]);
});

test('AI helper: deck review finds problems and its fix is a previewed change', async ({ page }) => {
  const errors = watch(page);
  await setup(page);
  await deck(page);
  await ai(page, 'Review the deck');
  const dlg = page.locator('.sl-ai-review');
  await expect(dlg.locator('li')).toHaveCount(2);
  await expect(dlg).toContainText('Slide 2 · Clarity');
  await expect(dlg).toContainText('Slide 3 · Order');
  await expect(dlg.locator('li').nth(1).locator('[data-fix]')).toHaveCount(0);      // order: advice only
  await dlg.locator('[data-go="1"]').click();
  await expect(strip(page).nth(2)).toHaveAttribute('aria-current', 'true');
  await ai(page, 'Review the deck');
  await page.locator('.sl-ai-review [data-fix="0"]').click();
  await apply(page);
  await expect(stage(page).locator('h2')).toHaveText('[improve] Evaporation');
  await undo(page);
  await expect(stage(page).locator('h2')).toHaveText('Evaporation');
  expect(errors).toEqual([]);
});

test('AI helper: alt text and slides from a screenshot (built-in AI reads pictures)', async ({ page }) => {
  const errors = watch(page);
  await setup(page);
  await deck(page);
  const chooser = page.waitForEvent('filechooser');
  await page.click('[data-a="add-image"]');
  await (await chooser).setFiles({ name: 'cycle.png', mimeType: 'image/png', buffer: PNG });
  await stage(page).locator('img').first().click();
  await ai(page, 'Alt text for this picture');
  await expect(preview(page).locator('.sl-ai-after')).toContainText('A drawing of the water cycle');
  await apply(page);
  expect(await page.evaluate(() => window.__aiImage)).toBe(true);
  await expect(stage(page).locator('img').first()).toHaveAttribute('alt', 'A drawing of the water cycle');
  await undo(page);
  await expect(stage(page).locator('img').first()).toHaveAttribute('alt', '');
  const c2 = page.waitForEvent('filechooser');
  await ai(page, 'Slides from a screenshot');
  await (await c2).setFiles({ name: 'shot.png', mimeType: 'image/png', buffer: PNG });
  await apply(page);
  await expect(strip(page)).toHaveCount(4);
  await expect(stage(page)).toContainText('From the picture');
  await undo(page);
  await expect(strip(page)).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('AI helper: the wizard outline from a topic, and pasted text summarised', async ({ page }) => {
  const errors = watch(page);
  const asked = await setup(page);
  await page.goto(URL);
  await page.click('.sl-gal-actions .sl-wizard');
  await page.click('[data-type="topic"]');
  await page.fill('.wz-topic', 'Volcanoes');
  await page.locator('[data-k="grade"][data-v="3-5"]').click();
  await expect(page.locator('.wz-ai input')).toBeChecked();
  await page.click('.wz-next');
  await expect(page.locator('.wz-outline')).toHaveValue(/What is Volcanoes\n  Point one\n  Point two/);
  await expect(page.locator('.sl-wiz .sl-ai-check')).toBeVisible();
  const ask = (await page.evaluate(() => window.__aiLog)).find(x => x.task === 'outline');
  expect(ask.input.topic).toBe('Volcanoes');
  await page.click('.wz-next');
  await expect(strip(page)).toHaveCount(3);
  await expect(page.locator('.sl-ai-flag')).toBeVisible();
  // paste in text → Summarise → the slides shown → made; Undo takes them out
  await page.click('.sl-deck-more');
  await page.locator('.sl-menu button', { hasText: 'Add slides from text…' }).click();
  await page.fill('.ps-text', 'A long essay about volcanoes. '.repeat(30));
  await page.click('[data-mode="ai"]');
  await expect(page.locator('.ps-make')).toHaveText('Summarise');
  await page.click('.ps-make');
  await expect(page.locator('.ps-ai-list li')).toHaveCount(2);
  await expect(page.locator('.ps-ai .sl-ai-check')).toBeVisible();
  await page.click('.ps-make');
  await expect(strip(page)).toHaveCount(5);
  await expect(stage(page)).toContainText('Main idea one');
  await undo(page);
  await expect(strip(page)).toHaveCount(3);
  // off: the wizard's own outline, as before
  await page.click('.sl-back');
  await page.click('.sl-gal-actions .sl-wizard');
  await page.click('[data-type="topic"]');
  await page.fill('.wz-topic', 'Rivers');
  await page.locator('.wz-ai input').uncheck();
  await page.click('.wz-next');
  await expect(page.locator('.wz-outline')).not.toHaveValue(/Point one/);
  await expect(page.locator('.sl-wiz .sl-ai-check')).toHaveCount(0);
  expect(onlyThisSite(asked)).toEqual([]);
  expect(errors).toEqual([]);
});

test('AI helper: the downloaded model — download with progress, from classmap.dev/models only, then Delete', async ({ page }) => {
  const errors = watch(page);
  const asked = await setup(page, { on: false, mode: 'webllm' });
  await page.goto(URL);
  await page.click('.sl-ai-open');
  await page.click('.sl-ai-switch');
  await expect(page.locator('.sl-ai-engine')).toContainText('about 1 GB');
  await expect(page.locator('.sl-ai-del')).toBeHidden();
  await page.click('.sl-ai-get');
  await expect(page.locator('.sl-ai-progress')).toBeVisible();
  await expect(page.locator('.sl-ai-progress span')).toHaveText(/\d+%/);
  await expect(page.locator('.sl-ai-del')).toBeVisible();
  await expect(page.locator('.sl-ai-engine')).toContainText('is on this device');
  // the model's addresses are all on this site, under /models/
  const cfg = await page.evaluate(() => window.__webllm);
  expect(cfg.id).toBe('Qwen3-1.7B-q4f16_1-MLC');
  const m = cfg.appConfig.model_list[0];
  expect(m.model).toBe('http://localhost:5199/models/qwen3-1.7b/resolve/main/');
  expect(m.model_lib).toBe('http://localhost:5199/models/lib/Qwen3-1.7B-q4f16_1_cs1k-webgpu.wasm');
  expect(m.model_lib.match(/[^/]+$/)[0]).toBe('Qwen3-1.7B-q4f16_1_cs1k-webgpu.wasm');
  await page.click('.sl-ai-dialog .sl-dialog-actions .sl-btn-primary');
  // it works through the same proposals; pictures need the built-in AI, so those are hidden
  await page.click('.sl-gal-actions .sl-new');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(stage(page).locator('.ProseMirror').first()).toBeFocused();
  await page.keyboard.type('Rocks');
  await page.click('[data-a="ai"]');
  await expect(page.locator('.sl-palette-list button', { hasText: 'Slides from a screenshot' })).toHaveCount(0);
  await page.locator('.sl-palette-list button', { hasText: 'Fix spelling and grammar' }).click();
  await apply(page);
  await expect(stage(page).locator('h1')).toHaveText('[fix] Rocks');
  expect(await page.evaluate(() => window.__schemaSent)).toBe(true);
  await undo(page);
  await expect(stage(page).locator('h1')).toHaveText('Rocks');
  // Delete
  await page.click('.sl-deck-more');
  await page.locator('.sl-menu button', { hasText: 'AI helper…' }).click();
  await page.click('.sl-ai-del');
  await page.locator('.sl-dialog .sl-btn-danger').click();
  await expect(page.locator('.sl-ai-get')).toBeVisible();
  expect(await page.evaluate(() => window.__deleted)).toBe(true);
  expect(onlyThisSite(asked)).toEqual([]);
  expect(errors).toEqual([]);
});

test('AI helper: a browser that can’t run it says so, and shows no AI buttons', async ({ page }) => {
  const errors = watch(page);
  await setup(page, { mode: 'none' });
  await page.goto(URL);
  await page.click('.sl-ai-open');
  await expect(page.locator('.sl-ai-engine')).toContainText('can’t run the helper');
  await expect(page.locator('.sl-ai-get')).toBeHidden();
  await page.click('.sl-ai-dialog .sl-dialog-actions .sl-btn-primary');
  await page.click('.sl-gal-actions .sl-new');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('[data-a="ai"]')).toBeHidden();
  expect(errors).toEqual([]);
});

test('AI helper: classmap.dev/models passes on only the pinned model files', async ({ request }) => {
  const HF = 'https://huggingface.co/mlc-ai/Qwen3-1.7B-q4f16_1-MLC/resolve/80b3abcec6c3b3f5355dc0cc99cc4fb578f192bc/';
  expect(modelUpstream('/models/qwen3-1.7b/resolve/main/mlc-chat-config.json')).toBe(HF + 'mlc-chat-config.json');
  expect(modelUpstream('/models/qwen3-1.7b/resolve/main/params_shard_0.bin')).toBe(HF + 'params_shard_0.bin');
  expect(modelUpstream('/models/qwen3-1.7b/resolve/main/params_shard_29.bin')).toBe(HF + 'params_shard_29.bin');
  expect(modelUpstream('/models/lib/Qwen3-1.7B-q4f16_1_cs1k-webgpu.wasm')).toMatch(/^https:\/\/raw\.githubusercontent\.com\/mlc-ai\/binary-mlc-llm-libs\/main\/web-llm-models\/v0_2_84\/base\//);
  for (const bad of ['/models/qwen3-1.7b/resolve/main/params_shard_30.bin', '/models/qwen3-1.7b/resolve/main/params_shard_01.bin', '/models/qwen3-1.7b/resolve/main/../secret',
    '/models/qwen3-1.7b/resolve/main/model.safetensors', '/models/lib/other.wasm', '/models/onnx-community/Qwen3.5-0.8B-ONNX-OPT/resolve/main/config.json', '/models/', '/models/qwen3-1.7b/resolve/dev/tokenizer.json']) {
    expect(modelUpstream(bad), bad).toBeNull();
  }
  // the Worker itself: unknown files are 404, and only GET or HEAD
  expect((await request.get('http://127.0.0.1:8799/models/qwen3-1.7b/resolve/main/evil.bin')).status()).toBe(404);
  expect((await request.get('http://127.0.0.1:8799/models/lib/other.wasm')).status()).toBe(404);
  expect((await request.post('http://127.0.0.1:8799/models/qwen3-1.7b/resolve/main/tokenizer.json')).status()).toBe(405);
  // the offline worker leaves the model to WebLLM's own cache
  expect(readFileSync(new globalThis.URL('../public/sw.js', import.meta.url), 'utf8')).toContain("url.pathname.startsWith('/models/')");
});

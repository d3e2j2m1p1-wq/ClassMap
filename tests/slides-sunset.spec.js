// Slides is retiring (Dec 2026), the way Pixel did. It's no longer listed anywhere (home page, Apps page,
// the apps menu, the guides, the sitemap, search engines); the other apps no longer send to it (Send to
// Slides in Notes, Library, Seating and Pixel; Library's Book talk slides); From ClassMap offers it only on
// a device that already has decks; and Slides itself says it's leaving, with one button that downloads
// every deck as a PowerPoint file in a zip. This file runs on every deploy (the other Slides tests only with -Full).
import { test, expect } from '@playwright/test';
import JSZip from 'jszip';
import fs from 'node:fs';

function watch(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
const lang = (page, l) => page.addInitScript(l => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('cm-lang', l); localStorage.setItem('cm-welcome-seen', '1'); localStorage.setItem('cm-notes-setup-done', '1'); } }, l);

// three decks: one loose, one in a folder, and a template of your own
async function makeDecks(page) {
  await page.goto('/slides/');
  await page.evaluate(async () => {
    const { newDeck, contentSlide } = await import('/src/slides/model.js');
    const { saveDeck } = await import('/src/slides/store.js');
    const a = newDeck({ title: 'Fractions' });
    a.slides.push(contentSlide());
    await saveDeck(a);
    const b = newDeck({ title: 'Volcanoes' });
    b.folder = 'Science';
    await saveDeck(b);
    const c = newDeck({ title: 'Exit ticket' });
    c.template = true;
    await saveDeck(c);
  });
}

test('Slides says it is leaving, and "Download all my decks" gives every deck as a PowerPoint file', async ({ page }) => {
  test.setTimeout(60000);
  const errors = watch(page);
  await lang(page, 'en');
  await makeDecks(page);
  await page.reload();
  const note = page.locator('.sl-sunset');
  await expect(note).toContainText('Slides is leaving ClassMap');
  await expect(note).toContainText('Download your decks to keep them');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 45000 }), note.locator('.sl-dl-all').click()]);
  expect(dl.suggestedFilename()).toMatch(/^classmap-slides-decks-\d{4}-\d\d-\d\d\.zip$/);
  const zip = await JSZip.loadAsync(fs.readFileSync(await dl.path()));
  const names = Object.keys(zip.files).filter(n => !zip.files[n].dir).sort();
  expect(names).toEqual(['Fractions.pptx', 'Science/Volcanoes.pptx', 'Templates/Exit ticket.pptx']);
  // each one is a real PowerPoint file, with every slide
  const pptx = await JSZip.loadAsync(await zip.file('Fractions.pptx').async('uint8array'));
  expect(pptx.file('ppt/presentation.xml')).toBeTruthy();
  expect(Object.keys(pptx.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))).toHaveLength(2);
  await expect(page.locator('.sl-toast').filter({ hasText: 'Your decks are downloaded.' })).toBeVisible();
  await expect(note.locator('.sl-dl-all')).toHaveText('Download all my decks');
  expect(errors).toEqual([]);
});

test('in Spanish, and with no decks yet', async ({ page }) => {
  const errors = watch(page);
  await lang(page, 'es');
  await page.goto('/slides/');
  const note = page.locator('.sl-sunset');
  await expect(note).toContainText('Diapositivas se va de ClassMap');
  await expect(note.locator('.sl-dl-all')).toHaveText('Descargar todas mis presentaciones');
  await note.locator('.sl-dl-all').click();
  await expect(page.locator('.sl-toast').filter({ hasText: 'No hay presentaciones en este dispositivo.' })).toBeVisible();
  expect(await page.evaluate(() => [...(window.__slidesMissing || [])])).toEqual([]);
  expect(errors).toEqual([]);
});

test('no longer listed: the home page, the Apps page, the apps menu, the guides, the sitemap', async ({ page, request }) => {
  await lang(page, 'en');
  await page.goto('/');
  await expect(page.locator('#slides')).toHaveCount(0);
  await expect(page.locator('a[href*="slides/"]')).toHaveCount(0);
  await expect(page).toHaveTitle(/^Free Seating Chart Maker, Notes and a Classroom Library — ClassMap$/);
  await expect(page.locator('#p0-title')).toHaveText('Three free tools. One promise.');
  await page.goto('/apps/');
  await expect(page.locator('#slides')).toHaveCount(0);
  await expect(page.locator('.apps-grid .ac')).toHaveCount(3);
  await page.goto('/app/');
  await page.waitForFunction(() => window.__classmapStarted);
  await expect(page.locator('#cmBar .cm-bar-apps a')).toHaveText(['Seating charts', 'Notes', 'Library']);
  await page.goto('/guides/');
  await expect(page.locator('a[href*="classmap-slides"]')).toHaveCount(0);
  // the guide is still there for people who use Slides, with the notice, and kept out of search
  await page.goto('/guides/classmap-slides/');
  await expect(page.locator('.doc .notice')).toContainText('Slides is leaving ClassMap');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  const map = await (await request.get('/sitemap.xml')).text();
  expect(map).not.toContain('/slides/');
  expect(map).not.toContain('classmap-slides');
  expect(map).not.toContain('/pixel/');
});

test('nothing sends to Slides any more, and From ClassMap offers it only where there are decks', async ({ page }) => {
  test.setTimeout(60000);
  const errors = watch(page);
  await lang(page, 'en');
  // Notes: a page's ⋯ menu
  await page.goto('/notes/');
  await page.waitForFunction(() => window.__notes);
  await page.locator('.nt-bar-input').fill('Plans');
  await page.locator('.nt-bar-input').press('Enter');
  await expect(page.locator('.nt-page-screen')).toBeVisible();
  await page.locator('.nt-page-more').click();
  await expect(page.locator('.nt-menu')).toContainText('Add from ClassMap…');
  await expect(page.locator('.nt-menu')).not.toContainText('Slides');
  await page.keyboard.press('Escape');
  // From ClassMap (in Notes): no Slides tab on a device with no decks
  const tabs = async () => {
    await page.locator('.nt-page-more').click();
    await page.locator('.nt-menu button', { hasText: 'Add from ClassMap…' }).click();
    await expect(page.locator('.cm-grab [role="tab"]').first()).toBeVisible();
    const list = (await page.locator('.cm-grab [role="tab"]').allTextContents()).map(s => s.trim());
    await page.locator('.cm-grab-x').click();
    return list;
  };
  expect(await tabs()).not.toContain('Slides');
  await page.evaluate(async () => {
    const { newDeck } = await import('/src/slides/model.js');
    const { saveDeck } = await import('/src/slides/store.js');
    await saveDeck(newDeck({ title: 'Old deck' }));
  });
  expect(await tabs()).toContain('Slides');
  // (Seating, Library and Pixel offering Notes only: tests/catalog.spec.js)
  expect(errors).toEqual([]);
});

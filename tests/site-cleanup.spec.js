// The site after Slides and Pixel retired: no page people are pointed to mentions them (in English or
// Spanish), the home page's panels are numbered 01 to 04, the footers name the three apps, and the privacy
// policy keeps Slides in one section near the end, for the people who still use it until it's taken down.
import { test, expect } from '@playwright/test';

const PAGES = ['/', '/apps/', '/guides/', '/contact/', '/seating-chart-maker/', '/guides/classmap-notes/', '/guides/classmap-library/', '/guides/how-to-make-a-seating-chart/', '/app/', '/notes/', '/library/'];
const visibleText = page => page.evaluate(() => {
  const out = [];
  const walk = n => {
    for (const k of n.childNodes) {
      if (k.nodeType === 3) { const s = k.textContent.trim(); if (s) out.push(s); }
      else if (k.nodeType === 1 && !['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(k.tagName)) {
        for (const a of ['aria-label', 'title', 'placeholder', 'alt']) if (k.getAttribute(a)) out.push(k.getAttribute(a));
        walk(k);
      }
    }
  };
  walk(document.body);
  out.push(document.title, document.querySelector('meta[name="description"]')?.content || '');
  return out.join('\n');
});

for (const lang of ['en', 'es']) {
  test(`no page people are pointed to mentions Slides, Pixel or the old Notes (${lang})`, async ({ page }) => {
    test.setTimeout(90000);
    await page.addInitScript(l => { localStorage.setItem('cm-lang', l); localStorage.setItem('cm-welcome-seen', '1'); localStorage.setItem('cm-notes-setup-done', '1'); }, lang);
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForLoadState('networkidle').catch(() => {});
      const text = await visibleText(page);
      expect(text, path).not.toMatch(/\b(slides|diapositivas|pixel|affine|edgeless|kanban)\b/i);
      expect(text, path).not.toMatch(/\b(five|four|cinco|cuatro) (free )?(tools|apps|herramientas)\b/i);
    }
  });
}

test('the home page: three tools, panels numbered 01 to 04, and footers that name the three apps', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('cm-lang', 'en'); localStorage.setItem('cm-welcome-seen', '1'); });
  await page.goto('/');
  await expect(page.locator('#p0-title')).toHaveText('Three free tools. One promise.');
  const tags = await page.locator('.pn-tag').allTextContents();
  expect(tags.map(s => (s.match(/\d\d/) || [''])[0]).filter(Boolean)).toEqual(['01', '02', '03', '04']);
  await expect(page.locator('footer [data-t="footAbout"]')).toHaveText('ClassMap is a set of free tools for anyone: seating charts, notes with a live whiteboard, and a library.');
  await expect(page.locator('#fApps ~ a')).toHaveText(['Seating charts', 'Notes', 'Library']);
  await page.goto('/apps/');
  await expect(page.locator('footer a[href="../seating-chart-maker/"]')).toHaveText('Free seating chart maker');
  await expect(page.locator('#fApps ~ a')).toHaveText(['Seating charts', 'Notes', 'Library']);
});

test('the privacy policy: Slides in one section near the end, no Send to Slides and no Pixel', async ({ page }) => {
  for (const [path, h] of [['/privacy/', 'ClassMap Slides (leaving ClassMap)'], ['/es/privacidad/', 'ClassMap Slides (se va de ClassMap)']]) {
    await page.goto(path);
    const heads = await page.locator('.doc h2').allTextContents();
    const at = heads.indexOf(h);
    expect(at, path).toBeGreaterThan(heads.findIndex(t => /ClassMap Notes/.test(t)));    // after the apps people use
    expect(heads.filter(t => /Slides/.test(t))).toEqual([h]);                              // its parts are under it
    await expect(page.locator('#slides ~ h3').first()).toContainText('ClassMap Slides');
    const text = await page.locator('main').textContent();
    expect(text).not.toMatch(/Send to Slides|Enviar a Slides|Pixel/);
  }
  await page.goto('/privacy/');
  await expect(page.locator('.doc-date')).toHaveText('Effective January 1, 2027');
  await expect(page.locator('#ai-helper')).toHaveCount(1);        // the Slides guide links to it
});

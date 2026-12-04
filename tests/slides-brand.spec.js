// ClassMap Slides 16: ready-made templates, brand kits, and one slide per spreadsheet row
import { test, expect } from '@playwright/test';
import JSZip from 'jszip';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };
const saved = (page, id) => page.evaluate(async id => (await (await import('/src/slides/store.js')).loadDeck(id)), id);
const deckId = page => page.evaluate(() => location.hash.split('/').pop());
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAADwAAAAoCAIAAAAt2Q6oAAAARklEQVR42u3OQQ0AIAwAsYEnDBAeaJhz3KBijyU9AZeOdzNqWvsUnWc0DBoaGhoaGhoaGhoaGhoaGhoaGhoaGhoaGhq6Tx/M3AKGxy307AAAAABJRU5ErkJggg==', 'base64');
const words = (d, n = 0) => JSON.stringify(d.slides[n].blocks.map(b => b.doc).filter(Boolean)).match(/"text":"[^"]*"/g).map(x => x.slice(8, -1));

async function gallery(page) {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
}
async function fromTemplate(page, id) {
  await page.click('.sl-gal-actions .sl-new');
  await page.click('[data-way="templates"]');
  await page.locator(`.sl-tpl-card[data-tpl="${id}"]`).click();
  await expect(page.locator('#editor')).toBeVisible();
  return deckId(page);
}

test('templates: each one has a picture; a certificate opens at its size, ready for {{name}}', async ({ page }) => {
  const errors = watch(page);
  await gallery(page);
  await page.click('.sl-gal-actions .sl-new');
  await page.click('[data-way="templates"]');
  const cards = page.locator('.sl-tpl-card');
  await expect(cards).toHaveCount(18);
  await expect(page.locator('.sl-tpl-card .sl-thumb')).toHaveCount(18);
  await page.locator('.sl-tpl-card[data-tpl="certificate"]').click();
  await expect(page.locator('#editor')).toBeVisible();
  const d = await saved(page, await deckId(page));
  expect(d.title).toBe('Certificate');
  expect(d.format).toBe('custom');
  expect(d.size).toMatchObject({ pw: 11, ph: 8.5, unit: 'in' });
  expect(d.slides[0].free).toBe(true);
  expect(words(d)).toEqual(expect.arrayContaining(['{{name}}', 'for {{reason}}', 'Certificate of achievement']));
  // a lesson: six slides in layouts
  await page.goto(URL);
  const lid = await fromTemplate(page, 'lesson');
  const l = await saved(page, lid);
  expect(l.slides).toHaveLength(6);
  expect(l.slides.map(s => s.layout || 'stack')).toEqual(['title', 'agenda', 'stack', 'two', 'steps', 'stack']);
  expect(l.slides[5].notes).toBe('Collect these at the door.');
  expect(errors).toEqual([]);
});

test('brand kits: make one with colours, fonts and a logo; use it on a deck; its colours in the Style panel; it starts new decks', async ({ page }) => {
  const errors = watch(page);
  await gallery(page);
  const id = await fromTemplate(page, 'event');
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Brand kits…' }).click();
  const dlg = page.locator('.sl-kits-dialog');
  await expect(dlg).toContainText('No brand kits yet.');
  await dlg.getByRole('button', { name: 'New brand kit' }).click();
  await dlg.locator('.kt-name').fill('Lincoln Elementary');
  await dlg.locator('[data-ci="0"][type="color"]').fill('#1b4d8c');
  await dlg.locator('[data-ci="1"][type="color"]').fill('#f2a900');
  await dlg.getByRole('button', { name: '+ Colour' }).click();
  await expect(dlg.locator('input[type="color"]')).toHaveCount(4);
  await dlg.locator('.kt-fh').selectOption('Montserrat');
  await dlg.locator('.kt-fb').selectOption('Lato');
  const chooser = page.waitForEvent('filechooser');
  await dlg.getByRole('button', { name: 'Add a logo' }).click();
  await (await chooser).setFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
  await expect(dlg.locator('.sl-kit-logo img')).toHaveAttribute('src', /^blob:/);
  await dlg.locator('.kt-def').check();
  await expect(dlg.locator('.sl-kit-preview b')).toHaveText('Lincoln Elementary');
  await dlg.getByRole('button', { name: 'Save the kit' }).click();
  await expect(dlg.locator('.sl-kit-list li')).toHaveCount(1);
  await expect(dlg.locator('.sl-kit-list li')).toContainText('Starts new decks');
  await dlg.getByRole('button', { name: 'Use on this deck' }).click();
  await expect(page.locator('.sl-toast').last()).toContainText('Using “Lincoln Elementary”');
  await page.waitForTimeout(900);
  const d = await saved(page, id);
  expect(d.theme).toBe('custom');
  expect(d.brand.colors.slice(0, 2)).toEqual(['#1B4D8C', '#F2A900']);
  expect(d.customTheme.fontH).toContain('Montserrat');
  expect(d.customTheme.fontB).toContain('Lato');
  expect(d.customTheme.logo).toMatch(/^[0-9a-f]{32}$/);
  expect(d.customTheme.logoPos).toBe('br');
  await expect(page.locator('.sl-stage .sl-logo')).toBeVisible();
  // the kit's colours show in the Style panel, and work
  await page.locator('.sl-stage .sl-shape').first().click();
  await page.click('[data-a="style"]');
  const brand = page.locator('.sl-style-panel .sl-st-brand').first();
  await expect(brand.locator('button')).toHaveCount(4);
  await brand.locator('button').first().click();
  await page.waitForTimeout(900);
  const sh = (await saved(page, id)).slides[0].blocks.find(b => b.type === 'shape');
  expect(JSON.stringify(sh.style || {})).toContain('#1B4D8C');
  // the logo goes with the deck in a backup
  expect(await page.evaluate(async id => { const { deckAssets } = await import('/src/slides/model.js'); return deckAssets(await (await import('/src/slides/store.js')).loadDeck(id)).length; }, id)).toBeGreaterThanOrEqual(1);
  // a new blank deck starts with the kit
  await page.goto(URL);
  await page.click('.sl-gal-actions .sl-new');
  await expect(page.locator('.sl-nd-kit')).toBeChecked();
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.locator('#editor')).toBeVisible();
  const nd = await saved(page, await deckId(page));
  expect(nd.brand?.name).toBe('Lincoln Elementary');
  expect(errors).toEqual([]);
});

test('one slide per row: paste rows into a certificate; each row becomes its own slide', async ({ page }) => {
  const errors = watch(page);
  await gallery(page);
  const id = await fromTemplate(page, 'certificate');
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'One slide per row…' }).click();
  const dlg = page.locator('.sl-merge-dialog');
  await expect(dlg.locator('.sl-merge-fields')).toContainText('{{name}}');
  await expect(dlg.locator('.sl-merge-fields')).toContainText('{{reason}}');
  await dlg.locator('.mg-paste').fill('Name\tReason\nAna López\tkindness\n"Leo, Jr."\treading 20 books\nMai\thelping others');
  await expect(dlg.locator('.sl-merge-count')).toContainText('3 slides will be made');
  await expect(dlg.locator('[data-f="name"]')).toHaveValue('0');            // matched by name
  await expect(dlg.locator('[data-f="reason"]')).toHaveValue('1');
  await dlg.getByRole('button', { name: 'Make the slides' }).click();
  await expect(page.locator('.sl-toast').last()).toContainText('Made 3 slides');
  await page.waitForTimeout(900);
  const d = await saved(page, id);
  expect(d.slides).toHaveLength(3);                                          // the pattern slide is replaced
  expect(words(d, 0)).toEqual(expect.arrayContaining(['Ana López', 'for kindness']));
  expect(words(d, 1)).toEqual(expect.arrayContaining(['Leo, Jr.', 'for reading 20 books']));
  expect(new Set(d.slides.flatMap(s => s.blocks.map(b => b.id))).size).toBe(d.slides.reduce((n, s) => n + s.blocks.length, 0));   // every block its own id
  expect(errors).toEqual([]);
});

test('one slide per row: an Excel file into a new deck, keeping the pattern slide', async ({ page }) => {
  const errors = watch(page);
  await gallery(page);
  const id = await fromTemplate(page, 'nametag');
  // a small .xlsx: one sheet, shared strings, a number
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
  zip.file('xl/workbook.xml', '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Class" sheetId="1" r:id="rId1"/></sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="worksheet" Target="worksheets/class.xml"/></Relationships>');
  zip.file('xl/sharedStrings.xml', '<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>First name</t></si><si><t>Seat</t></si><si><t>Zoe</t></si><si><r><t>Sa</t></r><r><t>m</t></r></si></sst>');
  zip.file('xl/worksheets/class.xml', '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>4</v></c></row><row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3"><v>7</v></c></row></sheetData></worksheet>');
  const xlsx = await zip.generateAsync({ type: 'nodebuffer' });
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'One slide per row…' }).click();
  const dlg = page.locator('.sl-merge-dialog');
  const chooser = page.waitForEvent('filechooser');
  await dlg.getByRole('button', { name: 'Open a spreadsheet (Excel or CSV)' }).click();
  await (await chooser).setFiles({ name: 'class.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: xlsx });
  await expect(dlg.locator('.sl-merge-count')).toContainText('2 slides will be made');
  await expect(dlg.locator('[data-f="name"]')).toHaveValue('-1');           // "First name" isn't "name": choose it
  await dlg.locator('[data-f="name"]').selectOption({ label: 'First name' });
  await dlg.locator('[name="mg-where"][value="new"]').check();
  await dlg.locator('.mg-keep').check();
  await dlg.getByRole('button', { name: 'Make the slides' }).click();
  await expect(page.locator('.sl-toast').last()).toContainText('Made a deck with 2 slides');
  await expect.poll(() => deckId(page)).not.toBe(id);
  const d = await saved(page, await deckId(page));
  expect(d.title).toBe('Name tags (one per row)');
  expect(d.format).toBe('custom');
  expect(d.slides).toHaveLength(3);
  expect(words(d, 0)).toContain('{{name}}');
  expect(words(d, 1)).toContain('Zoe');
  expect(words(d, 2)).toContain('Sam');
  expect((await saved(page, id)).slides).toHaveLength(1);                   // the original deck is as it was
  expect(errors).toEqual([]);
});

test('reading spreadsheets: quotes, commas and semicolons; fields found anywhere in a slide', async ({ page }) => {
  await page.goto(URL);
  const r = await page.evaluate(async () => {
    const M = await import('/src/slides/merge.js');
    const { textBlock } = await import('/src/slides/model.js');
    const { docFromLines } = await import('/src/slides/pptx.js');
    const s = { id: 'x', notes: 'Say hi to {{ Name }}', blocks: [textBlock(docFromLines([{ kind: 'p', content: [{ type: 'text', text: 'Dear {{name}}, from {{teacher}}' }] }])), { id: 'i', type: 'image', asset: 'a', alt: 'Photo of {{name}}' }] };
    const filled = M.fillSlide(s, ['Ana', 'Ms. Ruiz'], { name: 0, teacher: 1 });
    return {
      csv: M.parseTable('a,b\n"x, y","say ""hi"""\n\n1,2'),
      semi: M.parseTable('a;b\n1;2'),
      fields: M.fieldsIn(s),
      text: filled.blocks[0].doc.content[0].content[0].text, alt: filled.blocks[1].alt, notes: filled.notes,
    };
  });
  expect(r.csv).toEqual([['a', 'b'], ['x, y', 'say "hi"'], ['1', '2']]);
  expect(r.semi).toEqual([['a', 'b'], ['1', '2']]);
  expect(r.fields).toEqual(['name', 'teacher']);
  expect(r.text).toBe('Dear Ana, from Ms. Ruiz');
  expect(r.alt).toBe('Photo of Ana');
  expect(r.notes).toBe('Say hi to Ana');
});

test('Spanish: templates in Spanish words, brand kits and one slide per row', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await gallery(page);
  const id = await fromTemplate(page, 'lesson');
  const d = await saved(page, id);
  expect(words(d)).toContain('La clase de hoy');
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Kits de marca…' }).click();
  await expect(page.locator('.sl-kits-dialog')).toContainText('Aún no hay kits de marca.');
  await page.keyboard.press('Escape');
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Una diapositiva por fila…' }).click();
  await expect(page.locator('.sl-merge-dialog')).toContainText('Esta diapositiva aún no tiene');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
});

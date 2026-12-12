// ClassMap Slides 18: formulas in tables, nine kinds of chart, charts that follow a table, data from a file
import { test, expect } from '@playwright/test';
import JSZip from 'jszip';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };
const stage = page => page.locator('.sl-stage');
const saved = (page, id) => page.evaluate(async id => (await (await import('/src/slides/store.js')).loadDeck(id)), id);
const deckId = page => page.evaluate(() => location.hash.split('/').pop());
const cell = (page, r, c) => stage(page).locator(`.sl-table [data-r="${r}"][data-c="${c}"]`);
const KINDS = ['bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'donut', 'scatter', 'number'];

async function newDeck(page, name = 'Scores') {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  await page.click('.sl-gal-actions .sl-new');
  await page.fill('.sl-nd-name', name);
  await page.click('.sl-format[data-f="slides16"]');
  await page.click('.sl-dialog .sl-btn-primary');
  await opened(page);
  return deckId(page);
}
// A new deck puts the cursor in its title 50 ms after it opens (main.js). Wait for that, or on a fast
// computer it lands in the middle of what the test types next (Insert's search, a table cell).
async function opened(page) {
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('.sl-stage .ProseMirror-focused')).toHaveCount(1);
}
async function insert(page, what) {
  await page.click('[data-a="insert"]');
  const q = page.locator('.sl-palette-q');
  await q.fill(what);
  await expect(page.locator('.sl-palette-list [role="option"]').first()).toBeVisible();
  await q.press('Enter');
  if (/^tab/.test(what)) await expect(cell(page, 0, 0)).toBeFocused();      // typing goes into the first cell
}
// a table of scores, typed cell by cell (Tab adds rows at the end)
async function scoreTable(page, extra = []) {
  await insert(page, 'table');
  const cells = ['Student', 'Test 1', 'Test 2', 'Ana', '80', '90', 'Ben', '70', '65', 'Cy', '95', '88', ...extra];
  for (const [i, v] of cells.entries()) { await page.keyboard.type(v); if (i < cells.length - 1) await page.keyboard.press('Tab'); }
}

test('the formula engine: maths, cell names, ranges, functions, Spanish names, and errors', async ({ page }) => {
  await page.goto(URL);
  const out = await page.evaluate(async () => {
    const { tableValues, autoSum, colName } = await import('/src/slides/formulas.js');
    const rows = [
      ['Name', 'Score', 'Bonus', 'Total', 'Result'],
      ['Ana', '80', '5', '=B2+C2', '=IF(D2>=70,"Pass","Try again")'],
      ['Ben', '60', '$3.50', '=B3+C3', '=SI(D3>=70;"Pass";"Try again")'],
      ['Cy', '45%', '', '=B4*100', '=IF(C4=0,0,B4/C4)'],
      ['All', '=SUMA(B2:B3)', '=ROUND(AVERAGE(D2:D4),1)', '=MEDIAN(D2:D4)', '=COUNT(B2:B4)'],
      ['Odd', '=B2/0', '=NOPE(1)', '=D6', '=E6+1'],
      ['More', '=2^3-(1+1)*3', '="Hi "&A2', '=MAX(B2:B5)', '=50%*B2'],
    ];
    const { shiftFormula } = await import('/src/slides/formulas.js');
    const shift = [shiftFormula('=SUM(B2:B4)', 'row', 4, 1, 4), shiftFormula('=SUM(B2:B4)*B1', 'row', 3, -1), shiftFormula('=B3', 'row', 2, -1), shiftFormula('=IF(C2>1,"A1 B2",D2)', 'col', 2, 1)];
    return { shift, v: tableValues(rows), sum: autoSum([['a', 'b'], ['1', '2'], ['3', '4'], ['', '']], 3, 1), col: colName(27) };
  });
  expect(out.v[1].slice(3)).toEqual(['85', 'Pass']);
  expect(out.v[2].slice(3)).toEqual(['63.5', 'Try again']);
  expect(out.v[3].slice(3)).toEqual(['45', '0']);              // 45% is 0.45; IF skips the side it doesn't need
  expect(out.v[4].slice(1)).toEqual(['140', '64.5', '63.5', '3']);
  expect(out.v[5].slice(1)).toEqual(['#DIV/0!', '#NAME?', '#CYCLE!', '#CYCLE!']);
  expect(out.v[6].slice(1)).toEqual(['2', 'Hi Ana', '140', '40']);
  expect(out.sum).toBe('=SUM(B2:B3)');
  expect(out.shift).toEqual(['=SUM(B2:B5)', '=SUM(B2:B3)*B1', '=#REF!', '=IF(D2>1,"A1 B2",E2)']);
  expect(out.col).toBe('AB');
});

test('formulas in a table: answers when resting, the formula while typing, Σ Sum, and the answers on the slide and in PowerPoint', async ({ page }) => {
  const errors = watch(page);
  const id = await newDeck(page);
  await scoreTable(page, ['Average', '=AVERAGE(B2:B4)', '=ROUND(AVERAGE(C2:C4),1)']);
  // leave the cell: the answer shows
  await cell(page, 1, 0).click();
  await expect(cell(page, 4, 1)).toHaveText('81.67');
  await expect(cell(page, 4, 2)).toHaveText('81');
  await expect(cell(page, 4, 1)).toHaveClass(/sl-fx/);
  // the toolbar names the cell you're in
  await expect(page.locator('.sl-tb-cell')).toHaveText('A2');
  // back in the cell, the formula shows; change it (Enter on the last row adds a row)
  await cell(page, 4, 1).click();
  await expect(page.locator('.sl-tb-cell')).toHaveText('B5');
  await expect(cell(page, 4, 1)).toHaveText('=AVERAGE(B2:B4)');
  await page.keyboard.press('Control+a');
  await page.keyboard.type('=MAX(B2:B4)');
  await page.keyboard.press('Enter');
  await expect(cell(page, 4, 1)).toHaveText('95');
  await expect(stage(page).locator('.sl-table tr')).toHaveCount(6);
  // a number changes: the answers follow at once
  await cell(page, 3, 1).click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('99');
  await expect(cell(page, 4, 1)).toHaveText('99');
  await expect(cell(page, 4, 2)).toHaveText('81');
  // a new student after Cy: the formulas below grow to take them in
  await cell(page, 3, 0).click();
  await page.click('[data-a="row-add"]');
  for (const v of ['Di', '100', '70']) { await page.keyboard.type(v); if (v !== '70') await page.keyboard.press('Tab'); }
  await cell(page, 0, 0).click();
  await expect(cell(page, 5, 1)).toHaveText('100');
  await expect(cell(page, 5, 2)).toHaveText('78.3');
  // Σ Sum adds up the numbers above
  await cell(page, 6, 2).click();
  await page.click('[data-a="table-sum"]');
  await expect(cell(page, 6, 2)).toHaveText('=SUM(C2:C6)');
  await cell(page, 6, 0).click();
  await expect(cell(page, 6, 2)).toHaveText('391.3');
  // the help window
  await page.click('[data-a="table-fx"]');
  await expect(page.locator('.sl-dialog')).toContainText('=SUM(B2:B6)');
  await page.click('.sl-dialog .sl-btn-primary');
  // saved as formulas; shown as answers everywhere else
  await expect.poll(async () => (await saved(page, id)).slides[0].blocks.find(b => b.type === 'table')?.rows[5]).toEqual(['Average', '=MAX(B2:B5)', '=ROUND(AVERAGE(C2:C5),1)']);
  await page.reload();
  await expect(cell(page, 6, 2)).toHaveText('391.3');
  const xml = await page.evaluate(async id => {
    const d = await (await import('/src/slides/store.js')).loadDeck(id);
    const { deckPPTX } = await import('/src/slides/export.js');
    const blob = await deckPPTX(d);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }, id);
  const slideXml = await (await JSZip.loadAsync(Buffer.from(xml, 'base64'))).file('ppt/slides/slide1.xml').async('string');
  expect(slideXml).toContain('<a:t>391.3</a:t>');
  expect(slideXml).not.toContain('=SUM');
  expect(errors).toEqual([]);
});

test('Make a chart: the chart follows its table until you stop it', async ({ page }) => {
  const errors = watch(page);
  const id = await newDeck(page);
  await scoreTable(page, ['Average', '=AVERAGE(B2:B4)', '=AVERAGE(C2:C4)']);
  await page.click('[data-a="table-chart"]');
  await page.click('[data-osize="s"]');
  const chartOf = async () => (await saved(page, id)).slides[0].blocks.find(b => b.type === 'chart');
  await expect.poll(async () => (await chartOf())?.rows?.map(r => r[1])).toEqual(['80', '70', '95', '81.67']);
  expect((await chartOf()).from).toBeTruthy();
  // a new number: the chart's data and picture change
  await cell(page, 1, 1).click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('20');
  await expect.poll(async () => (await chartOf()).rows.map(r => r[1])).toEqual(['20', '70', '95', '61.67']);
  await expect(stage(page).locator('.sl-chart svg')).toHaveAttribute('aria-label', /Ana: Test 1 20/);
  // the chart window says so; switch to bars across
  await stage(page).locator('.sl-chart').dblclick();
  await expect(page.locator('.sl-ch-follow')).toBeVisible();
  await expect(page.locator('.sl-ch-data')).toBeHidden();
  await page.click('[data-kind="hbar"]');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect.poll(async () => (await chartOf()).kind).toBe('hbar');
  expect((await chartOf()).from).toBeTruthy();
  // stop following: the table no longer changes it
  await stage(page).locator('.sl-chart').dblclick();
  await page.click('.sl-ch-unlink');
  await expect(page.locator('.sl-ch-data')).toBeVisible();
  await page.click('.sl-dialog .sl-btn-primary');
  await expect.poll(async () => (await chartOf()).from).toBeUndefined();
  await cell(page, 1, 1).click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('50');
  await expect.poll(async () => (await saved(page, id)).slides[0].blocks.find(b => b.type === 'table').rows[1][1]).toBe('50');
  expect((await chartOf()).rows[0][1]).toBe('20');
  expect(errors).toEqual([]);
});

test('nine kinds of chart; paste cells from a spreadsheet; bring in a CSV file', async ({ page }) => {
  const errors = watch(page);
  const id = await newDeck(page, 'Charts');
  await insert(page, 'chart');
  await expect(page.locator('.sl-dialog [data-kind]')).toHaveCount(9);
  for (const k of KINDS) {
    await page.click(`.sl-dialog [data-kind="${k}"]`);
    await expect(page.locator('.sl-dialog .sl-preview svg .ct-empty')).toHaveCount(0);
    await expect(page.locator('.sl-dialog .sl-ch-hint')).not.toBeEmpty();
  }
  // paste a block copied from a spreadsheet into the first series name
  await page.click('.sl-dialog [data-kind="scatter"]');
  await page.locator('.sl-grid-edit input[data-r="-1"][data-c="1"]').focus();
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', 'Hours\tScore\n1\t52\n2\t60\n3\t71\n4\t70\n5\t88\n');
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.sl-grid-edit input[data-r="-1"][data-c="2"]')).toHaveValue('Score');
  await expect(page.locator('.sl-grid-edit input[data-r="4"][data-c="2"]')).toHaveValue('88');
  await expect(page.locator('.sl-dialog .sl-preview svg circle')).toHaveCount(5);
  // bring in a file instead
  const chooser = page.waitForEvent('filechooser');
  await page.click('.sl-ch-file');
  await (await chooser).setFiles({ name: 'weather.csv', mimeType: 'text/csv', buffer: Buffer.from('Day,Rain (mm),Sun (hours)\nMon,4,6\nTue,0,9\nWed,12,2\n') });
  await expect(page.locator('.sl-grid-edit input[data-r="-1"][data-c="1"]')).toHaveValue('Rain (mm)');
  await expect(page.locator('.sl-grid-edit tr')).toHaveCount(4);
  await page.click('.sl-dialog [data-kind="stacked"]');
  await page.click('.sl-dialog .sl-btn-primary');
  await expect.poll(async () => (await saved(page, id)).slides[0].blocks.find(b => b.type === 'chart')?.kind).toBe('stacked');
  const c = (await saved(page, id)).slides[0].blocks.find(b => b.type === 'chart');
  expect(c.head).toEqual(['Day', 'Rain (mm)', 'Sun (hours)']);
  expect(c.rows[2]).toEqual(['Wed', '12', '2']);
  expect(errors).toEqual([]);
});

test('PowerPoint: the new kinds go out as real charts (scatter as a picture), and come back in as themselves', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  const out = await page.evaluate(async kinds => {
    const { newDeck } = await import('/src/slides/model.js');
    const { deckPPTX } = await import('/src/slides/export.js');
    const { importPptx } = await import('/src/slides/pptx.js');
    const d = newDeck({ title: 'Kinds' });
    d.slides = kinds.map((k, i) => ({ id: 's' + i, notes: '', blocks: [{ id: 'c' + i, type: 'chart', kind: k, head: ['', 'Boys', 'Girls'], rows: [['Mon', '3', '4'], ['Tue', '5', '2'], ['Wed', '6', '7']], size: 'l' }] }));
    const blob = await deckPPTX(d);
    const back = await importPptx(new File([blob], 'kinds.pptx'));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { pptx: btoa(bin), back: back.deck.slides.map(s => s.blocks.find(b => b.type === 'chart')?.kind ?? null) };
  }, KINDS);
  const zip = await JSZip.loadAsync(Buffer.from(out.pptx, 'base64'));
  const charts = await Promise.all(Object.keys(zip.files).filter(n => /^ppt\/charts\/chart\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/))).map(n => zip.file(n).async('string')));
  expect(charts).toHaveLength(7);   // all but scatter and big number
  const all = charts.join('\n');
  expect(all).toContain('<c:barDir val="bar"/>');
  expect(all).toContain('<c:grouping val="stacked"/>');
  expect(all).toContain('<c:areaChart>');
  expect(all).toContain('<c:doughnutChart>');
  expect(all).toContain('<c:pieChart>');
  expect(out.back).toEqual(['bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'donut', null, null]);
});

test('Spanish: formula names, the table toolbar and the chart window', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  await page.click('.sl-gal-actions .sl-new');
  await page.fill('.sl-nd-name', 'Notas');
  await page.click('.sl-format[data-f="slides16"]');
  await page.click('.sl-dialog .sl-btn-primary');
  await opened(page);
  await insert(page, 'tabla');
  for (const v of ['Nombre', 'Nota', '', 'Ana', '7', '', 'Ben', '9', '', 'Media', '=PROMEDIO(B2;B3)']) { await page.keyboard.type(v); await page.keyboard.press('Tab'); }
  await expect(cell(page, 3, 1)).toHaveText('8');
  await expect(page.locator('[data-a="table-sum"]')).toContainText('Suma');
  await expect(page.locator('[data-a="table-fx"]')).toHaveAttribute('aria-label', 'Fórmulas');
  await page.click('[data-a="table-chart"]');
  await stage(page).locator('.sl-chart').dblclick();
  await expect(page.locator('.sl-dialog [data-kind="donut"]')).toHaveText('Dona');
  await expect(page.locator('.sl-dialog [data-kind="scatter"]')).toHaveText('Dispersión');
  await expect(page.locator('.sl-ch-unlink')).toHaveText('Dejar de seguir la tabla');
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
  expect(errors).toEqual([]);
});

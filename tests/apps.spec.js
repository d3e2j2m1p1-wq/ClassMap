// The Apps page: small working copies of the apps (Seating, Notes, Library; Pixel and Slides are retiring). Seating charts is always awake; the
// others wake on hover (or a tap) and sleep again when the mouse leaves. Nothing is saved.
import { test, expect } from '@playwright/test';

function watch(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}
async function open(page, { lang = 'en', tutorial = false } = {}) {
  // still pictures, so clicks never land on something that is still moving (the tutorial needs motion)
  if (!tutorial) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(([lang, tutorial]) => {
    localStorage.setItem('cm-welcome-seen', '1');
    localStorage.setItem('cm-lang', lang);
    if (!tutorial) sessionStorage.setItem('cm-seat-tutor', '1');
  }, [lang, tutorial]);
  await page.goto('/apps/');
  await expect(page.locator('.ac')).toHaveCount(3);
}
const wakeByTap = async (page, id) => {
  await page.locator(`#${id}`).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.locator(`#${id} .ac-wake`).click();
  await expect(page.locator(`#${id}`)).toHaveClass(/live/);
};

test('apps page loads with no errors: three cards, Seating awake, the rest asleep until you try them', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await expect(page.locator('.sh-apps')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#seating .ds-seat')).toHaveCount(16);
  expect(await page.locator('#seating .demo-host').evaluate(el => el.inert)).toBe(false);
  for (const id of ['notes', 'library']) {
    expect(await page.locator(`#${id} .demo-host`).evaluate(el => el.inert)).toBe(true);
    await expect(page.locator(`#${id} .ac-wake`)).toBeVisible();
  }
  for (const [id, href] of [['seating', '../app/'], ['notes', '../notes/'], ['library', '../library/#/books']]) {
    await expect(page.locator(`#${id} .ac-open`)).toHaveAttribute('href', href);
  }
  expect(errors).toEqual([]);
});

test('resting the mouse on a window wakes it; leaving puts it back to sleep; one awake at a time', async ({ page }) => {
  await open(page);
  const notes = page.locator('#notes'), slides = page.locator('#library');   // (the next window along)
  await notes.scrollIntoViewIfNeeded();
  const nb = await notes.locator('.ac-win').boundingBox();
  await page.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2);
  await expect(notes).toHaveClass(/live/, { timeout: 5000 });
  expect(await notes.locator('.demo-host').evaluate(el => el.inert)).toBe(false);
  const sb = await slides.locator('.ac-win').boundingBox();
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2, { steps: 4 });
  await expect(slides).toHaveClass(/live/, { timeout: 5000 });
  await expect(notes).not.toHaveClass(/live/);
  await page.mouse.move(2, 2);
  await expect(slides).not.toHaveClass(/live/, { timeout: 5000 });
});

test('Seating: Auto-Assign seats everyone with every pair mixed; drag, tap-tap and Clear work', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  const s = page.locator('#seating');
  await expect(s.locator('.ds-pills')).toContainText('Seated 14/16');
  await s.locator('[data-act="auto"]').click();
  await expect(s.locator('.ds-pills')).toContainText('Seated 16/16');
  await expect(s.locator('.ds-all')).toBeVisible();
  // each pair (seats 0-1 and 2-3 of every table) has one of each colour
  const pairs = await s.evaluate(el => {
    const kind = i => el.querySelector(`[data-seat="${i}"] .ds-chip`).classList.contains('g') ? 'g' : 'b';
    const out = []; for (let t = 0; t < 4; t++) for (const p of [[0, 1], [2, 3]]) out.push(kind(t * 4 + p[0]) + kind(t * 4 + p[1]));
    return out;
  });
  expect(pairs.every(p => p === 'bg' || p === 'gb')).toBe(true);
  // Clear, then tap a name and tap a seat
  await s.locator('[data-act="clear"]').click();
  await expect(s.locator('.ds-pills')).toContainText('Seated 0/16');
  await s.locator('.ds-tray [data-person="0"]').click();
  await expect(s.locator('.ds-tray [data-person="0"]')).toHaveClass(/sel/);
  await s.locator('[data-free="5"]').click();
  await expect(s.locator('[data-seat="5"] [data-person="0"]')).toBeVisible();
  // drag another name onto a seat
  await s.locator('[data-seat="1"]').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const from2 = await s.locator('.ds-tray [data-person="1"]').boundingBox();
  const to = await s.locator('[data-seat="1"]').boundingBox();
  await page.mouse.move(from2.x + from2.width / 2, from2.y + from2.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(s.locator('[data-seat="1"] [data-person="1"]')).toBeVisible();
  await expect(s.locator('.ds-pills')).toContainText('Seated 2/16');
  expect(errors).toEqual([]);
});

test('Seating: the ghost cursor shows the trick once, then never again this visit', async ({ page }) => {
  await open(page, { tutorial: true });
  const s = page.locator('#seating');
  await s.scrollIntoViewIfNeeded();
  await expect(s.locator('.ds-pills')).toContainText('Seated 15/16', { timeout: 12000 });
  expect(await page.evaluate(() => sessionStorage.getItem('cm-seat-tutor'))).toBe('1');
  await page.reload();
  await page.waitForTimeout(3500);
  await expect(page.locator('#seating .ds-pills')).toContainText('Seated 14/16');
});

test('Notes: the cards, a page with its checklist and "/" menu, a list to cross off, a live board, and the typing bar', async ({ page }) => {
  const errors = watch(page);
  await open(page);
  await wakeByTap(page, 'notes');
  const n = page.locator('#notes');
  await expect(n.locator('.dn-card b')).toHaveText(['Lesson plan: the water cycle', 'Field trip', 'Volcano ideas', 'Sub plan']);
  // a page: tick an item, then "/" → Checklist adds one
  await n.locator('[data-open="0"]').click();
  await expect(n.locator('.dn-title')).toHaveText('Lesson plan: the water cycle');
  const todo = n.locator('.dn-todo').first();
  await todo.click();
  await expect(todo).toHaveAttribute('aria-pressed', 'true');
  await n.locator('[data-act="slash"]').click();
  await expect(n.locator('.dn-menu button')).toHaveText(['HHeading', '☑Checklist', '▦Table', '▣Picture', '✦From ClassMap…']);
  await n.locator('[data-add="1"]').click();
  await expect(n.locator('.dn-todo')).toHaveCount(3);
  await n.locator('[data-act="back"]').click();
  // a list: one tap crosses off; the bar adds an item, and "# name" a heading; the card shows it
  await n.locator('[data-open="1"]').click();
  await expect(n.locator('.dn-left')).toHaveText('5 left');
  await n.locator('.dn-check', { hasText: 'Snacks' }).click();
  await expect(n.locator('.dn-check', { hasText: 'Snacks' })).toHaveAttribute('aria-pressed', 'true');
  await expect(n.locator('.dn-left')).toHaveText('4 left');
  await n.locator('.dn-input').fill('# Lunch');
  await n.locator('.dn-input').press('Enter');
  await n.locator('.dn-input').fill('Juice boxes');
  await n.locator('.dn-input').press('Enter');
  await expect(n.locator('.dn-lh').last()).toHaveText('Lunch');
  await expect(n.locator('.dn-check').last()).toHaveText('Juice boxes');
  await expect(n.locator('.dn-check').last()).toBeInViewport();
  await n.locator('[data-act="back"]').click();
  // a board: the pen, a sticky note, Clear, and Live (nothing is sent)
  await n.locator('[data-open="2"]').click();
  await expect(n.locator('.dn-sticky')).toHaveCount(3);
  const svg = await n.locator('.dn-svg').boundingBox();
  await page.mouse.move(svg.x + 60, svg.y + 60);
  await page.mouse.down();
  await page.mouse.move(svg.x + 160, svg.y + 100, { steps: 6 });
  await page.mouse.up();
  await expect(n.locator('.dn-svg path')).toHaveCount(1);
  await n.locator('[data-act="clear"]').click();
  await expect(n.locator('.dn-svg path')).toHaveCount(0);
  await n.locator('[data-act="sticky"]').click();
  await expect(n.locator('.dn-sticky')).toHaveCount(4);
  await n.locator('[data-act="live"]').click();
  await expect(n.locator('.dn-live')).toContainText('ABC-234');
  await n.locator('[data-act="back"]').click();
  // the typing bar: a name makes a page, "- name" a list, and opens it
  await n.locator('.dn-input').fill('- Groceries');
  await n.locator('.dn-input').press('Enter');
  await expect(n.locator('.dn-list .dn-title')).toHaveText('Groceries');
  await n.locator('[data-act="back"]').click();
  await n.locator('.dn-input').fill('Science fair');
  await n.locator('.dn-input').press('Enter');
  await expect(n.locator('.dn-page .dn-title')).toHaveText('Science fair');
  await n.locator('[data-act="back"]').click();
  await expect(n.locator('.dn-card')).toHaveCount(6);
  expect(errors).toEqual([]);
});

test('Library: check a book out to a reader, then return it', async ({ page }) => {
  await open(page);
  await wakeByTap(page, 'library');
  const l = page.locator('#library');
  await l.locator('[data-book="2"]').click();
  await expect(l.locator('.dl-dialog')).toContainText('Ocean Maps');
  await l.locator('[data-act="checkout"]').click();
  await l.locator('[data-reader="Mia"]').click();
  await expect(l.locator('.dl-status')).toHaveText('1 of 2 on the shelf · Mia has a copy');
  await l.locator('[data-act="return"]').click();
  await expect(l.locator('.dl-status')).toHaveText('2 of 2 on the shelf');
  await l.locator('.dl-end [data-act="close"]').click();
  await expect(l.locator('.dl-dialog')).toHaveCount(0);
});

test('apps/#library opens with Library awake (the home page "Try it" links)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto('/apps/#library');
  await expect(page.locator('#library')).toHaveClass(/live/);
});

test('Spanish: the page and the demos are translated', async ({ page }) => {
  await open(page, { lang: 'es' });
  await expect(page.locator('h1')).toHaveText('Todas las herramientas, listas para probar.');
  await expect(page.locator('#seating [data-act="auto"]')).toHaveText('Asignar automáticamente');
  await wakeByTap(page, 'library');
  await expect(page.locator('#library .dl-head b')).toHaveText('Libros');
  await wakeByTap(page, 'notes');
  await expect(page.locator('#notes .dn-sec')).toHaveText('Tus notas');
  await expect(page.locator('#notes .dn-card b').first()).toHaveText('Plan de clase: el ciclo del agua');
  await expect(page.locator('#notes .dn-input')).toHaveAttribute('placeholder', 'Escribe un nombre, o - para una lista');
});

test('phone: no sideways scrolling, and Try it here opens a window full screen', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = watch(page);
  await page.addInitScript(() => { localStorage.setItem('cm-welcome-seen', '1'); sessionStorage.setItem('cm-seat-tutor', '1'); });
  await page.goto('/apps/');
  for (const f of [0, 0.5, 1]) {
    await page.evaluate(f => scrollTo(0, document.body.scrollHeight * f), f);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  await page.locator('#library .ac-ph-try').tap();                  // on phones the apps are tiles (phone-site.spec.js)
  await expect(page.locator('#library')).toHaveClass(/live/);
  await expect(page.locator('#library')).toHaveClass(/ph-open/);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('Pixel and Slides are retiring: they aren\'t on the Apps page', async ({ page }) => {
  await open(page);
  await expect(page.locator('#pixel, #slides')).toHaveCount(0);
  await expect(page.locator('.ac')).toHaveCount(3);
  await expect(page.locator('a[href*="pixel/"], a[href*="slides/"]')).toHaveCount(0);
});

// ClassMap Library · My collection (Vetro) — Phase V3: the secret folder, sign-in and sync,
// AI comments with your own key, and Audiobookshelf audiobooks in ClassMap Library
import { test, expect } from '@playwright/test';

const PAGE = '/library/collection/';
const SUPA = 'https://pretend.supabase.co';

async function open(page, { supabase = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (supabase) await page.addInitScript(url => localStorage.setItem('cm-test-supabase', JSON.stringify({ url, key: 'pretend-anon-key' })), SUPA);
  await page.route('**/api/vetro/title-meta**', route => route.fulfill({ json: { description: null, bannerUrl: null, status: null, isFinishedAiring: false, totalEpisodes: null, averageScore: null, seasons: [], nextAiring: null, externalLinks: [] } }));
  await page.goto(PAGE);
  await expect(page.getByRole('heading', { name: 'Collection', exact: true })).toBeVisible({ timeout: 20000 });
  return errors;
}
async function starters(page) {
  await page.getByRole('button', { name: 'Load 4 Starter Titles' }).click();
  await expect(page.getByText('SPY x FAMILY').first()).toBeVisible();
}
const navTo = (page, name) => page.locator(`nav[aria-label="Sections"] a:has-text("${name}"), nav[aria-label="Shortcuts"] a[aria-label="${name}"]`).first().click();

test('V3 is on: the secret folder is in the menu; sign-in stays hidden until the site has Supabase set up', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('nav[aria-label="Sections"] a')).toHaveText(['Collection', 'Search', 'Books', 'Calendar', 'Statistics']);
  await expect(page.locator('nav[aria-label="Shortcuts"] a[aria-label="Secret Vault"]')).toBeVisible();
  await expect(page.getByRole('link', { name: /Sign In/i })).toHaveCount(0);
  await navTo(page, 'Settings');
  await expect(page.getByText('AI Connect (BYOK)')).toBeVisible();
  await expect(page.getByText('Account & Cloud Sync')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('secret folder: a PIN (kept only as a salted hash), hiding a title, locking and unlocking', async ({ page }) => {
  const errors = await open(page);
  await starters(page);
  await page.locator('[data-testid=title-list] a', { hasText: 'Severance' }).click();   // open it from the list
  await page.getByRole('button', { name: 'Move to Secret Folder' }).click();
  await expect(page.getByRole('button', { name: 'Return from Secret Folder' })).toBeVisible();
  await navTo(page, 'Collection');
  await expect(page.getByText('SPY x FAMILY').first()).toBeVisible();
  await expect(page.getByText('Severance')).toHaveCount(0);

  await navTo(page, 'Secret Vault');
  await expect(page.getByText("It's a lock, not encryption", { exact: false })).toBeVisible();
  await page.getByPlaceholder('Choose a PIN (4 to 12 digits)').fill('12ab');
  await page.getByPlaceholder('Confirm PIN').fill('12ab');
  await page.getByRole('button', { name: 'Create PIN & Open Vault' }).click();
  await expect(page.getByText('The PIN needs 4 to 12 digits.')).toBeVisible();
  await page.getByPlaceholder('Choose a PIN (4 to 12 digits)').fill('2468');
  await page.getByPlaceholder('Confirm PIN').fill('2468');
  await page.getByRole('button', { name: 'Create PIN & Open Vault' }).click();
  await expect(page.getByText('Severance').first()).toBeVisible();
  const stored = await page.evaluate(() => localStorage.getItem('cm_vault_pin_v2'));
  expect(stored).toMatch(/^[0-9a-f]{32}:[0-9a-f]{64}$/);
  expect(stored).not.toContain('2468');

  await page.getByRole('button', { name: 'Lock Now' }).click();
  await expect(page.getByText('Severance')).toHaveCount(0);
  await page.getByPlaceholder('Enter Vault PIN').fill('1111');
  await page.getByRole('button', { name: 'Unlock with PIN' }).click();
  await expect(page.getByText('Incorrect PIN.')).toBeVisible();
  await expect(page.getByText('Severance')).toHaveCount(0);
  await page.getByPlaceholder('Enter Vault PIN').fill('2468');
  await page.getByRole('button', { name: 'Unlock with PIN' }).click();
  await expect(page.getByText('Severance').first()).toBeVisible();

  // statistics leave it out
  await navTo(page, 'Statistics');
  await expect(page.getByText('3 items').or(page.locator('text=/^3$/')).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('AI comments with your own key: the key stays in the browser, only numbers are sent', async ({ page }) => {
  const errors = await open(page);
  await starters(page);
  const asked = [];
  await page.route('**/api/vetro/ai/chat', route => { asked.push(route.request().postDataJSON()); route.fulfill({ json: { text: 'A tidy little collection with strong ratings.' } }); });
  await navTo(page, 'Settings');
  await page.getByText('AI Connect (BYOK)').click();
  await expect(page.getByText('kept in this browser', { exact: false })).toBeVisible();
  await page.locator('input[type=password]').first().fill('sk-ant-pretend-key');
  await expect.poll(() => page.$$eval('input', xs => xs.map(x => x.value))).toContain('claude-haiku-5-5');
  await page.getByRole('button', { name: 'Test', exact: true }).click();
  await expect(page.getByText('Connected: "A tidy little collection', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Save AI Key' }).click();
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  expect(asked[0]).toMatchObject({ provider: 'anthropic', apiKey: 'sk-ant-pretend-key', model: 'claude-haiku-5-5' });

  await navTo(page, 'Statistics');
  await expect(page.getByRole('link', { name: 'AI Connect' })).toBeVisible();
  const before = asked.length;
  await page.getByText('Library Overview', { exact: true }).first().click();
  await expect(page.getByText('A tidy little collection with strong ratings.')).toBeVisible();
  const sent = asked[before];
  expect(sent.userPrompt).toMatch(/titles=4/);
  for (const name of ['SPY x FAMILY', 'Severance', 'Frieren', 'Dune']) expect(JSON.stringify(sent)).not.toContain(name);
  expect(errors).toEqual([]);
});

test('sign-in and sync (a pretend Supabase): sign in with email, the collection goes up, secret titles stay here', async ({ page }) => {
  const calls = [];
  const user = { id: '11111111-2222-3333-4444-555555555555', aud: 'authenticated', role: 'authenticated', email: 'miguel@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  await page.route(`${SUPA}/**`, async route => {
    const req = route.request(), url = new URL(req.url());
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    calls.push({ method: req.method(), path: url.pathname, search: url.search, body: req.postData() });
    if (url.pathname === '/auth/v1/token') return route.fulfill({ headers: cors, json: { access_token: 'pretend.jwt.token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'pretend-refresh', user } });
    if (url.pathname === '/auth/v1/user') return route.fulfill({ headers: cors, json: user });
    if (url.pathname.startsWith('/rest/v1/')) return route.fulfill({ headers: cors, status: req.method() === 'GET' ? 200 : 201, json: req.method() === 'GET' ? [] : [] });
    return route.fulfill({ headers: cors, status: 404, json: {} });
  });
  const errors = await open(page, { supabase: true });
  await starters(page);
  // one title goes in the secret folder first
  await page.locator('[data-testid=title-list] a', { hasText: 'Severance' }).click();   // open it from the list
  await page.getByRole('button', { name: 'Move to Secret Folder' }).click();
  await navTo(page, 'Settings');
  await expect(page.getByText('Account & Cloud Sync')).toBeVisible();
  await page.goto(PAGE + '#/login');
  await expect(page.getByTestId('login-privacy')).toContainText('Titles in the secret folder stay on this device');
  await page.getByText('Sign in with Email').click();
  await page.getByPlaceholder('Email address').fill('miguel@example.com');
  await page.getByPlaceholder('Password').fill('a-pretend-password');
  await page.locator('form button[type=submit]').click();
  await expect(page.getByText('Welcome back!')).toBeVisible();
  // the first sync pushes the titles
  await expect.poll(() => calls.find(c => c.method === 'POST' && c.path === '/rest/v1/anime')).toBeTruthy();
  const pushed = JSON.parse(calls.find(c => c.method === 'POST' && c.path === '/rest/v1/anime').body);
  const titles = pushed.map(r => r.title);
  expect(titles).toEqual(expect.arrayContaining(['SPY x FAMILY', 'Dune: Part Two']));
  expect(titles).not.toContain('Severance');
  expect(pushed.every(r => r.user_id === user.id)).toBe(true);
  expect(errors).toEqual([]);
});

test('coming back from Google or GitHub: a failed sign-in says so and tidies the address', async ({ page }) => {
  await page.route(`${SUPA}/**`, route => route.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*' }, json: { error: 'invalid_grant' } }));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(url => localStorage.setItem('cm-test-supabase', JSON.stringify({ url, key: 'pretend-anon-key' })), SUPA);
  await page.goto(PAGE + '?error=access_denied&error_description=The+user+said+no');
  await expect(page.getByText("Sign-in didn't finish")).toBeVisible();
  await expect(page.getByText('The user said no')).toBeVisible();
  await expect(page).toHaveURL(/\/library\/collection\/#\/settings$/);
  expect(errors).toEqual([]);
});

// ── ClassMap Library: audiobooks from Audiobookshelf ──
const ABS = 'https://books.example.org';
const ITEMS = [
  { id: 'li_wild', media: { duration: 3600, metadata: { title: 'The Wild Robot', authorName: 'Peter Brown', narratorName: 'Kate Atwater', publishedYear: '2016', description: '<p>Roz wakes up on an island.</p>' } } },
  { id: 'li_holes', media: { duration: 5400, metadata: { title: 'Holes', authorName: 'Louis Sachar', publishedYear: '1998' } } },
];
async function absServer(page, { cors = true } = {}) {
  const seen = [];
  await page.route(`${ABS}/**`, async route => {
    const req = route.request(), url = new URL(req.url());
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Authorization, Content-Type' };
    if (req.method() === 'OPTIONS') return cors ? route.fulfill({ status: 204, headers: h }) : route.abort();
    if (!cors && url.pathname.startsWith('/api/') && !url.pathname.includes('/file/') && !url.pathname.endsWith('/cover')) return route.abort();
    seen.push(url.pathname + url.search + ' ' + (req.headers().authorization || ''));
    if (url.pathname === '/api/libraries') return route.fulfill({ headers: h, json: { libraries: [{ id: 'lib1', mediaType: 'book' }, { id: 'pods', mediaType: 'podcast' }] } });
    if (url.pathname === '/api/libraries/lib1/items') return route.fulfill({ headers: h, json: { results: ITEMS } });
    const m = url.pathname.match(/^\/api\/items\/(\w+)$/);
    if (m) return route.fulfill({ headers: h, json: { id: m[1], media: { audioFiles: [{ ino: '202', index: 2, duration: 1800, metadata: { filename: 'Part 2.mp3' } }, { ino: '101', index: 1, duration: 1800, metadata: { filename: 'Part 1.mp3' } }] } } });
    if (url.pathname.endsWith('/cover')) return route.fulfill({ status: 404, headers: h, body: '' });
    return route.fulfill({ status: 404, headers: h, body: '' });
  });
  return seen;
}
async function library(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/library/');
  await page.waitForFunction(() => window.__lib);
  return errors;
}
async function connect(page, token = 'abs-token') {
  await page.locator('.lb-add').first().click();
  await page.getByRole('button', { name: 'Audiobooks from Audiobookshelf' }).click();
  await page.locator('.lb-abs-server').fill(ABS);
  await page.locator('.lb-abs-token').fill(token);
  await page.locator('.lb-abs-token').press('Enter');
}

test('Library: audiobooks from your own Audiobookshelf server go on the shelf and stream from it', async ({ page }) => {
  const seen = await absServer(page);
  const errors = await library(page);
  await connect(page);
  await expect(page.getByText('2 audiobooks on the server')).toBeVisible();
  expect(seen[0]).toContain('Bearer abs-token');
  await page.getByLabel('Pick them all').check();
  await page.getByRole('button', { name: 'Add 2 audiobooks' }).click();
  await expect(page.locator('.lb-book')).toHaveCount(2);
  // the token stays in this browser, not in the books
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lib-abs')))).toEqual({ server: ABS, token: 'abs-token' });
  const { tracks, books } = await page.evaluate(async () => {
    const S = await import('/src/library/store.js');
    const books = await S.listBooks();
    const wild = books.find(b => b.title === 'The Wild Robot');
    return { books, tracks: await S.listTracks(wild.id) };
  });
  expect(tracks.map(x => [x.name, x.remote.ino])).toEqual([['Part 1.mp3', '101'], ['Part 2.mp3', '202']]);
  expect(JSON.stringify({ tracks, books })).not.toContain('abs-token');
  expect(books.find(b => b.title === 'The Wild Robot').notes).toContain('Read by Kate Atwater');
  // its page says where the audio is, and playing streams from the server
  await page.locator('.lb-book', { hasText: 'The Wild Robot' }).click();
  await expect(page.locator('.lb-audio-sum')).toHaveText(/^2 chapters · 1 h( 0 min)? · streams from Audiobookshelf$/);
  await page.locator('.lb-listen').click();
  await expect.poll(() => page.evaluate(() => window.__libPlayer.audio.src)).toBe(`${ABS}/api/items/li_wild/file/101?token=abs-token`);
  // a second import knows what's already there
  await page.keyboard.press('Escape');
  await connect(page);
  await expect(page.getByText('2 already on your shelf', { exact: false })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Library: when the server doesn’t let the browser ask (no CORS), the list comes through ClassMap', async ({ page }) => {
  await absServer(page, { cors: false });
  const viaWorker = [];
  await page.route('**/api/vetro/abs', route => {
    const b = route.request().postDataJSON();
    viaWorker.push(b);
    if (b.path === '/api/libraries') return route.fulfill({ json: { libraries: [{ id: 'lib1', mediaType: 'book' }] } });
    if (b.path.startsWith('/api/libraries/lib1/items')) return route.fulfill({ json: { results: ITEMS.slice(1) } });
    return route.fulfill({ json: { media: { audioFiles: [{ ino: '7', index: 1, duration: 60, metadata: { filename: 'Holes.m4b' } }] } } });
  });
  const errors = await library(page);
  await connect(page, 'tok-2');
  await expect(page.getByText('1 audiobook on the server')).toBeVisible();
  expect(viaWorker[0]).toEqual({ server: ABS, token: 'tok-2', path: '/api/libraries' });
  // a wrong token says so
  await page.route('**/api/vetro/abs', route => route.fulfill({ status: 401, json: { error: 'token' } }));
  await page.locator('.lb-abs-token').fill('wrong');
  await page.locator('.lb-abs-token').press('Enter');
  await expect(page.getByText('Audiobookshelf didn’t accept that token.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Library in Spanish: the Audiobookshelf dialog is translated', async ({ page }) => {
  await page.addInitScript(() => { try { if (!sessionStorage.getItem('lb-init')) { localStorage.setItem('cm-lang', 'es'); sessionStorage.setItem('lb-init', '1'); } } catch {} });
  await absServer(page);
  await library(page);
  await page.locator('.lb-add').first().click();
  await page.getByRole('button', { name: 'Audiolibros de Audiobookshelf' }).click();
  await expect(page.getByText('Dirección del servidor')).toBeVisible();
  await page.locator('.lb-abs-server').fill('ftp://books.example.org');
  await page.locator('.lb-abs-token').fill('x');
  await page.locator('.lb-abs-token').press('Enter');
  await expect(page.getByText('La dirección empieza con https://')).toBeVisible();
  expect(await page.evaluate(() => [...window.__libMissing])).toEqual([]);
});

test('ClassMap’s worker: the V3 routes check what they get', async ({ request }) => {
  const W = 'http://127.0.0.1:8799';
  expect((await request.get(`${W}/api/vetro/ai/chat`)).status()).toBe(405);
  expect((await request.post(`${W}/api/vetro/ai/chat`, { data: { provider: 'anthropic', userPrompt: 'hi' } })).status()).toBe(400);
  expect((await request.post(`${W}/api/vetro/ai/chat`, { data: { provider: 'somebody', apiKey: 'k', userPrompt: 'hi' } })).status()).toBe(400);
  expect((await request.post(`${W}/api/vetro/ai/chat`, { data: { provider: 'openai', apiKey: 'k', userPrompt: 'hi', model: 'gpt 5; rm -rf' } })).status()).toBe(400);
  expect((await request.post(`${W}/api/vetro/ai/chat`, { data: { provider: 'openai', apiKey: 'k', userPrompt: 'x'.repeat(9000) } })).status()).toBe(413);
  const abs = data => request.post(`${W}/api/vetro/abs`, { data });
  expect((await request.get(`${W}/api/vetro/abs`)).status()).toBe(405);
  expect((await abs({ server: 'http://books.example.org', token: 't', path: '/api/libraries' })).status()).toBe(400);
  expect((await abs({ server: 'https://192.168.1.20', token: 't', path: '/api/libraries' })).status()).toBe(400);
  expect((await abs({ server: 'https://nas.local', token: 't', path: '/api/libraries' })).status()).toBe(400);
  expect((await abs({ server: 'https://books.example.org', token: 't', path: '/api/users' })).status()).toBe(400);
  expect((await abs({ server: 'https://books.example.org', token: '', path: '/api/libraries' })).status()).toBe(400);
});

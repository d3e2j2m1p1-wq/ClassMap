// ClassMap Library — Phase L3: the audiobook player
import { test, expect } from '@playwright/test';

// A quiet WAV file of `sec` seconds (a stand-in for an audiobook chapter)
function wav(sec, rate = 8000) {
  const n = Math.round(sec * rate), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 9) * 60), 44 + i * 2);   // a very soft hum
  return b;
}
const CHAPTERS = [['Chapter 10.wav', 12], ['Chapter 2.wav', 20], ['Chapter 1.wav', 20]].map(([name, s]) => ({ name, mimeType: 'audio/wav', buffer: wav(s) }));

async function open(page, { lang = 'en' } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(l => { try { if (!sessionStorage.getItem('lb-init')) { localStorage.setItem('cm-lang', l); sessionStorage.setItem('lb-init', '1'); } } catch {} }, lang);
  await page.goto('/library/#/books');
  await page.waitForFunction(() => window.__lib);
  await page.evaluate(async () => {
    const { saveBook } = await import('/src/library/store.js');
    await saveBook({ title: 'The Wild Robot', authors: ['Peter Brown'] });
    await window.__lib.load();
  });
  return errors;
}
async function addAudio(page, files = CHAPTERS) {
  await page.click('.lb-book');
  const ch = page.waitForEvent('filechooser');
  await page.click('.lb-audio-add');
  await (await ch).setFiles(files);
  await expect(page.locator('.lb-audio-sum')).toBeVisible();   // the book's page opens again with its audio
}
const player = page => page.evaluate(() => { const { P, audio } = window.__libPlayer; return { book: P.book?.title, index: P.index, time: audio.currentTime, playing: !audio.paused, rate: P.rate }; });

test('audio files go in chapter order, and the book plays from the start', async ({ page }) => {
  const errors = await open(page);
  await addAudio(page);
  await expect(page.locator('.lb-audio-sum')).toHaveText(/^3 chapters · 1 min · 1 MB$/);
  expect(await page.evaluate(async () => (await (await import('/src/library/store.js')).listTracks(window.__lib.state.books[0].id)).map(t => t.name))).toEqual(['Chapter 1.wav', 'Chapter 2.wav', 'Chapter 10.wav']);
  // a headphones badge on the shelf
  await page.keyboard.press('Escape');
  await expect(page.locator('.lb-book .lb-has-audio')).toHaveCount(1);
  await page.click('.lb-book');
  await page.click('.lb-listen');
  await expect(page.locator('.lb-player')).toBeVisible();
  await expect(page.locator('.lb-player .lb-pl-chapter')).toHaveText('Chapter 1 · 1 of 3');
  await expect.poll(async () => (await player(page)).time, { timeout: 5000 }).toBeGreaterThan(0.3);
  expect(await player(page)).toMatchObject({ book: 'The Wild Robot', index: 0, playing: true });
  // the lock screen knows what's playing
  expect(await page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe('The Wild Robot');
  // pause, forward 30 s (to the end of a 20 s chapter, not past it), back 15 s
  await page.click('.lb-player .lb-pl-play');
  expect((await player(page)).playing).toBe(false);
  await page.click('.lb-player .lb-pl-fwd');
  expect((await player(page)).time).toBeGreaterThan(19);
  await page.click('.lb-player .lb-pl-back');
  expect((await player(page)).time).toBeGreaterThan(4);
  expect((await player(page)).time).toBeLessThan(5.5);
  // the speed goes round 1 → 1.25 → 1.5 → 2 → .75 → 1
  await page.click('.lb-player .lb-pl-rate');
  await expect(page.locator('.lb-player .lb-pl-rate')).toHaveText('1.25×');
  expect(await page.evaluate(() => window.__libPlayer.audio.playbackRate)).toBe(1.25);
  expect(errors).toEqual([]);
});

test('the next chapter plays by itself; it can stop at the end of the chapter; it remembers where it was', async ({ page }) => {
  await open(page);
  await addAudio(page);
  await page.click('.lb-listen');
  await expect.poll(async () => (await player(page)).playing).toBe(true);
  await page.evaluate(() => { window.__libPlayer.audio.currentTime = 19.4; });
  await expect.poll(async () => (await player(page)).index, { timeout: 6000 }).toBe(1);
  await expect.poll(async () => (await player(page)).playing).toBe(true);
  await expect(page.locator('.lb-player .lb-pl-chapter')).toHaveText('Chapter 2 · 2 of 3');
  // Read aloud: stop at the end of this chapter
  await page.click('.lb-pl-big');
  await expect(page.locator('.lb-big')).toBeVisible();
  await page.check('.lb-big .lb-pl-stop');
  await page.evaluate(() => { window.__libPlayer.audio.currentTime = 19.4; });
  await expect(page.locator('.lb-toast')).toHaveText('Stopped at the end of the chapter', { timeout: 6000 });
  expect(await player(page)).toMatchObject({ index: 2, playing: false });
  expect((await player(page)).time).toBeLessThan(0.5);
  await expect(page.locator('.lb-big .lb-pl-stop')).not.toBeChecked();
  // a minute into chapter 3 (of a 12 s chapter: near its end), then reload
  await page.evaluate(() => { window.__libPlayer.audio.currentTime = 8; });
  await expect.poll(async () => (await player(page)).time).toBeGreaterThan(7.5);
  await page.keyboard.press('Escape');
  await expect(page.locator('.lb-big')).toHaveCount(0);
  await page.click('.lb-player .lb-pl-play');   // play…
  await expect.poll(async () => (await player(page)).playing).toBe(true);
  await page.click('.lb-player .lb-pl-play');   // …and pause: saved
  await expect.poll(async () => (await player(page)).playing).toBe(false);
  await page.reload();
  await page.waitForFunction(() => window.__lib);
  await page.click('.lb-book');
  await expect(page.locator('.lb-audio-resume')).toHaveText(/^Resume at Chapter 10, 0:0[89]$/);
  await page.click('.lb-listen');
  await expect.poll(async () => (await player(page)).index).toBe(2);
  await expect.poll(async () => (await player(page)).time).toBeGreaterThan(7.5);   // a short pause: no rewind
});

test('smart rewind: back a little after a pause, more after a long one, never past the chapter start', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(async () => {
    const { smartRewind } = window.__libPlayer;
    return [10e3, 45e3, 5 * 60e3, 30 * 60e3, 3 * 3600e3, 24 * 3600e3].map(smartRewind);
  })).toEqual([0, 5, 10, 15, 20, 30]);
  // chapter names leave out what every file of the book starts with
  expect(await page.evaluate(async () => {
    const { chapterName } = window.__libPlayer;
    return [['The Wild Robot - Chapter 1.mp3', 'The Wild Robot - Chapter 2.mp3'], ['Chapter 1.wav', 'Chapter 2.wav'], ['01 Intro.mp3', '02 The Island.mp3'], ['Disc1/01.mp3', 'Disc1/02.mp3'], ['Wild_Robot_01.m4b']]
      .map(set => { const ts = set.map(name => ({ name })); return ts.map((x, i) => chapterName(x, i, ts)); });
  })).toEqual([['Chapter 1', 'Chapter 2'], ['Chapter 1', 'Chapter 2'], ['01 Intro', '02 The Island'], ['01', '02'], ['Wild Robot 01']]);
  await addAudio(page);
  // it was paused 5 minutes ago, 12 s into chapter 2
  await page.evaluate(async () => {
    const { saveListen } = await import('/src/library/store.js');
    await saveListen({ bookId: window.__lib.state.books[0].id, track: 1, time: 12, rate: 1, pausedAt: Date.now() - 5 * 60e3 });
  });
  await page.click('.lb-listen');
  await expect(page.locator('.lb-toast')).toHaveText('Went back 10 seconds');
  const p = await player(page);
  expect(p.index).toBe(1);
  expect(p.time).toBeLessThan(3);
  // a day away, 6 s into a chapter: back to its start only
  await page.click('.lb-player .lb-pl-x');
  await page.evaluate(async () => {
    const { saveListen } = await import('/src/library/store.js');
    await saveListen({ bookId: window.__lib.state.books[0].id, track: 1, time: 6, rate: 1, pausedAt: Date.now() - 24 * 3600e3 });
  });
  await page.click('.lb-book');
  await page.click('.lb-listen');
  await expect.poll(async () => (await player(page)).playing).toBe(true);
  expect((await player(page)).time).toBeLessThan(1.5);
  expect((await player(page)).index).toBe(1);
});

test('bookmarks, chapters, and the big view with the keyboard', async ({ page }) => {
  await open(page);
  await addAudio(page);
  await page.click('.lb-listen');
  await page.click('.lb-pl-big');
  const big = page.locator('.lb-big');
  await expect(big.locator('.lb-pl-title')).toHaveText('The Wild Robot');
  await expect(big.locator('.lb-pl-play')).toBeFocused();
  await page.keyboard.press('Space');   // the focused play button: pause
  await expect.poll(async () => (await player(page)).playing).toBe(false);
  await page.evaluate(() => { window.__libPlayer.audio.currentTime = 7; });
  await big.locator('.lb-pl-mark').click();
  await expect(page.locator('.lb-toast')).toHaveText('Bookmark at Chapter 1 · 0:07');
  await big.locator('.lb-big-more summary').click();
  await big.locator('.lb-pl-chapters button').nth(1).click();
  expect((await player(page)).index).toBe(1);
  await expect(big.locator('.lb-pl-marks li')).toHaveText(['Chapter 1 · 0:07']);
  await big.locator('.lb-pl-markgo').click();
  await expect.poll(async () => { const p = await player(page); return [p.index, Math.round(p.time)]; }).toEqual([0, 7]);
  // arrows: back 15 / forward 30
  await big.locator('.lb-pl-rate').focus();
  await page.keyboard.press('ArrowRight');
  expect((await player(page)).time).toBeGreaterThan(19);
  await page.keyboard.press('ArrowLeft');
  expect(Math.round((await player(page)).time)).toBeLessThan(6);
  // next / previous chapter
  await big.locator('.lb-pl-next').click();
  expect((await player(page)).index).toBe(1);
  await big.locator('.lb-pl-prev').click();
  expect((await player(page)).index).toBe(0);
  await big.locator('.lb-pl-marks .lb-pl-markdel').click();
  await expect(big.locator('.lb-pl-marks li')).toHaveText(['No bookmarks yet.']);
  await page.keyboard.press('Escape');
  await expect(big).toHaveCount(0);
  await expect(page.locator('.lb-player .lb-pl-big')).toBeFocused();
});

test('deleting the audio frees its space; the book stays', async ({ page }) => {
  await open(page);
  await addAudio(page);
  await page.click('.lb-listen');
  await page.click('.lb-book');
  await page.click('.lb-audio-del');
  await expect(page.locator('.lb-dialog')).toContainText('frees 1 MB');
  await page.click('.lb-btn-danger');
  await expect(page.locator('.lb-toast')).toHaveText('Freed 1 MB');
  await expect(page.locator('.lb-player')).toHaveCount(0);   // it was playing: the player closes
  const left = await page.evaluate(() => new Promise(res => {
    const r = indexedDB.open('library:books');
    r.onsuccess = () => { const tx = r.result.transaction(['tracks', 'audio']); const a = tx.objectStore('tracks').count(), b = tx.objectStore('audio').count(); tx.oncomplete = () => { r.result.close(); res([a.result, b.result]); }; };
  }));
  expect(left).toEqual([0, 0]);
  await expect(page.locator('.lb-book')).toHaveCount(1);
  await expect(page.locator('.lb-book .lb-has-audio')).toHaveCount(0);
  // files that aren't audio are left out
  await page.click('.lb-book');
  const ch = page.waitForEvent('filechooser');
  await page.click('.lb-audio-add');
  await (await ch).setFiles([{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') }, CHAPTERS[2]]);
  await expect(page.locator('.lb-audio-sum')).toHaveText(/^1 chapter/);
});

test('Spanish: the player and the big view are translated', async ({ page }) => {
  await open(page, { lang: 'es' });
  await addAudio(page);
  await expect(page.locator('.lb-audio-sum')).toHaveText(/^3 capítulos/);
  await page.click('.lb-listen');
  await page.click('.lb-pl-big');
  await page.locator('.lb-big .lb-pl-mark').click();
  await page.locator('.lb-big-more summary').click();
  await page.keyboard.press('Escape');
  await page.click('.lb-player .lb-pl-x');
  await page.click('.lb-book');
  await page.click('.lb-audio-del');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [...window.__libMissing])).toEqual([]);
});

// ClassMap Slides 14: present and record (a lesson video saved on this device), and the deck as a
// video (MP4 or WebM) or a looping GIF, all made in the browser
import { test, expect } from '@playwright/test';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };

// The browser's screen, microphone and camera, played by a canvas and a tone (no real devices)
async function fakeDevices(page, { refuse = false } = {}) {
  await page.addInitScript(refuse => {
    const canvasStream = () => {
      const c = document.createElement('canvas'); c.width = 320; c.height = 180;
      const g = c.getContext('2d'); let n = 0;
      setInterval(() => { g.fillStyle = `hsl(${(n += 7) % 360} 60% 50%)`; g.fillRect(0, 0, 320, 180); }, 40);
      return c.captureStream(25);
    };
    window.__asked = [];
    navigator.mediaDevices.getDisplayMedia = async o => { window.__asked.push(['screen', o]); if (refuse) throw new DOMException('no', 'NotAllowedError'); return canvasStream(); };
    navigator.mediaDevices.getUserMedia = async o => {
      window.__asked.push([o.video ? 'camera' : 'mic', o]);
      if (o.video) return canvasStream();
      const ac = new AudioContext(), osc = ac.createOscillator(), dst = ac.createMediaStreamDestination();
      osc.connect(dst); osc.start();
      return dst.stream;
    };
  }, refuse);
}
async function deck(page) {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  const id = await page.evaluate(async () => {
    const { newDeck, textBlock } = await import('/src/slides/model.js');
    const { docFromLines } = await import('/src/slides/pptx.js');
    const { saveDeck } = await import('/src/slides/store.js');
    const d = newDeck({ title: 'Volcanoes' });
    const tb = (h, p) => textBlock(docFromLines([{ kind: 'h1', content: [{ type: 'text', text: h }] }, ...p.map(x => ({ kind: 'p', content: [{ type: 'text', text: x }] }))]));
    const s2 = tb('Inside a volcano', ['Magma', 'Vent']);
    d.slides = [{ id: 'a', notes: '', blocks: [tb('Volcanoes', [])] }, { id: 'b', notes: '', blocks: [s2], anims: [{ block: s2.id, kind: 'in', fx: 'fade', by: 'para' }] }, { id: 'c', notes: '', advance: 8, blocks: [tb('Lava', ['Hot'])] }];
    await saveDeck(d);
    return d.id;
  });
  await page.goto(URL + '#/deck/' + id);
  await expect(page.locator('#editor')).toBeVisible();
  return id;
}
const share = async page => { await page.click('.sl-share-top'); await expect(page.locator('.sl-share')).toBeVisible(); };

test('present and record: microphone and camera, pause, the next slide, stop; watch and download it', async ({ page }) => {
  const errors = watch(page);
  await fakeDevices(page);
  await deck(page);
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Record yourself presenting…' }).click();
  await expect(page.locator('.sl-rec-setup')).toContainText('nothing is uploaded');
  await page.locator('.rec-cam').check();
  await page.getByRole('button', { name: 'Start recording' }).click();
  const bar = page.locator('.sl-rec-bar');
  await expect(bar).toBeVisible();
  await expect(page.locator('.sl-present .sl-rec-cam video')).toBeVisible();   // the camera, inside the slide area
  const asked = await page.evaluate(() => window.__asked.map(a => a[0]));
  expect(asked).toEqual(['screen', 'mic', 'camera']);                          // the tab first, while the click still counts
  expect(await page.evaluate(() => window.__asked[0][1].preferCurrentTab)).toBe(true);
  await expect(bar.locator('.sl-rec-time')).toHaveText(/^0:0[1-9]$/, { timeout: 6000 });   // counting (a busy computer may skip a second)
  await bar.getByRole('button', { name: 'Pause' }).click();
  await expect(page.locator('.sl-present')).toHaveClass(/rec-paused/);
  await bar.getByRole('button', { name: 'Carry on' }).click();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.sl-present-count')).toHaveText('2 of 3');
  await page.waitForTimeout(800);
  await bar.getByRole('button', { name: 'Stop recording' }).click();
  // the show ends and the recording is there to watch
  await expect(page.locator('.sl-present')).toHaveCount(0);
  const done = page.locator('.sl-rec-done');
  await expect(done.locator('video')).toHaveAttribute('src', /^blob:/);
  await expect(done).toContainText('saved only when you download it');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^Volcanoes \(recording\)\.(mp4|webm)$/);
  const size = (await (await import('fs')).promises.stat(await file.path())).size;
  expect(size).toBeGreaterThan(1000);
  // the devices are let go
  expect(await page.evaluate(() => document.querySelectorAll('.sl-rec-cam').length)).toBe(0);
  expect(errors).toEqual([]);
});

test('present and record: Escape stops the recording too; a refused tab share says so and leaves Present', async ({ page }) => {
  const errors = watch(page);
  await fakeDevices(page);
  await deck(page);
  await share(page);
  await page.locator('.sl-share-tile[data-k="record"] .sl-share-go').click();
  await page.locator('.rec-mic').uncheck();
  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect(page.locator('.sl-rec-bar')).toBeVisible();
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await expect(page.locator('.sl-rec-done video')).toBeVisible();
  expect(await page.evaluate(() => window.__asked.map(a => a[0]))).toEqual(['screen']);   // no microphone asked for
  expect(errors).toEqual([]);
});

test('a refused tab share: a message, and back to editing', async ({ page }) => {
  await fakeDevices(page, { refuse: true });
  await deck(page);
  await page.click('.sl-deck-more');
  await page.getByRole('menuitem', { name: 'Record yourself presenting…' }).click();
  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect(page.locator('.sl-toast')).toContainText("Recording didn't start");
  await expect(page.locator('.sl-present')).toHaveCount(0);
});

test('the deck as a video: an MP4 (or WebM) with each slide, its steps and its own auto-advance time', async ({ page }) => {
  const errors = watch(page);
  await deck(page);
  const r = await page.evaluate(async () => {
    const id = location.hash.split('/').pop();
    const d = await (await import('/src/slides/store.js')).loadDeck(id);
    const v = await import('/src/slides/video.js');
    if (!v.canMakeVideo()) return { skip: true };
    const steps = await v.deckVideo(d, { seconds: 3, steps: true, quality: '720' });
    const plain = await v.deckVideo(d, { seconds: 3, steps: false, quality: '720' });
    const head = new Uint8Array(await steps.blob.slice(0, 12).arrayBuffer());
    return { ext: steps.ext, type: steps.blob.type, w: steps.w, h: steps.h, s1: steps.seconds, s2: plain.seconds, head: String.fromCharCode(...head.slice(4, 8)), webm: head[0] === 0x1a && head[1] === 0x45 };
  });
  test.skip(!!r.skip, 'no WebCodecs in this browser');
  expect([r.w, r.h]).toEqual([1280, 720]);
  if (r.ext === 'mp4') { expect(r.type).toBe('video/mp4'); expect(r.head).toBe('ftyp'); } else expect(r.webm).toBe(true);
  // 3 s + (slide 2: 2 steps of 1.5 s, plus the title, at least 1.5 s each = 4.5 s) + 8 s for the slide with its own time
  expect(r.s1).toBeGreaterThan(3 + 4.5 + 8 - 0.2);
  expect(r.s1).toBeLessThan(3 + 4.5 + 8 + 0.3);
  expect(r.s2).toBeGreaterThan(3 + 3 + 8 - 0.2);
  expect(r.s2).toBeLessThan(3 + 3 + 8 + 0.3);
  expect(errors).toEqual([]);
});

test('the deck as a GIF from Share: a looping picture with one frame per slide and step', async ({ page }) => {
  const errors = watch(page);
  await deck(page);
  await share(page);
  await page.locator('.sl-share-tile[data-k="gif"] .sl-share-go').click();
  await expect(page.locator('.sl-share-out [data-o="download"]')).toBeVisible({ timeout: 60000 });
  const dl = page.waitForEvent('download');
  await page.click('.sl-share-out [data-o="download"]');
  const file = await dl;
  expect(file.suggestedFilename()).toBe('Volcanoes.gif');
  const bytes = await (await import('fs')).promises.readFile(await file.path());
  expect(bytes.subarray(0, 6).toString('latin1')).toBe('GIF89a');
  expect(bytes.readUInt16LE(6)).toBe(800);                                     // width
  expect(bytes.includes(Buffer.from('NETSCAPE2.0', 'latin1'))).toBe(true);     // it loops
  let frames = 0; for (let i = 0; i < bytes.length - 1; i++) if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9) frames++;
  expect(frames).toBe(5);                                                     // title, 3 for the steps, the last slide
  expect(errors).toEqual([]);
});

test('Spanish: recording, video and GIF are translated', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await deck(page);
  await page.click('.sl-share-top');
  await expect(page.locator('.sl-share')).toContainText('Vídeo (MP4)');
  await expect(page.locator('.sl-share')).toContainText('Grábate presentando');
  await page.locator('.sl-share-tile[data-k="record"] .sl-share-go').click();
  await expect(page.locator('.sl-rec-setup')).toContainText('no se sube nada');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
});

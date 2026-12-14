// ClassMap Slides 20: the video editor (timeline): split, delete, trim, move, join, speed, mute, words
import { test, expect } from '@playwright/test';

const URL = '/slides/';
const watch = page => { const e = []; page.on('pageerror', x => e.push(String(x))); return e; };
const deckId = page => page.evaluate(() => location.hash.split('/').pop());

// A short video made in the page: a number counting up (the seconds) on a colour that changes with
// time (hue = seconds × 90), with a tone. So a frame tells which moment of the source it came from.
async function makeVideo(page, seconds = 4) {
  return page.evaluate(async seconds => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
    const st = c.captureStream(30);
    const ac = new AudioContext(); const o = ac.createOscillator(); const d = ac.createMediaStreamDestination(); o.connect(d); o.start();
    d.stream.getAudioTracks().forEach(t => st.addTrack(t));
    const type = ['video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(st, { mimeType: type }); const parts = []; rec.ondataavailable = e => parts.push(e.data);
    const t0 = performance.now(); rec.start(100);
    await new Promise(res => { const f = () => { const s = (performance.now() - t0) / 1000; g.fillStyle = `hsl(${s * 90},70%,45%)`; g.fillRect(0, 0, 640, 360); g.fillStyle = '#fff'; g.font = 'bold 120px sans-serif'; g.fillText(s.toFixed(1), 180, 230); if (s < seconds) requestAnimationFrame(f); else res(); }; f(); });
    rec.stop(); await new Promise(r => { rec.onstop = r; }); o.stop(); ac.close();
    const { putAsset } = await import('/src/slides/store.js');
    window.__madeType = type;
    return putAsset(new Blob(parts, { type }));
  }, seconds);
}
async function videoDeck(page) {
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  const asset = await makeVideo(page);
  const id = await page.evaluate(async asset => {
    const { newDeck } = await import('/src/slides/model.js');
    const { saveDeck } = await import('/src/slides/store.js');
    const d = newDeck({ title: 'Lab video' });
    d.slides[0].blocks.push({ id: 'vid', type: 'video', asset, size: 'l', alt: '' });
    await saveDeck(d);
    return d.id;
  }, asset);
  await page.goto(URL + '#/deck/' + id);
  await expect(page.locator('#editor')).toBeVisible();
  return { id, asset };
}
async function openEditor(page) {
  await page.locator('.sl-stage .sl-video').click({ position: { x: 8, y: 8 } });
  await page.click('[data-a="obj-edit"]');
  await expect(page.locator('.sl-ve-clip').first()).toBeVisible({ timeout: 15000 });
}
// The test clip is recorded live, so a busy computer can make it a little short of 4 s (3.9 on one).
// Lengths are checked against the clip's real length, read from the editor's "0:00.0 / 0:04.0".
const total = async page => { const m = (await page.locator('.sl-ve-time').textContent()).match(/\/\s*(\d+):(\d+(?:\.\d+)?)/); return m ? +m[1] * 60 + +m[2] : NaN; };
const lengthIs = (page, want) => expect.poll(async () => Math.abs((await total(page)) - want) < 0.16, { timeout: 5000 }).toBe(true);
const at = async (page, f) => { const r = await page.locator('.sl-ve-track').boundingBox(); await page.mouse.click(r.x + r.width * f, r.y + 6); };
// what the saved video is: its length, whether it has sound, and the colour at some moments
const madeVideo = (page, id, times = []) => page.evaluate(async ({ id, times }) => {
  const S = await import('/src/slides/store.js');
  const d = await S.loadDeck(id);
  const b = d.slides[0].blocks.find(x => x.type === 'video');
  const a = await S.getAsset(b.asset);
  const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(a.blob);
  await new Promise(r => { v.onloadedmetadata = r; });
  if (!isFinite(v.duration)) { v.currentTime = 1e7; await new Promise(r => { v.ondurationchange = r; }); }
  const dur = v.duration;
  const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d');
  const hues = [];
  for (const s of times) {
    v.currentTime = s; await new Promise(r => { v.onseeked = r; });
    g.drawImage(v, 0, 0, 64, 36);
    const [R, G, B] = g.getImageData(2, 2, 1, 1).data;
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B), dd = mx - mn;
    let h = !dd ? 0 : mx === R ? ((G - B) / dd) % 6 : mx === G ? (B - R) / dd + 2 : (R - G) / dd + 4;
    hues.push(Math.round((h * 60 + 360) % 360));
  }
  let sound = false;
  try { const ab = await new AudioContext().decodeAudioData(await a.blob.arrayBuffer()); sound = ab.duration > 0.5; } catch { /* no sound track */ }
  return { dur, hues, sound, vedit: b.vedit, asset: b.asset };
}, { id, times });
const near = (h, want) => Math.min(Math.abs(h - want), 360 - Math.abs(h - want)) < 30;

test('the timeline: pure parts (split, where a moment falls, lengths with speed)', async ({ page }) => {
  await page.goto(URL);
  const r = await page.evaluate(async () => {
    const V = await import('/src/slides/videoedit.js');
    const clips = [{ src: 0, s: 0, e: 4, speed: 1 }, { src: 1, s: 1, e: 3, speed: 2 }];
    const cut = V.split(clips, 1.5);
    return { total: V.totalLength(clips), at: V.clipAt(clips, 4.5), cut: cut.map(c => [c.s, c.e]), tooClose: V.split(clips, 0.05).length, fixed: V.fixEdit({ clips: [{ src: 7, s: 2, e: 1 }, { src: 0, s: 0, e: 2, speed: 9, pos: 'nope' }] }, 2).clips };
  });
  expect(r.total).toBe(5);
  expect(r.at).toEqual({ i: 1, start: 4, local: 0.5 });
  expect(r.cut).toEqual([[0, 1.5], [1.5, 4], [1, 3]]);
  expect(r.tooClose).toBe(2);
  expect(r.fixed).toEqual([{ src: 0, s: 0, e: 2, speed: 1, mute: false, text: '', pos: 'bottom' }]);
});

test('split, take out the middle, words over a clip: the new video is made, with its sound, and can be edited again', async ({ page }) => {
  const errors = watch(page);
  const { id, asset } = await videoDeck(page);
  await openEditor(page);
  await expect.poll(() => total(page)).toBeGreaterThan(3.7);                      // about 4 s
  const full = await total(page);
  expect(full).toBeLessThan(4.25);
  await at(page, 0.33); await page.keyboard.press('s');
  await at(page, 0.66); await page.keyboard.press('s');
  await expect(page.locator('.sl-ve-clip')).toHaveCount(3);
  await page.locator('.sl-ve-clip').nth(1).click();
  await page.keyboard.press('Delete');
  await expect(page.locator('.sl-ve-clip')).toHaveCount(2);
  await lengthIs(page, full * 2 / 3);                                             // the middle third is gone
  // undo and redo inside the editor
  await page.click('[data-v="undo"]');
  await expect(page.locator('.sl-ve-clip')).toHaveCount(3);
  await page.click('[data-v="redo"]');
  await expect(page.locator('.sl-ve-clip')).toHaveCount(2);
  await page.locator('.sl-ve-clip').nth(1).click();
  await page.fill('.sl-ve-text', 'The last part');
  await expect(page.locator('.sl-ve-cap')).toHaveText('The last part');
  await page.locator('.sl-dialog .sl-btn-primary').last().click();
  await expect(page.locator('.sl-ve')).toHaveCount(0, { timeout: 30000 });
  // the slide's video is the new one; the original is kept for editing again
  await expect.poll(async () => (await madeVideo(page, id)).asset).not.toBe(asset);
  const v = await madeVideo(page, id, [0.5, 2.0]);
  expect(v.dur).toBeGreaterThan(2.3);
  expect(v.dur).toBeLessThan(3.1);
  expect(near(v.hues[0], 45)).toBe(true);       // from the start of the source
  expect(near(v.hues[1], 300)).toBe(true);      // from its last third (the middle was taken out)
  expect(v.sound).toBe(true);
  expect(v.vedit.sources).toEqual([asset]);
  expect(v.vedit.clips.map(c => c.text)).toEqual(['', 'The last part']);
  // Edit again: the same two clips, from the original
  await openEditor(page);
  await expect(page.locator('.sl-ve-clip')).toHaveCount(2);
  await lengthIs(page, full * 2 / 3);
  await page.getByRole('button', { name: 'Cancel' }).click();
  expect(errors).toEqual([]);
});

test('trim by dragging, move a clip, join another video, speed and no sound', async ({ page }) => {
  const errors = watch(page);
  const { id } = await videoDeck(page);
  await openEditor(page);
  // trim: drag the right edge in by about a quarter
  const clip = page.locator('.sl-ve-clip').first();
  const r = await clip.boundingBox();
  await page.mouse.move(r.x + r.width - 4, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.75, r.y + r.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('.sl-ve-time')).toHaveText(/\/ 0:0(2\.[6-9]|3\.[0-4])$/);
  // join a second video (a file from this device)
  const blob = await page.evaluate(async () => {
    const { getAsset } = await import('/src/slides/store.js');
    const d = await (await import('/src/slides/store.js')).loadDeck(location.hash.split('/').pop());
    const a = await getAsset(d.slides[0].blocks[1].asset);
    const b = new Uint8Array(await a.blob.arrayBuffer());
    let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return btoa(s);
  });
  const chooser = page.waitForEvent('filechooser');
  await page.click('[data-v="add"]');
  await (await chooser).setFiles({ name: 'second.mp4', mimeType: await page.evaluate(() => window.__madeType || 'video/mp4'), buffer: Buffer.from(blob, 'base64') });
  await expect(page.locator('.sl-ve-clip')).toHaveCount(2);
  await expect(page.locator('.sl-ve-time')).toHaveText(/\/ 0:0(6\.[6-9]|7\.[0-4])$/);
  // the second one at twice the speed, without sound, and first
  await page.locator('.sl-ve-speed').selectOption('2');
  await page.locator('.sl-ve-mute').check();
  await expect(page.locator('.sl-ve-time')).toHaveText(/\/ 0:0(4\.[6-9]|5\.[0-4])$/);
  await page.click('[data-v="left"]');
  await expect(page.locator('.sl-ve-clip').first()).toHaveClass(/on/);
  await expect(page.locator('.sl-ve-clip').first()).toHaveClass(/muted/);
  // drag it back to the end
  const a = await page.locator('.sl-ve-clip').first().boundingBox(), b = await page.locator('.sl-ve-track').boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 5, a.y + a.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('.sl-ve-clip').last()).toHaveClass(/muted/);
  await page.locator('.sl-dialog .sl-btn-primary').last().click();
  await expect(page.locator('.sl-ve')).toHaveCount(0, { timeout: 30000 });
  // the deck saves a moment after the window closes (longer on a busy computer)
  await expect.poll(async () => (await madeVideo(page, id)).vedit?.sources?.length, { timeout: 15000 }).toBe(2);
  const v = await madeVideo(page, id);
  expect(v.vedit.sources).toHaveLength(2);
  expect(v.vedit.clips.map(c => [c.src, c.speed, c.mute])).toEqual([[0, 1, false], [1, 2, true]]);
  expect(v.vedit.clips[0].e).toBeLessThan(3.4);
  expect(v.dur).toBeGreaterThan(4.3);
  expect(v.dur).toBeLessThan(5.6);
  // the originals are part of the deck too (so backups and Send take them along)
  const assets = await page.evaluate(async id => { const { deckAssets } = await import('/src/slides/model.js'); return deckAssets(await (await import('/src/slides/store.js')).loadDeck(id)); }, id);
  expect(assets).toEqual(expect.arrayContaining([...v.vedit.sources, v.asset]));
  expect(errors).toEqual([]);
});

test('a recording: Edit… from "Your recording", then back to it with the shorter video', async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => localStorage.setItem('cm-welcome-seen', '1'));
  await page.goto(URL);
  const asset = await makeVideo(page, 3);
  await page.evaluate(async asset => {
    const a = await (await import('/src/slides/store.js')).getAsset(asset);
    const { recordingDone } = await import('/src/slides/record.js');
    window.__rec = recordingDone({ blob: a.blob, ext: 'mp4', seconds: 3 }, 'Fractions');
  }, asset);
  await expect(page.locator('.sl-rec-done video')).toBeVisible();
  await page.getByRole('button', { name: 'Edit…' }).click();
  await expect(page.locator('.sl-ve-clip')).toHaveCount(1, { timeout: 15000 });
  await expect(page.locator('.sl-dialog h2').last()).toHaveText('Edit your recording');
  await at(page, 0.5); await page.keyboard.press('s');
  await page.keyboard.press('Delete');
  await expect(page.locator('.sl-ve-time')).toContainText('/ 0:01.5');
  await page.locator('.sl-dialog .sl-btn-primary').last().click();
  await expect(page.locator('.sl-rec-done video')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.sl-rec-done')).toContainText(/0 min [12] s/);
  await page.locator('.sl-dialog-actions').getByRole('button', { name: 'Close' }).click();
  expect(errors).toEqual([]);
});

test('Spanish: the video editor', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cm-lang', 'es'));
  await videoDeck(page);
  await page.locator('.sl-stage .sl-video').click({ position: { x: 8, y: 8 } });
  await page.click('[data-a="obj-edit"]');
  await expect(page.locator('.sl-ve-clip').first()).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.sl-dialog h2')).toHaveText('Editar video');
  await expect(page.locator('[data-v="split"]')).toContainText('Dividir');
  await expect(page.locator('.sl-ve-clipname')).toHaveText('Clip 1 de 1');
  expect(await page.evaluate(() => [...window.__slidesMissing])).toEqual([]);
});

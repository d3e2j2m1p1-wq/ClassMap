// ═══════════════════════════════════════════════
//  Gallery: every artwork on this device, new artwork, and backups.
//  The art lives only in this browser, so backing up is right here, not buried in a menu.
// ═══════════════════════════════════════════════
import { listArtwork, loadArtwork, saveArtwork, deleteArtwork, renameArtwork, allProjectsJSON, listVersions, loadVersion } from './storage/db.js';
import { walk } from './core/layers.js';
import { createSprite, MAX_SIDE, uid } from './core/sprite.js';
import { encodeBackup, decodeBackup } from './core/format.js';
import { BUILT_IN } from './core/palettes.js';
import { readAseprite } from './core/aseprite.js';
import { pxToSprite } from './core/px.js';
import { ICONS } from './ui/icons.js';
import { sendTo, artBlob } from '../site/catalog.js';
import { t, lang } from './i18n.js';
import { openDialog, confirmBox, promptBox, toast, popover, esc, seg, bindControls } from './ui/dialogs.js';
import { thumbnail, download, openExport } from './ui/export.js';
import { loadLibrary, saveLibrary } from './ui/palette.js';
import { state, saveSettings, TOOL_DEFAULTS } from './editor/state.js';
import { openShare, pickArtwork } from './ui/share.js';
import { createPaint, maxSide as paintMaxSide } from './paint/doc.js';
import { gpuInfo } from './paint/gl.js';

let root, openArt;
const sortKey = 'pixel:sort';
const lastBackupKey = 'pixel:lastBackup';
const DAY = 864e5;

export function initGallery(el, onOpen) {
  root = el; openArt = onOpen;
  root.innerHTML = `
    <section class="px-sunset" aria-labelledby="pxSunsetTitle">
      <div>
        <h2 id="pxSunsetTitle">Pixel is leaving ClassMap</h2>
        <p>It still works for now, but it won’t get updates, and it will be taken down in a few months. Download your art to keep it: every picture in one zip, big and at its original size.</p>
      </div>
      <button type="button" class="px-btn px-btn-primary px-dl-all">${ICONS.download}<span>Download all my art</span></button>
    </section>
    <div class="px-gal-head">
      <div>
        <h1>Your artwork</h1>
        <p class="px-gal-sub">Saved on this device only. <a href="/privacy/">Nothing is uploaded.</a></p>
      </div>
      <div class="px-gal-actions">
        <select class="px-sort" aria-label="Sort artwork">
          <option value="updatedAt-desc">Last edited</option>
          <option value="name-asc">Name A–Z</option>
          <option value="createdAt-desc">Newest</option>
          <option value="size-desc">Largest</option>
        </select>
        <button type="button" class="px-btn px-btn-ghost px-share-btn">${ICONS.share}<span>Send or receive</span></button>
        <button type="button" class="px-btn px-btn-ghost px-backup">${ICONS.download}<span>Back up everything</span></button>
        <button type="button" class="px-btn px-btn-ghost px-restore">${ICONS.upload}<span>Restore</span></button>
        <button type="button" class="px-btn px-btn-ghost px-open">${ICONS.open}<span>Open file</span></button>
        <button type="button" class="px-btn px-btn-primary px-new">${ICONS.plus}<span>New artwork</span></button>
      </div>
    </div>
    <div class="px-remind" hidden></div>
    <div class="px-grid" aria-live="polite"></div>
    <input type="file" class="px-restore-file" hidden>
    <input type="file" class="px-open-file" accept=".aseprite,.ase,.px,image/*" hidden>`;
  const sort = root.querySelector('.px-sort');
  try { sort.value = localStorage.getItem(sortKey) || 'updatedAt-desc'; } catch { /* keep default */ }
  sort.addEventListener('change', () => { try { localStorage.setItem(sortKey, sort.value); } catch { /* */ } render(); });
  root.querySelector('.px-new').addEventListener('click', newArtwork);
  root.querySelector('.px-backup').addEventListener('click', backupAll);
  root.querySelector('.px-dl-all').addEventListener('click', downloadAllArt);
  root.querySelector('.px-share-btn').addEventListener('click', openShare);
  const file = root.querySelector('.px-restore-file');
  root.querySelector('.px-restore').addEventListener('click', () => file.click());
  file.addEventListener('change', () => { if (file.files[0]) restore(file.files[0]); file.value = ''; });
  root.querySelector('.px-grid').addEventListener('click', onGridClick);
  const open = root.querySelector('.px-open-file');
  root.querySelector('.px-open').addEventListener('click', () => open.click());
  open.addEventListener('change', () => { if (open.files[0]) importFile(open.files[0]); open.value = ''; });
}

const ago = t => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return new Date(t).toLocaleDateString();
};

export async function render() {
  const grid = root.querySelector('.px-grid');
  let items = [];
  try { items = await listArtwork(); } catch { grid.innerHTML = '<p class="px-empty-msg">This browser is blocking storage (private mode?). Artwork can\'t be saved here.</p>'; return; }
  const [k, dir] = root.querySelector('.px-sort').value.split('-');
  const val = m => (k === 'size' ? m.width * m.height : k === 'name' ? m.name.toLowerCase() : m[k]);
  items.sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * (dir === 'desc' ? -1 : 1));
  grid.innerHTML = items.length ? items.map(m => `
    <article class="px-card" data-id="${m.id}">
      <button type="button" class="px-card-open" aria-label="Open ${esc(m.name)}">
        <span class="px-thumb"><img src="${m.thumb || ''}" alt=""></span>
        <span class="px-card-name">${esc(m.name)}</span>
        <span class="px-card-meta">${m.kind === 'paint' ? '<b class="px-kind">Paint</b> ' : ''}${m.width} × ${m.height} · ${ago(m.updatedAt)}</span>
      </button>
      <button type="button" class="px-icon-btn px-card-more" aria-label="More for ${esc(m.name)}">${ICONS.more}</button>
    </article>`).join('') : `
    <div class="px-empty">
      <img src="/art/wren-card.webp" alt="" width="180">
      <p class="px-empty-hand">A blank page, ready for pixels.</p>
      <button type="button" class="px-btn px-btn-primary px-empty-new">${ICONS.plus}<span>New artwork</span></button>
    </div>`;
  grid.querySelector('.px-empty-new')?.addEventListener('click', newArtwork);
  remind(items.length);
}

// A gentle nudge when nothing has been backed up for 30 days
function remind(count) {
  const box = root.querySelector('.px-remind');
  let since = 0, last = 0;
  try {
    last = Number(localStorage.getItem(lastBackupKey)) || 0;
    since = Number(localStorage.getItem('pixel:since')) || 0;
    if (!since) { since = Date.now(); localStorage.setItem('pixel:since', since); }
  } catch { /* */ }
  const due = count > 0 && Date.now() - Math.max(last, since) > 30 * DAY;
  box.hidden = !due;
  if (due) {
    box.innerHTML = `<span>${last ? 'No backup in over a month.' : 'Your artwork has never been backed up.'} Clearing this browser's data would erase it.</span><button type="button" class="px-btn px-btn-primary">Back up now</button>`;
    box.querySelector('button').addEventListener('click', backupAll);
  }
}

async function onGridClick(e) {
  const card = e.target.closest('.px-card'); if (!card) return;
  const id = card.dataset.id;
  if (e.target.closest('.px-card-open')) { openArt(id); return; }
  const more = e.target.closest('.px-card-more'); if (!more) return;
  const m = document.createElement('div');
  m.className = 'px-menu';
  m.innerHTML = `<button type="button" data-a="info">Info and versions…</button><button type="button" data-a="rename">Rename</button><button type="button" data-a="dup">Duplicate</button><button type="button" data-a="send">Send to another device…</button>
    <button type="button" data-a="slides">Send to Slides…</button><button type="button" data-a="notes">Send to Notes…</button>
    <button type="button" data-a="png">Export PNG…</button><button type="button" data-a="del" class="danger">Delete</button>`;
  const pop = popover(more, m, { side: 'below' });
  m.addEventListener('click', async ev => {
    const a = ev.target.closest('button')?.dataset.a; if (!a) return;
    pop.close();
    if (a === 'send') { pickArtwork([id]); return; }
    // Send to Slides or Notes (src/site/catalog.js): the app opens in a new tab (Slides asks which deck)
    if (a === 'slides' || a === 'notes') {
      sendTo(a, async () => { const r = await artBlob(id); return { type: 'picture', ...r, title: r.alt }; })
        .catch(err => toast(/webgl/i.test(err?.message) ? 'Paint pictures need WebGL2, which this browser doesn’t have.' : err?.message || "Couldn't send it. Try again."));
      return;
    }
    try {
      const sp = await loadArtwork(id);
      if (a === 'rename') {
        const name = await promptBox('Rename artwork', sp.name);
        if (name) { await renameArtwork(id, name); render(); }
      }
      if (a === 'dup') {
        sp.id = uid(); sp.name = sp.name + ' copy'; sp.createdAt = sp.updatedAt = Date.now();
        await saveArtwork(sp, thumbnail(sp)); render(); toast('Duplicated');
      }
      if (a === 'png') { if (sp.kind === 'paint') (await import('./paint/editor.js')).exportPaint(sp); else openExport(sp); }
      if (a === 'info') infoSheet(sp);
      if (a === 'del' && await confirmBox('Delete artwork?', `"${sp.name}" will be deleted from this device. This can't be undone.`, { ok: 'Delete', danger: true })) {
        await deleteArtwork(id); render(); toast('Deleted');
      }
    } catch (err) { toast(err.message); }
  });
}

// ── Info sheet: details, plus the automatic version backups (restore one as a copy) ──
async function infoSheet(sp) {
  const meta = (await listArtwork()).find(m => m.id === sp.id);
  const versions = await listVersions(sp.id).catch(() => []);
  let layers = 0; walk(sp.layers, n => { if (n.kind !== 'group') layers++; });
  const paint = sp.kind === 'paint';
  const when = t => new Date(t).toLocaleString(lang === 'es' ? 'es' : 'en-US');   // the app's language, not the browser's
  const kb = b => (b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toFixed(1) + ' MB');
  const body = document.createElement('div');
  body.className = 'px-col-dialog';
  body.innerHTML = `
    <dl class="px-info-list">
      <dt>Size</dt><dd>${sp.width} × ${sp.height} pixels</dd>
      <dt>Kind</dt><dd>${paint ? 'Painting' : 'Pixel art'}</dd>
      <dt>Layers</dt><dd>${layers}</dd>${paint ? `<dt>Background</dt><dd>${sp.background ? esc(sp.background) : 'See-through'}</dd>` : `<dt>Frames</dt><dd>${sp.frames.length}</dd>
      <dt>Colour mode</dt><dd>${sp.colorMode === 'indexed' ? 'Indexed' : 'RGBA'} · ${sp.palette.length} palette colours</dd>`}
      <dt>Created</dt><dd>${when(sp.createdAt)}</dd><dt>Changed</dt><dd>${when(sp.updatedAt)}</dd>
      <dt>On this device</dt><dd>${meta ? kb(meta.bytes) : '—'}</dd>
    </dl>
    <div class="px-mini-label">Version backups</div>
    ${versions.length ? `<div class="px-versions">${versions.map(v => `<div class="px-version"><img src="${v.thumb || ''}" alt=""><span><b>${when(v.at)}</b><br><span class="px-hint">${kb(v.size)}</span></span>
      <button type="button" class="px-btn px-btn-ghost" data-v="${esc(v.key)}">Restore as a copy</button></div>`).join('')}</div>`
    : '<p class="px-hint">None yet. A snapshot is taken when you open the artwork and every few minutes while you edit (Settings → General).</p>'}`;
  body.addEventListener('click', async e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    try {
      const old = await loadVersion(b.dataset.v);
      const at = versions.find(v => v.key === b.dataset.v).at;
      old.id = uid(); old.name = `${sp.name} (${new Date(at).toLocaleDateString()} ${new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
      old.createdAt = old.updatedAt = Date.now();
      await saveArtwork(old, thumbnail(old));
      body.closest('.px-overlay')?.querySelector('.px-dialog-x')?.click();
      render(); toast(`Restored as "${old.name}"`);
    } catch (err) { toast(err.message || "Couldn't restore that version"); }
  });
  openDialog({ title: sp.name, body, className: 'px-col-dlg', actions: [{ label: 'Close', kind: 'primary' }] });
}

// ── New artwork: pixel art (Pixel's editor) or a painting (Paint mode) ──
const PRESETS = [[16, 16], [32, 32], [64, 64], [128, 128], [256, 256], [160, 144], [320, 180], [640, 360]];
const PAINT_PRESETS = [[1920, 1080, 'Screen'], [2048, 2048, 'Square'], [2480, 3508, 'A4 page'], [3000, 2000, 'Photo'], [4000, 3000, 'Large']];
const kindKey = 'pixel:newKind';

export function newArtwork() {
  const gpu = gpuInfo();
  const paintMax = gpu ? Math.min(paintMaxSide(), gpu.maxTexture) : 0;
  let kind = 'pixel';
  try { if (localStorage.getItem(kindKey) === 'paint' && gpu) kind = 'paint'; } catch { /* */ }
  let w = 32, h = 32, pw = 1920, ph = 1080, bg = 'white';
  const lib = loadLibrary();
  const pals = [...BUILT_IN.map((p, i) => ['b' + i, p]), ...lib.map((p, i) => ['u' + i, p])];
  const body = document.createElement('div');
  body.className = 'px-new-art';
  body.innerHTML = `
    <div class="px-na-kind">${seg('kind', kind, [['pixel', 'Pixel art'], ['paint', 'Painting <em class="px-beta">beta</em>']])}</div>
    <p class="px-hint px-na-kind-hint"></p>
    <label class="px-field"><span>Name</span><input type="text" class="px-na-name" maxlength="80" value="${esc(t('Untitled'))}" autofocus></label>
    <div class="px-na-pixel">
      <div class="px-mini-label">Size</div>
      <div class="px-presets">${PRESETS.map(([a, b]) => `<button type="button" data-w="${a}" data-h="${b}">${a} × ${b}</button>`).join('')}</div>
      <div class="px-wh">
        <label class="px-field"><span>Width</span><input type="number" class="px-na-w" min="1" max="${MAX_SIDE}" value="32"></label>
        <span class="px-wh-x">×</span>
        <label class="px-field"><span>Height</span><input type="number" class="px-na-h" min="1" max="${MAX_SIDE}" value="32"></label>
      </div>
      <label class="px-field"><span>Starting palette</span><select class="px-na-pal">
        ${pals.map(([k, p]) => `<option value="${k}">${esc(p.name)}</option>`).join('')}<option value="none">Empty</option></select></label>
      <div class="px-mini-label">Colour mode</div>
      ${seg('mode', 'rgba', [['rgba', 'RGBA (any colour)'], ['indexed', 'Indexed (palette colours only)']])}
    </div>
    <div class="px-na-paint">
      <div class="px-mini-label">Size</div>
      <div class="px-presets px-paint-presets">${PAINT_PRESETS.filter(([a, b]) => Math.max(a, b) <= paintMax).map(([a, b, n]) => `<button type="button" data-w="${a}" data-h="${b}"><b>${n}</b> ${a} × ${b}</button>`).join('')}</div>
      <div class="px-wh">
        <label class="px-field"><span>Width</span><input type="number" class="px-np-w" min="16" max="${paintMax}" value="1920"></label>
        <span class="px-wh-x">×</span>
        <label class="px-field"><span>Height</span><input type="number" class="px-np-h" min="16" max="${paintMax}" value="1080"></label>
      </div>
      <p class="px-hint">Up to ${paintMax} pixels a side on this device.</p>
      <div class="px-mini-label">Background</div>
      ${seg('bg', 'white', [['white', 'White'], ['clear', 'See-through'], ['color', 'Colour…']])}
      <input type="color" class="px-np-bg" value="#fff8ec" hidden aria-label="Background colour">
    </div>`;
  const $ = q => body.querySelector(q);
  const showKind = () => {
    $('.px-na-pixel').hidden = kind !== 'pixel'; $('.px-na-paint').hidden = kind !== 'paint';
    $('.px-na-kind-hint').textContent = kind === 'pixel'
      ? 'Square pixels, a palette and animation frames: for sprites, game art and pixel pictures.'
      : 'Smooth brushes with pen pressure on a big canvas: for drawings and paintings.';
  };
  const mark = () => {
    body.querySelectorAll('.px-na-pixel .px-presets button').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.w === w && +b.dataset.h === h)));
    body.querySelectorAll('.px-paint-presets button').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.w === pw && +b.dataset.h === ph)));
  };
  $('.px-na-pixel .px-presets').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    w = +b.dataset.w; h = +b.dataset.h; $('.px-na-w').value = w; $('.px-na-h').value = h; mark();
  });
  $('.px-paint-presets').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    pw = +b.dataset.w; ph = +b.dataset.h; $('.px-np-w').value = pw; $('.px-np-h').value = ph; mark();
  });
  for (const sel of ['.px-na-w', '.px-na-h']) $(sel).addEventListener('input', () => { w = Number($('.px-na-w').value); h = Number($('.px-na-h').value); mark(); });
  for (const sel of ['.px-np-w', '.px-np-h']) $(sel).addEventListener('input', () => { pw = Number($('.px-np-w').value); ph = Number($('.px-np-h').value); mark(); });
  if (!gpu) {
    const b = body.querySelector('.px-na-kind [data-v="paint"]');
    b.disabled = true; b.title = 'Painting needs a browser with WebGL2';
  }
  mark(); showKind();
  let mode = 'rgba';
  bindControls(body, (k, v) => {
    if (k === 'mode') mode = v;
    if (k === 'kind') { kind = v; showKind(); try { localStorage.setItem(kindKey, v); } catch { /* */ } }
    if (k === 'bg') { bg = v; $('.px-np-bg').hidden = v !== 'color'; }
  });
  return openDialog({
    title: 'New artwork', body, className: 'px-new-dialog',
    onOpen: ov => setTimeout(() => {   // select "Untitled", unless typing has already started somewhere
      const n = ov.querySelector('.px-na-name'), a = document.activeElement;
      if (n.value === t('Untitled') && (a === n || !ov.contains(a))) n.select();
    }, 0),
    actions: [{ label: 'Cancel', value: null }, {
      label: 'Create', kind: 'primary', onClick: async () => {
        const name = $('.px-na-name').value.trim() || t('Untitled');
        let sp;
        if (kind === 'paint') {
          if (!(pw >= 16 && ph >= 16 && pw <= paintMax && ph <= paintMax && Number.isInteger(pw) && Number.isInteger(ph))) { toast(`Size must be whole numbers from 16 to ${paintMax}`); return false; }
          sp = createPaint({ name, width: pw, height: ph, background: bg === 'white' ? '#ffffff' : bg === 'clear' ? null : $('.px-np-bg').value });
        } else {
          if (!(w >= 1 && h >= 1 && w <= MAX_SIDE && h <= MAX_SIDE && Number.isInteger(w) && Number.isInteger(h))) { toast(`Size must be whole numbers from 1 to ${MAX_SIDE}`); return false; }
          const k = $('.px-na-pal').value;
          const pal = k === 'none' ? [] : (k[0] === 'b' ? BUILT_IN : lib)[Number(k.slice(1))].colors;
          if (mode === 'indexed' && !pal.length) { toast('Indexed artwork needs a starting palette'); return false; }
          sp = createSprite({ name, width: w, height: h, palette: mode === 'indexed' ? pal.slice(0, 256) : pal, colorMode: mode });
        }
        try { await saveArtwork(sp, thumbnail(sp)); } catch (err) { toast("Couldn't save: " + err.message); return false; }
        openArt(sp.id);
      },
    }],
  });
}

// Open an .aseprite / .ase file or an image as a new artwork
export async function importFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ase = /\.(aseprite|ase)$/i.test(file.name) || (bytes[4] === 0xE0 && bytes[5] === 0xA5);
  if (/\.px$/i.test(file.name)) {
    try {
      const { sprite, warnings } = await pxToSprite(bytes, file.name.replace(/\.[^.]+$/, '') || 'Imported');
      if (!sprite.palette.length) sprite.palette = BUILT_IN[0].colors.map(c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 255]);
      await saveArtwork(sprite, thumbnail(sprite));
      openArt(sprite.id);
      if (warnings.length) toast(warnings.join(' '), 6000);
    } catch (err) { toast(err instanceof RangeError ? "Couldn't read that .px file (it may be from a newer Pixquare)." : err.message || "Couldn't open that file", 6000); }
    return;
  }
  if (!ase) return newFromImage(file);
  try {
    const { sprite, warnings } = await readAseprite(bytes);
    sprite.name = file.name.replace(/\.[^.]+$/, '') || 'Imported';
    if (!sprite.palette.length) sprite.palette = BUILT_IN[0].colors.map(c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 255]);
    await saveArtwork(sprite, thumbnail(sprite));
    openArt(sprite.id);
    if (warnings.length) toast(warnings.join(' '), 6000);
  } catch (err) { toast(err.message || "Couldn't open that file", 5000); }
}

// An image dropped on the gallery becomes a new artwork of the same size
export async function newFromImage(file) {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = k < 1; g.drawImage(bmp, 0, 0, w, h);
    const sp = createSprite({ name: (file.name || 'Image').replace(/\.[^.]+$/, ''), width: w, height: h, palette: BUILT_IN[0].colors });
    sp.cels[0].pixels.set(g.getImageData(0, 0, w, h).data);
    await saveArtwork(sp, thumbnail(sp));
    openArt(sp.id);
  } catch { toast("Couldn't open that image"); }
}

// ── Backup and restore ──
export async function backupAll() {
  try {
    const projects = await allProjectsJSON();
    if (!projects.length) { toast('Nothing to back up yet'); return; }
    let settings = {};
    try { settings = { palettes: loadLibrary(), settings: JSON.parse(localStorage.getItem('pixel:settings') || '{}') }; } catch { /* */ }
    const bytes = await encodeBackup(projects, settings);
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    download(new Blob([bytes], { type: 'application/octet-stream' }), `classmap-pixel-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.cmpixel`);
    try { localStorage.setItem(lastBackupKey, Date.now()); } catch { /* */ }
    toast(`Backed up ${projects.length} artwork${projects.length === 1 ? '' : 's'}`);
    render();
  } catch (err) { toast("Couldn't make the backup: " + err.message); }
}

export async function restore(file) {
  let data;
  try { data = await decodeBackup(new Uint8Array(await file.arrayBuffer())); } catch (err) { toast(err.message, 4000); return; }
  const have = new Map((await listArtwork()).map(m => [m.id, m]));
  const newer = data.projects.filter(p => !have.has(p.id) || have.get(p.id).updatedAt < p.updatedAt);
  const same = data.projects.length - newer.length;
  const ok = await confirmBox('Restore backup?',
    `${newer.length} artwork${newer.length === 1 ? '' : 's'} will be added or updated${same ? `; ${same} already up to date will be skipped` : ''}. Artwork not in the backup stays as it is.`,
    { ok: 'Restore' });
  if (!ok) return;
  for (const sp of newer) await saveArtwork(sp, thumbnail(sp));
  if (data.settings?.palettes?.length) {
    const lib = loadLibrary(), names = new Set(lib.map(p => p.name));
    saveLibrary([...lib, ...data.settings.palettes.filter(p => !names.has(p.name))]);
  }
  const st = data.settings?.settings;
  if (st && typeof st === 'object') {
    // keep the tools' option shapes even if the backup came from an older version
    const tools = Object.fromEntries(Object.entries(TOOL_DEFAULTS).map(([k, d]) => [k, { ...d, ...(st.tools?.[k] || {}) }]));
    Object.assign(state.settings, st, { tools });
    saveSettings();
  }
  toast(`Restored ${newer.length} artwork${newer.length === 1 ? '' : 's'}`);
  render();
}


// ── Pixel is retiring (Dec 2026): every artwork as ordinary pictures, in one zip ──
// Big (whole-number enlargement, pixels kept sharp) plus the original size; animations as GIFs.
// Paint pictures are already full size: one copy. Everything is made here, on this device.
async function bigArt(sp, k) {
  const [{ finalFrame }, { encodeGIF }] = await Promise.all([import('./core/compose.js'), import('./core/gif.js')]);
  const W = sp.width, H = sp.height, BW = W * k, BH = H * k;
  const scale = px => {
    const out = new Uint8ClampedArray(BW * BH * 4);
    for (let y = 0; y < BH; y++) {
      const row = ((y / k) | 0) * W;
      for (let x = 0; x < BW; x++) {
        const s = (row + ((x / k) | 0)) * 4, d = (y * BW + x) * 4;
        out[d] = px[s]; out[d + 1] = px[s + 1]; out[d + 2] = px[s + 2]; out[d + 3] = px[s + 3];
      }
    }
    return out;
  };
  if (sp.frames.length > 1) {
    const frames = sp.frames.map(f => ({ pixels: scale(finalFrame(sp, f.id)), delayMs: f.durationMs || 100 }));
    return new Blob([encodeGIF(frames, BW, BH)], { type: 'image/gif' });
  }
  const c = document.createElement('canvas');
  c.width = BW; c.height = BH;
  c.getContext('2d').putImageData(new ImageData(scale(finalFrame(sp, sp.frames[0].id)), BW, BH), 0, 0);
  return new Promise(r => c.toBlob(r, 'image/png'));
}

export async function downloadAllArt() {
  const btn = root?.querySelector('.px-dl-all');
  const arts = await listArtwork().catch(() => []);
  // the words on screen are English: Pixel's translator turns them into Spanish (t() only for file names)
  if (!arts.length) { toast('There’s no art on this device.'); return; }
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="cm-orbit cm-orbit-sm" aria-hidden="true"></span><span>Getting your art ready…</span>'; }
  let failed = 0;
  try {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const used = new Set();
    const fileName = (name, ext) => {
      const base = String(name || t('Untitled')).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'art';
      let f = base + ext;
      for (let i = 2; used.has(f.toLowerCase()); i++) f = `${base} (${i})${ext}`;
      used.add(f.toLowerCase());
      return f;
    };
    for (const a of arts) {
      try {
        const sp = await loadArtwork(a.id);
        const { blob } = await artBlob(a.id);
        const file = fileName(a.name, blob.type === 'image/gif' ? '.gif' : '.png');
        if (sp.kind === 'paint') { zip.file(file, blob); continue; }
        const k = Math.max(1, Math.round(640 / Math.max(sp.width, sp.height)));
        zip.file(file, k > 1 ? await bigArt(sp, k) : blob);
        zip.file(`${t('Original size')}/${file}`, blob);
      } catch { failed++; }
    }
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    download(await zip.generateAsync({ type: 'blob' }), `classmap-pixel-art-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.zip`);
    toast(failed ? 'Some pictures couldn’t be added.' : 'Your art is downloaded.');
  } catch (err) {
    toast('Couldn’t make the zip.' + (err?.message ? ' ' + err.message : ''));
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = `${ICONS.download}<span>Download all my art</span>`; }
  }
}

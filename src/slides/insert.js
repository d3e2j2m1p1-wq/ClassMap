// ═══════════════════════════════════════════════
//  ClassMap Slides: the dialogs for adding and editing blocks — icons, the illustration library,
//  Pixel art, charts, diagrams, embeds, buttons, sources and links. Each returns the new data
//  (or null when cancelled); the editor turns that into one Undo step.
// ═══════════════════════════════════════════════
import { pickSound, soundTitle } from './sounds.js';
import { t } from './i18n.js';
import { $, $$, el, esc, openDialog, toast, pickFile } from './ui.js';
import { getTheme, themeVars } from './themes.js';
import { chartSVG, CHART_KINDS } from './charts.js';
import { diagramSVG, DIAGRAM_KINDS } from './diagrams.js';
import { parseEmbed, providerName } from './embeds.js';
import { LIBRARY, LIBRARY_BASE } from './library.js';
import { slideTitle } from './model.js';

// A small area painted in the deck's theme, for previews
function previewBox(deck) {
  const p = el('div', { class: 'sl-preview' });
  p.setAttribute('style', themeVars(getTheme(deck)));
  return p;
}
const seg = (items, value, attr) => `<div class="sl-seg" role="group">${items.map(([v, l]) => `<button type="button" data-${attr}="${v}" aria-pressed="${v === value}">${esc(t(l))}</button>`).join('')}</div>`;
const pressSeg = (box, attr, b) => $$(`[data-${attr}]`, box).forEach(x => x.setAttribute('aria-pressed', String(x === b)));

// ── Icons (Tabler, MIT; the list loads only when this opens) ──
export async function pickIcon() {
  const { ICONS, ICON_GROUPS } = await import('./icon-data.js');
  const body = el('div', { class: 'sl-iconpick' });
  body.innerHTML = `<input type="search" class="sl-iconpick-q" placeholder="${esc(t('Search icons (in English): star, plant, bus…'))}" aria-label="${esc(t('Search icons'))}" autofocus>
    <div class="sl-iconpick-groups">${ICON_GROUPS.map((g, i) => `<button type="button" class="sl-mood" data-g="${i}" aria-pressed="false">${esc(t(g))}</button>`).join('')}</div>
    <div class="sl-iconpick-grid" role="listbox"></div><p class="sl-hint-line">${esc(t('Icons by Tabler (MIT licence).'))}</p>`;
  const grid = $('.sl-iconpick-grid', body), q = $('.sl-iconpick-q', body);
  let group = -1, picked = null;
  const draw = () => {
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    const list = ICONS.filter(([n, g, tags]) => (group < 0 || g === group) && words.every(w => n.includes(w) || tags.includes(w))).slice(0, 240);
    grid.innerHTML = list.map(([n, , , svg]) => `<button type="button" class="sl-iconpick-i" data-n="${esc(n)}" title="${esc(n.replace(/-/g, ' '))}" aria-label="${esc(n.replace(/-/g, ' '))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${svg}</svg></button>`).join('')
      || `<p class="sl-empty-msg">${esc(t('Nothing matches'))}</p>`;
  };
  q.addEventListener('input', () => { group = -1; pressSeg(body, 'g', null); draw(); });
  body.addEventListener('click', e => {
    const g = e.target.closest('[data-g]');
    if (g) { group = group === +g.dataset.g ? -1 : +g.dataset.g; $$('[data-g]', body).forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.g === group))); draw(); }
    const i = e.target.closest('[data-n]');
    if (i) { const it = ICONS.find(x => x[0] === i.dataset.n); picked = { name: it[0], svg: it[3] }; $('.sl-dialog-x', body.closest('.sl-overlay')).click(); }
  });
  draw();
  await openDialog({ title: t('Icon'), body, className: 'sl-wide-dialog', actions: [{ label: t('Cancel'), value: null }] });
  return picked;
}

// ── The ClassMap illustration library → a picture blob ──
export async function pickIllustration() {
  const body = el('div', { class: 'sl-libpick' });
  body.innerHTML = `<input type="search" class="sl-iconpick-q" placeholder="${esc(t('Search pictures'))}" aria-label="${esc(t('Search pictures'))}" autofocus>
    <div class="sl-libpick-grid">${LIBRARY.map(([f, name, tags]) => `<button type="button" class="sl-libpick-i" data-f="${esc(f)}" data-s="${esc((name + ' ' + tags + ' ' + t(name)).toLowerCase())}">
      <img src="${LIBRARY_BASE}${esc(f)}" alt="" loading="lazy"><span>${esc(t(name))}</span></button>`).join('')}</div>`;
  // pictures not added to the site yet just don't show
  $$('img', body).forEach(img => img.addEventListener('error', () => img.closest('button').remove(), { once: true }));
  $('.sl-iconpick-q', body).addEventListener('input', e => {
    const w = e.target.value.toLowerCase().trim();
    $$('.sl-libpick-i', body).forEach(b => { b.hidden = !!w && !b.dataset.s.includes(w); });
  });
  let picked = null;
  body.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { picked = b; $('.sl-dialog-x', body.closest('.sl-overlay')).click(); } });
  await openDialog({ title: t('ClassMap pictures'), body, className: 'sl-wide-dialog', actions: [{ label: t('Cancel'), value: null }] });
  if (!picked) return null;
  try {
    const r = await fetch(LIBRARY_BASE + picked.dataset.f);
    if (!r.ok) throw new Error();
    return { blob: await r.blob(), alt: t(LIBRARY.find(x => x[0] === picked.dataset.f)[1]) };
  } catch { toast(t("Couldn't load that picture. Check the connection and try again.")); return null; }
}

// ── Pixel art from the Pixel gallery on this device → a picture (animated ones become a GIF) ──
export async function pickPixel() {
  const db = await import('../pixel/storage/db.js');
  let arts = [];
  try { arts = (await db.listArtwork()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)); } catch { /* none */ }
  const body = el('div', { class: 'sl-libpick' });
  body.innerHTML = arts.length
    ? `<div class="sl-libpick-grid">${arts.map(a => `<button type="button" class="sl-libpick-i px" data-id="${esc(a.id)}"><img src="${esc(a.thumb || '')}" alt=""><span>${esc(a.name || t('Untitled'))}</span></button>`).join('')}</div>`
    : `<p>${esc(t('No Pixel art on this device yet.'))} <a href="/pixel/" target="_blank" rel="noopener">${esc(t('Open Pixel'))}</a></p>`;
  let picked = null;
  body.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) { picked = b.dataset.id; $('.sl-dialog-x', body.closest('.sl-overlay')).click(); } });
  await openDialog({ title: t('Pixel art'), body, className: 'sl-wide-dialog', actions: [{ label: t('Cancel'), value: null }] });
  if (!picked) return null;
  const [{ finalFrame }, { encodeGIF }] = await Promise.all([import('../pixel/core/compose.js'), import('../pixel/core/gif.js')]);
  const sp = await db.loadArtwork(picked);
  const W = sp.width, H = sp.height;
  let blob;
  if (sp.frames.length > 1) {
    const frames = sp.frames.map(f => ({ pixels: finalFrame(sp, f.id), delayMs: f.durationMs || 100 }));
    blob = new Blob([encodeGIF(frames, W, H)], { type: 'image/gif' });
  } else {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(finalFrame(sp, sp.frames[0].id)), W, H), 0, 0);
    blob = await new Promise(r => c.toBlob(r, 'image/png'));
  }
  return { blob, alt: sp.name || '' };
}

// ── A small editable grid (charts) ──
function gridEditor(head, rows, onChange) {
  const wrap = el('div', { class: 'sl-grid-edit' });
  const draw = () => {
    wrap.innerHTML = `<table><tr>${head.map((h, c) => `<th><input data-r="-1" data-c="${c}" value="${esc(h)}" aria-label="${esc(c ? t('Series name') : t('Labels'))}" ${c ? '' : 'disabled placeholder="' + esc(t('Label')) + '"'}></th>`).join('')}</tr>
      ${rows.map((r, i) => `<tr>${head.map((_, c) => `<td><input data-r="${i}" data-c="${c}" value="${esc(r[c] ?? '')}" inputmode="${c ? 'decimal' : 'text'}"></td>`).join('')}</tr>`).join('')}</table>
      <div class="sl-grid-btns"><button type="button" class="sl-link-btn" data-g="row">+ ${esc(t('Row'))}</button><button type="button" class="sl-link-btn" data-g="col">+ ${esc(t('Series'))}</button>
      <button type="button" class="sl-link-btn" data-g="-row" ${rows.length < 2 ? 'disabled' : ''}>− ${esc(t('Row'))}</button><button type="button" class="sl-link-btn" data-g="-col" ${head.length < 3 ? 'disabled' : ''}>− ${esc(t('Series'))}</button></div>`;
  };
  // Slides 18: paste a block of cells from a spreadsheet, and it fills the grid from that cell
  wrap.addEventListener('paste', e => {
    const text = e.clipboardData?.getData('text/plain') || '';
    if (!/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    const r0 = +e.target.dataset.r, c0 = +e.target.dataset.c;
    const cells = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map(l => l.split('\t'));
    cells.forEach((line, i) => line.forEach((v, j) => {
      const r = r0 + i, c = c0 + j;
      if (c >= 12) return;
      while (c >= head.length) { head.push(t('Series {}', head.length)); rows.forEach(x => x.push('')); }
      if (r < 0) head[c] = v.trim();
      else { while (r >= rows.length && rows.length < 60) rows.push(head.map(() => '')); if (rows[r]) rows[r][c] = v.trim(); }
    }));
    draw(); onChange();
  });
  wrap.redraw = () => draw();
  wrap.addEventListener('input', e => {
    const r = +e.target.dataset.r, c = +e.target.dataset.c;
    if (r < 0) head[c] = e.target.value; else rows[r][c] = e.target.value;
    onChange();
  });
  wrap.addEventListener('click', e => {
    const g = e.target.closest('[data-g]')?.dataset.g;
    if (!g) return;
    if (g === 'row') rows.push(head.map(() => ''));
    if (g === 'col') { head.push(t('Series {}', head.length)); rows.forEach(r => r.push('')); }
    if (g === '-row' && rows.length > 1) rows.pop();
    if (g === '-col' && head.length > 2) { head.pop(); rows.forEach(r => r.pop()); }
    draw(); onChange();
  });
  draw();
  return wrap;
}

const KIND_HINT = {
  pie: 'Pie and Donut use the first series.', donut: 'Pie and Donut use the first series.', number: 'Big number shows the first series, up to four.',
  scatter: 'Scatter puts the first series across and the second one up. Each row is one dot.', stacked: 'Stacked puts each row’s series on top of each other.',
};
// linked: the chart follows a table on its slide (made with "Make a chart")
export async function editChart(deck, chart, { linked = false } = {}) {
  const c = structuredClone(chart);
  c.head = c.head?.length > 1 ? c.head : ['', t('Series {}', 1)];
  c.rows = c.rows?.length ? c.rows.map(r => c.head.map((_, i) => r[i] ?? '')) : [['', '']];
  let follows = linked;
  const body = el('div', { class: 'sl-edit2' });
  const prev = previewBox(deck);
  body.innerHTML = `<div class="sl-edit2-form">${seg(CHART_KINDS, c.kind, 'kind')}<p class="sl-hint-line sl-ch-hint"></p>
    <div class="sl-ch-follow" ${follows ? '' : 'hidden'}><p>${esc(t('This chart follows the table on this slide. Change the numbers in the table and the chart changes too.'))}</p>
      <button type="button" class="sl-link-btn sl-ch-unlink">${esc(t('Stop following the table'))}</button></div>
    <div class="sl-ch-data" ${follows ? 'hidden' : ''}><p class="sl-hint-line">${esc(t('Type the numbers, paste cells from a spreadsheet, or bring in a file.'))}
      <button type="button" class="sl-link-btn sl-ch-file">${esc(t('Bring in data…'))}</button></p></div></div>`;
  const form = $('.sl-edit2-form', body);
  const hint = () => { $('.sl-ch-hint', body).textContent = t(KIND_HINT[c.kind] || 'Each row is a label; each column after it is a series.'); };
  const draw = () => { prev.innerHTML = `<figure class="sl-chart">${chartSVG(c)}</figure>`; };
  const grid = gridEditor(c.head, c.rows, draw);
  $('.sl-ch-data', body).append(grid);
  body.append(prev);
  body.addEventListener('click', async e => {
    const b = e.target.closest('[data-kind]');
    if (b) { c.kind = b.dataset.kind; pressSeg(body, 'kind', b); hint(); draw(); return; }
    if (e.target.closest('.sl-ch-unlink')) { follows = false; $('.sl-ch-follow', body).hidden = true; $('.sl-ch-data', body).hidden = false; return; }
    if (e.target.closest('.sl-ch-file')) {
      const [f] = await pickFile({ accept: '.csv,.tsv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      if (!f) return;
      try {
        const { readSheetFile } = await import('./merge.js');
        const got = (await readSheetFile(f)).filter(r => r.some(v => String(v ?? '').trim()));
        if (got.length < 2) { toast(t('That file has no rows to chart.')); return; }
        const cols = Math.min(12, Math.max(2, ...got.map(r => r.length)));
        const fit = r => Array.from({ length: cols }, (_, i) => String(r[i] ?? '').trim());
        c.head.splice(0, c.head.length, ...fit(got[0]));
        c.rows.splice(0, c.rows.length, ...got.slice(1, 61).map(fit));
        if (got.length > 61) toast(t('Only the first 60 rows came in.'));
        grid.redraw(); draw();
      } catch { toast(t('That file could not be read. Try a CSV or an Excel file.')); }
    }
  });
  hint(); draw();
  let ok = false;
  await openDialog({ title: t('Chart'), body, className: 'sl-wide-dialog', actions: [{ label: t('Cancel'), value: null }, { label: t('Done'), kind: 'primary', onClick: () => { ok = true; } }] });
  return ok ? { kind: c.kind, head: c.head, rows: c.rows, from: follows ? chart.from : undefined } : null;
}

export async function editDiagram(deck, d) {
  const x = { kind: d.kind || 'flow', text: d.text || '' };
  const body = el('div', { class: 'sl-edit2' });
  const prev = previewBox(deck);
  body.innerHTML = `<div class="sl-edit2-form">${seg(DIAGRAM_KINDS, x.kind, 'kind')}
    <label class="sl-field"><span>${esc(t('One item per line. Indent a line (Tab or spaces) to put it under the one above.'))}</span>
    <textarea class="sl-dg-text" rows="10" spellcheck="true"></textarea></label></div>`;
  body.append(prev);
  const ta = $('textarea', body);
  ta.value = x.text;
  const draw = () => { prev.innerHTML = `<figure class="sl-diagram">${diagramSVG(x)}</figure>`; };
  ta.addEventListener('input', () => { x.text = ta.value; draw(); });
  // Tab indents instead of leaving the box
  ta.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const s = ta.selectionStart, start = ta.value.lastIndexOf('\n', s - 1) + 1;
    if (e.shiftKey) { if (ta.value.startsWith('  ', start)) { ta.setRangeText('', start, start + 2, 'preserve'); ta.selectionStart = ta.selectionEnd = Math.max(start, s - 2); } }
    else { ta.setRangeText('  ', start, start, 'preserve'); ta.selectionStart = ta.selectionEnd = s + 2; }
    x.text = ta.value; draw();
  });
  body.addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b) { x.kind = b.dataset.kind; pressSeg(body, 'kind', b); draw(); } });
  draw();
  let ok = false;
  await openDialog({ title: t('Diagram'), body, className: 'sl-wide-dialog', actions: [{ label: t('Cancel'), value: null }, { label: t('Done'), kind: 'primary', onClick: () => { ok = true; } }] });
  return ok ? x : null;
}

export async function editEmbed(e0 = {}) {
  const body = el('div', { class: 'sl-dialog-col' });
  body.innerHTML = `<label class="sl-field"><span>${esc(t('Link or embed code'))}</span><input type="text" class="sl-emb-url" autofocus placeholder="https://www.youtube.com/watch?v=…"></label>
    <p class="sl-emb-who"></p>
    <p class="sl-hint-line">${esc(t('Works with YouTube, Vimeo, Loom, Google Drive, Docs and Forms, Canva, Figma, Miro, Airtable, CodePen, CodeSandbox, StackBlitz, Typeform, HubSpot forms, Calendly and most web pages. Nothing loads until someone taps it.'))}</p>`;
  const inp = $('input', body), who = $('.sl-emb-who', body);
  inp.value = e0.url || '';
  const show = () => { const p = parseEmbed(inp.value); who.textContent = p ? t('Shows: {}', providerName(p)) : inp.value.trim() ? t("That doesn't look like a web address") : ''; };
  inp.addEventListener('input', show);
  show();
  let out = null;
  await openDialog({ title: t('Embed'), body, actions: [{ label: t('Cancel'), value: null }, { label: t('Done'), kind: 'primary', onClick: () => {
    const p = parseEmbed(inp.value);
    if (!p) { inp.focus(); show(); return false; }
    out = p;
  } }] });
  return out;
}

export async function editButton(deck, b0 = {}) {
  const body = el('div', { class: 'sl-dialog-col' });
  let sound = b0.sound || '';
  body.innerHTML = `<label class="sl-field"><span>${esc(t('Button text'))}</span><input type="text" class="bt-label" maxlength="120" autofocus></label>
    <label class="sl-field"><span>${esc(t('Goes to'))}</span><select class="bt-to"><option value="">${esc(t('A web address'))}</option>
      ${deck.slides.map((s, i) => `<option value="${esc(s.id)}">${esc(t('Slide {}', i + 1) + (slideTitle(s) ? ': ' + slideTitle(s) : ''))}</option>`).join('')}<option value="__sound">${esc(t('Plays a sound'))}</option></select></label>
    <label class="sl-field bt-href-f"><span>${esc(t('Web address'))}</span><input type="url" class="bt-href" placeholder="https://"></label>
    <div class="sl-field bt-sound-f"><span>${esc(t('Sound'))}</span><button type="button" class="sl-mo-snd bt-sound"></button></div>
    <label class="sl-field"><span>${esc(t('Look'))}</span><select class="bt-look"><option value="solid">${esc(t('Filled'))}</option><option value="outline">${esc(t('Outline'))}</option></select></label>`;
  $('.bt-label', body).value = b0.label || '';
  $('.bt-to', body).value = b0.sound ? '__sound' : b0.slide && deck.slides.some(s => s.id === b0.slide) ? b0.slide : '';
  $('.bt-href', body).value = b0.href || '';
  $('.bt-look', body).value = b0.look || 'solid';
  const paintSound = () => { $('.bt-sound', body).textContent = sound ? soundTitle(sound) : t('Choose a sound…'); };
  const sync = () => { const v = $('.bt-to', body).value; $('.bt-href-f', body).hidden = !!v; $('.bt-sound-f', body).hidden = v !== '__sound'; };
  $('.bt-to', body).addEventListener('change', async () => { sync(); if ($('.bt-to', body).value === '__sound' && !sound) { const r = await pickSound({ kind: 'sfx' }); if (r) sound = r; paintSound(); } });
  $('.bt-sound', body).addEventListener('click', async () => { const r = await pickSound({ kind: 'sfx', value: sound }); if (r !== null) sound = r; paintSound(); });
  sync(); paintSound();
  let out = null;
  await openDialog({ title: t('Button'), body, actions: [{ label: t('Cancel'), value: null }, { label: t('Done'), kind: 'primary', onClick: () => {
    const to = $('.bt-to', body).value;
    const playing = to === '__sound' && sound;
    const slide = playing || to === '__sound' ? '' : to;
    let href = $('.bt-href', body).value.trim();
    if (href && !/^(https?:|mailto:)/i.test(href)) href = 'https://' + href;
    out = { label: $('.bt-label', body).value.trim() || t('Button'), slide, href: slide || to === '__sound' ? '' : href, sound: playing ? sound : '', look: $('.bt-look', body).value };
  } }] });
  return out;
}

// "Title | https://…" or just a link, one per line
export const parseSources = text => String(text).split('\n').map(l => l.trim()).filter(Boolean).map(l => {
  const m = l.match(/^(.*?)\s*[|–—-]\s*(https?:\/\/\S+)\s*$/) || l.match(/^()(https?:\/\/\S+)$/) || l.match(/^(.*?)\s+(https?:\/\/\S+)$/);
  return m ? { title: m[1].trim(), url: m[2] } : null;
}).filter(Boolean);
export async function editSources(s0 = { items: [] }) {
  const body = el('div', { class: 'sl-dialog-col' });
  body.innerHTML = `<label class="sl-field"><span>${esc(t('One source per line: a link, or a title | link'))}</span><textarea class="src-text" rows="8" autofocus placeholder="NASA Climate Kids | https://climatekids.nasa.gov"></textarea></label>`;
  $('textarea', body).value = s0.items.map(i => (i.title ? i.title + ' | ' : '') + i.url).join('\n');
  let out = null;
  await openDialog({ title: t('Sources'), body, actions: [{ label: t('Cancel'), value: null }, { label: t('Done'), kind: 'primary', onClick: () => { out = parseSources($('textarea', body).value); } }] });
  return out;
}

// A link: a web address, or another slide in this deck
export async function linkDialog(deck, current = '') {
  const body = el('div', { class: 'sl-dialog-col' });
  const curSlide = current.startsWith('#slide=') ? current.slice(7) : '';
  body.innerHTML = `<label class="sl-field"><span>${esc(t('Web address'))}</span><input type="text" class="ln-href" placeholder="https://" autofocus></label>
    <label class="sl-field"><span>${esc(t('Or a slide in this deck'))}</span><select class="ln-slide"><option value="">—</option>
      ${deck.slides.map((s, i) => `<option value="${esc(s.id)}">${esc(t('Slide {}', i + 1) + (slideTitle(s) ? ': ' + slideTitle(s) : ''))}</option>`).join('')}</select></label>`;
  $('.ln-href', body).value = curSlide ? '' : current;
  $('.ln-slide', body).value = curSlide;
  let out = null;
  const r = await openDialog({ title: t('Link'), body, actions: [{ label: t('Remove link'), value: 'remove' }, { label: t('Cancel'), value: null }, { label: t('Save'), kind: 'primary', onClick: () => {
    const sl = $('.ln-slide', body).value;
    out = sl ? { href: '#slide=' + sl, label: slideTitle(deck.slides.find(s => s.id === sl)) || t('Slide {}', deck.slides.findIndex(s => s.id === sl) + 1) } : { href: $('.ln-href', body).value.trim() };
  } }] });
  if (r === 'remove') return { href: '' };
  return out;
}

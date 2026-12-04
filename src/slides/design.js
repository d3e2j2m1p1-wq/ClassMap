// ═══════════════════════════════════════════════
//  ClassMap Slides: the design dialogs. Layout picker (with suggestions for the slide you're on),
//  theme picker (12 built-in themes, mood chips, your own themes), the theme builder (colours,
//  fonts, a logo, Match a picture) and Page setup (size, margins, header, footer, slide numbers).
//  Nothing here changes a word on a slide.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { $, $$, el, esc, openDialog, pickFile, toast } from './ui.js';
import { LAYOUTS, LAYOUT_PICS, layoutOf } from './layouts.js';
import { THEMES, MOODS, FONTS, buildTheme, themeFromImage, contrast, getTheme } from './themes.js';
import { thumb, ensureFonts } from './render.js';
import { docText } from './model.js';
import { isVisual } from './blockdata.js';
import { putAsset } from './store.js';
import { formatPicker, pickedFormat } from './editor.js';

const layoutBtn = (L, on) => `<button type="button" class="sl-layout" data-layout="${L.id}" aria-pressed="${on}">
  <svg viewBox="0 0 64 36" aria-hidden="true">${LAYOUT_PICS[L.id] || ''}</svg><span>${esc(t(L.name))}</span></button>`;

// Layouts that suit what's on the slide
export function suggestLayouts(slide) {
  const imgs = slide.blocks.filter(isVisual).length;
  const texts = slide.blocks.filter(b => b.type === 'text');
  const nodes = texts.flatMap(b => b.doc.content || []);
  const items = Math.max(0, ...nodes.filter(n => /_list$/.test(n.type)).map(n => (n.content || []).length));
  const body = nodes.filter(n => n.type !== 'heading');
  const text = texts.map(b => docText(b.doc)).join('\n').trim();
  const bodyText = docText({ type: 'doc', content: body }).trim();
  const out = [];
  if (imgs >= 2) out.push('gallery');
  if (imgs === 1 && text) out.push('image-left', 'image-right');
  if (items >= 3) out.push('steps', 'timeline', 'agenda');
  if (items >= 4) out.push('two');
  if (/^[\s$€£¥]*[\d.,]+\s*[%+]?/.test(bodyText || text) && text.length < 120) out.push('big');
  if (!items && body.length && body.length <= 2 && bodyText.length > 30 && bodyText.length < 320) out.push('quote');
  if (!imgs && !bodyText && text) out.push('title', 'section');
  const cur = layoutOf(slide).id;
  return [...new Set(out)].filter(x => x !== cur).slice(0, 4);
}

export function layoutPicker(slide) {
  const cur = layoutOf(slide).id;
  const sug = suggestLayouts(slide);
  const body = el('div', { class: 'sl-layout-pick' });
  body.innerHTML = (sug.length ? `<p class="sl-pick-label">${esc(t('Suggested for this slide'))}</p>
    <div class="sl-layouts sl-suggested">${sug.map(id => layoutBtn(LAYOUTS.find(l => l.id === id), false)).join('')}</div>` : '')
    + `<p class="sl-pick-label">${esc(t('All layouts'))}</p><div class="sl-layouts">${LAYOUTS.map(L => layoutBtn(L, L.id === cur)).join('')}</div>`
    + `<p class="sl-hint-line">${esc(t('Changing the layout moves your text and pictures. It never deletes a word.'))}</p>`;
  let picked = null;
  return openDialog({
    title: t('Layout'), body, className: 'sl-wide-dialog', actions: [{ label: t('Close'), value: null }],
    onOpen: ov => {
      body.addEventListener('click', e => {
        const b = e.target.closest('[data-layout]');
        if (!b) return;
        picked = b.dataset.layout;
        $('.sl-dialog-x', ov).click();
      });
      setTimeout(() => ($('.sl-suggested [data-layout]', body) || $('[aria-pressed="true"]', body))?.focus(), 0);
    },
  }).then(() => picked);
}

// ── Themes ──
const SAVED = 'slides:themes';
export function savedThemes() { try { const a = JSON.parse(localStorage.getItem(SAVED) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } }
function saveTheme(th) {
  const all = savedThemes().filter(x => x.key !== th.key);
  all.unshift(th);
  try { localStorage.setItem(SAVED, JSON.stringify(all.slice(0, 24))); } catch { /* still applied to the deck */ }
}
function deleteSaved(key) { try { localStorage.setItem(SAVED, JSON.stringify(savedThemes().filter(x => x.key !== key))); } catch { /* */ } }

const like = (deck, theme, customTheme) => ({ format: deck.format, setup: deck.setup, slides: deck.slides, theme, customTheme });

// Returns { theme, customTheme } to apply, { build: initialOrNull, match } to open the builder, or null
export function themePicker(deck, slide) {
  const body = el('div', { class: 'sl-theme-pick' });
  const mine = savedThemes();
  const curKey = deck.theme === 'custom' ? 'custom:' + (deck.customTheme?.key || '') : deck.theme;
  body.innerHTML = `
    <p class="sl-pick-label">${esc(t('Mood'))}</p>
    <div class="sl-moods">${MOODS.map(([id, name, th]) => `<button type="button" class="sl-mood" data-mood="${th}" aria-pressed="false">${esc(t(name))}</button>`).join('')}</div>
    <p class="sl-pick-label">${esc(t('Themes'))}</p>
    <div class="sl-themes sl-builtin"></div>
    <div class="sl-theme-mine" ${mine.length || deck.theme === 'custom' ? '' : 'hidden'}><p class="sl-pick-label">${esc(t('Your themes'))}</p><div class="sl-themes sl-mine"></div></div>
    <div class="sl-theme-actions">
      <button type="button" class="sl-btn sl-btn-ghost" data-act="match">${esc(t('Match a picture'))}</button>
      <button type="button" class="sl-btn sl-btn-ghost" data-act="brand">${esc(t('From a PowerPoint or Google Slides'))}</button>
      <button type="button" class="sl-btn sl-btn-ghost" data-act="build">${esc(t('Make your own'))}</button>
      <button type="button" class="sl-btn sl-btn-ghost" data-act="edit" ${deck.theme === 'custom' ? '' : 'hidden'}>${esc(t('Edit this theme'))}</button>
    </div>`;
  let pick = null, result = null;
  const card = (key, name, th, custom) => {
    const b = el('button', { type: 'button', class: 'sl-theme', 'data-key': key, 'aria-pressed': String(key === curKey) });
    b.append(thumb(like(deck, th, custom), slide, 156));
    b.append(el('span', {}, esc(name)));
    b.addEventListener('click', () => {
      pick = { theme: th, customTheme: custom };
      $$('.sl-theme', body).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    });
    return b;
  };
  const builtin = $('.sl-builtin', body);
  THEMES.forEach(th => builtin.append(card(th.id, t(th.name), th.id, undefined)));
  const mineEl = $('.sl-mine', body);
  const list = deck.theme === 'custom' && deck.customTheme && !mine.some(m => m.key === deck.customTheme.key) ? [deck.customTheme, ...mine] : mine;
  list.forEach(ct => {
    const c = card('custom:' + (ct.key || ''), ct.name || t('My theme'), 'custom', ct);
    mineEl.append(c);
  });
  ensureFonts(like(deck, 'custom', { fonts: list.flatMap(x => x.fonts || []) }));
  body.addEventListener('click', e => {
    const m = e.target.closest('[data-mood]');
    if (m) {
      $$('.sl-mood', body).forEach(x => x.setAttribute('aria-pressed', String(x === m)));
      const c = $(`.sl-theme[data-key="${m.dataset.mood}"]`, body);
      c?.click(); c?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      c?.classList.remove('hl'); void c?.offsetWidth; c?.classList.add('hl');
    }
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a) {
      result = a === 'match' ? { build: null, match: true } : a === 'brand' ? { brand: true } : a === 'edit' ? { build: deck.customTheme } : { build: null };
      $('.sl-dialog-x', body.closest('.sl-overlay')).click();
    }
  });
  return openDialog({
    title: t('Theme'), body, className: 'sl-wide-dialog',
    actions: [{ label: t('Cancel'), value: null }, { label: t('Apply'), kind: 'primary', value: true }],
    onOpen: () => setTimeout(() => $('.sl-mine .sl-theme[aria-pressed="true"]', body)?.scrollIntoView({ block: 'nearest' }), 0),
  }).then(v => result || (v && pick ? pick : null));
}

// The theme builder: a few choices → a whole theme that's easy to read
const FONT_OPTIONS = extra => [...FONTS, ...extra.map(f => [f.family, `'${f.family}', system-ui, sans-serif`])];
export async function themeBuilder(deck, slide, initial = null, { match = false } = {}) {
  const src = { name: t('My theme'), bg: '#FFFDF7', fg: '#2B1D1A', h: '#2B1D1A', accent: '#F25F6B', fontH: FONTS[0][1], fontB: FONTS[0][1], logo: '', logoPos: 'none', ...(initial?.src || {}) };
  if (initial?.name) src.name = initial.name;
  let fonts = [...(initial?.fonts || [])];
  const key = initial?.key || Math.random().toString(36).slice(2, 10);
  const body = el('div', { class: 'sl-builder' });
  const fontSelect = (cls, label) => `<label class="sl-field"><span>${esc(label)}</span><select class="${cls}"></select></label>`;
  body.innerHTML = `
    <div class="sl-builder-form">
      <label class="sl-field"><span>${esc(t('Theme name'))}</span><input type="text" class="tb-name" maxlength="40"></label>
      <div class="sl-colors-row">
        ${[['bg', 'Background'], ['fg', 'Text'], ['h', 'Titles'], ['accent', 'Accent']].map(([k, l]) => `<label class="sl-colorfield"><input type="color" class="tb-${k}" aria-label="${esc(t(l))}">${esc(t(l))}</label>`).join('')}
      </div>
      <button type="button" class="sl-btn sl-btn-ghost tb-match">${esc(t('Match a picture'))}</button>
      ${fontSelect('tb-fontH', t('Title font'))}
      ${fontSelect('tb-fontB', t('Text font'))}
      <button type="button" class="sl-link-btn tb-upload">${esc(t('Upload a font (stays on this device)'))}</button>
      <div class="sl-colors-row">
        <button type="button" class="sl-btn sl-btn-ghost tb-logo">${esc(t('Add a logo'))}</button>
        <label class="sl-field"><span>${esc(t('Logo place'))}</span><select class="tb-logoPos">
          ${[['none', 'No logo'], ['tr', 'Top right'], ['tl', 'Top left'], ['br', 'Bottom right'], ['bl', 'Bottom left']].map(([v, l]) => `<option value="${v}">${esc(t(l))}</option>`).join('')}
        </select></label>
      </div>
    </div>
    <div class="sl-builder-preview"><div class="tb-preview"></div><div class="tb-warn"></div></div>`;
  const q = s => $(s, body);
  const fillFonts = () => {
    for (const k of ['fontH', 'fontB']) {
      const s = q('.tb-' + k);
      s.innerHTML = FONT_OPTIONS(fonts).map(([n, v]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('');
      s.value = src[k];
      if (s.selectedIndex < 0) { s.selectedIndex = 0; src[k] = s.value; }
    }
  };
  const fill = () => {
    q('.tb-name').value = src.name;
    for (const k of ['bg', 'fg', 'h', 'accent']) q('.tb-' + k).value = src[k].slice(0, 7).toLowerCase();
    q('.tb-logoPos').value = src.logoPos;
    fillFonts();
  };
  const theme = () => ({ ...buildTheme(src), fonts, src: { ...src }, key, name: src.name || t('My theme') });
  const draw = async () => {
    const th = theme();
    const d = like(deck, 'custom', th);
    await ensureFonts(d);
    q('.tb-preview').replaceChildren(thumb(d, slide, Math.min(360, innerWidth - 80)));
    const notes = [];
    if (contrast(src.fg, src.bg) < 4.5) notes.push(t('Your text colour was hard to read on this background, so it has been adjusted.'));
    if (contrast(src.h, src.bg) < 4.5) notes.push(t('Your title colour was hard to read on this background, so it has been adjusted.'));
    if (contrast(src.accent, src.bg) < 4.5) notes.push(t('The accent is used as is for shapes; text in that colour is made darker or lighter to stay readable.'));
    q('.tb-warn').innerHTML = notes.length ? notes.map(n => `<p class="sl-warn">${esc(n)}</p>`).join('')
      : `<p class="sl-warn ok">${esc(t('All text is easy to read (contrast 4.5:1 or more).'))}</p>`;
  };
  fill(); draw();
  body.addEventListener('input', e => {
    const c = e.target.className.match(/tb-(\w+)/)?.[1];
    if (!c) return;
    src[c] = e.target.value;
    if (c !== 'name') draw();
  });
  body.addEventListener('change', e => { const c = e.target.className.match(/tb-(\w+)/)?.[1]; if (c && e.target.tagName === 'SELECT') { src[c] = e.target.value; draw(); } });
  const matchPicture = async () => {
    const [f] = await pickFile({ accept: 'image/*' });
    if (!f) return;
    try {
      const { theme: m } = await themeFromImage(f);
      Object.assign(src, { bg: m.bg, fg: m.fg, h: m.h, accent: m.accent });
      if (!initial) src.name = t('From your picture');
      fill(); draw();
    } catch { toast(t("Couldn't read colours from that picture")); }
  };
  q('.tb-match').addEventListener('click', matchPicture);
  q('.tb-upload').addEventListener('click', async () => {
    const [f] = await pickFile({ accept: '.woff2,.woff,.ttf,.otf,font/*' });
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) { toast(t('That font file is too big (8 MB at most)')); return; }
    try {
      const asset = await putAsset(f);
      const family = (f.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'My font').slice(0, 40);
      const probe = new FontFace(family, await f.arrayBuffer());
      await probe.load();
      fonts = [...fonts.filter(x => x.family !== family), { family, asset }];
      src.fontH = src.fontB = `'${family}', system-ui, sans-serif`;
      fillFonts(); draw();
      toast(t('Font added: {}', family));
    } catch { toast(t("That file isn't a font this browser can use")); }
  });
  q('.tb-logo').addEventListener('click', async () => {
    const [f] = await pickFile({ accept: 'image/*' });
    if (!f) return;
    try { src.logo = await putAsset(f); if (src.logoPos === 'none') src.logoPos = 'tr'; fill(); draw(); } catch { toast(t("Couldn't add that picture: this browser is blocking storage")); }
  });
  if (match) setTimeout(matchPicture, 0);
  let out = null;
  const actions = [{ label: t('Cancel'), value: null }, { label: t('Save and use'), kind: 'primary', onClick: () => { out = theme(); } }];
  if (initial?.key && savedThemes().some(x => x.key === initial.key)) actions.unshift({ label: t('Delete theme'), kind: 'danger', onClick: () => { deleteSaved(initial.key); out = 'deleted'; } });
  await openDialog({ title: initial ? t('Edit theme') : t('Make your own theme'), body, className: 'sl-wide-dialog', actions });
  if (out && out !== 'deleted') saveTheme(out);
  return out;
}

// ── Page setup ──
export async function pageSetup(deck) {
  const st = deck.setup || {};
  const body = el('div', { class: 'sl-setup' });
  const picker = formatPicker(deck.format, deck);
  body.append(picker);
  body.insertAdjacentHTML('beforeend', `
    <label class="sl-field"><span>${esc(t('Margins'))}</span><select class="ps-margins">
      ${[['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Wide']].map(([v, l]) => `<option value="${v}" ${st.margins === v ? 'selected' : ''}>${esc(t(l))}</option>`).join('')}
    </select></label>
    <label class="sl-field"><span>${esc(t('Header'))}</span><input type="text" class="ps-header" maxlength="120" placeholder="${esc(t('For example: the class or the unit'))}"></label>
    <label class="sl-field"><span>${esc(t('Footer'))}</span><input type="text" class="ps-footer" maxlength="120" placeholder="${esc(t('For example: your name or the date'))}"></label>
    <label class="sl-check"><input type="checkbox" class="ps-numbers" ${st.numbers ? 'checked' : ''}>${esc(t('Slide numbers'))}</label>
    <label class="sl-check"><input type="checkbox" class="ps-onTitle" ${st.onTitle ? 'checked' : ''}>${esc(t('Also on title slides'))}</label>`);
  $('.ps-header', body).value = st.header || '';
  $('.ps-footer', body).value = st.footer || '';
  let out = null;
  await openDialog({
    title: t('Page setup'), body, className: 'sl-new-dialog',
    actions: [{ label: t('Cancel'), value: null }, { label: t('Apply'), kind: 'primary', onClick: () => {
      out = {
        ...pickedFormat(picker, deck.format),
        setup: { margins: $('.ps-margins', body).value, header: $('.ps-header', body).value.trim(), footer: $('.ps-footer', body).value.trim(),
          numbers: $('.ps-numbers', body).checked, onTitle: $('.ps-onTitle', body).checked },
      };
    } }],
  });
  return out;
}
export { getTheme };

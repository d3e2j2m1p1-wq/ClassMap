// ═══════════════════════════════════════════════
//  ClassMap Slides: brand kits (Slides 16). Your school's (or your class's) colours, fonts and logo,
//  kept on this device and used in one tap:
//    • Use a kit on a deck: its theme is made from the kit (background, text and accent colours that
//      read well together, the kit's fonts, the logo in its place), and the kit's colours show first
//      in the Style panel (deck.brand).
//    • A kit can start every new deck.
//  A kit: { id, name, colors: ['#hex', …] (up to 8, the first is the main one), bg: 'light' | 'dark',
//           fontH, fontB (names from the font list), logo (a picture on this device), logoPos, isDefault }
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { $, $$, el, esc, openDialog, pickFile, toast, confirmBox } from './ui.js';
import { FONTS, FONT_GROUPS, fontCSS, buildTheme, contrast, readable, luminance } from './themes.js';
import { putAsset, assetURL } from './store.js';
import { fixBrand } from './model.js';

const KEY = 'slides:brandkits';
const HEX = /^#[0-9a-f]{6}$/i;
const POS = ['none', 'tr', 'tl', 'br', 'bl'];
export function fixKit(k) {
  if (!k || typeof k !== 'object') return null;
  const colors = (Array.isArray(k.colors) ? k.colors : []).filter(c => HEX.test(c)).map(c => c.toUpperCase()).slice(0, 8);
  if (!colors.length) return null;
  return {
    id: /^[\w-]{1,40}$/.test(k.id || '') ? k.id : 'k' + Math.random().toString(36).slice(2, 10),
    name: String(k.name || t('My brand kit')).slice(0, 60), colors, bg: k.bg === 'dark' ? 'dark' : 'light',
    fontH: fontCSS(k.fontH) ? k.fontH : '', fontB: fontCSS(k.fontB) ? k.fontB : '',
    logo: typeof k.logo === 'string' && /^[0-9a-f]{16,64}$/.test(k.logo) ? k.logo : '', logoPos: POS.includes(k.logoPos) ? k.logoPos : 'none', isDefault: !!k.isDefault,
  };
}
export function kits() { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return (Array.isArray(a) ? a : []).map(fixKit).filter(Boolean); } catch { return []; } }
function saveKits(list) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 20))); return true; } catch { toast(t("Couldn't save: this browser is blocking storage")); return false; } }
export const defaultKit = () => kits().find(k => k.isDefault) || null;

// A kit → a theme that reads well (the colours are kept as they are wherever they're clear enough)
export function kitTheme(k) {
  const main = k.colors[0];
  const dark = k.bg === 'dark';
  // the background: a very light (or very dark) tint of the main colour
  const mix = (hex, to, a) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - a) + to * a).toString(16).padStart(2, '0')).join('').toUpperCase();
  const bg = dark ? mix(main, 18, 0.86) : mix(main, 255, 0.94);
  const fg = dark ? '#F5F2EA' : '#1F1F24';
  const h = contrast(main, bg) >= 4.5 ? main : readable(main, bg, 4.5);
  const th = buildTheme({ name: k.name, bg, fg, h, accent: k.colors[1] || main, fontH: fontCSS(k.fontH) || undefined, fontB: fontCSS(k.fontB) || undefined, logo: k.logo, logoPos: k.logo ? k.logoPos : 'none' });
  // the kit's other colours become the theme's colour choices (made readable on the background)
  const slots = ['teal', 'coral', 'amber', 'green'];
  k.colors.slice(0, 4).forEach((c, i) => { th.palette[slots[i]] = contrast(c, bg) >= 3 ? c : readable(c, bg, 4.5); });
  th.key = 'kit:' + k.id;
  return th;
}
// Use a kit on a deck (as one change: the caller makes the Undo step)
export function applyKit(deck, k) {
  deck.theme = 'custom';
  deck.customTheme = kitTheme(k);
  delete deck.fonts;
  deck.brand = { id: k.id, name: k.name, colors: [...k.colors] };
  return deck;
}
export { fixBrand };
// A kit from what a deck already looks like
export function kitFromDeck(deck, getTheme) {
  const th = getTheme(deck);
  const pal = th.palette || {};
  const colors = [th.accent, th.h, pal.teal, pal.coral, pal.amber, pal.green].filter(c => HEX.test(c || ''));
  const name = (n => FONTS.find(f => f[1] === n)?.[0] || '');
  return fixKit({ name: deck.title ? t('{} kit', deck.title) : t('My brand kit'), colors: [...new Set(colors.map(c => c.toUpperCase()))], bg: luminance(th.bg) < 0.4 ? 'dark' : 'light', fontH: deck.fonts?.h || name(th.fontH), fontB: deck.fonts?.b || name(th.fontB), logo: th.logo || '', logoPos: th.logoPos || 'none' });
}

// ── The window: your kits; make, change, use, delete ──
// deck (optional): "Use on this deck" and "Make one from this deck". Resolves to a kit to use, or null.
export async function brandKitsDialog({ deck = null, getTheme = null } = {}) {
  let list = kits(), editing = null, use = null;
  const body = el('div', { class: 'sl-kits' });
  const fontOpts = v => `<option value="">${esc(t("Theme's font"))}</option>${FONT_GROUPS.map(([g, names]) => `<optgroup label="${esc(t(g))}">${names.map(n => `<option value="${esc(n)}" ${n === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('')}`;
  const paint = async () => {
    if (!editing) {
      body.innerHTML = `<p class="sl-st-note">${esc(t('A kit keeps your colours, fonts and logo on this device, ready for any deck.'))}</p>
        <ul class="sl-kit-list">${list.map(k => `<li data-kit="${esc(k.id)}"><span class="sl-kit-sw">${k.colors.map(c => `<i style="background:${c}"></i>`).join('')}</span>
          <b style="font-family:${fontCSS(k.fontH) || 'inherit'}">${esc(k.name)}</b>${k.isDefault ? `<small>${esc(t('Starts new decks'))}</small>` : ''}
          ${deck ? `<button type="button" class="sl-btn sl-btn-primary" data-k="use">${esc(t('Use on this deck'))}</button>` : ''}<button type="button" class="sl-btn sl-btn-ghost" data-k="edit">${esc(t('Change'))}</button></li>`).join('') || `<li class="sl-kit-empty">${esc(t('No brand kits yet.'))}</li>`}</ul>
        <div class="sl-kit-new"><button type="button" class="sl-btn sl-btn-ghost" data-k="new">${esc(t('New brand kit'))}</button>${deck && getTheme ? `<button type="button" class="sl-btn sl-btn-ghost" data-k="from">${esc(t('Make one from this deck'))}</button>` : ''}</div>`;
      return;
    }
    const k = editing;
    body.innerHTML = `<div class="sl-kit-edit">
      <label class="sl-field"><span>${esc(t('Name'))}</span><input type="text" class="kt-name" maxlength="60" value="${esc(k.name)}"></label>
      <div class="sl-field"><span>${esc(t('Colours (the first is the main one)'))}</span><div class="sl-kit-colors">${k.colors.map((c, i) => `<span class="sl-kit-c"><input type="color" value="${c}" data-ci="${i}" aria-label="${esc(t('Colour {}', i + 1))}"><button type="button" data-k="del-c" data-ci="${i}" aria-label="${esc(t('Remove colour {}', i + 1))}" ${k.colors.length < 2 ? 'disabled' : ''}>×</button></span>`).join('')}
        ${k.colors.length < 8 ? `<button type="button" class="sl-btn sl-btn-ghost" data-k="add-c">+ ${esc(t('Colour'))}</button>` : ''}</div></div>
      <label class="sl-field"><span>${esc(t('Background'))}</span><select class="kt-bg"><option value="light" ${k.bg !== 'dark' ? 'selected' : ''}>${esc(t('Light'))}</option><option value="dark" ${k.bg === 'dark' ? 'selected' : ''}>${esc(t('Dark'))}</option></select></label>
      <label class="sl-field"><span>${esc(t('Title font'))}</span><select class="kt-fh">${fontOpts(k.fontH)}</select></label>
      <label class="sl-field"><span>${esc(t('Text font'))}</span><select class="kt-fb">${fontOpts(k.fontB)}</select></label>
      <div class="sl-field"><span>${esc(t('Logo'))}</span><div class="sl-kit-logo">${k.logo ? '<img alt="">' : ''}<button type="button" class="sl-btn sl-btn-ghost" data-k="logo">${esc(k.logo ? t('Change the logo') : t('Add a logo'))}</button>
        <select class="kt-pos">${[['none', 'No logo'], ['tr', 'Top right'], ['tl', 'Top left'], ['br', 'Bottom right'], ['bl', 'Bottom left']].map(([v, l]) => `<option value="${v}" ${k.logoPos === v ? 'selected' : ''}>${esc(t(l))}</option>`).join('')}</select></div></div>
      <label class="sl-check"><input type="checkbox" class="kt-def" ${k.isDefault ? 'checked' : ''}> ${esc(t('Start every new deck with this kit'))}</label>
      <div class="sl-kit-preview" aria-hidden="true"></div>
      <div class="sl-kit-acts"><button type="button" class="sl-btn sl-btn-primary" data-k="save">${esc(t('Save the kit'))}</button><button type="button" class="sl-btn sl-btn-ghost" data-k="cancel">${esc(t('Cancel'))}</button>
        ${list.some(x => x.id === k.id) ? `<button type="button" class="sl-btn sl-btn-danger" data-k="delete">${esc(t('Delete the kit'))}</button>` : ''}</div></div>`;
    if (k.logo) { const u = await assetURL(k.logo); const im = $('.sl-kit-logo img', body); if (u && im) im.src = u; }
    preview();
  };
  const read = () => {
    const k = editing;
    k.name = $('.kt-name', body).value.trim() || t('My brand kit');
    $$('input[type="color"][data-ci]', body).forEach(x => { k.colors[+x.dataset.ci] = x.value.toUpperCase(); });
    k.bg = $('.kt-bg', body).value; k.fontH = $('.kt-fh', body).value; k.fontB = $('.kt-fb', body).value;
    k.logoPos = $('.kt-pos', body).value; k.isDefault = $('.kt-def', body).checked;
  };
  const preview = () => {
    const box = $('.sl-kit-preview', body);
    if (!box) return;
    const th = kitTheme(fixKit(editing) || editing);
    box.style.cssText = `background:${th.bg};color:${th.fg};font-family:${th.fontB}`;
    box.innerHTML = `<b style="font-family:${th.fontH};color:${th.h}">${esc(editing.name)}</b><span>${esc(t('Text on a slide looks like this.'))}</span><span class="sl-kit-sw">${Object.values(th.palette).map(c => `<i style="background:${c}"></i>`).join('')}</span>`;
  };
  body.addEventListener('input', () => { if (editing) { read(); preview(); } });
  body.addEventListener('click', async e => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    const k = b.dataset.k, id = b.closest('[data-kit]')?.dataset.kit;
    if (k === 'use') { use = list.find(x => x.id === id); $('.sl-dialog-x', body.closest('.sl-overlay'))?.click(); return; }
    if (k === 'edit') { editing = structuredClone(list.find(x => x.id === id)); return paint(); }
    if (k === 'new') { editing = fixKit({ name: t('My brand kit'), colors: ['#0E8A9E', '#F25F6B', '#F5B83D'], bg: 'light', logoPos: 'none' }); return paint(); }
    if (k === 'from') { editing = kitFromDeck(deck, getTheme); return paint(); }
    if (k === 'cancel') { editing = null; return paint(); }
    if (k === 'add-c') { read(); editing.colors.push(editing.colors.at(-1) || '#0E8A9E'); return paint(); }
    if (k === 'del-c') { read(); editing.colors.splice(+b.dataset.ci, 1); return paint(); }
    if (k === 'logo') {
      read();
      const [f] = await pickFile({ accept: 'image/*' });
      if (!f) return;
      try { editing.logo = await putAsset(f); if (editing.logoPos === 'none') editing.logoPos = 'br'; } catch { toast(t("Couldn't add that picture: this browser is blocking storage")); }
      return paint();
    }
    if (k === 'save') {
      read();
      const kit = fixKit(editing);
      if (!kit) return;
      list = list.filter(x => x.id !== kit.id);
      if (kit.isDefault) list.forEach(x => { x.isDefault = false; });
      list.unshift(kit);
      if (saveKits(list)) toast(t('Saved “{}”', kit.name));
      editing = null; return paint();
    }
    if (k === 'delete') {
      if (!(await confirmBox(t('Delete this brand kit?'), t('Decks that use it keep their look.'), { ok: t('Delete'), danger: true }))) return;
      list = list.filter(x => x.id !== editing.id); saveKits(list); editing = null; return paint();
    }
  });
  await paint();
  await openDialog({ title: t('Brand kits'), body, className: 'sl-wide-dialog sl-kits-dialog', actions: [{ label: t('Close'), value: null }] });
  return use;
}

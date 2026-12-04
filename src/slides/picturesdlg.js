// ═══════════════════════════════════════════════
//  ClassMap Slides: the Pictures window (Slides 11). Three ways to get a picture:
//    Your pictures: every picture already on this device (from any deck), newest first.
//    Free photos: search Openverse for CC0 / public domain photos, through ClassMap's worker
//      (stockphotos.js). Only the search words leave the device.
//    From this device: a file, as before.
//  Resolves to { asset, alt, credit } or null.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { $, $$, el, esc, openDialog, pickFile, toast } from './ui.js';
import { listAssets, assetURL, putAsset } from './store.js';

const TABS = [['mine', 'Your pictures'], ['free', 'Free photos'], ['file', 'From this device']];
let lastQuery = '';

export function pickPicture({ tab = 'mine', title = t('Pictures') } = {}) {
  let done = null, ovEl = null;
  const body = el('div', { class: 'sl-pics' });
  body.innerHTML = `<div class="sl-pics-tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${esc(t(l))}</button>`).join('')}</div>
    <div class="sl-pics-pane" role="tabpanel"></div>`;
  const pane = $('.sl-pics-pane', body);
  const finish = r => { done = r; $('.sl-dialog-x', ovEl)?.click(); };

  async function showMine() {
    pane.innerHTML = `<p class="sl-pics-note">${esc(t('Every picture in your decks on this device. Pick one to use it again.'))}</p><div class="sl-pics-grid" role="list"></div>`;
    const grid = $('.sl-pics-grid', pane);
    const list = await listAssets().catch(() => []);
    if (!list.length) { grid.outerHTML = `<p class="sl-pics-empty">${esc(t('No pictures yet. Add one from this device or find a free photo.'))}</p>`; return; }
    grid.innerHTML = list.slice(0, 300).map(a => `<button type="button" role="listitem" class="sl-pics-item" data-asset="${esc(a.hash)}" aria-label="${esc(t('Picture'))}"><img alt="" loading="lazy" decoding="async"></button>`).join('');
    $$('.sl-pics-item', grid).forEach(async b => { const u = await assetURL(b.dataset.asset); if (u) $('img', b).src = u; });
  }

  async function showFree() {
    pane.innerHTML = `<form class="sl-pics-search" role="search"><input type="search" class="sl-pics-q" maxlength="100" placeholder="${esc(t('Search free photos, e.g. volcano'))}" aria-label="${esc(t('Search free photos'))}" autofocus><button type="submit" class="sl-btn sl-btn-primary">${esc(t('Search'))}</button></form>
      <p class="sl-pics-note">${esc(t('Free to use, no credit needed (CC0 or public domain), from Openverse. Only your search words leave this device.'))}</p>
      <div class="sl-pics-grid" role="list"></div><p class="sl-pics-status" role="status"></p><button type="button" class="sl-btn sl-btn-ghost sl-pics-more" hidden>${esc(t('More'))}</button>`;
    const q = $('.sl-pics-q', pane), grid = $('.sl-pics-grid', pane), status = $('.sl-pics-status', pane), more = $('.sl-pics-more', pane);
    let page = 1, words = '';
    const search = async (next = false) => {
      if (!next) { words = q.value.trim(); page = 1; grid.innerHTML = ''; }
      if (words.length < 2) { status.textContent = t('Type at least two letters.'); return; }
      lastQuery = words;
      status.textContent = t('Searching…'); more.hidden = true;
      try {
        const res = await fetch(`/api/photos/search?${new URLSearchParams({ q: words, page: String(page) })}`);
        if (!res.ok) throw new Error(res.status);
        const o = await res.json();
        grid.insertAdjacentHTML('beforeend', o.photos.map(p => `<button type="button" role="listitem" class="sl-pics-item" data-free="${esc(p.id)}" data-title="${esc(p.title)}" data-creator="${esc(p.creator)}" data-license="${esc(p.license)}" data-page="${esc(p.page)}" title="${esc(p.title + (p.creator ? ' · ' + p.creator : ''))}" aria-label="${esc(p.title || t('Photo'))}"><img alt="" loading="lazy" decoding="async" src="/api/photos/thumb/${esc(p.id)}"></button>`).join(''));
        status.textContent = grid.children.length ? '' : t('No free photos for that. Try other words.');
        more.hidden = !o.more;
      } catch {
        status.textContent = t("Free photos aren't available right now. Check the internet connection and try again.");
      }
    };
    $('.sl-pics-search', pane).addEventListener('submit', e => { e.preventDefault(); search(); });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search(); } });   // the window keeps Enter for itself, so search here
    more.addEventListener('click', () => { page++; search(true); });
    if (lastQuery) { q.value = lastQuery; search(); }
    q.focus();
  }

  function showFile() {
    pane.innerHTML = `<div class="sl-pics-file"><button type="button" class="sl-btn sl-btn-primary" data-act="file">${esc(t('Choose a picture from this device'))}</button><p class="sl-pics-note">${esc(t('It stays on this device, in this browser.'))}</p></div>`;
  }
  const show = k => {
    $$('[data-tab]', body).forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === k)));
    ({ mine: showMine, free: showFree, file: showFile })[k]();
  };

  body.addEventListener('click', async e => {
    const tb = e.target.closest('[data-tab]');
    if (tb) return show(tb.dataset.tab);
    const it = e.target.closest('.sl-pics-item');
    if (it?.dataset.asset) return finish({ asset: it.dataset.asset, alt: '' });
    if (it?.dataset.free) {
      if (body.classList.contains('busy')) return;
      body.classList.add('busy');
      const status = $('.sl-pics-status', pane);
      status.textContent = t('Getting the photo…');
      try {
        const res = await fetch(`/api/photos/full/${encodeURIComponent(it.dataset.free)}`);
        const type = res.headers.get('Content-Type') || '';
        if (!res.ok || !type.startsWith('image/')) throw new Error(res.status);
        const asset = await putAsset(await res.blob());
        const d = it.dataset;
        return finish({ asset, alt: d.title || '', credit: { title: d.title, creator: d.creator, license: d.license, page: d.page } });
      } catch {
        status.textContent = t("That photo couldn't be downloaded. Pick another one.");
      } finally { body.classList.remove('busy'); }
      return;
    }
    if (e.target.closest('[data-act="file"]')) {
      const [f] = await pickFile({ accept: 'image/*' });
      if (!f) return;
      try { finish({ asset: await putAsset(f), alt: '' }); } catch { toast(t("Couldn't add that picture: this browser is blocking storage")); }
    }
  });
  // arrow keys move between tabs
  body.addEventListener('keydown', e => {
    const tb = e.target.closest('[data-tab]');
    if (!tb || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const all = $$('[data-tab]', body), i = all.indexOf(tb), n = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
    n.focus(); show(n.dataset.tab);
  });
  return openDialog({ title, body, className: 'sl-pics-dlg', actions: [{ label: t('Cancel'), value: null }], onOpen: ov => { ovEl = ov; show(tab); } }).then(() => done);
}

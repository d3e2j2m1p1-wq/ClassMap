// ═══════════════════════════════════════════════
//  ClassMap Slides: Your decks. Every deck on this device, with folders, tags, search and sort;
//  new decks, PowerPoint import, and backups (the decks live only in this browser, so backing up
//  is right here, with a reminder once a month).
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { $, $$, el, esc, ICONS, menu, openDialog, confirmBox, promptBox, passwordBox, toast, pickFile, download } from './ui.js';
import { listDecks, loadDeck, saveDeck, deleteDeck, allDecks, encodeDecks, decodeDecks, putAssetsFromBackup, isLocked, unlockBytes } from './store.js';
import { newDeck, cloneSlide, uid } from './model.js';
import { thumb, ensureFonts } from './render.js';
import { formatPicker, pickedFormat } from './editor.js';
import { importPptx } from './pptx.js';
import { pasteDialog, docxItems, importPdf, parseText, notesItems } from './textimport.js';
import { starterWizard } from './wizard.js';
import { fromTemplate } from './remix.js';
import { pickTemplate } from './templates.js';
import { defaultKit, applyKit } from './brandkits.js';
import { aiSettingsDialog, SPARK } from './aipanel.js';

let root, openDeckId;
let folder = '';          // '' = all decks
let tag = '';
let query = '';
const SORT = 'slides:sort', FOLDERS = 'slides:folders', LAST_BACKUP = 'slides:lastBackup', SINCE = 'slides:since';
const DAY = 864e5;
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* */ } } };

export function initGallery(el0, onOpen) {
  root = el0; openDeckId = onOpen;
  root.innerHTML = `
    <div class="sl-gal">
      <aside class="sl-gal-side" aria-label="${esc(t('Folders'))}">
        <div class="sl-side-label">${esc(t('Folders'))}</div>
        <nav class="sl-folders"></nav>
        <button type="button" class="sl-link-btn sl-new-folder">${ICONS.plus}<span>${esc(t('New folder'))}</span></button>
        <div class="sl-side-label">${esc(t('Templates'))}</div>
        <nav class="sl-tpl-nav"></nav>
        <div class="sl-tags-wrap" hidden><div class="sl-side-label">${esc(t('Tags'))}</div><div class="sl-tags"></div></div>
      </aside>
      <section class="sl-gal-main">
        <section class="sl-sunset" aria-labelledby="slSunsetTitle">
          <div>
            <h2 id="slSunsetTitle">${esc(t('Slides is leaving ClassMap'))}</h2>
            <p>${esc(t('It still works for now, but it won’t get updates, and it will be taken down in a few months. Download your decks to keep them: every deck as a PowerPoint file, in one zip, to open in PowerPoint, Google Slides or Keynote.'))}</p>
          </div>
          <button type="button" class="sl-btn sl-btn-primary sl-dl-all">${ICONS.download}<span>${esc(t('Download all my decks'))}</span></button>
        </section>
        <div class="sl-gal-head">
          <div>
            <h1>${esc(t('Your decks'))}</h1>
            <p class="sl-gal-sub">${esc(t('Saved on this device only.'))} <a href="/privacy/">${esc(t('Nothing is uploaded.'))}</a></p>
          </div>
          <div class="sl-gal-actions">
            <button type="button" class="sl-btn sl-btn-ghost sl-import">${ICONS.upload}<span>${esc(t('Import a file'))}</span></button>
            <button type="button" class="sl-btn sl-btn-ghost sl-wizard">${ICONS.list}<span>${esc(t('Starter wizard'))}</span></button>
            <button type="button" class="sl-btn sl-btn-primary sl-new">${ICONS.plus}<span>${esc(t('New deck'))}</span></button>
          </div>
        </div>
        <div class="sl-gal-tools">
          <label class="sl-search">${ICONS.search}<input type="search" placeholder="${esc(t('Search decks'))}" aria-label="${esc(t('Search decks'))}"></label>
          <select class="sl-sort" aria-label="${esc(t('Sort decks'))}">
            <option value="updatedAt">${esc(t('Last edited'))}</option>
            <option value="title">${esc(t('Name A–Z'))}</option>
            <option value="createdAt">${esc(t('Newest'))}</option>
          </select>
          <span class="sl-tools-spacer"></span>
          <button type="button" class="sl-btn sl-btn-ghost sl-backup">${ICONS.download}<span>${esc(t('Back up everything'))}</span></button>
          <button type="button" class="sl-btn sl-btn-ghost sl-restore">${ICONS.upload}<span>${esc(t('Restore'))}</span></button>
          <button type="button" class="sl-btn sl-btn-ghost sl-receive">${ICONS.send}<span>${esc(t('Receive'))}</span></button>
          <button type="button" class="sl-btn sl-btn-ghost sl-ai-open">${SPARK}<span>${esc(t('AI helper'))}</span></button>
          <button type="button" class="sl-btn sl-btn-ghost sl-gdrive" hidden>${ICONS.drive}<span>${esc(t('Google Drive'))}</span></button>
        </div>
        <div class="sl-remind" hidden></div>
        <div class="sl-grid" aria-live="polite"></div>
      </section>
    </div>`;
  const sort = $('.sl-sort', root);
  sort.value = store.get(SORT, 'updatedAt');
  sort.addEventListener('change', () => { store.set(SORT, sort.value); render(); });
  $('.sl-search input', root).addEventListener('input', e => { query = e.target.value.trim().toLowerCase(); render(); });
  $('.sl-new', root).addEventListener('click', newDeckDialog);
  $('.sl-import', root).addEventListener('click', pickImport);
  $('.sl-wizard', root).addEventListener('click', () => wizard());
  $('.sl-tpl-nav', root).addEventListener('click', e => { if (e.target.closest('.sl-folder-open')) { folder = TPL; render(); } });
  $('.sl-backup', root).addEventListener('click', () => backup());
  $('.sl-dl-all', root).addEventListener('click', downloadAllDecks);
  $('.sl-restore', root).addEventListener('click', async () => { const [f] = await pickFile({ accept: '.cmslides' }); if (f) restore(f); });
  $('.sl-receive', root).addEventListener('click', () => hooks.receive?.());
  $('.sl-ai-open', root).addEventListener('click', () => aiSettingsDialog());
  $('.sl-gdrive', root).hidden = !hooks.drive;
  $('.sl-gdrive', root).addEventListener('click', () => hooks.drive?.({ openFile: f => (/\.cmslides$/i.test(f.name) ? restore(f) : importFile(f)) }));
  $('.sl-new-folder', root).addEventListener('click', newFolder);
  $('.sl-grid', root).addEventListener('click', onGrid);
  ro?.observe($('.sl-grid', root));
  $('.sl-folders', root).addEventListener('click', onFolders);
  $('.sl-tags', root).addEventListener('click', e => { const b = e.target.closest('[data-tag]'); if (!b) return; tag = tag === b.dataset.tag ? '' : b.dataset.tag; render(); });
  // drop a PowerPoint or a backup file anywhere on Your decks
  root.addEventListener('dragover', e => { if ([...(e.dataTransfer?.items || [])].some(i => i.kind === 'file')) { e.preventDefault(); root.classList.add('drop'); } });
  root.addEventListener('dragleave', e => { if (!root.contains(e.relatedTarget)) root.classList.remove('drop'); });
  root.addEventListener('drop', e => {
    root.classList.remove('drop');
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    e.preventDefault();
    if (/\.cmslides$/i.test(f.name)) restore(f);
    else importFile(f);
  });
}

const ago = ms => {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return t('just now');
  if (s < 3600) return t('{} min ago', Math.floor(s / 60));
  if (s < 86400) return t('{} h ago', Math.floor(s / 3600));
  if (s < 86400 * 30) return t('{} d ago', Math.floor(s / 86400));
  return new Date(ms).toLocaleDateString();
};
const savedFolders = () => { try { return JSON.parse(store.get(FOLDERS, '[]')).filter(x => typeof x === 'string'); } catch { return []; } };
const saveFolders = list => store.set(FOLDERS, JSON.stringify([...new Set(list)].sort((a, b) => a.localeCompare(b))));

let metas = [], templates = [];
const TPL = '\u0000templates';
export async function render() {
  const grid = $('.sl-grid', root);
  try { const all = await listDecks(); metas = all.filter(m => !m.template); templates = all.filter(m => m.template); } catch {
    grid.innerHTML = `<p class="sl-empty-msg">${esc(t("This browser is blocking storage (private mode?), so decks can't be saved here."))}</p>`;
    return;
  }
  // folders: the ones made here plus any a deck is in
  const folders = [...new Set([...savedFolders(), ...metas.map(m => m.folder).filter(Boolean)])].sort((a, b) => a.localeCompare(b));
  if (folder && folder !== TPL && !folders.includes(folder)) folder = '';
  if (folder === TPL && !templates.length) folder = '';
  $('.sl-tpl-nav', root).innerHTML = `<div class="sl-folder${folder === TPL ? ' on' : ''}"><button type="button" class="sl-folder-open sl-tpl-open" aria-current="${folder === TPL}">${ICONS.grid}<span class="sl-folder-name">${esc(t('My templates'))}</span><span class="sl-folder-n">${templates.length}</span></button></div>`;
  $('.sl-folders', root).innerHTML = [['', t('All decks'), metas.length], ...folders.map(f => [f, f, metas.filter(m => m.folder === f).length])]
    .map(([v, label, n]) => `<div class="sl-folder${v === folder ? ' on' : ''}"><button type="button" class="sl-folder-open" data-folder="${esc(v)}" aria-current="${v === folder}">${ICONS.folder}<span class="sl-folder-name" ${v ? 'data-no-i18n' : ''}>${esc(label)}</span><span class="sl-folder-n">${n}</span></button>${v ? `<button type="button" class="sl-icon-btn sl-folder-more" data-folder="${esc(v)}" aria-label="${esc(t('Options for folder {}', v))}">${ICONS.more}</button>` : ''}</div>`).join('');
  const tags = [...new Set(metas.flatMap(m => m.tags))].sort((a, b) => a.localeCompare(b));
  if (tag && !tags.includes(tag)) tag = '';
  $('.sl-tags-wrap', root).hidden = !tags.length;
  $('.sl-tags', root).innerHTML = tags.map(x => `<button type="button" class="sl-tag${x === tag ? ' on' : ''}" data-tag="${esc(x)}" aria-pressed="${x === tag}">${esc(x)}</button>`).join('');

  const k = $('.sl-sort', root).value;
  const inTpl = folder === TPL;
  $('.sl-gal-head h1', root).textContent = inTpl ? t('My templates') : t('Your decks');
  let items = inTpl ? templates.slice() : metas.filter(m => (!folder || m.folder === folder) && (!tag || m.tags.includes(tag)));
  if (query) items = items.filter(m => (m.title || '').toLowerCase().includes(query) || m.tags.some(x => x.toLowerCase().includes(query)) || (m.text || '').includes(query));
  items.sort((a, b) => (k === 'title' ? (a.title || '').localeCompare(b.title || '') : b[k] - a[k]));

  if (!metas.length && !inTpl) {
    grid.innerHTML = `<div class="sl-empty">
      <img src="/art/teacher-wave.webp" alt="" width="200">
      <p class="sl-empty-hand">${esc(t('Your first deck starts here.'))}</p>
      <div class="sl-empty-actions"><button type="button" class="sl-btn sl-btn-primary" data-act="new">${ICONS.plus}<span>${esc(t('New deck'))}</span></button>
      <button type="button" class="sl-btn sl-btn-ghost" data-act="wizard">${ICONS.list}<span>${esc(t('Starter wizard'))}</span></button>
      <button type="button" class="sl-btn sl-btn-ghost" data-act="import">${ICONS.upload}<span>${esc(t('Import a file'))}</span></button></div></div>`;
  } else if (!items.length) {
    grid.innerHTML = `<p class="sl-empty-msg">${esc(query ? t('No decks match “{}”.', query) : t('No decks here yet.'))}</p>`;
  } else {
    grid.innerHTML = '';
    for (const m of items) {
      const card = el('article', { class: 'sl-card' + (m.template ? ' tpl' : ''), 'data-id': m.id });
      const name = m.title || t('Untitled deck');
      card.innerHTML = `<button type="button" class="sl-card-open" aria-label="${esc(t('Open {}', name))}"><span class="sl-card-pic"></span>
        <span class="sl-card-name">${esc(name)}</span>
        <span class="sl-card-meta">${esc(tn(m.slides, '{} slide', '{} slides'))} · ${esc(ago(m.updatedAt))}</span>
        ${m.tags.length ? `<span class="sl-card-tags">${m.tags.map(x => `<i>${esc(x)}</i>`).join('')}</span>` : ''}</button>
        <button type="button" class="sl-icon-btn sl-card-more" aria-label="${esc(t('Options for {}', name))}">${ICONS.more}</button>`;
      grid.append(card);
    }
    drawThumbs();
  }
  remind();
}

// Each card's picture is drawn at the card's real size (and again if the cards change size)
let thumbW = 0;
function drawThumbs() {
  const pics = $$('.sl-card-pic', root);
  if (!pics.length) return;
  thumbW = pics[0].clientWidth;
  for (const pic of pics) {
    const m = [...metas, ...templates].find(x => x.id === pic.closest('.sl-card').dataset.id);
    pic.innerHTML = '';
    if (m?.theme === 'custom') ensureFonts(m);
    if (m?.first && pic.clientWidth) pic.append(thumb({ format: m.format, theme: m.theme || 'paper', customTheme: m.customTheme, setup: m.setup }, m.first, pic.clientWidth, pic.clientHeight));
  }
}
const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
  const w = $('.sl-card-pic', root)?.clientWidth;
  if (w && Math.abs(w - thumbW) > 2) drawThumbs();
}) : null;

async function onGrid(e) {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'new') return newDeckDialog();
  if (act === 'import') return pickImport();
  if (act === 'wizard') return wizard();
  const card = e.target.closest('.sl-card');
  if (!card) return;
  const id = card.dataset.id;
  if (card.classList.contains('tpl')) return templateCard(e, id);
  if (e.target.closest('.sl-card-open')) { openDeckId(id); return; }
  const more = e.target.closest('.sl-card-more');
  if (!more) return;
  const m = metas.find(x => x.id === id);
  const folders = [...new Set([...savedFolders(), ...metas.map(x => x.folder).filter(Boolean)])];
  const v = await menu(more, [
    { label: t('Open'), value: 'open' },
    { label: t('Rename'), value: 'rename' },
    { label: t('Duplicate'), value: 'dup' },
    { label: t('Move to folder…'), value: 'folder' },
    { label: t('Tags…'), value: 'tags' },
    { label: t('Back up this deck'), value: 'backup' },
    { sep: true },
    { label: t('Delete'), value: 'del', danger: true },
  ]);
  if (!v) return;
  try {
    if (v === 'open') return openDeckId(id);
    const d = await loadDeck(id);
    if (v === 'rename') {
      const name = await promptBox(t('Rename deck'), d.title);
      if (name !== null) { d.title = name; d.updatedAt = Date.now(); await saveDeck(d); render(); }
    }
    if (v === 'dup') {
      const c = structuredClone(d);
      c.id = uid(); c.title = t('{} (copy)', d.title || t('Untitled deck')); c.createdAt = c.updatedAt = Date.now();
      c.slides = c.slides.map(cloneSlide);
      await saveDeck(c); render(); toast(t('Deck duplicated'));
    }
    if (v === 'folder') {
      const choice = await chooseFolder(folders, m.folder);
      if (choice !== null) { d.folder = choice; await saveDeck(d); if (choice) saveFolders([...savedFolders(), choice]); render(); }
    }
    if (v === 'tags') {
      const s = await promptBox(t('Tags'), d.tags.join(', '), { label: t('Tags, separated by commas'), placeholder: t('science, unit 3') });
      if (s !== null) { d.tags = [...new Set(s.split(',').map(x => x.trim()).filter(Boolean))].slice(0, 12); await saveDeck(d); render(); }
    }
    if (v === 'backup') backup([d]);
    if (v === 'del' && await confirmBox(t('Delete this deck?'), t('“{}” will be deleted from this device. This can\'t be undone.', d.title || t('Untitled deck')), { ok: t('Delete'), danger: true })) {
      await deleteDeck(id); render(); toast(t('Deck deleted'));
    }
  } catch { toast(t('Something went wrong. Please try again.')); }
}

async function chooseFolder(folders, current) {
  const body = el('div', { class: 'sl-folder-pick' });
  body.innerHTML = `<label class="sl-field"><span>${esc(t('Folder'))}</span><select>
    <option value="">${esc(t('No folder'))}</option>${folders.map(f => `<option value="${esc(f)}" ${f === current ? 'selected' : ''}>${esc(f)}</option>`).join('')}
    <option value="__new">${esc(t('New folder…'))}</option></select></label>
    <label class="sl-field" hidden><span>${esc(t('New folder name'))}</span><input type="text" maxlength="60"></label>`;
  const sel = $('select', body), newWrap = $$('.sl-field', body)[1];
  sel.addEventListener('change', () => { newWrap.hidden = sel.value !== '__new'; if (!newWrap.hidden) $('input', newWrap).focus(); });
  let out = null;
  const ok = await openDialog({
    title: t('Move to folder'), body,
    actions: [{ label: t('Cancel'), value: false }, { label: t('Move'), kind: 'primary', value: true, onClick: () => {
      out = sel.value === '__new' ? $('input', newWrap).value.trim() : sel.value;
      if (sel.value === '__new' && !out) { toast(t('Type a name for the folder')); return false; }
    } }],
  });
  return ok ? out : null;
}

async function onFolders(e) {
  const open = e.target.closest('.sl-folder-open');
  if (open) { folder = open.dataset.folder; render(); return; }
  const more = e.target.closest('.sl-folder-more');
  if (!more) return;
  const f = more.dataset.folder;
  const v = await menu(more, [{ label: t('Rename'), value: 'rename' }, { label: t('Delete folder'), value: 'del', danger: true }]);
  if (v === 'rename') {
    const name = await promptBox(t('Rename folder'), f);
    if (!name || name === f) return;
    for (const m of metas.filter(x => x.folder === f)) { const d = await loadDeck(m.id); d.folder = name; await saveDeck(d); }
    saveFolders([...savedFolders().filter(x => x !== f), name]);
    if (folder === f) folder = name;
    render();
  }
  if (v === 'del' && await confirmBox(t('Delete this folder?'), t('The decks in “{}” stay; they just won\'t be in a folder.', f), { ok: t('Delete folder'), danger: true })) {
    for (const m of metas.filter(x => x.folder === f)) { const d = await loadDeck(m.id); d.folder = ''; await saveDeck(d); }
    saveFolders(savedFolders().filter(x => x !== f));
    if (folder === f) folder = '';
    render();
  }
}
async function newFolder() {
  const name = await promptBox(t('New folder'), '', { ok: t('Create') });
  if (!name) return;
  saveFolders([...savedFolders(), name]);
  folder = name;
  render();
}

// ── New deck ──
export async function newDeckDialog() {
  const body = el('div', { class: 'sl-new-deck' });
  body.innerHTML = `<label class="sl-field"><span>${esc(t('Name'))}</span><input type="text" class="sl-nd-name" maxlength="120" autofocus placeholder="${esc(t('Untitled deck'))}"></label>
    <div class="sl-mini-label">${esc(t('Slide size'))}</div>`;
  const picker = formatPicker('slides16');
  body.append(picker);
  const kit = defaultKit();
  if (kit) body.insertAdjacentHTML('beforeend', `<label class="sl-check sl-nd-kitrow"><input type="checkbox" class="sl-nd-kit" checked> ${esc(t('Use my brand kit: {}', kit.name))}</label>`);
  const ways = el('div', { class: 'sl-ways' });
  ways.innerHTML = `<div class="sl-mini-label">${esc(t('Or start from'))}</div>
    <button type="button" class="sl-way" data-way="templates"><b>${esc(t('Templates'))}</b><small>${esc(t('Lessons, posters, certificates, newsletters…'))}</small></button>
    <button type="button" class="sl-way" data-way="wizard"><b>${esc(t('Starter wizard'))}</b><small>${esc(t('14 kinds of deck, built from a few answers'))}</small></button>
    <button type="button" class="sl-way" data-way="paste"><b>${esc(t('Paste in text'))}</b><small>${esc(t('An outline, notes or an essay'))}</small></button>
    <button type="button" class="sl-way" data-way="import"><b>${esc(t('Import a file'))}</b><small>${esc(t('PowerPoint, PDF, Word or text'))}</small></button>
    ${templates.length ? `<button type="button" class="sl-way" data-way="tpl"><b>${esc(t('My templates'))}</b><small>${esc(tn(templates.length, '{} template', '{} templates'))}</small></button>` : ''}`;
  body.append(ways);
  let way = null;
  ways.addEventListener('click', e => { const b = e.target.closest('[data-way]'); if (b) { way = b.dataset.way; $('.sl-dialog-x', body.closest('.sl-overlay')).click(); } });
  let made = null;
  await openDialog({
    title: t('New deck'), body, className: 'sl-new-dialog',
    actions: [{ label: t('Cancel'), value: null }, { label: t('Create'), kind: 'primary', onClick: async () => {
      made = newDeck({ title: $('.sl-nd-name', body).value.trim(), ...pickedFormat(picker) });
      if (kit && $('.sl-nd-kit', body)?.checked) applyKit(made, kit);   // Slides 16: your brand kit
      if (folder) made.folder = folder;
      try { await saveDeck(made); } catch { toast(t("Couldn't save: this browser is blocking storage")); made = null; return false; }
    } }],
  });
  if (made) openDeckId(made.id, { fresh: true });
  if (way === 'templates') fromTemplates();
  if (way === 'wizard') wizard();
  if (way === 'paste') paste();
  if (way === 'import') pickImport();
  if (way === 'tpl') { folder = TPL; render(); }
}

// ── Other ways to start: the wizard, pasted text, a template ──
// Slides 16: the ready-made templates
async function fromTemplates() {
  const d = await pickTemplate();
  if (!d) return;
  if (folder && folder !== TPL) d.folder = folder;
  try { await saveDeck(d); } catch { toast(t("Couldn't save: this browser is blocking storage")); return; }
  openDeckId(d.id, { fresh: true });
}
async function save(deck, fresh) {
  if (folder && folder !== TPL) deck.folder = folder;
  try { await saveDeck(deck); } catch { toast(t("Couldn't save: this browser is blocking storage")); return; }
  openDeckId(deck.id, fresh ? { fresh: true } : {});
}
export async function wizard(opts) {
  const deck = await starterWizard(opts);
  if (deck) save(deck);
}
export async function paste(opts = {}) {
  const r = await pasteDialog(opts);
  if (!r) return;
  const deck = newDeck({ title: r.title || opts.title || '' });
  deck.slides = r.slides;
  save(deck);
}
async function templateCard(e, id) {
  const more = e.target.closest('.sl-card-more');
  const v = more ? await menu(more, [{ label: t('Use this template'), value: 'use' }, { label: t('Edit the template'), value: 'edit' }, { label: t('Rename'), value: 'rename' }, { sep: true }, { label: t('Delete'), value: 'del', danger: true }]) : 'use';
  if (!v) return;
  const tpl = await loadDeck(id);
  if (v === 'use') { const d = fromTemplate(tpl); d.title = tpl.title; folder = ''; save(d); }
  if (v === 'edit') openDeckId(id);
  if (v === 'rename') { const name = await promptBox(t('Rename template'), tpl.title); if (name !== null) { tpl.title = name; await saveDeck(tpl); render(); } }
  if (v === 'del' && await confirmBox(t('Delete this template?'), t('Decks made from it stay.'), { ok: t('Delete'), danger: true })) { await deleteDeck(id); render(); }
}

// ── Importing: PowerPoint, PDF, Word, text, a Notes page ──
const IMPORT_ACCEPT = '.pptx,.pdf,.docx,.txt,.md,.markdown,.zip,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown';
async function pickImport() { const [f] = await pickFile({ accept: IMPORT_ACCEPT }); if (f) importFile(f); }
// Keep layout or Restyle (PowerPoint), Keep pages or Use its text (PDF)
async function chooseMode(file, kind) {
  const opts = kind === 'pdf'
    ? [['keep', 'Keep the pages', 'Each page as a picture, exactly as it looks. Its words go in the alt text.'], ['restyle', 'Use its text', 'The words become slides you can edit, in your theme.']]
    : [['keep', 'Keep layout', 'Everything where it was: text, pictures, shapes, tables and charts, in the file’s own colours.'], ['restyle', 'Restyle', 'The same content in ClassMap’s layouts and your theme.']];
  const body = el('div', { class: 'sl-ways' });
  body.innerHTML = `<p class="sl-hint-line">${esc(file.name)}</p>` + opts.map(([v, l, d]) => `<button type="button" class="sl-way" data-mode="${v}"><b>${esc(t(l))}</b><small>${esc(t(d))}</small></button>`).join('');
  let mode = null;
  body.addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) { mode = b.dataset.mode; $('.sl-dialog-x', body.closest('.sl-overlay')).click(); } });
  await openDialog({ title: t('How should it come in?'), body, className: 'sl-new-dialog', actions: [{ label: t('Cancel'), value: null }] });
  return mode;
}
export async function importFile(file, { mode } = {}) {
  const name = file.name || '';
  const ext = (name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
  const base = name.replace(/\.[^.]+$/, '');
  try {
    if (ext === 'pptx') {
      mode ||= await chooseMode(file, 'pptx');
      if (!mode) return;
      toast(t('Opening “{}”…', name), 8000);
      const { deck, report } = await importPptx(file, { mode });
      if (folder && folder !== TPL) deck.folder = folder;
      await saveDeck(deck);
      toast(importReport(report), 9000);
      openDeckId(deck.id);
      return;
    }
    if (ext === 'pdf') {
      mode ||= await chooseMode(file, 'pdf');
      if (!mode) return;
      toast(t('Opening “{}”…', name), 20000);
      const { slides, format, pages } = await importPdf(file, { mode: mode === 'keep' ? 'keep' : 'restyle' });
      const deck = newDeck({ title: base, format: mode === 'keep' ? format : 'slides16' });
      deck.slides = slides;
      await save(deck);
      toast(tn(pages, 'Opened {} page.', 'Opened {} pages.'), 3500);
      return;
    }
    if (ext === 'docx') {
      toast(t('Opening “{}”…', name), 8000);
      const items = await docxItems(file);
      return paste({ items, from: name, title: base });
    }
    if (['txt', 'md', 'markdown'].includes(ext) || file.type === 'text/plain') return paste({ text: await file.text(), title: base });
    if (ext === 'zip') {
      const { items, title } = await notesItems(file);
      return paste({ items, from: title || name, title: title || base });
    }
    if (ext === 'ppt') { toast(t('Older .ppt files need saving as .pptx first (File → Save As in PowerPoint).'), 6000); return; }
    toast(t('ClassMap Slides opens PowerPoint (.pptx), PDF, Word (.docx), text files and ClassMap backups (.cmslides).'), 6000);
  } catch (err) {
    toast(err.message === 'empty' ? t('That file has no slides.') : err.message === 'not-notes' ? t("That .zip isn't a page from ClassMap Notes.") : t('Couldn’t open that file. Is it a {}?', ext ? ext.toUpperCase() : t('supported file')), 6000);
  }
}
export function importReport(r) {
  const got = [
    r.pictures && tn(r.pictures, '{} picture', '{} pictures'), r.tables && tn(r.tables, '{} table', '{} tables'),
    r.charts && tn(r.charts, '{} chart', '{} charts'), r.diagrams && tn(r.diagrams, '{} SmartArt diagram', '{} SmartArt diagrams'), r.shapes && tn(r.shapes, '{} shape', '{} shapes'),
  ].filter(Boolean);
  const L = r.left || {};
  const left = [
    L.animations && tn(L.animations, 'animations on {} slide', 'animations on {} slides'), L.media && tn(L.media, '{} video, sound or picture browsers can’t show', '{} videos, sounds or pictures browsers can’t show'),
    L.objects && tn(L.objects, '{} embedded object', '{} embedded objects'), L.backgrounds && tn(L.backgrounds, '{} background picture', '{} background pictures'), L.ink && tn(L.ink, '{} ink drawing', '{} ink drawings'),
  ].filter(Boolean);
  return tn(r.slides, 'Opened {} slide.', 'Opened {} slides.') + (got.length ? ' ' + t('With {}.', got.join(', ')) : '') + (left.length ? ' ' + t('Left out: {}.', left.join(', ')) : '');
}

// filled in by main.js (Send & receive, Google Drive)
export const hooks = { receive: null, drive: null };

// ── Backup and restore ──
// ── Slides is retiring (Dec 2026): every deck as a PowerPoint file, in one zip ──
// Made here, on this device, with the same PowerPoint export as Share → PowerPoint. A deck in a folder
// goes in that folder; your own templates go in "Templates". A deck that can't be made is skipped and counted.
export async function downloadAllDecks() {
  const btn = root && $('.sl-dl-all', root);
  const list = await listDecks().catch(() => []);
  if (!list.length) { toast(t('There are no decks on this device.')); return; }
  const label = (html) => { if (btn) btn.innerHTML = html; };
  if (btn) btn.disabled = true;
  let failed = 0;
  try {
    const [{ default: JSZip }, ex] = await Promise.all([import('jszip'), import('./export.js')]);
    const zip = new JSZip();
    const used = new Set();
    const clean = s => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    const fileName = (dir, title) => {
      const base = clean(title) || t('Untitled deck');
      let f = (dir ? dir + '/' : '') + base + '.pptx';
      for (let i = 2; used.has(f.toLowerCase()); i++) f = (dir ? dir + '/' : '') + `${base} (${i}).pptx`;
      used.add(f.toLowerCase());
      return f;
    };
    for (const [n, m] of list.entries()) {
      label(`<span class="cm-orbit cm-orbit-sm" aria-hidden="true"></span><span>${esc(t('Making deck {} of {}…', n + 1, list.length))}</span>`);
      try {
        const deck = await loadDeck(m.id);
        const blob = await ex.deckPPTX(deck, { t });
        zip.file(fileName(m.template ? t('Templates') : clean(m.folder), deck.title), blob);
      } catch { failed++; }
    }
    if (failed === list.length) throw new Error('');
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    download(await zip.generateAsync({ type: 'blob' }), `classmap-slides-decks-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.zip`);
    toast(failed ? tn(failed, '{} deck couldn’t be added.', '{} decks couldn’t be added.') : t('Your decks are downloaded.'), 5000);
  } catch {
    toast(t('Couldn’t make the zip. Please try again.'), 5000);
  } finally {
    if (btn) { btn.disabled = false; label(`${ICONS.download}<span>${esc(t('Download all my decks'))}</span>`); }
  }
}

export async function backup(decks) {
  try {
    const list = decks || await allDecks();
    if (!list.length) { toast(t('Nothing to back up yet')); return; }
    const bytes = await encodeDecks(list);
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    const name = list.length === 1 && decks ? `${(list[0].title || 'deck').replace(/[\\/:*?"<>|]+/g, '').trim() || 'deck'}.cmslides` : `classmap-slides-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.cmslides`;
    download(new Blob([bytes], { type: 'application/octet-stream' }), name);
    if (!decks) store.set(LAST_BACKUP, String(Date.now()));
    toast(tn(list.length, 'Backed up {} deck', 'Backed up {} decks'));
    render();
  } catch { toast(t('Couldn\'t make the backup. Please try again.')); }
}
export async function restore(file) {
  let data, bytes = new Uint8Array(await file.arrayBuffer());
  // a locked file: ask for its password (a wrong one can't open it)
  if (isLocked(bytes)) {
    let error = '';
    for (;;) {
      const pw = await passwordBox(t('This file is locked'), { message: t('Type the password it was locked with.'), ok: t('Open'), error });
      if (!pw) return;
      try { bytes = await unlockBytes(bytes, pw); break; } catch { error = t("That password doesn't open this file."); }
    }
  }
  try { data = await decodeDecks(bytes); } catch { toast(t('That isn\'t a ClassMap Slides backup file.'), 4000); return; }
  const have = new Map((await listDecks()).map(m => [m.id, m]));
  const newer = data.decks.filter(d => !have.has(d.id) || have.get(d.id).updatedAt < d.updatedAt);
  const same = data.decks.length - newer.length;
  if (!newer.length) { toast(t('Everything in that backup is already here, up to date.')); return; }
  const ok = await confirmBox(t('Restore backup?'), tn(newer.length, '{} deck will be added or updated.', '{} decks will be added or updated.') + (same ? ' ' + tn(same, '{} already up to date will be skipped.', '{} already up to date will be skipped.') : '') + ' ' + t('Nothing else on this device changes.'), { ok: t('Restore') });
  if (!ok) return;
  await putAssetsFromBackup(data.assets);
  for (const d of newer) await saveDeck(d);
  toast(tn(newer.length, 'Restored {} deck', 'Restored {} decks'));
  render();
}

// A gentle nudge when nothing has been backed up for 30 days
function remind() {
  const box = $('.sl-remind', root);
  let last = Number(store.get(LAST_BACKUP, 0)) || 0, since = Number(store.get(SINCE, 0)) || 0;
  if (!since) { since = Date.now(); store.set(SINCE, String(since)); }
  const due = metas.length > 0 && Date.now() - Math.max(last, since) > 30 * DAY;
  box.hidden = !due;
  if (due) {
    box.innerHTML = `<span>${esc(last ? t('No backup in over a month.') : t('Your decks have never been backed up.'))} ${esc(t('Clearing this browser\'s data would erase them.'))}</span><button type="button" class="sl-btn sl-btn-primary">${esc(t('Back up now'))}</button>`;
    $('button', box).addEventListener('click', () => backup());
  }
}

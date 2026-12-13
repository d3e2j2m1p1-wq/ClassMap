// ═══════════════════════════════════════════════
//  ClassMap Slides — start-up. Your decks ⇄ the editor (the address keeps which deck is open,
//  so reloading stays put), language, light and dark, and the offline worker.
//  Also: ready-made links (?new=…), pages sent over from ClassMap Notes (?from=notes), and work
//  sent from the other ClassMap apps with Send to (#take; see src/site/catalog.js).
// ═══════════════════════════════════════════════
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import '@fontsource/caveat/latin-700.css';
// theme fonts (all SIL Open Font License; each file only downloads when a slide uses it)
import '@fontsource/lexend/latin-400.css';
import '@fontsource/lexend/latin-500.css';
import '@fontsource/lexend/latin-600.css';
import '@fontsource/lexend/latin-700.css';
import '@fontsource/lexend/latin-800.css';
import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/merriweather/latin-400.css';
import '@fontsource/merriweather/latin-700.css';
import '@fontsource/playfair-display/latin-400.css';
import '@fontsource/playfair-display/latin-700.css';
import '@fontsource/fredoka/latin-400.css';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-700.css';
import '@fontsource/patrick-hand/latin-400.css';
// Slides 10: the font catalogue (all OFL or Apache 2.0, bundled: a font is downloaded only when a slide uses it)
import '@fontsource/poppins/latin-400.css';
import '@fontsource/poppins/latin-700.css';
import '@fontsource/montserrat/latin-400.css';
import '@fontsource/montserrat/latin-700.css';
import '@fontsource/open-sans/latin-400.css';
import '@fontsource/open-sans/latin-700.css';
import '@fontsource/lato/latin-400.css';
import '@fontsource/lato/latin-700.css';
import '@fontsource/quicksand/latin-400.css';
import '@fontsource/quicksand/latin-700.css';
import '@fontsource/space-grotesk/latin-400.css';
import '@fontsource/space-grotesk/latin-700.css';
import '@fontsource/oswald/latin-400.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/bebas-neue/latin-400.css';
import '@fontsource/baloo-2/latin-400.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/lora/latin-400.css';
import '@fontsource/lora/latin-700.css';
import '@fontsource/dm-serif-display/latin-400.css';
import '@fontsource/roboto-slab/latin-400.css';
import '@fontsource/roboto-slab/latin-700.css';
import '@fontsource/abril-fatface/latin-400.css';
import '@fontsource/pacifico/latin-400.css';
import '@fontsource/permanent-marker/latin-400.css';
import '@fontsource/indie-flower/latin-400.css';
import '@fontsource/amatic-sc/latin-400.css';
import '@fontsource/amatic-sc/latin-700.css';
import '@fontsource/comic-neue/latin-400.css';
import '@fontsource/comic-neue/latin-700.css';
import '@fontsource/lobster/latin-400.css';
import { bootDone } from '../site/orbit.js';
import '../styles/theme-switch.css';
import './slides.css';

import { t, tn, getLang } from './i18n.js';
import { $, esc, ICONS, toast, openDialog, pickFile, promptBox } from './ui.js';
import { initThemeSwitch } from '../ui/themeSwitch.js';
import { loadDeck, saveDeck, listDecks, persist } from './store.js';
import { initGallery, render as renderGallery, paste as galleryPaste, wizard as wizardFromGallery, hooks as galleryHooks } from './gallery.js';
import { newDeck, FORMATS } from './model.js';
import { takeHandoff, notesItems } from './textimport.js';
import { buildDeck, outlineFor } from './wizard.js';
import { TYPES, DEFAULTS } from './wizard-data.js';
import { presenterView } from './presenter.js';
import { phoneClicker } from './clicker.js';
import { closePhoneSheets } from './phone.js';
import { initEditor, openDeck, closeDeck, undo, redo, setTitle, deckMenu, startPresenting, flush, focusTitle, shareDeck, shareHooks, attachTogether, applyParcel } from './editor.js';
import { sendDeck, receiveDeck } from './send.js';
import { driveReady, pickerReady } from './drive.js';
import { setDrive } from '../site/drivestatus.js';
import { mountAppBar } from '../site/appbar.js';
import { noteRecent, forgetRecent, takeParcel } from '../site/catalog.js';
import '../site/appbar.css';
const drive = () => import('./drive.js');

document.body.classList.toggle('light', document.documentElement.classList.contains('pre-light'));
document.documentElement.classList.remove('pre-light');
document.documentElement.lang = getLang();

const gallery = $('#gallery'), editor = $('#editor');

// words in the page itself
const words = () => {
  $('.sl-brand').setAttribute('aria-label', t('ClassMap home'));
  for (const [sel, w] of [['.sl-back', 'Back to your decks'], ['.sl-undo', 'Undo'], ['.sl-redo', 'Redo'], ['.sl-deck-more', 'Deck options']]) {
    $(sel).setAttribute('aria-label', t(w)); $(sel).title = t(w);
  }
  $('.sl-deck-title').setAttribute('aria-label', t('Deck name'));
  $('.sl-deck-title').placeholder = t('Untitled deck');
  $('.sl-pr-label').textContent = t('Present');
  $('.sl-sh-label').textContent = t('Share');
  $('.sl-share-top').title = t('Share or download');
  $('#themeBtn').title = t('Light / dark — tap, or drag the lens');
  $('#themeBtn').setAttribute('aria-label', t('Dark mode'));
};
words();
mountAppBar($('.sl-appbar'), { app: 'slides', drive: driveReady() });   // the shared app bar: the apps, the language (reloads), the Google Drive pill
$('.sl-back').innerHTML = ICONS.back;
$('.sl-undo').innerHTML = ICONS.undo;
$('.sl-redo').innerHTML = ICONS.redo;
$('.sl-deck-more').innerHTML = ICONS.more;
$('.sl-pr-ico').innerHTML = ICONS.play;
$('.sl-sh-ico').innerHTML = ICONS.share;

// Presenter view (a second window) and the phone clicker are pages of their own
const solo = location.hash.match(/^#(presenter|clicker|ask)=([\w-]+)/);
if (solo) {
  document.body.classList.add('sl-solo', 'sl-solo-' + solo[1]);
  const box = document.createElement('div');
  box.id = 'solo';
  document.body.append(box);
  if (solo[1] === 'presenter') presenterView(box, solo[2]);
  else if (solo[1] === 'ask') import('./audience.js').then(A => A.askPage(box, solo[2]));   // Slides 15: a student asks and reacts
  else phoneClicker(box, solo[2]);
} else start();
bootDone();            // the first screen is up: take down the loader
function start() {
initGallery(gallery, (id, opts) => openRoute(id, opts));
initEditor(editor, () => showGallery(true));
$('.sl-back').addEventListener('click', () => showGallery());
$('.sl-undo').addEventListener('click', undo);
$('.sl-redo').addEventListener('click', redo);
$('.sl-deck-more').addEventListener('click', e => deckMenu(e.currentTarget));
$('.sl-present-btn-top').addEventListener('click', startPresenting);
$('.sl-share-top').addEventListener('click', () => shareDeck());
$('.sl-deck-title').addEventListener('input', e => setTitle(e.target.value));
$('.sl-deck-title').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });

// ── Your decks ⇄ the editor ──
let opening = null;
async function openRoute(id, { fresh = false } = {}) {
  if (location.hash !== '#/deck/' + id) history.pushState(null, '', '#/deck/' + id);
  opening = id;
  let deck;
  try { deck = await loadDeck(id); } catch { forgetRecent('slides', id); toast(t('That deck is no longer on this device.')); showGallery(true); return; }
  if (opening !== id) return;
  document.body.classList.add('sl-editing');
  gallery.hidden = true; editor.hidden = false;
  openDeck(deck);
  document.title = (deck.title || t('Untitled deck')) + ' — ClassMap Slides';
  noteRecent({ app: 'slides', kind: 'deck', id: deck.id, title: deck.title || t('Untitled deck') });   // Recent, in the app bar
  if (fresh) setTimeout(focusTitle, 50);
}
async function showGallery(replace) {
  opening = null;
  closePhoneSheets();      // a phone's Slides or Notes sheet holds part of the editor: put it back first
  await closeDeck();
  document.body.classList.remove('sl-editing');
  editor.hidden = true; gallery.hidden = false;
  document.title = t('ClassMap Slides — make slides for free, privately');
  if (location.hash) history[replace ? 'replaceState' : 'pushState'](null, '', location.pathname);
  renderGallery();
}
function route() {
  const m = location.hash.match(/^#\/deck\/([\w-]+)/);
  if (m) openRoute(m[1]); else if (!editor.hidden) showGallery(true); else renderGallery();
}
addEventListener('popstate', route);
// save before the tab closes
addEventListener('pagehide', () => { flush(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

// Send & receive
shareHooks.send = d => sendDeck(d);
// Google Drive (only when ClassMap's Google sign-in is set up for this site)
if (driveReady()) {
  shareHooks.drive = () => ({ save: d => drive().then(m => m.saveDeckToDrive(d)), saveAsSlides: (d, b) => drive().then(m => m.saveAsGoogleSlides(d, b)) });
  galleryHooks.drive = opts => drive().then(m => m.openFromDrive(opts));
  // the Drive pill's Connect: the Drive code is fetched ahead, so Google's window opens from the tap
  let driveMod = null;
  setTimeout(() => drive().then(m => { driveMod = m; }), 1500);
  setDrive({ what: 'decks', connect: () => void (driveMod ? driveMod.connectDrive() : drive().then(m => m.connectDrive())) });
  $('.sl-gdrive')?.removeAttribute('hidden');
  if (pickerReady()) shareHooks.brandFile = async () => {
    const v = await openDialog({ title: t('From a PowerPoint or Google Slides'), body: `<p>${t('Where is the file?')}</p>`,
      actions: [{ label: t('On this device'), value: 'here' }, { label: t('In Google Drive'), kind: 'primary', value: 'drive' }] });
    if (v === 'drive') return (await drive()).pickFromDrive({ brand: true });
    if (v === 'here') return (await pickFile({ accept: '.pptx,.potx' }))[0];
    return null;
  };
}
galleryHooks.receive = (code = '') => receiveDeck(id => { renderGallery(); openRoute(id); }, code);
const rc = location.hash.match(/^#receive=([\w-]+)/);
if (rc) { history.replaceState(null, '', location.pathname); galleryHooks.receive(rc[1]); }
// Slides 19: a link to edit a deck together (#co=CODE-secret); the secret never leaves this browser
if (/^#co=/.test(location.hash)) joinTogether(location.hash);
else if (location.hash === '#take') takeSent();
else route();
startFromLink();
initThemeSwitch();
// Send to Slides from another ClassMap app: what it left on this device goes into a deck you choose
async function takeSent() {
  history.replaceState(null, '', location.pathname);
  renderGallery();
  toast(t('Getting what you sent…'), 30000);
  const p = await takeParcel().catch(() => null);
  if (!p) { toast(t('Nothing arrived. Try Send to Slides again.'), 6000); return; }
  toast(t('Got it'), 1200);
  const name = p.title || t('Untitled');
  const decks = (await listDecks().catch(() => [])).filter(m => !m.template).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 8);
  let pick = null;
  const body = document.createElement('div');
  body.className = 'sl-take';
  body.innerHTML = `<p>${esc(t('Where should “{}” go?', name))}</p>${decks.length ? `<p class="sl-take-label">${esc(t('Add it to the end of a deck'))}</p>
    <div class="sl-take-list">${decks.map(m => `<button type="button" class="sl-take-deck" data-id="${esc(m.id)}"><b>${esc(m.title || t('Untitled deck'))}</b><small>${esc(tn(m.slides || 0, '{} slide', '{} slides'))}</small></button>`).join('')}</div>` : ''}`;
  body.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) { pick = b.dataset.id; body.closest('.sl-overlay')?.querySelector('.sl-dialog-x')?.click(); } });
  const v = await openDialog({ title: t('Add to Slides'), body, className: 'sl-take-dlg', actions: [{ label: t('Cancel'), value: null }, { label: t('New deck'), kind: 'primary', value: 'new' }] });
  if (!pick && v !== 'new') return;
  let id = pick;
  if (!id) {
    const d = newDeck({ title: p.type === 'slides' ? '' : name });
    try { await saveDeck(d); } catch { toast(t("Couldn't save: this browser is blocking storage")); return; }
    id = d.id;
  }
  await openRoute(id);
  if (await applyParcel(p, { as: p.as, end: true })) flush();
}
async function joinTogether(hash) {
  const { parseCoLink, joinSession } = await import('./coedit.js');
  const link = parseCoLink(hash);
  history.replaceState(null, '', location.pathname);
  renderGallery();
  if (!link) { toast(t("That link doesn't look right. Ask for it again.")); return; }
  let name = '';
  try { name = localStorage.getItem('slides:co-name') || ''; } catch { /* */ }
  const v = await promptBox(t('Edit together'), name, { label: t('Your name, so the others know who is who'), ok: t('Join'), placeholder: t('For example: Ms. Rivera') });
  if (v == null) return;
  try { localStorage.setItem('slides:co-name', v); } catch { /* */ }
  toast(t('Joining…'), 60000);
  let opened = false;
  const s = joinSession(link, { name: v || t('A teacher') });
  s.hooks.onEnd = why => { if (!opened) toast(why === 'full' ? t('Too many people are editing this deck already.') : why === 'expired' ? t('That link has run out. Ask for a new one.') : t("That link isn't open right now. Ask the teacher who sent it to start Edit together again."), 7000); };
  s.hooks.onDeck = async deck => {
    if (opened) return;
    opened = true;
    toast(t('You’re editing together. Changes go to everyone.'), 4000);
    // a copy on this device (the host's version replaces any older copy of the same deck)
    await saveDeck(deck);
    await openRoute(deck.id);
    attachTogether(s);
  };
}
// Ready-made links: /slides/?new=blank|paste|wizard|<type>[&topic=…&grade=…&lang=…&build=1], and
// ?from=notes (a page sent from ClassMap Notes on this device)
async function startFromLink() {
  const q = new URLSearchParams(location.search);
  if (!q.has('new') && !q.has('from')) return;
  history.replaceState(null, '', location.pathname + location.hash);
  const kind = q.get('new');
  if (q.get('from') === 'notes') {
    toast(t('Opening your page from ClassMap Notes…'), 6000);
    const h = await takeHandoff();
    if (!h?.zip) { toast(t('Nothing arrived from ClassMap Notes. Try the button in Notes again.'), 6000); return; }
    try { const { items, title } = await notesItems(h.zip); await galleryPaste({ items, from: title || h.title, title: title || h.title }); } catch { toast(t("Couldn't read that page from ClassMap Notes.")); }
    return;
  }
  if (kind === 'blank') {
    const d = newDeck({ title: q.get('title') || '', format: FORMATS[q.get('format')] ? q.get('format') : 'slides16' });
    try { await saveDeck(d); openRoute(d.id, { fresh: true }); } catch { toast(t("Couldn't save: this browser is blocking storage")); }
    return;
  }
  if (kind === 'paste') return galleryPaste({});
  const answers = {};
  for (const k of ['topic', 'grade', 'length', 'text', 'tone', 'lang', 'pictures', 'format', 'words', 'questions', 'items', 'author', 'when', 'periods']) if (q.has(k)) answers[k] = q.get(k);
  const type = TYPES.find(x => x.id === kind);
  if (type && q.get('build') === '1') {
    const a = { ...DEFAULTS, lang: getLang() === 'es' ? 'es' : 'en', format: 'slides16', tone: type.tone, ...answers, topic: answers.topic || t(type.name) };
    const d = await buildDeck(type, a, outlineFor(type, a).text);
    await saveDeck(d); openRoute(d.id);
    return;
  }
  wizardFromGallery(type ? { type: type.id, answers, step: 'ask' } : {});
}
persist();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
// for the tests (and anyone curious in the console): the export functions
window.__slides = { t, exporters: () => import('./export.js') };
}   // start()

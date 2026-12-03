// ═══════════════════════════════════════════════
//  ClassMap Slides — start-up. Your decks ⇄ the editor (the address keeps which deck is open,
//  so reloading stays put), language, light and dark, and the offline worker.
//  Also: ready-made links (?new=…) and pages sent over from ClassMap Notes (?from=notes).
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
import '../styles/theme-switch.css';
import './slides.css';

import { t, getLang, setLang } from './i18n.js';
import { $, ICONS, toast, openDialog, pickFile } from './ui.js';
import { initThemeSwitch } from '../ui/themeSwitch.js';
import { loadDeck, saveDeck, persist } from './store.js';
import { initGallery, render as renderGallery, paste as galleryPaste, wizard as wizardFromGallery, hooks as galleryHooks } from './gallery.js';
import { newDeck, FORMATS } from './model.js';
import { takeHandoff, notesItems } from './textimport.js';
import { buildDeck, outlineFor } from './wizard.js';
import { TYPES, DEFAULTS } from './wizard-data.js';
import { presenterView } from './presenter.js';
import { phoneClicker } from './clicker.js';
import { initEditor, openDeck, closeDeck, undo, redo, setTitle, deckMenu, startPresenting, flush, focusTitle, shareDeck, shareHooks } from './editor.js';
import { sendDeck, receiveDeck } from './send.js';
import { driveReady, pickerReady } from './drive.js';
import { mountAccount } from '../site/account.js';
const drive = () => import('./drive.js');

document.body.classList.toggle('light', document.documentElement.classList.contains('pre-light'));
document.documentElement.classList.remove('pre-light');
document.documentElement.lang = getLang();

const gallery = $('#gallery'), editor = $('#editor');

// words in the page itself
const words = () => {
  $('.sl-brand').setAttribute('aria-label', t('ClassMap home'));
  $('.sl-top-links').setAttribute('aria-label', t('ClassMap apps'));
  const links = document.querySelectorAll('.sl-top-links a');
  links[0].textContent = t('Notes'); links[1].textContent = t('Seating charts'); links[2].textContent = t('Pixel');
  $('.sl-lang').setAttribute('aria-label', t('Language'));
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
mountAccount($('.sl-acct'));   // ClassMap's one sign-in (shows once you're signed in)
$('.sl-back').innerHTML = ICONS.back;
$('.sl-undo').innerHTML = ICONS.undo;
$('.sl-redo').innerHTML = ICONS.redo;
$('.sl-deck-more').innerHTML = ICONS.more;
$('.sl-pr-ico').innerHTML = ICONS.play;
$('.sl-sh-ico').innerHTML = ICONS.share;
const lang = $('.sl-lang');
lang.value = getLang();
lang.addEventListener('change', () => { setLang(lang.value); location.reload(); });

// Presenter view (a second window) and the phone clicker are pages of their own
const solo = location.hash.match(/^#(presenter|clicker)=([\w-]+)/);
if (solo) {
  document.body.classList.add('sl-solo', 'sl-solo-' + solo[1]);
  const box = document.createElement('div');
  box.id = 'solo';
  document.body.append(box);
  if (solo[1] === 'presenter') presenterView(box, solo[2]); else phoneClicker(box, solo[2]);
} else start();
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
  try { deck = await loadDeck(id); } catch { toast(t('That deck is no longer on this device.')); showGallery(true); return; }
  if (opening !== id) return;
  document.body.classList.add('sl-editing');
  gallery.hidden = true; editor.hidden = false;
  openDeck(deck);
  document.title = (deck.title || t('Untitled deck')) + ' — ClassMap Slides';
  if (fresh) setTimeout(focusTitle, 50);
}
async function showGallery(replace) {
  opening = null;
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

route();
startFromLink();
initThemeSwitch();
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

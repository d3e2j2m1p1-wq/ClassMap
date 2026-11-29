// ═══════════════════════════════════════════════
//  ClassMap Slides — start-up. Your decks ⇄ the editor (the address keeps which deck is open,
//  so reloading stays put), language, light and dark, and the offline worker.
//  Phase 1: decks, slides, text and pictures, PowerPoint import, backups, present mode.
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
import { $, ICONS, toast } from './ui.js';
import { initThemeSwitch } from '../ui/themeSwitch.js';
import { loadDeck, persist } from './store.js';
import { initGallery, render as renderGallery } from './gallery.js';
import { initEditor, openDeck, closeDeck, undo, redo, setTitle, deckMenu, startPresenting, flush, focusTitle } from './editor.js';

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
  $('#themeBtn').title = t('Light / dark — tap, or drag the lens');
  $('#themeBtn').setAttribute('aria-label', t('Dark mode'));
};
words();
$('.sl-back').innerHTML = ICONS.back;
$('.sl-undo').innerHTML = ICONS.undo;
$('.sl-redo').innerHTML = ICONS.redo;
$('.sl-deck-more').innerHTML = ICONS.more;
$('.sl-pr-ico').innerHTML = ICONS.play;
const lang = $('.sl-lang');
lang.value = getLang();
lang.addEventListener('change', () => { setLang(lang.value); location.reload(); });

initGallery(gallery, (id, opts) => openRoute(id, opts));
initEditor(editor, () => showGallery(true));
$('.sl-back').addEventListener('click', () => showGallery());
$('.sl-undo').addEventListener('click', undo);
$('.sl-redo').addEventListener('click', redo);
$('.sl-deck-more').addEventListener('click', e => deckMenu(e.currentTarget));
$('.sl-present-btn-top').addEventListener('click', startPresenting);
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

initThemeSwitch();
route();
persist();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
window.__slides = { t };

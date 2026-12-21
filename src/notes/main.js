// ═══════════════════════════════════════════════
//  The new ClassMap Notes — start-up (N0, the groundwork). Built at the hidden address /new-notes/
//  while ClassMap Notes (the AFFiNE fork) keeps serving /notes; it takes over /notes in N8.
//  The shared app bar, ClassMap's language, light and dark, the colour themes from the website's
//  "Make it yours", the phone layout, notes saved on this device as Yjs documents (store.js),
//  the trash (emptied after 7 days) and offline (offline.js).
// ═══════════════════════════════════════════════
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import '@fontsource/caveat/latin-700.css';
import { bootDone } from '../site/orbit.js';
import '../styles/theme-switch.css';
import '../styles/themes.css';
import '../site/appbar.css';
import './notes.css';

import { t, getLang } from './i18n.js';
import { $, ICONS, toast } from './ui.js';
import { mountAppBar } from '../site/appbar.js';
import { initThemeSwitch } from '../ui/themeSwitch.js';
import * as store from './store.js';
import { openDB, changes, purgeTrash, flushAll, persist } from './store.js';
import { initViews, wireViews, render } from './views.js';
import { keepOffline } from './offline.js';
import * as days from './days.js';

// light or dark, from ClassMap's one setting (set before anything drew, in index.html)
document.body.classList.toggle('light', document.documentElement.classList.contains('pre-light'));
document.documentElement.classList.remove('pre-light');
document.documentElement.lang = getLang();

// words in the page itself
$('.nt-brand').setAttribute('aria-label', t('ClassMap home'));
$('.nt-brand em').textContent = t('Notes');
$('#themeBtn').title = t('Light / dark — tap, or drag the lens');
$('#themeBtn').setAttribute('aria-label', t('Dark mode'));
$('.nt-offline').innerHTML = `${ICONS.offline}<span>${t('Offline')}</span>`;
$('.nt-offline').title = t('No internet. Everything still works and is saved on this device.');
mountAppBar($('.nt-appbar'), { app: 'notes' });   // the shared app bar: the apps, the language (reloads), Recent
initThemeSwitch();

// offline: a small sign in the header, so it's clear nothing stops working
const online = () => { $('.nt-offline').hidden = navigator.onLine; };
addEventListener('online', online);
addEventListener('offline', online);
online();

start();
async function start() {
  let storage = true;
  try { await openDB(); } catch { storage = false; }
  initViews($('#notes'), { storage });
  wireViews();
  await render();
  bootDone();        // the first screen is up: take down the loader
  if (!storage) return;

  // what's been in the trash long enough goes now, then every hour while Notes is open
  const purge = () => purgeTrash().catch(() => 0);
  await purge();
  setInterval(purge, 60 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') purge(); });

  // redraw after any change (in this tab or another), a moment later so a burst is drawn once
  let pending = 0;
  changes.addEventListener('change', () => { clearTimeout(pending); pending = setTimeout(render, 60); });
  addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

  // save before the tab closes or is hidden
  addEventListener('pagehide', () => { flushAll(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });

  persist();
  keepOffline();
}

// for the tests (and anyone curious in the console): the store, the trash rules and the words
window.__notes = { ...store, days, t, toast };

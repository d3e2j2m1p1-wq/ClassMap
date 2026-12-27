// ═══════════════════════════════════════════════
//  ClassMap Notes — start-up. Built at /new-notes/ in phases N0–N7 while the AFFiNE fork kept /notes;
//  it took over /notes in N8 (old.js: the fork's addresses and its offline worker).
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
import { startDrive, driveReady, sync as driveSync } from './drive.js';
import { keepCopies } from './connect.js';
import { firstOpen, lookForOld } from './moveover.js';
import { retireOldWorker, oldAddress } from './old.js';
import { openDB, changes, purgeTrash, flushAll, persist } from './store.js';
import { initViews, route, refresh } from './views.js';
import { pref, setupDone } from './prefs.js';
import { openSetup } from './settings.js';
import { staleNotes } from './tidy.js';
import { listNotes, updateNote } from './store.js';
import { tn } from './i18n.js';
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
mountAppBar($('.nt-appbar'), { app: 'notes', drive: driveReady() });   // the shared app bar: the apps, the language (reloads), Recent
initThemeSwitch();

// text size (Settings → Writing), and a redraw when a setting changes
const textSize = () => { for (const s of ['small', 'medium', 'large']) document.body.classList.toggle('nt-text-' + s, pref('textSize') === s); };
textSize();
addEventListener('nt-prefs', () => { textSize(); refresh(); });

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
  retireOldWorker();   // the old Notes' offline copy of itself (old.js)
  // an address from the old Notes: on to the note that page became
  if (storage) { const to = await oldAddress({ toast, t }).catch(() => '#/'); if (to) history.replaceState(null, '', '/notes/' + to); }
  await route();
  bootDone();        // the first screen is up: take down the loader
  if (!storage) return;

  // what's been in the trash long enough goes now, then every hour while Notes is open
  const purge = () => purgeTrash().catch(() => 0);
  await purge();
  setInterval(purge, 60 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') purge(); });

  // redraw after any change (in this tab or another), a moment later so a burst is drawn once
  let pending = 0;
  changes.addEventListener('change', () => { clearTimeout(pending); pending = setTimeout(refresh, 60); });
  addEventListener('hashchange', route);

  // save before the tab closes or is hidden
  addEventListener('pagehide', () => { flushAll(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });

  persist();
  keepOffline();
  keepCopies();      // the readable copies the other ClassMap apps grab from (connect.js)
  startDrive();      // a copy in Google Drive, when it's turned on (drive.js)
  // the old Notes' notes on this device come over the first time (moveover.js)
  lookForOld().then(any => { if (any) firstOpen({ toast, t, go: () => { location.hash = '#/'; } }); });

  // tidy-up, "Automatic": notes not opened for months go to the archive when Notes opens
  if (pref('tidy') === 'auto') {
    const stale = staleNotes(await listNotes(), { months: pref('tidyAfter') });
    if (stale.length) {
      const at = Date.now();
      for (const n of stale) await updateNote(n.id, { archivedAt: at }, { touch: false });
      toast(tn(stale.length, 'Moved 1 note you hadn’t opened in a while to the archive', 'Moved {} notes you hadn’t opened in a while to the archive'),
        { actions: [{ label: t('Undo'), run: async () => { for (const n of stale) await updateNote(n.id, { archivedAt: 0 }, { touch: false }); } }, { label: t('Open Archive'), run: () => { location.hash = '#/archive'; } }] });
    }
  }
  // the first-run setup, once
  if (!setupDone()) openSetup();
}

// for the tests (and anyone curious in the console): the store, the trash rules and the words
window.__notes = { ...store, days, t, toast, driveSync };

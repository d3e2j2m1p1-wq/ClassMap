// ═══════════════════════════════════════════════
//  The new ClassMap Notes: which screen shows, from the address.
//    #/                home (home.js)
//    #/list/<id>       a list (listview.js)
//    #/page/<id>       a page (pageview.js)
//    #/board/<id>      a board (boardview.js)
//    #/trash           the trash (trash.js)
//    #/archive         the archive (archive.js) · #/stack/<kind>:<name> one stack (stack.js)
//    #/settings        Settings (settings.js)
//    #/open/<id>       a note, whatever kind it is now (Recent's links; connect.js)
//    #take             what another ClassMap app sent to Notes becomes a note (connect.js; #cm-take too)
//  Each screen has show(), refresh() (something changed, here or in another tab) and leave().
//  Moving between screens is done one at a time, so a quick double tap can't open two.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { esc, ICONS, closeMenu, toast } from './ui.js';
import { opened, take } from './connect.js';
import * as home from './home.js';
import * as trash from './trash.js';
import * as list from './listview.js';
import * as page from './pageview.js';
import * as board from './boardview.js';
import * as archive from './archive.js';
import * as stack from './stack.js';
import * as settings from './settings.js';
import { noteName } from './names.js';
import { getNote } from './store.js';

let root = null, storageOk = true, current = null, queue = Promise.resolve();
export function initViews(el, { storage = true } = {}) { root = el; storageOk = storage; }

const soon = {
  async show(el, id) {
    const n = await getNote(id).catch(() => null);
    el.innerHTML = `<div class="nt-wrap"><div class="nt-empty nt-empty-small">
      <h1 data-no-i18n>${esc(n ? noteName(n) : '')}</h1>
      <p>${esc(t('Boards open here in a later update.'))}</p>
      <a class="nt-btn nt-btn-ghost" href="#/">${ICONS.back}<span>${esc(t('Back to Notes'))}</span></a></div></div>`;
  },
};

export function route() {
  queue = queue.then(go, go);
  return queue;
}
async function go() {
  if (!root) return;
  closeMenu();
  if (!storageOk) {
    root.innerHTML = `<div class="nt-wrap"><div class="nt-banner nt-banner-warn" role="alert">
      <b>${esc(t('This browser is blocking storage'))}</b>
      <p>${esc(t('Notes can’t be saved here. A private window, or a setting that blocks site data, can cause this.'))}</p></div></div>`;
    return;
  }
  const hash = location.hash || '#/';
  const op = hash.match(/^#\/open\/([a-z0-9]+)$/);
  if (op || hash === '#take' || hash === '#cm-take') {     // #cm-take: what the old Notes was sent
    let to = '#/';
    try { to = op ? await openTarget(op[1]) : await take(); } catch { /* nothing there */ }
    history.replaceState(null, '', location.pathname + location.search + to);
    return go();
  }
  const m = hash.match(/^#\/(list|page|board)\/([a-z0-9]+)(\?new)?$/);
  const sk = hash.match(/^#\/stack\/(.+)$/);
  try { await current?.leave?.(); } catch { /* nothing to tidy */ }
  current = null;
  root.innerHTML = '';
  scrollTo(0, 0);
  const screen = { '#/trash': 'trash', '#/archive': 'archive', '#/settings': 'settings' }[hash] || (sk ? 'stack' : m ? m[1] : 'home');
  document.body.dataset.screen = screen;
  current = { trash, list, page, board, soon, home, archive, stack, settings }[screen];
  try {
    if (m) opened(m[2]);
    if (screen === 'list') await list.show(root, m[2], { fresh: !!m[3] });
    else if (screen === 'page') await page.show(root, m[2], { fresh: !!m[3] });
    else if (screen === 'board') await board.show(root, m[2], { fresh: !!m[3] });
    else if (screen === 'soon') await soon.show(root, m[2]);
    else if (screen === 'stack') await stack.show(root, decodeURIComponent(sk[1]));
    else await current.show(root);
  } catch {
    root.innerHTML = `<div class="nt-wrap"><div class="nt-empty nt-empty-small"><p>${esc(t('Something went wrong opening this.'))}</p>
      <a class="nt-btn nt-btn-ghost" href="#/">${ICONS.back}<span>${esc(t('Back to Notes'))}</span></a></div></div>`;
  }
}

export function refresh() { queue = queue.then(() => current?.refresh?.()).catch(() => {}); }

async function openTarget(id) {
  const n = await getNote(id);
  if (!n) { toast(t('That note isn’t on this device any more.')); return '#/'; }
  if (n.trashedAt) return '#/trash';
  return `#/${n.kind}/${id}`;
}

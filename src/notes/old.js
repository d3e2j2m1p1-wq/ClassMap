// ═══════════════════════════════════════════════
//  ClassMap Notes: what the old Notes (the AFFiNE fork, at /notes until N8) left behind.
//   • Its addresses: /notes/workspace/<notebook>/<page> (bookmarks, Recent, links in the other apps)
//     go to the note that page became (moveover.js remembers which), bringing it over first if it
//     hasn't come yet; anything else under /notes/ goes to the home screen. (The Worker sends any
//     such address to /notes/?from=<it>: worker/index.js.)
//   • Its offline worker (/notes/notes-sw.js, scope /notes/) and its saved copy of itself: removed,
//     so the browser stops opening the old Notes. (public/notes/notes-sw.js does the same for a
//     browser that hasn't opened this page yet.)
//  Its notebooks themselves (IndexedDB 'local:workspace:…') are left as they are.
// ═══════════════════════════════════════════════
import { movedId, lookForOld, moveOver, markChecked } from './moveover.js';

export async function retireOldWorker() {
  try {
    if ('serviceWorker' in navigator) {
      for (const r of await navigator.serviceWorker.getRegistrations()) {
        const url = (r.active || r.waiting || r.installing)?.scriptURL || '';
        if (/\/notes\/notes-sw\.js$/.test(url)) await r.unregister();
      }
    }
    if (typeof caches !== 'undefined') for (const k of await caches.keys()) if (k.startsWith('classmap-notes-')) await caches.delete(k);
  } catch { /* nothing to remove */ }
}

// The hash to open for an old address (null: this is just /notes/)
export async function oldAddress({ toast, t } = {}) {
  // the Worker sends /notes/<anything> to /notes/?from=<that address> (worker/index.js)
  const from = new URLSearchParams(location.search).get('from');
  const path = from && from.startsWith('/notes/') ? from : location.pathname;
  if (!/^\/notes\/.+/.test(path) || /^\/notes\/(index\.html)?$/.test(path)) return from ? '#/' : null;
  const m = /^\/notes\/workspace\/([^/]+)(?:\/([^/?#]+))?/.exec(path);
  if (!m) return '#/';
  const ws = decodeURIComponent(m[1]), page = m[2] ? decodeURIComponent(m[2]) : '';
  if (!page || /^(all|collection|tag|journals|settings|home)$/.test(page)) return '#/';
  if (page === 'trash') return '#/trash';
  let id = movedId(ws, page);
  if (!id && await lookForOld()) {
    toast?.(t('Bringing in your notes from the old Notes…'), { ms: 60000 });
    try { await moveOver(); markChecked(); } catch { /* the home screen, then */ }
    id = movedId(ws, page);
  }
  return id ? '#/open/' + id : '#/';
}

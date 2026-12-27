// The old ClassMap Notes (the AFFiNE fork) kept an offline copy of itself with a service worker at
// this address (scope /notes/). Notes (src/notes/) took over /notes in N8; a browser that still has
// the old worker fetches this file when it next checks for an update, and this worker then removes
// the old offline copy, removes itself, and reloads the page, which is the new Notes from then on.
// (ClassMap's own worker, public/sw.js, then keeps /notes offline like the other apps.)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('classmap-notes-')) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) { try { await c.navigate(c.url); } catch { /* it reloads next time */ } }
  })());
});

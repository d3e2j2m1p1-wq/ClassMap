// ═══════════════════════════════════════════════
//  The new ClassMap Notes offline: ClassMap's service worker (public/sw.js) keeps a copy of the
//  page and its files. It only sees what is fetched after it starts, so on the very first visit
//  the page and its files are fetched once more through it; the next visit then opens with no
//  internet, without the person having to come back online first.
// ═══════════════════════════════════════════════
export function keepOffline() {
  if (!('serviceWorker' in navigator)) return;
  const first = !navigator.serviceWorker.controller;
  navigator.serviceWorker.register('/sw.js').catch(() => {});
  // in dev (npm run dev) the files change all the time: no extra copies there
  if (!first || !import.meta.env.PROD) return;
  navigator.serviceWorker.addEventListener('controllerchange', warm, { once: true });
}

function warm() {
  const urls = new Set([location.pathname]);
  for (const r of performance.getEntriesByType('resource')) {
    let u;
    try { u = new URL(r.name, location.href); } catch { continue; }
    if (u.origin === location.origin && !u.pathname.startsWith('/api/') && /\.(js|css|woff2?|webp|png|svg)$/.test(u.pathname)) urls.add(u.pathname);
  }
  for (const u of urls) fetch(u, { credentials: 'same-origin' }).catch(() => {});
}

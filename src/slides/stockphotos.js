// ═══════════════════════════════════════════════
//  ClassMap Slides: free photos (Slides 11). Shared by the page and ClassMap's worker.
//  Openverse (openverse.org, run by WordPress) indexes openly licensed pictures. We ask it only for
//  CC0 and public domain pictures, so nothing needs a credit line. The browser talks to ClassMap's
//  worker (/api/photos/…), never to Openverse or the picture's own site: only the search words leave
//  the device, and the worker passes on only what Slides shows.
//    /api/photos/search?q=…&page=…   →  { photos: [{ id, title, creator, license, w, h, page }], more }
//    /api/photos/thumb/<id>           →  a small picture
//    /api/photos/full/<id>            →  the picture (checked again: CC0 or public domain only)
// ═══════════════════════════════════════════════
export const OPENVERSE = 'https://api.openverse.org/v1/images/';
export const LICENSES = ['cc0', 'pdm'];
export const PAGE_SIZE = 20;
export const MAX_PAGE = 20;
export const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const MAX_FULL = 15_000_000;
export const MAX_THUMB = 1_500_000;
export const PICTURE_TYPE = /^image\/(jpeg|png|gif|webp)$/;

export const goodQuery = q => typeof q === 'string' && q.trim().length >= 2 && q.trim().length <= 100;
export const searchUrl = (q, page = 1) => `${OPENVERSE}?${new URLSearchParams({ q: q.trim(), license: LICENSES.join(','), page_size: String(PAGE_SIZE), page: String(page), mature: 'false', filter_dead: 'true' })}`;
export const detailUrl = id => `${OPENVERSE}${id}/`;
export const thumbUrl = id => `${OPENVERSE}${id}/thumb/`;

const str = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
// Only what Slides shows, and only CC0 / public domain
export function fromSearch(o, page = 1) {
  const photos = (Array.isArray(o?.results) ? o.results : [])
    .filter(r => r && ID.test(r.id || '') && LICENSES.includes(r.license))
    .map(r => ({
      id: r.id, title: str(r.title, 200), creator: str(r.creator, 120), license: r.license,
      w: Math.max(0, Math.round(+r.width || 0)), h: Math.max(0, Math.round(+r.height || 0)),
      page: /^https:\/\//.test(r.foreign_landing_url || '') ? str(r.foreign_landing_url, 500) : '',
    }));
  const pages = Math.min(MAX_PAGE, Math.max(0, +o?.page_count || 0));
  return { photos, more: page < pages };
}
// The picture's own address, if this one may be used (checked by the worker before passing it on)
export function fullFrom(o) {
  if (!o || !LICENSES.includes(o.license)) return '';
  return /^https:\/\//.test(o.url || '') ? o.url : '';
}

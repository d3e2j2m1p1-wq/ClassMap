// ═══════════════════════════════════════════════
//  ClassMap Library: audiobooks from the teacher's own Audiobookshelf server (from Vetro).
//  Connect with the server's address and an API token (Audiobookshelf: Settings → Users → your
//  account). Pick books; each goes on the shelf, and its audio streams from the server when played.
//  The address and token stay in this browser (localStorage 'lib-abs'); books keep only the item
//  ids, so backups and Send & receive never carry the token.
//  The browser asks the server itself. When the server doesn't allow that (no CORS), the book list
//  goes through ClassMap's worker (/api/vetro/abs), which passes it on and keeps nothing.
//  Playing always goes straight from the browser to the server.
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { $, $$, el, esc, openDialog, toast } from './ui.js';
import { state } from './common.js';
import { saveBook, saveCover, fixBook, addRemoteTracks, remoteItems } from './store.js';

const KEY = 'lib-abs';

export function absConnection() {
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); return c?.server && c?.token ? c : null; } catch { return null; }
}
function saveConnection(c) {
  try { c ? localStorage.setItem(KEY, JSON.stringify(c)) : localStorage.removeItem(KEY); } catch { /* private mode */ }
}
export const cleanServer = s => String(s || '').trim().replace(/\/+$/, '');

// where a track plays from (null when not connected)
export function absStreamUrl(remote) {
  const c = absConnection();
  if (!c || !remote) return null;
  return `${c.server}/api/items/${encodeURIComponent(remote.item)}/file/${encodeURIComponent(remote.ino)}?token=${encodeURIComponent(c.token)}`;
}
const coverUrl = (c, item) => `${c.server}/api/items/${encodeURIComponent(item)}/cover?token=${encodeURIComponent(c.token)}`;

// GET one of Audiobookshelf's API pages: straight from the browser, or through ClassMap's worker
export async function absGet(c, path) {
  let res, viaClassMap = false;
  try {
    res = await fetch(c.server + path, { headers: { Authorization: `Bearer ${c.token}` }, signal: AbortSignal.timeout(12000) });
  } catch {
    viaClassMap = true;
    res = await fetch('/api/vetro/abs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ server: c.server, token: c.token, path }) });
  }
  if (res.status === 401 || res.status === 403) throw new Error('token');
  if (viaClassMap && res.status === 400) throw new Error('private');
  if (!res.ok) throw new Error('http-' + res.status);
  return res.json();
}

// every book on the server: [{ item, title, authors, narrator, year, duration, description }]
export async function absBooks(c) {
  const libs = ((await absGet(c, '/api/libraries')).libraries || []).filter(l => !l.mediaType || l.mediaType === 'book');
  const books = [];
  for (const lib of libs.slice(0, 10)) {
    const page = await absGet(c, `/api/libraries/${encodeURIComponent(lib.id)}/items?limit=500&sort=media.metadata.title`);
    for (const r of page.results || []) {
      const m = r.media?.metadata || {};
      books.push({
        item: r.id, title: m.title || t('Untitled'), authors: m.authorName ? m.authorName.split(/\s*,\s*/) : [],
        narrator: m.narratorName || '', year: Number(m.publishedYear) || null, duration: +r.media?.duration || 0,
        description: m.description || '', isbn: m.isbn || '',
      });
    }
  }
  return books;
}

// one book's audio files, in order: [{ ino, name, duration, type }]
export async function absFiles(c, item) {
  const it = await absGet(c, `/api/items/${encodeURIComponent(item)}?expanded=1`);
  return (it.media?.audioFiles || [])
    .filter(f => !f.exclude && !f.invalid)
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map(f => ({ ino: f.ino, name: f.metadata?.filename || f.metadata?.path || `${f.index}`, duration: +f.duration || 0, type: f.mimeType || '' }));
}

const hm = sec => { const m = Math.round(sec / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
const why = e => (e?.message === 'token' ? t('Audiobookshelf didn’t accept that token.')
  : e?.message === 'private' ? t('ClassMap can’t reach that server. A server on your home network works only if it allows ClassMap (CORS) and has an https:// address.')
  : String(e?.message || '').startsWith('http-') ? t('The server answered with an error ({}).', e.message.slice(5))
  : t('Couldn’t reach the server. Check the address, and that it’s reachable from the internet.'));

// The dialog: connect, pick books, add them
export function importFromAudiobookshelf(onDone = async () => {}) {
  const was = absConnection();
  const body = el('div', { class: 'lb-abs-box' }, `
    <p>${esc(t('Add audiobooks from your own Audiobookshelf server. They play from the server; nothing is copied to this device.'))}</p>
    <form class="lb-abs-form">
      <label class="lb-field"><span>${esc(t('Server address'))}</span>
        <input type="url" class="lb-abs-server" data-enter="1" required placeholder="https://books.example.com" value="${esc(was?.server || '')}" autocomplete="url" spellcheck="false"></label>
      <label class="lb-field"><span>${esc(t('API token'))}</span>
        <input type="password" class="lb-abs-token" data-enter="1" required value="${esc(was?.token || '')}" autocomplete="off" spellcheck="false"></label>
      <p class="lb-hint">${esc(t('In Audiobookshelf: Settings → Users → your account → API token. The address and token stay in this browser.'))}</p>
      <button type="submit" class="lb-btn lb-btn-primary lb-abs-connect">${esc(t('Connect'))}</button>
    </form>
    <div class="lb-abs-out" aria-live="polite"></div>`);
  const out = $('.lb-abs-out', body);
  const say = msg => { out.innerHTML = `<p class="lb-msg">${esc(msg)}</p>`; };
  let api, conn = null, books = [], busy = false;

  const showList = async () => {
    const have = await remoteItems();
    const fresh = books.filter(b => !have.has(b.item));
    if (!books.length) { say(t('No audiobooks on this server.')); return; }
    out.innerHTML = `
      <p class="lb-msg">${esc(tn(books.length, '{} audiobook on the server', '{} audiobooks on the server'))}${fresh.length < books.length ? ' · ' + esc(tn(books.length - fresh.length, '{} already on your shelf', '{} already on your shelf')) : ''}</p>
      <p class="lb-abs-all"><label><input type="checkbox" class="lb-abs-every"> ${esc(t('Pick them all'))}</label></p>
      <ul class="lb-abs-list">${books.map((b, i) => `
        <li><label class="${have.has(b.item) ? 'lb-abs-have' : ''}">
          <input type="checkbox" data-i="${i}" ${have.has(b.item) ? 'disabled' : ''}>
          <img src="${esc(coverUrl(conn, b.item))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
          <span><b>${esc(b.title)}</b><small>${esc([b.authors.join(', '), b.duration ? hm(b.duration) : ''].filter(Boolean).join(' · '))}</small></span>
        </label></li>`).join('')}</ul>`;
    const boxes = () => $$('.lb-abs-list input:not(:disabled)', out);
    const sync = () => { const n = boxes().filter(x => x.checked).length; const go = $('.lb-abs-add', api.overlay); go.hidden = false; go.disabled = !n; go.textContent = n ? tn(n, 'Add {} audiobook', 'Add {} audiobooks') : t('Pick some books'); };
    $('.lb-abs-every', out).addEventListener('change', e => { boxes().forEach(x => (x.checked = e.target.checked)); sync(); });
    out.addEventListener('change', sync);
    sync();
  };

  $('.lb-abs-form', body).addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    const server = cleanServer($('.lb-abs-server', body).value), token = $('.lb-abs-token', body).value.trim();
    if (!/^https?:\/\//i.test(server)) { say(t('The address starts with https://')); return; }
    if (location.protocol === 'https:' && /^http:\/\//i.test(server)) { say(t('Your server needs an https:// address: browsers don’t play http:// audio on a secure page.')); return; }
    busy = true; say(t('Connecting…'));
    try {
      conn = { server, token };
      books = await absBooks(conn);
      saveConnection(conn);
      await showList();
    } catch (err) { say(why(err)); }
    busy = false;
  });

  const add = async ov => {
    if (busy) return false;
    const picked = $$('.lb-abs-list input:checked', out).map(x => books[+x.dataset.i]);
    if (!picked.length) return false;
    busy = true;
    $$('.lb-btn', ov).forEach(x => (x.disabled = true));
    let added = 0, failed = 0;
    for (const b of picked) {
      toast(t('Adding {} of {}…', added + failed + 1, picked.length), 60000);
      try {
        const files = await absFiles(conn, b.item);
        if (!files.length) { failed++; continue; }
        const nb = fixBook({ title: b.title, authors: b.authors, year: b.year, isbn: b.isbn, notes: [b.narrator && t('Read by {}', b.narrator), b.description.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()].filter(Boolean).join('\n\n'), addedAt: Date.now() });
        try {
          const r = await fetch(coverUrl(conn, b.item), { signal: AbortSignal.timeout(10000) });
          const blob = r.ok ? await r.blob() : null;
          if (blob && /^image\//.test(blob.type)) nb.cover = await saveCover(blob);
        } catch { /* the server doesn't share covers with other sites: it gets the drawn cover */ }
        const saved = await saveBook(nb);
        await addRemoteTracks(saved.id, files.map(f => ({ ...f, item: b.item })));
        state.books.push(saved);
        added++;
      } catch { failed++; }
    }
    toast(failed ? t('Added {}; {} couldn’t be added.', added, failed) : tn(added, 'Added {} audiobook', 'Added {} audiobooks'), 5000);
    busy = false;
    await onDone();
    return true;
  };

  openDialog({
    title: t('Audiobooks from Audiobookshelf'), body, className: 'lb-abs-dialog',
    actions: [{ label: t('Close'), value: null }, { label: t('Pick some books'), kind: 'primary', className: 'lb-abs-add', onClick: add }],
    onOpen: (ov, a) => { api = { ...a, overlay: ov }; $('.lb-abs-add', ov).hidden = true; },
  });
}

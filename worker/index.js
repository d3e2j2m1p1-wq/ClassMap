// ═══════════════════════════════════════════════
//  ClassMap on Cloudflare
//  • Every page and file of the site is served from dist/ (static files).
//  • /api/share/<CODE> is the meeting point for "Send to another device": the sender's and the
//    receiver's browsers both connect to the same room, and the room passes their messages
//    straight from one to the other. Charts are encrypted in the browsers before they leave
//    (this code never has the key), and nothing is written anywhere: no database, no logs of
//    content. A room lasts 10 minutes at most and is gone when either side leaves.
//  • The same rooms carry ClassMap Slides' phone clicker (?kind=clicker): a phone that moves the
//    slides on a laptop. Its messages are tiny and locked the same way; such a room may last a
//    class period (2 hours), and the phone may reconnect after its screen sleeps.
//  • They also carry ClassMap Notes' live boards (?kind=live): one host and up to 4 guests on one
//    whiteboard, or a whole class (up to 40 people) when the host asks for it (&max=40). Here the room mostly just introduces the devices: once they can reach each other
//    directly (WebRTC) the board goes device to device and never passes through here. When a
//    network blocks that, the room passes the board's locked messages along instead. Either way
//    it can't read them and keeps nothing. A live room lasts 2 hours at most.
//  • /api/lospec/<slug> passes on one public palette from lospec.com (for ClassMap Pixel's
//    "Lospec palette" import, when the browser can't fetch it from Lospec directly). It only
//    ever asks Lospec for that palette name; nothing about the person is sent or kept.
//  • /api/books/… passes on one public book record, search or cover from Open Library (for
//    ClassMap Library's "Find a book", when the browser can't reach Open Library directly). It
//    only ever asks for that ISBN, those search words or that cover; nothing about the person is
//    sent or kept, and only the few fields Library uses are passed on.
//  • /api/vetro/… ClassMap Library's "My collection" (Vetro): title search and details from
//    TMDB, AniList and others, and covers for share cards (worker/vetro).
//  • /api/google/… keeps a device connected to Google Drive (google.js): Google's long-lasting key
//    lives locked in a cookie on that device; this worker only uses it to get one-hour keys. Nothing
//    is stored here.
//  • /models/… passes on the files of ClassMap Slides' optional AI helper model (models.js): a
//    fixed list from one pinned revision. It's the only address the helper ever downloads from.
// ═══════════════════════════════════════════════
import { DurableObject } from 'cloudflare:workers';
import { models } from './models.js';
import { google } from './google.js';
import { vetro } from './vetro/index.ts';
import { validIsbn, isbn13, isbnUrl, searchUrl, coverUrl, fromIsbnAnswer, fromSearchAnswer } from '../src/library/books.js';
import * as SP from '../src/slides/stockphotos.js';

const CODE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/;   // no 0/O, 1/I/L
const MAX_AGE_MS = 10 * 60 * 1000;
const MAX_MESSAGE = 512 * 1024;                          // the browser sends big charts in pieces
const CLICKER = { maxAge: 2 * 60 * 60 * 1000, maxMessage: 64 * 1024 };
const LIVE = { maxAge: 2 * 60 * 60 * 1000, maxMessage: 256 * 1024, maxPeople: 5, classPeople: 40 };
const PEER = /^[a-z0-9]{8}$/;                            // each device's id in a live room, made by the browser

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/share/')) {
      const code = url.pathname.slice('/api/share/'.length).toUpperCase();
      if (!CODE.test(code)) return new Response('Not found', { status: 404 });
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      const role = url.searchParams.get('role');
      const live = url.searchParams.get('kind') === 'live';
      const ok = live ? (role === 'host' || role === 'guest') && PEER.test(url.searchParams.get('id') || '') : role === 'send' || role === 'recv';
      if (!ok) return new Response('Bad request', { status: 400 });
      return env.SHARE_ROOMS.get(env.SHARE_ROOMS.idFromName(code)).fetch(request);
    }
    if (url.pathname.startsWith('/api/lospec/')) return lospec(url.pathname.slice('/api/lospec/'.length));
    if (url.pathname.startsWith('/api/books/')) return books(url);
    if (url.pathname.startsWith('/api/photos/')) return photos(url);
    if (url.pathname.startsWith('/api/vetro/')) return vetro(request, url, env);
    if (url.pathname.startsWith('/api/google/')) return google(request, url, env);
    if (url.pathname.startsWith('/models/')) return models(request, url);
    const res = await env.ASSETS.fetch(request);
    // Notes: an address under /notes/ that isn't a file (the old Notes' /notes/workspace/<notebook>/<page>)
    // goes to Notes with the old address, which sends it on to the note that page became (src/notes/old.js)
    if (res.status === 404 && request.method === 'GET' && /^\/notes\/./.test(url.pathname) && !/\.[a-z0-9]{1,5}$/i.test(url.pathname)) {
      return Response.redirect(new URL('/notes/?from=' + encodeURIComponent(url.pathname), url).href, 302);
    }
    return res;
  },
};

const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;
async function lospec(slug) {
  if (!SLUG.test(slug)) return new Response('Not found', { status: 404 });
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' } });
  try {
    const res = await fetch(`https://lospec.com/palette-list/${slug}.json`, { cf: { cacheTtl: 86400, cacheEverything: true }, headers: { Accept: 'application/json' } });
    if (res.status === 404) return json({ error: 'not found' }, 404);
    if (!res.ok) return json({ error: 'lospec unavailable' }, 502);
    const o = await res.json();
    // pass on only what the editor uses
    const colors = Array.isArray(o.colors) ? o.colors.filter(c => /^[0-9a-f]{6}$/i.test(c)).slice(0, 256) : [];
    if (!colors.length) return json({ error: 'not found' }, 404);
    return json({ name: String(o.name || slug).slice(0, 80), author: String(o.author || '').slice(0, 80), colors });
  } catch {
    return json({ error: 'lospec unavailable' }, 502);
  }
}

// ClassMap Library's book lookup: /api/books/isbn/<isbn>, /api/books/search?q=…, /api/books/cover/<id>
async function books(url) {
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': status === 200 ? 'public, max-age=86400' : 'no-store' } });
  const ask = u => fetch(u, { cf: { cacheTtl: 86400, cacheEverything: true }, headers: { Accept: 'application/json', 'User-Agent': 'ClassMapLibrary/1.0 (+https://classmap.dev/library/)' } });
  const path = url.pathname.slice('/api/books/'.length);
  try {
    if (path.startsWith('isbn/')) {
      const isbn = isbn13(decodeURIComponent(path.slice(5)));
      if (!isbn || !validIsbn(isbn)) return json({ error: 'bad isbn' }, 400);
      const res = await ask(isbnUrl(isbn));
      if (!res.ok) return json({ error: 'lookup unavailable' }, 502);
      const book = fromIsbnAnswer(await res.json(), isbn);
      return book ? json({ book }) : json({ error: 'not found' }, 404);
    }
    if (path === 'search') {
      const q = (url.searchParams.get('q') || '').trim();
      if (q.length < 2 || q.length > 100) return json({ error: 'bad query' }, 400);
      const res = await ask(searchUrl(q));
      if (!res.ok) return json({ error: 'lookup unavailable' }, 502);
      return json({ books: fromSearchAnswer(await res.json()) });
    }
    const m = /^cover\/(\d{1,12})$/.exec(path);
    if (m) {
      const res = await fetch(coverUrl(m[1]), { cf: { cacheTtl: 604800, cacheEverything: true } });
      const type = res.headers.get('Content-Type') || '';
      const len = +(res.headers.get('Content-Length') || 0);
      if (!res.ok || !/^image\/(jpeg|png|gif|webp)$/.test(type) || len > 2_000_000) return json({ error: 'no cover' }, 404);
      const body = await res.arrayBuffer();
      if (body.byteLength > 2_000_000) return json({ error: 'no cover' }, 404);
      return new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=604800' } });
    }
    return json({ error: 'not found' }, 404);
  } catch {
    return json({ error: 'lookup unavailable' }, 502);
  }
}

// ClassMap Slides' free photos (src/slides/stockphotos.js): search words in, CC0 / public domain
// pictures out. Only these three addresses, and only Openverse's own answers are followed.
async function photos(url) {
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': status === 200 ? 'public, max-age=3600' : 'no-store' } });
  const UA = { 'User-Agent': 'ClassMapSlides/1.0 (+https://classmap.dev/slides/)' };
  const picture = async (u, max, ttl) => {
    const res = await fetch(u, { cf: { cacheTtl: ttl, cacheEverything: true }, headers: { ...UA, Accept: 'image/*' }, redirect: 'follow' });
    const type = (res.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (!res.ok || !SP.PICTURE_TYPE.test(type) || +(res.headers.get('Content-Length') || 0) > max) return null;
    const body = await res.arrayBuffer();
    if (body.byteLength > max) return null;
    return new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=604800', 'X-Content-Type-Options': 'nosniff' } });
  };
  const path = url.pathname.slice('/api/photos/'.length);
  try {
    if (path === 'search') {
      const q = url.searchParams.get('q') || '';
      const page = Math.round(+(url.searchParams.get('page') || 1));
      if (!SP.goodQuery(q) || !(page >= 1 && page <= SP.MAX_PAGE)) return json({ error: 'bad query' }, 400);
      const res = await fetch(SP.searchUrl(q, page), { cf: { cacheTtl: 3600, cacheEverything: true }, headers: { ...UA, Accept: 'application/json' } });
      if (!res.ok) return json({ error: 'search unavailable' }, 502);
      return json(SP.fromSearch(await res.json(), page));
    }
    const m = /^(thumb|full)\/([0-9a-f-]{36})$/.exec(path);
    if (!m || !SP.ID.test(m[2])) return json({ error: 'not found' }, 404);
    if (m[1] === 'thumb') return (await picture(SP.thumbUrl(m[2]), SP.MAX_THUMB, 604800)) || json({ error: 'no picture' }, 404);
    const res = await fetch(SP.detailUrl(m[2]), { cf: { cacheTtl: 86400, cacheEverything: true }, headers: { ...UA, Accept: 'application/json' } });
    if (!res.ok) return json({ error: 'not found' }, 404);
    const src = SP.fullFrom(await res.json());
    if (!src) return json({ error: 'not free to use' }, 404);
    return (await picture(src, SP.MAX_FULL, 604800)) || json({ error: 'no picture' }, 404);
  } catch {
    return json({ error: 'photos unavailable' }, 502);
  }
}

// One room per share code. Holds at most one sender and one receiver, only while they're connected
// (or, for a live board, one host and a few guests).
export class ShareRoom extends DurableObject {
  async fetch(request) {
    const q = new URL(request.url).searchParams;
    const role = q.get('role');
    const clicker = q.get('kind') === 'clicker';
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const reject = (code, why) => {
      server.accept();
      server.close(code, why);
      return new Response(null, { status: 101, webSocket: client });
    };
    const liveNow = this.ctx.getWebSockets().some(ws => (ws.deserializeAttachment() || {}).live);
    if (q.get('kind') === 'live') return this.liveJoin(q, server, client, reject);
    if (liveNow) return role === 'send' ? reject(4009, 'code in use') : reject(4004, 'no such code');
    const senders = this.ctx.getWebSockets('send');
    const receivers = this.ctx.getWebSockets('recv');
    if (role === 'send') {
      if (senders.length) return reject(4009, 'code in use');
    } else {
      if (!senders.length) return reject(4004, 'no such code');
      const s = senders[0].deserializeAttachment() || {};
      if (Date.now() - (s.at || 0) > (s.clicker ? CLICKER.maxAge : MAX_AGE_MS)) {
        senders.forEach(ws => ws.close(4010, 'expired'));
        return reject(4010, 'expired');
      }
      if (s.clicker !== clicker) return reject(4004, 'no such code');
      // a clicker phone that woke up again takes the place of its old connection
      if (receivers.length && clicker) receivers.forEach(ws => { try { ws.close(4011, 'replaced'); } catch { /* closed */ } });
      else if (receivers.length) return reject(4008, 'busy');
    }
    // Hibernating WebSockets: the room costs nothing while both sides are just waiting
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role, at: role === 'send' ? Date.now() : (this.ctx.getWebSockets('send')[0]?.deserializeAttachment() || {}).at || Date.now(), clicker });
    if (role === 'recv') this.send(senders, { t: 'joined' });
    return new Response(null, { status: 101, webSocket: client });
  }

  send(list, msg) {
    const text = JSON.stringify(msg);
    list.forEach(ws => { try { ws.send(text); } catch { /* already closed */ } });
  }

  // Pass every message to the other side, unchanged
  async webSocketMessage(ws, message) {
    const a = ws.deserializeAttachment() || {};
    if (a.live) return this.liveMessage(ws, a, message);
    const me = a.role;
    const size = typeof message === 'string' ? message.length : message.byteLength;
    if (size > (a.clicker ? CLICKER.maxMessage : MAX_MESSAGE)) { ws.close(4013, 'too big'); return; }
    if (Date.now() - (a.at || 0) > (a.clicker ? CLICKER.maxAge : MAX_AGE_MS)) { this.closeAll(4010, 'expired'); return; }
    const others = this.ctx.getWebSockets(me === 'send' ? 'recv' : 'send');
    others.forEach(o => { try { o.send(message); } catch { /* gone */ } });
  }

  async webSocketClose(ws, code) {
    const a0 = ws.deserializeAttachment() || {};
    if (a0.live) return this.liveClose(ws, a0, code);
    const me = a0.role;
    if (me === 'send') this.closeAll(1000, 'sender left');
    else this.send(this.ctx.getWebSockets('send'), { t: 'left' });
    try { ws.close(code === 1005 ? 1000 : code, 'bye'); } catch { /* closed */ }
  }

  async webSocketError(ws) { await this.webSocketClose(ws, 1011); }

  // ── Live boards ──
  // Every message is "<to>\n<body>". The room reads only the part before the line break:
  //  • from the host, <to> is one guest's id or * for every guest;
  //  • from a guest, it always goes to the host, and the host sees "<guest id>\n<body>";
  //  • guests see the host's messages as "h\n<body>", and the room's own news as "@\n{…}".
  // The body (introductions, and the board when devices can't connect directly) is locked by the
  // browsers; the room passes it along unread.
  liveJoin(q, server, client, reject) {
    const role = q.get('role');
    const id = q.get('id');
    const sockets = this.ctx.getWebSockets();
    if (sockets.some(ws => !(ws.deserializeAttachment() || {}).live)) return reject(4009, 'code in use');
    const people = sockets.map(ws => ({ ws, a: ws.deserializeAttachment() || {} })).filter(p => !p.a.replaced);
    const host = people.find(p => p.a.role === 'host');
    const startedAt = people[0]?.a.at || Date.now();
    // how many people fit: the host says (a class: up to 40); guests keep what the host set
    const asked = Number(q.get('max')) || LIVE.maxPeople;
    const max = role === 'host' ? Math.max(2, Math.min(LIVE.classPeople, asked)) : people[0]?.a.max || LIVE.maxPeople;
    if (people.length && Date.now() - startedAt > LIVE.maxAge) {
      this.closeAll(4010, 'expired');
      return reject(4010, 'expired');
    }
    if (role === 'host') {
      if (host && host.a.id !== id) return reject(4009, 'code in use');
    } else {
      // a new guest needs the host there; a guest coming back may wait while the host is away
      const returning = people.some(p => p.a.id === id);
      if (!host && !(returning || people.length)) return reject(4004, 'no such code');
      if (host && host.a.id === id) return reject(4009, 'code in use');
      const others = people.filter(p => p.a.id !== id);
      if (others.length >= max) return reject(4008, 'full');
    }
    // the same device connecting again (after its screen slept, or a network change) takes its old place
    // (it's told so too, in case the close doesn't reach it)
    people.filter(p => p.a.id === id).forEach(p => {
      try { p.ws.send('@\n{"t":"replaced"}'); } catch { /* closed */ }
      p.ws.serializeAttachment({ ...p.a, replaced: true });
      try { p.ws.close(4011, 'replaced'); } catch { /* closed */ }
    });
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ live: true, role, id, at: startedAt, max });
    if (role === 'guest') this.liveSend(this.ctx.getWebSockets('host'), '@', { t: 'join', id });
    else this.liveSend(this.ctx.getWebSockets('guest'), '@', { t: 'host' });
    return new Response(null, { status: 101, webSocket: client });
  }

  liveSend(list, from, msg) {
    const text = from + '\n' + (typeof msg === 'string' ? msg : JSON.stringify(msg));
    list.forEach(ws => {
      if ((ws.deserializeAttachment() || {}).replaced) return;
      try { ws.send(text); } catch { /* already closed */ }
    });
  }

  liveMessage(ws, a, message) {
    if (a.replaced) return;
    if (typeof message !== 'string' || message.length > LIVE.maxMessage) { ws.close(4013, 'too big'); return; }
    if (Date.now() - (a.at || 0) > LIVE.maxAge) { this.closeAll(4010, 'expired'); return; }
    const nl = message.indexOf('\n');
    if (nl < 1 || nl > 8) return;
    const to = message.slice(0, nl);
    const body = message.slice(nl + 1);
    if (a.role === 'guest') { this.liveSend(this.ctx.getWebSockets('host'), a.id, body); return; }
    const guests = this.ctx.getWebSockets('guest');
    this.liveSend(to === '*' ? guests : guests.filter(g => (g.deserializeAttachment() || {}).id === to), 'h', body);
  }

  liveClose(ws, a, code) {
    if (!a.replaced) {
      // the host stepping away doesn't end the board straight away: guests wait a minute for it
      if (a.role === 'host') this.liveSend(this.ctx.getWebSockets('guest'), '@', { t: 'away' });
      else this.liveSend(this.ctx.getWebSockets('host'), '@', { t: 'leave', id: a.id });
    }
    try { ws.close(code === 1005 ? 1000 : code, 'bye'); } catch { /* closed */ }
  }

  closeAll(code, why) {
    this.ctx.getWebSockets().forEach(ws => { try { ws.close(code, why); } catch { /* closed */ } });
  }
}

// ═══════════════════════════════════════════════
//  ClassMap Slides 19: edit a deck together, live.
//    The teacher who starts it opens a room on ClassMap's relay (/api/share/CODE?kind=live) and
//    sends a link to the others. The link ends with a secret (after the #), which browsers never
//    send to any server: every message is locked with it before it leaves, so the relay passes
//    along only locked bytes and keeps nothing. A room lasts 2 hours at most.
//    The deck is kept in a Yjs document on each computer. Changes to different slides, blocks and
//    settings merge; a block someone is working in is marked with their name and is theirs until
//    they leave it. Pictures go along too.
//    Name lists and seating charts stay on each computer: a name picker's names and the class it
//    uses are never sent (each computer keeps its own).
//    Everyone keeps a copy of the deck on their own device when it ends.
// ═══════════════════════════════════════════════
import * as Y from 'yjs';
import { relayUrl, newCode } from '../share/transfer.js';
import { lock, unlock } from '../share/transfer.js';
import { fixDeck, deckAssets } from './model.js';
import { getAsset, putAssetsFromBackup } from './store.js';

const APP = 'slides-coedit';
const MAX_PEOPLE = 10;
const PART = 120000;                 // characters per message (the relay takes up to 256 KB)
// what stays on each computer: where the deck is kept in the gallery, and its dates
const LOCAL_KEYS = new Set(['id', 'slides', 'updatedAt', 'createdAt', 'folder', 'tags', 'template', 'v']);
// what about students never leaves the computer
const PRIVATE = { picker: ['classId', 'names'], seating: ['classId'] };
export const PEOPLE_COLORS = ['#E4572E', '#2E86AB', '#7B2CBF', '#2A9D8F', '#F18F01', '#C2185B', '#3A86FF', '#6A994E', '#9C6644', '#5F0F40'];

// ── Small helpers ──
const enc = new TextEncoder();
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const toUrl = s => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromUrl = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return s; };
const rid = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
export const colorFor = id => PEOPLE_COLORS[[...String(id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PEOPLE_COLORS.length];

export const coLink = (code, secret) => `${location.origin}/slides/#co=${code}-${secret}`;
export function parseCoLink(hash) {
  const m = String(hash || '').match(/#co=([23456789A-Z]{6})-([\w-]{16,64})/);
  return m ? { code: m[1], secret: m[2] } : null;
}
async function roomKey(code, secret) {
  const hk = await crypto.subtle.importKey('raw', unb64(fromUrl(secret)), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('classmap-coedit:' + code), info: enc.encode('v1') },
    hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// ── The deck ⇄ the shared document ──
// the same JSON whatever order the keys are in
export const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(n => [n, x[n]])) : x));
const unique = list => [...new Set(list)];
//  root: { id, meta: Map<key, json>, order: Array<slideId>, slides: Map<slideId, Map{ f: Map<key, json>, o: Array<blockId>, b: Map<blockId, json> }> }
const shareable = b => {
  const hide = PRIVATE[b.type];
  if (!hide) return b;
  const c = { ...b };
  hide.forEach(k => delete c[k]);
  return c;
};
function setJson(map, key, value) {
  const s = JSON.stringify(value);
  if (map.get(key) !== s) map.set(key, s);
}
function syncFields(map, obj) {
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) setJson(map, k, v);
  for (const k of [...map.keys()]) if (!(k in obj) || obj[k] === undefined) map.delete(k);
}
// make a shared list match `want` with few changes (moves are a delete and an insert)
function syncList(arr, want) {
  const have = arr.toArray();
  if (have.length === want.length && have.every((x, i) => x === want[i])) return;
  const keep = new Set(want), seen = new Set(), drop = [];
  have.forEach((x, i) => { if (!keep.has(x) || seen.has(x)) drop.push(i); else seen.add(x); });
  for (let i = drop.length - 1; i >= 0; i--) arr.delete(drop[i], 1);
  const now = arr.toArray();
  want.forEach((x, i) => {
    if (now[i] === x) return;
    const j = now.indexOf(x);
    if (j >= 0) { arr.delete(j, 1); now.splice(j, 1); }
    arr.insert(i, [x]);
    now.splice(i, 0, x);
  });
}
const kid = (map, key, Make) => { let v = map.get(key); if (!(v instanceof Make)) { v = new Make(); map.set(key, v); } return v; };
const same = (a, b) => canon(a) === canon(b);
// A list after this screen's changes (since `prev`), keeping what others added meanwhile where they put
// it, and leaving out what others took away
function mergeList(docList, mine, prev) {
  const had = new Set(prev), inDoc = new Set(docList), mineSet = new Set(mine);
  const out = mine.filter(x => inDoc.has(x) || !had.has(x));
  docList.forEach((x, i) => {
    if (mineSet.has(x) || had.has(x) || out.includes(x)) return;      // theirs, new: keep it after the one before it
    let j = i - 1;
    while (j >= 0 && !out.includes(docList[j])) j--;
    out.splice(j < 0 ? 0 : out.indexOf(docList[j]) + 1, 0, x);
  });
  return out;
}
// Put this screen's changes into the shared document. With `prev` (the deck as it was the last time
// this screen and the document agreed) only what changed here since then is written, so changes
// others made meanwhile are never undone. Without it, the whole deck (to start).
export function writeDeck(doc, deck, origin = 'local', prev = null) {
  doc.transact(() => {
    const root = doc.getMap('deck');
    if (root.get('id') !== deck.id) root.set('id', deck.id);
    const meta = kid(root, 'meta', Y.Map), order = kid(root, 'order', Y.Array), slides = kid(root, 'slides', Y.Map);
    // deck settings
    const keys = new Set([...Object.keys(deck), ...Object.keys(prev || {})].filter(k => !LOCAL_KEYS.has(k)));
    for (const k of keys) {
      if (prev && same(deck[k], prev[k])) continue;
      if (deck[k] === undefined) meta.delete(k); else setJson(meta, k, deck[k]);
    }
    if (!prev) for (const k of [...meta.keys()]) if (!keys.has(k)) meta.delete(k);
    // the slides, in order
    const ids = deck.slides.map(x => x.id), prevIds = prev ? prev.slides.map(x => x.id) : [];
    const prevSlides = new Map((prev?.slides || []).map(x => [x.id, x]));
    if (!prev) syncList(order, ids);
    else if (!same(ids, prevIds)) syncList(order, mergeList(unique(order.toArray()), ids, prevIds));
    for (const s of deck.slides) {
      const ps = prevSlides.get(s.id);
      if (prev && ps && same(s, ps)) continue;
      if (prev && ps && !(slides.get(s.id) instanceof Y.Map)) continue;     // someone else took this slide away
      const ys = kid(slides, s.id, Y.Map);
      const f = kid(ys, 'f', Y.Map), o = kid(ys, 'o', Y.Array), b = kid(ys, 'b', Y.Map);
      const { id, blocks, ...rest } = s;
      void id;
      const pf = ps ? (({ id: _i, blocks: _b, ...r }) => r)(ps) : null;
      for (const k of new Set([...Object.keys(rest), ...Object.keys(pf || {})])) {
        if (pf && same(rest[k], pf[k])) continue;
        if (rest[k] === undefined) f.delete(k); else setJson(f, k, rest[k]);
      }
      const bids = blocks.map(x => x.id), pb = ps ? ps.blocks : null;
      if (!pb) syncList(o, bids);
      else if (!same(bids, pb.map(x => x.id))) syncList(o, mergeList(unique(o.toArray()), bids, pb.map(x => x.id)));
      const prevB = new Map((pb || []).map(x => [x.id, x]));
      for (const x of blocks) {
        const was = prevB.get(x.id);
        if (was && same(shareable(x), shareable(was))) continue;
        if (was && !b.has(x.id)) continue;                                    // someone else took this block away
        setJson(b, x.id, shareable(x));
      }
      const live = new Set(bids);
      if (pb) { for (const x of pb) if (!live.has(x.id)) b.delete(x.id); }
      else for (const k of [...b.keys()]) if (!live.has(k)) b.delete(k);
    }
    const live = new Set(ids);
    if (prev) { for (const k of prevIds) if (!live.has(k)) slides.delete(k); }
    else for (const k of [...slides.keys()]) if (!live.has(k)) slides.delete(k);
  }, origin);
}
const parse = s => { try { return JSON.parse(s); } catch { return undefined; } };

// The deck as the shared document has it; `local` gives back what stays on this computer
export function readDeck(doc, local = null) {
  const root = doc.getMap('deck');
  const meta = root.get('meta'), order = root.get('order'), slides = root.get('slides');
  if (!(meta instanceof Y.Map) || !(slides instanceof Y.Map)) return null;
  const d = {};
  meta.forEach((v, k) => { const x = parse(v); if (x !== undefined) d[k] = x; });
  d.id = root.get('id') || local?.id;
  for (const k of LOCAL_KEYS) if (k !== 'id' && k !== 'slides' && local && local[k] !== undefined) d[k] = local[k];
  const ids = unique(order instanceof Y.Array ? order.toArray() : []);
  for (const k of slides.keys()) if (!ids.includes(k)) ids.push(k);   // never lose a slide someone added
  const mine = new Map((local?.slides || []).flatMap(s => s.blocks.map(b => [b.id, b])));
  d.slides = ids.filter(id => slides.get(id) instanceof Y.Map).map(id => {
    const ys = slides.get(id), f = ys.get('f'), o = ys.get('o'), b = ys.get('b');
    const s = { id };
    if (f instanceof Y.Map) f.forEach((v, k) => { const x = parse(v); if (x !== undefined) s[k] = x; });
    const bids = unique(o instanceof Y.Array ? o.toArray() : []);
    if (b instanceof Y.Map) for (const k of b.keys()) if (!bids.includes(k)) bids.push(k);
    s.blocks = bids.map(k => {
      const x = b instanceof Y.Map ? parse(b.get(k)) : undefined;
      if (!x) return null;
      const hide = PRIVATE[x.type], had = mine.get(k);
      if (hide && had) hide.forEach(p => { if (had[p] !== undefined) x[p] = had[p]; });
      return x;
    }).filter(Boolean);
    return s;
  });
  try { return fixDeck(d); } catch { return null; }
}

// ── A session ──
// hooks (the editor fills them in): getDeck(), onDeck(deck, { first }), onPeople(list), onStatus(kind), onAsset(hash), onEnd(why)
function session({ role, code, secret, deck = null, name = '', hooks = {} }) {
  const me = rid();
  const doc = new Y.Doc();
  const undo = new Y.UndoManager(doc.getMap('deck'), { trackedOrigins: new Set(['local']), captureTimeout: 700 });
  const people = new Map();            // id → { name, color, slide, block }
  const known = new Set();             // pictures everyone has (or has been sent)
  const parts = new Map();
  let ws = null, key = null, closed = false, tries = 0, synced = role === 'host', hostSv = null;
  let localT = 0, queue = Promise.resolve(), sendQ = Promise.resolve(), here = { slide: '', block: '' }, applyT = 0;
  const emit = (e, ...a) => { try { hooks[e]?.(...a); } catch (err) { console.error(err); } };
  // colours: the host gives each person the next one free, so nobody looks the same
  let myColor = role === 'host' ? PEOPLE_COLORS[0] : '#888888';
  const nextColor = () => PEOPLE_COLORS.find(c => c !== myColor && ![...people.values()].some(p => p.color === c)) || colorFor(rid());
  const self = () => ({ id: me, name, color: myColor, ...here, host: role === 'host' });
  const list = () => [self(), ...[...people.entries()].map(([id, p]) => ({ id, ...p }))];

  let prev = null;                     // the deck as it was when this screen and the document last agreed
  if (deck) { writeDeck(doc, deck, 'start'); prev = structuredClone(deck); deckAssets(deck).forEach(h => known.add(h)); }

  // Sending: everything locked, big things in pieces, in order
  const send = (to, obj) => {
    sendQ = sendQ.then(async () => {
      if (!key || ws?.readyState !== 1) return;
      const s = JSON.stringify(obj);
      const pieces = s.length > PART ? Array.from({ length: Math.ceil(s.length / PART) }, (_, i) => s.slice(i * PART, (i + 1) * PART)) : null;
      const k = rid(6);
      const out = pieces ? pieces.map((p, i) => ({ t: 'part', k, n: pieces.length, i, s: p })) : [obj];
      for (const o of out) { if (ws?.readyState === 1) ws.send(`${to}\n${JSON.stringify({ t: 'box', ...(await lock(key, o)) })}`); }
    }).catch(() => {});
    return sendQ;
  };
  const guests = () => [...people.keys()];
  const toAll = (obj, except = '') => (role === 'host' ? guests().filter(g => g !== except).forEach(g => send(g, obj)) : send('h', obj));

  // Local changes → the shared document → everyone
  const flushLocal = () => {
    clearTimeout(localT);
    const d = synced && hooks.getDeck?.();
    if (!d || !prev) return;
    writeDeck(doc, d, 'local', prev);
    prev = structuredClone(d);
    sendNewPictures(d);
  };
  async function sendNewPictures(d) {
    for (const h of deckAssets(d)) {
      if (known.has(h)) continue;
      known.add(h);
      const a = await getAsset(h).catch(() => null);
      if (a) toAll({ t: 'asset', hash: h, type: a.type, data: b64(new Uint8Array(await a.blob.arrayBuffer())) });
    }
  }
  async function sendPictures(to, d) {
    for (const h of deckAssets(d)) {
      const a = await getAsset(h).catch(() => null);
      if (a) send(to, { t: 'asset', hash: h, type: a.type, data: b64(new Uint8Array(await a.blob.arrayBuffer())) });
    }
  }
  doc.on('update', (u, origin) => {
    if (origin === 'remote' || origin === 'start') return;
    toAll({ t: 'up', u: b64(u) });
    if (origin !== 'local') applySoon();          // undo and redo come back to this screen too
  });
  // Everyone else's changes → this screen (a few at a time)
  const applySoon = () => { if (!applyT) applyT = setTimeout(applyNow, 30); };
  function applyNow(first = false) {
    applyT = 0;
    if (!first) flushLocal();     // what was typed here a moment ago goes in first, so it isn't lost
    const d = readDeck(doc, hooks.getDeck?.() || null);
    if (!d) return;
    prev = structuredClone(d);
    emit('onDeck', d, { first });
  }
  const remote = u => { flushLocal(); Y.applyUpdate(doc, u, 'remote'); applySoon(); };

  async function handle(from, m) {
    if (m.t === 'part') {
      const k = from + ':' + m.k, p = parts.get(k) || [];
      p[m.i] = m.s; parts.set(k, p);
      if (p.filter(x => x != null).length === m.n) { parts.delete(k); let o; try { o = JSON.parse(p.join('')); } catch { return; } await handle(from, o); }
      return;
    }
    if (m.t === 'asset' && m.hash && m.data) {
      known.add(m.hash);
      await putAssetsFromBackup([{ hash: m.hash, type: m.type, data: m.data }]).catch(() => {});
      if (role === 'host') toAll(m, from);
      emit('onAsset', m.hash);
      return;
    }
    if (role === 'host') {
      if (m.t === 'hi' && m.app === APP) {
        const had = people.get(from);
        people.set(from, { name: String(m.name || '').slice(0, 40), color: had?.color || nextColor(), slide: '', block: '' });
        flushLocal();
        const sv = m.sv ? unb64(m.sv) : undefined;
        send(from, { t: 'sync', u: b64(Y.encodeStateAsUpdate(doc, sv)), sv: b64(Y.encodeStateVector(doc)), you: from });
        sendPictures(from, hooks.getDeck?.() || readDeck(doc) || { slides: [] });
        tellPeople();
        return;
      }
      if (!people.has(from)) return;
      if (m.t === 'up') { remote(unb64(m.u)); toAll(m, from); return; }
      if (m.t === 'here') { Object.assign(people.get(from), { slide: String(m.slide || ''), block: String(m.block || '') }); tellPeople(); return; }
      return;
    }
    // a guest
    if (m.t === 'sync') {
      const first = !synced;
      if (!first) flushLocal();
      Y.applyUpdate(doc, unb64(m.u), 'remote');
      hostSv = unb64(m.sv);
      if (!first) { const mine = Y.encodeStateAsUpdate(doc, hostSv); if (mine.length > 2) send('h', { t: 'up', u: b64(mine) }); }
      synced = true;
      emit('onStatus', 'ok');
      applyNow(first);
      sendHere();
      return;
    }
    if (m.t === 'up') { if (synced) remote(unb64(m.u)); return; }
    if (m.t === 'people') {
      people.clear();
      for (const p of m.list || []) if (p.id !== me) people.set(p.id, { name: p.name, color: p.color, slide: p.slide, block: p.block, host: p.host }); else myColor = p.color;
      emit('onPeople', list());
      return;
    }
    if (m.t === 'end') { emit('onEnd', 'ended'); stop(false); }
  }
  // the host tells everyone who's here and where they are
  const tellPeople = () => { const l = list(); toAll({ t: 'people', list: l }); emit('onPeople', l); };
  const sendHere = () => { if (role === 'host') tellPeople(); else send('h', { t: 'here', ...here }); };

  const connect = async () => {
    key ||= await roomKey(code, secret);
    ws = new WebSocket(relayUrl(code, role, 'live') + `&id=${me}` + (role === 'host' ? `&max=${MAX_PEOPLE}` : ''));
    ws.onopen = () => {
      tries = 0;
      emit('onStatus', role === 'host' ? 'ok' : 'joining');
      if (role === 'guest') send('h', { t: 'hi', app: APP, name, sv: b64(Y.encodeStateVector(doc)) });
    };
    ws.onmessage = ev => {
      const s = String(ev.data), nl = s.indexOf('\n');
      if (nl < 1) return;
      const from = s.slice(0, nl);
      let m; try { m = JSON.parse(s.slice(nl + 1)); } catch { return; }
      if (from === '@') {
        if (m.t === 'leave' && people.delete(m.id)) tellPeople();
        if (m.t === 'away') emit('onStatus', 'away');
        if (m.t === 'host') { emit('onStatus', 'joining'); send('h', { t: 'hi', app: APP, name, sv: b64(Y.encodeStateVector(doc)) }); }
        return;
      }
      if (m.t !== 'box') return;
      queue = queue.then(async () => {
        let o; try { o = await unlock(key, m); } catch { return; }
        await handle(role === 'host' ? from : 'h', o);
      }).catch(err => console.error(err));
    };
    ws.onclose = ev => {
      if (closed) return;
      if (role === 'host') { people.clear(); emit('onPeople', list()); }
      if (ev.code === 4004) { emit('onEnd', 'missing'); stop(false); return; }
      if (ev.code === 4008) { emit('onEnd', 'full'); stop(false); return; }
      if (ev.code === 4010) { emit('onEnd', 'expired'); stop(false); return; }
      if (ev.code === 4009 && role === 'host') { emit('onEnd', 'busy'); stop(false); return; }
      emit('onStatus', 'offline');
      if (tries++ < 30) setTimeout(() => { if (!closed) connect(); }, Math.min(10000, 500 * tries));
      else { emit('onEnd', 'offline'); stop(false); }
    };
  };
  function stop(tell = true) {
    if (closed) return;
    if (tell && role === 'host') toAll({ t: 'end' });
    flushLocal();
    closed = true;
    clearTimeout(localT); clearTimeout(applyT);
    const w = ws;
    sendQ.then(() => { try { w?.close(1000); } catch { /* closed */ } });
    undo.destroy();
  }
  connect().catch(() => emit('onEnd', 'offline'));

  return {
    role, code, secret, me,
    get link() { return coLink(code, secret); },
    get people() { return list(); },
    get synced() { return synced; },
    hooks,
    // after each change on this screen (typing included)
    local() { if (!synced || closed) return; clearTimeout(localT); localT = setTimeout(flushLocal, 120); },
    flush: flushLocal,
    // read the whole shared deck again (after the editor opens)
    refresh() { if (synced) applyNow(); },
    here(p) {
      const next = { slide: p.slide || '', block: p.block || '' };
      if (next.slide === here.slide && next.block === here.block) return;
      here = next;
      if (!closed) sendHere();
    },
    undo() { flushLocal(); undo.stopCapturing(); undo.undo(); },
    redo() { flushLocal(); undo.redo(); },
    stop,
    get closed() { return closed; },
  };
}

export function hostSession(deck, { name = '', hooks = {} } = {}) {
  const secret = toUrl(b64(crypto.getRandomValues(new Uint8Array(18))));
  return session({ role: 'host', code: newCode(), secret, deck, name, hooks });
}
export function joinSession({ code, secret }, { name = '', hooks = {} } = {}) {
  return session({ role: 'guest', code, secret, name, hooks });
}

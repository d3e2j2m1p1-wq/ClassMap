// ═══════════════════════════════════════════════
//  The new ClassMap Notes, live boards: the connections. One host and its guests meet in a live
//  room on ClassMap's Worker (/api/share/CODE?kind=live, worker/index.js), which only introduces them:
//   • each guest and the host agree on a secret key between themselves (ECDH, as Send to another
//     device does); the host lets a guest in after both screens show the same two check words;
//   • then they try to connect directly (WebRTC). The connection details travel locked, so the
//     Worker never learns them, and the direct connection is itself encrypted (DTLS);
//   • when a network blocks direct connections, the board's messages go through the Worker,
//     locked (AES-GCM) so it can't read them. It keeps nothing either way.
//  Guests only talk to the host; the host passes each guest's changes on to the others. For the
//  guests on the relay, the host sends one message to all of them at once, locked with a board key
//  each of them got privately when let in (fewer messages through the relay for a class).
//  The same design as the live boards in the Notes fork (live-link.ts), in plain JavaScript.
// ═══════════════════════════════════════════════
import { newCode, newKeyPair, checkWords, deviceName } from '../../share/transfer.js';

export const LIVE_APP = 'notes-board';
const LIVE_V = 1;
export const PEOPLE_MAX = 5;     // the host and 4 guests (the room's own limit)
export const CLASS_MAX = 40;     // a class: the teacher and 39 students

const enc = new TextEncoder(), dec = new TextDecoder();
const RELAY_PART = 150_000;      // characters per relay message (the Worker takes up to 256 KiB)
const DIRECT_PART = 16_000;      // characters per direct message (safe on every browser)
const DIRECT_WAIT_MS = 12_000;   // past this, the pair stays on the relay
const ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }];   // tells a device its own public address, nothing else

export const b64 = bytes => { let s = ''; const u = new Uint8Array(bytes); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = str => { const s = atob(str); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
async function gzip(bytes, how) {
  if (typeof CompressionStream === 'undefined') return { bytes, z: false };
  const s = new Blob([bytes]).stream().pipeThrough(new (how === 'd' ? DecompressionStream : CompressionStream)('gzip'));
  return { bytes: new Uint8Array(await new Response(s).arrayBuffer()), z: true };
}

function relayUrl(code, role, id, max) {
  const base = (import.meta.env && import.meta.env.VITE_SHARE_URL) || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/share/`;
  return `${base}${code}?kind=live&role=${role}&id=${id}${max ? '&max=' + max : ''}`;
}
// The tests can turn direct connections off to check the relay path
function directAllowed() {
  try { return localStorage.getItem('cm-notes-live-direct') !== 'off' && typeof RTCPeerConnection !== 'undefined'; } catch { return typeof RTCPeerConnection !== 'undefined'; }
}
export function newPeerId() {
  const a = 'abcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), b => a[b % 36]).join('');
}
// The join page: the code after # never reaches any server
export const joinLink = code => `${location.origin}/new-notes/join/#${code}`;

// ── locking ──
async function deriveKey(kp, theirPub, code) {
  const theirs = await crypto.subtle.importKey('raw', unb64(theirPub), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, kp.privateKey, 256);
  const hk = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('classmap-notes-live:' + code), info: enc.encode('v1') },
    hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
// "<z><iv>.<data>": z is 1 when gzipped (only worth it for bigger messages)
async function seal(key, text) {
  let bytes = enc.encode(text), z = '0';
  if (bytes.length > 4096) { const g = await gzip(bytes); if (g.z) { bytes = g.bytes; z = '1'; } }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return z + b64(iv) + '.' + b64(ct);
}
async function unseal(key, s) {
  const dot = s.indexOf('.');
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.slice(1, dot)) }, key, unb64(s.slice(dot + 1))));
  return dec.decode(s[0] === '1' ? (await gzip(plain, 'd')).bytes : plain);
}

// Big messages travel in parts and are put back together on arrival
class Parts {
  constructor() { this.open = new Map(); }
  add(m) {
    let p = this.open.get(m.m);
    if (!p) {
      p = { got: [], n: m.n, at: Date.now() };
      this.open.set(m.m, p);
      for (const [k, v] of this.open) if (Date.now() - v.at > 120_000) this.open.delete(k);   // forget unfinished ones
    }
    p.got[m.i] = m.d;
    if (p.got.filter(x => x !== undefined).length < p.n) return null;
    this.open.delete(m.m);
    return p.got.join('');
  }
}
function split(text, size) {
  if (text.length <= size) return null;
  const id = newPeerId(), n = Math.ceil(text.length / size);
  return Array.from({ length: n }, (_, i) => ({ k: 'part', m: id, i, n, d: text.slice(i * size, (i + 1) * size) }));
}

// ── one connection between the host and one guest ──
// Sends over the direct connection when it's open, otherwise locked through the relay.
export class Link {
  constructor(id, relaySend, code) {
    this.id = id;               // the guest's id ('h' on a guest's side: the host)
    this.relaySend = relaySend; this.code = code;
    this.key = null; this.altKey = null;   // a guest: the board key, for the host's messages to everyone
    this.pub = ''; this.name = ''; this.words = ''; this.admitted = false;
    this.pc = null; this.dc = null; this.directTimer = 0;
    this.chain = Promise.resolve();
    this.relayParts = new Parts(); this.directParts = new Parts();
    this.onMessage = () => {}; this.onDirect = () => {};
  }
  get direct() { return this.dc?.readyState === 'open'; }
  async setKey(kp, theirPub, myPub) {
    this.pub = theirPub;
    this.key = await deriveKey(kp, theirPub, this.code);
    this.words = await checkWords(this.code, myPub, theirPub);
  }
  // Sends a message, in order, by the best way open right now
  send(m) { this.chain = this.chain.then(() => this.sendNow(m)).catch(() => {}); return this.chain; }
  async sendNow(m) {
    const text = JSON.stringify(m);
    if (this.direct && this.dc) {
      const dc = this.dc;
      const frames = split(text, DIRECT_PART)?.map(f => JSON.stringify(f)) ?? [JSON.stringify({ k: 'msg', d: text })];
      for (const f of frames) {
        while (dc.bufferedAmount > 1_000_000 && dc.readyState === 'open') await new Promise(r => setTimeout(r, 20));
        if (dc.readyState !== 'open') break;
        dc.send(f);
      }
      if (dc.readyState === 'open') return;
    }
    await this.sendRelay(m);
  }
  // Locked, through the relay (the connection setup always goes this way)
  async sendRelay(m) {
    if (!this.key) return;
    const box = await seal(this.key, JSON.stringify(m));
    const parts = split(box, RELAY_PART);
    if (!parts) this.relaySend(JSON.stringify({ k: 'box', d: box }));
    else for (const p of parts) this.relaySend(JSON.stringify(p));
  }
  // A frame that came through the relay for this link
  async fromRelay(f) {
    if (!this.key) return;
    const box = f.k === 'box' ? f.d : f.k === 'part' ? this.relayParts.add(f) : null;
    if (!box) return;
    let m;
    try { m = JSON.parse(await unseal(this.key, box)); } catch {
      try { if (!this.altKey) return; m = JSON.parse(await unseal(this.altKey, box)); } catch { return; }   // not locked with our keys
    }
    if (m.t === 'rtc' || m.t === 'ice') this.signal(m);
    else this.onMessage(m);
  }
  fromDirect(raw) {
    let f;
    try { f = JSON.parse(raw); } catch { return; }
    const text = f.k === 'msg' ? f.d : f.k === 'part' ? this.directParts.add(f) : null;
    if (!text) return;
    try { this.onMessage(JSON.parse(text)); } catch { /* a broken message */ }
  }

  // ── the direct connection (WebRTC): the host starts it, the guest answers ──
  startDirect() {
    if (!directAllowed() || this.pc) return;
    const pc = this.newPc();
    this.useChannel(pc.createDataChannel('board', { ordered: true }));
    pc.createOffer().then(o => pc.setLocalDescription(o))
      .then(() => this.sendRelay({ t: 'rtc', sdp: pc.localDescription?.toJSON() }))
      .catch(() => this.stopDirect());
  }
  newPc() {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    this.pc = pc;
    pc.onicecandidate = e => { if (e.candidate) this.sendRelay({ t: 'ice', c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.stopDirect(); };
    clearTimeout(this.directTimer);
    this.directTimer = setTimeout(() => { if (!this.direct) this.stopDirect(); }, DIRECT_WAIT_MS);   // this network won't allow it
    return pc;
  }
  useChannel(dc) {
    this.dc = dc;
    dc.onopen = () => { clearTimeout(this.directTimer); this.onDirect(true); };
    dc.onclose = () => this.onDirect(false);
    dc.onmessage = e => this.fromDirect(String(e.data));
  }
  async signal(m) {
    if (!directAllowed()) return;
    try {
      if (m.t === 'rtc' && m.sdp) {
        if (m.sdp.type === 'offer') {
          this.stopDirect();
          const pc = this.newPc();
          pc.ondatachannel = e => this.useChannel(e.channel);
          await pc.setRemoteDescription(m.sdp);
          await pc.setLocalDescription(await pc.createAnswer());
          await this.sendRelay({ t: 'rtc', sdp: pc.localDescription?.toJSON() });
        } else if (this.pc) await this.pc.setRemoteDescription(m.sdp);
      } else if (m.t === 'ice' && m.c && this.pc) await this.pc.addIceCandidate(m.c);
    } catch { /* a failed setup just leaves this pair on the relay */ }
  }
  stopDirect() {
    clearTimeout(this.directTimer);
    const was = this.direct;
    try { this.dc?.close(); this.pc?.close(); } catch { /* closed */ }
    this.dc = null; this.pc = null;
    if (was) this.onDirect(false);
  }
  close() { this.stopDirect(); this.onMessage = () => {}; }
}

// ── the relay connection: who is here, and frames for each link ──
export class Relay {
  constructor(code, role, id, on, max) {
    Object.assign(this, { code, role, id, on, max });
    this.ws = null; this.stopped = false; this.tries = 0; this.retry = 0; this.everOpen = false; this.pausedUntil = 0;
  }
  // For the tests: drop the connection and stay away for a while
  pause(ms) { this.pausedUntil = Date.now() + ms; try { this.ws?.close(4000, 'pause'); } catch { /* closed */ } }
  connect() {
    this.stopped = false;
    if (Date.now() < this.pausedUntil) { clearTimeout(this.retry); this.retry = setTimeout(() => this.connect(), this.pausedUntil - Date.now() + 50); return; }
    let ws;
    try { ws = new WebSocket(relayUrl(this.code, this.role, this.id, this.max)); } catch { this.on.closed?.(1006); return; }
    this.ws = ws;
    ws.onopen = () => { this.tries = 0; this.everOpen = true; this.on.open?.(this.code); };
    ws.onmessage = e => {
      const s = String(e.data), nl = s.indexOf('\n');
      if (nl < 1) return;
      let f;
      try { f = JSON.parse(s.slice(nl + 1)); } catch { return; }
      const from = s.slice(0, nl);
      if (from === '@') this.on.news?.(f); else this.on.frame?.(from, f);
    };
    ws.onclose = e => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (!this.stopped) this.on.closed?.(e.code);
    };
  }
  // Tries again a little later (the screen slept, the Wi-Fi changed)
  reconnect() {
    if (this.stopped) return;
    clearTimeout(this.retry);
    this.retry = setTimeout(() => this.connect(), Math.min(8000, 500 * 2 ** this.tries++));
  }
  get isOpen() { return this.ws?.readyState === WebSocket.OPEN; }
  // "<to>\n<frame>" (a guest's <to> is ignored: it always goes to the host)
  send(to, frame) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(to + '\n' + frame); }
  stop() { this.stopped = true; clearTimeout(this.retry); try { this.ws?.close(1000); } catch { /* closed */ } this.ws = null; }
}

// ── the host ──
//  on: code(code), request({id, name, words}), admitted(link, returning), message(link, m), left(link),
//      changed(), error('expired' | 'net')
export class LiveHost {
  constructor(hostName, on, max = PEOPLE_MAX) {
    this.id = newPeerId(); this.hostName = hostName; this.on = on; this.max = max;
    this.links = new Map(); this.relay = null; this.keys = null; this.codeTries = 0;
    this.group = null; this.boardKeyRaw = '';
  }
  get code() { return this.relay?.code ?? ''; }
  async start() {
    this.keys = await newKeyPair();
    const bk = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    this.boardKeyRaw = b64(new Uint8Array(await crypto.subtle.exportKey('raw', bk)));
    this.relay = new Relay(newCode(), 'host', this.id, {
      open: code => this.on.code?.(code),
      news: n => this.news(n),
      frame: (from, f) => this.frame(from, f),
      closed: code => {
        if (code === 4009 && !this.relay.everOpen && this.codeTries++ < 3) { this.relay.code = newCode(); this.group.code = this.relay.code; this.relay.connect(); }
        else if (code === 4010) this.on.error?.('expired');
        else { if (!this.relay.everOpen && this.codeTries++ > 4) { this.on.error?.('net'); return; } this.on.changed?.(); this.relay.reconnect(); }   // guests wait for the host to come back
      },
    }, this.max);
    this.group = new Link('*', frame => this.relay.send('*', frame), this.relay.code);
    this.group.key = bk;
    this.relay.connect();
  }
  get online() { return !!this.relay?.isOpen; }
  news(n) {
    // a guest whose connection dropped keeps their place for a while and comes straight back in;
    // one that never got in is forgotten
    if (n.t === 'leave' && typeof n.id === 'string') {
      const link = this.links.get(n.id);
      if (link && !link.admitted) this.drop(link);
      else if (link) { link.away = !link.direct; this.on.changed?.(); }
    }
  }
  async frame(from, f) {
    if (f.k === 'hello') {
      if (f.app !== LIVE_APP || typeof f.pub !== 'string') { this.relay.send(from, JSON.stringify({ k: 'nope', why: 'app' })); return; }
      const old = this.links.get(from);
      const hello = JSON.stringify({ k: 'hello', name: this.hostName, pub: this.keys.pub, app: LIVE_APP, v: LIVE_V });
      // the same guest coming back (same key): straight back in, with a fresh copy of the board
      if (old?.admitted && old.pub === f.pub) {
        this.relay.send(from, hello);
        old.stopDirect();
        old.away = false;
        this.on.admitted?.(old, true);
        old.startDirect();
        return;
      }
      if (old && old.pub === f.pub) { this.relay.send(from, hello); return; }   // still waiting: say hello again
      old?.close();
      const link = new Link(from, frame => this.relay.send(from, frame), this.code);
      link.name = String(f.name || deviceName()).trim().slice(0, 40) || deviceName();
      await link.setKey(this.keys.kp, f.pub, this.keys.pub);
      link.onMessage = m => this.on.message?.(link, m);
      link.onDirect = () => this.on.changed?.();
      this.links.set(from, link);
      this.relay.send(from, hello);
      this.on.request?.({ id: from, name: link.name, words: link.words });
      this.on.changed?.();
      return;
    }
    const link = this.links.get(from);
    if (link) await link.fromRelay(f);
  }
  letIn(id) {
    const link = this.links.get(id);
    if (!link || link.admitted) return;
    link.admitted = true;
    this.on.admitted?.(link, false);
    link.startDirect();
    this.on.changed?.();
  }
  refuse(id) {
    this.relay.send(id, JSON.stringify({ k: 'nope', why: 'host' }));
    const link = this.links.get(id);
    if (link) this.drop(link);
  }
  drop(link) {
    link.close();
    this.links.delete(link.id);
    if (link.admitted) this.on.left?.(link);
    this.on.changed?.();
  }
  // Takes a guest off the board
  remove(id) { const link = this.links.get(id); if (link) link.send({ t: 'bye', why: 'removed' }).then(() => this.drop(link)); }
  admitted() { return [...this.links.values()].filter(l => l.admitted); }
  waiting() { return [...this.links.values()].filter(l => !l.admitted); }
  async end(keep) {
    await Promise.all(this.admitted().map(l => l.send({ t: 'bye', why: 'ended', keep })));
    await new Promise(r => setTimeout(r, 400));
    this.links.forEach(l => l.close());
    this.links.clear();
    this.relay?.stop();
  }
}

// ── a guest ──
//  on: hello(hostName, words) · message(m) · direct(bool) · connection(bool) · away() ·
//      error('nocode' | 'full' | 'expired' | 'refused' | 'app' | 'net')
export class LiveGuest {
  constructor(code, myName, on) {
    this.id = newPeerId(); this.code = code; this.myName = myName; this.on = on;
    this.keys = null; this.ended = false;
    this.relay = new Relay(code, 'guest', this.id, {
      open: () => this.hello(),
      news: n => {
        if (n.t === 'away') this.on.away?.();
        else if (n.t === 'host') this.hello();           // the host is back: say hello again
        else if (n.t === 'replaced') this.stop();
      },
      frame: (_from, f) => this.frame(f),
      closed: code => {
        if (this.ended) return;
        if (!this.link.admitted) {
          this.ended = true;
          this.on.error?.(code === 4004 ? 'nocode' : code === 4008 ? 'full' : code === 4010 ? 'expired' : 'net');
          return;
        }
        if (code === 4010) { this.ended = true; this.on.error?.('expired'); return; }
        if (!this.link.direct) this.on.connection?.(false);
        this.relay.reconnect();
      },
    });
    this.link = new Link('h', frame => this.relay.send('h', frame), code);
    this.link.onMessage = m => this.on.message?.(m);
    this.link.onDirect = d => { this.on.direct?.(d); if (!d && !this.relay.isOpen) this.on.connection?.(false); };
  }
  async start() { this.keys = await newKeyPair(); this.relay.connect(); }
  hello() {
    if (!this.keys) return;
    this.relay.send('h', JSON.stringify({ k: 'hello', name: this.myName, pub: this.keys.pub, app: LIVE_APP, v: LIVE_V }));
  }
  async frame(f) {
    if (f.k === 'nope') { this.stop(); this.on.error?.(f.why === 'app' ? 'app' : 'refused'); return; }
    if (f.k === 'hello' && typeof f.pub === 'string' && this.keys) {
      if (this.link.pub !== f.pub) { await this.link.setKey(this.keys.kp, f.pub, this.keys.pub); this.link.name = String(f.name || '').slice(0, 40); }
      if (!this.link.admitted) this.on.hello?.(this.link.name, this.link.words);
      this.on.connection?.(true);
      return;
    }
    await this.link.fromRelay(f);
  }
  // For the tests: lose the connection (direct and relay) for a while
  dropFor(ms) { this.link.stopDirect(); this.relay.pause(ms); this.on.connection?.(false); }
  // Once the host's welcome arrived (with the board key for the host's messages to everyone)
  async admitted(boardKey) {
    this.link.admitted = true;
    if (boardKey && !this.link.altKey) {
      try { this.link.altKey = await crypto.subtle.importKey('raw', unb64(boardKey), 'AES-GCM', false, ['decrypt']); } catch { /* everything still comes one by one */ }
    }
  }
  get connected() { return this.relay.isOpen || this.link.direct; }
  stop() { this.ended = true; this.link.close(); this.relay.stop(); }
}

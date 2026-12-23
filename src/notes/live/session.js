// ═══════════════════════════════════════════════
//  The new ClassMap Notes, live boards: keeping one board in step between the host and its guests.
//   • The board is a Yjs document: every change is a small update that merges cleanly in any order.
//     The host sends the whole board when a guest comes in, then everyone sends their own changes,
//     bundled, at most 10 times a second (4 through the relay). Every 10 seconds the two sides
//     compare what they have and send each other anything missing.
//   • The host's board while live is a copy holding only the board (a page flipped from it shares
//     the note, and none of the page goes to anyone); the copy is kept in the note as it changes.
//   • Cursors: where each person's pointer is, with their name (others' fade after 5 seconds).
//   • Pictures are sent to whoever doesn't have them yet.
//   • The host's device checks every change a guest sends against what guests can do (rules.js).
//   • A guest's copy lives only in that browser's memory: it's gone when the page closes, unless
//     the host let guests keep a copy and they chose to.
//  Nothing is kept by ClassMap's Worker: it passes locked messages along (link.js).
// ═══════════════════════════════════════════════
import * as Y from 'yjs';
import * as B from '../board.js';
import { LiveHost, LiveGuest, Link, b64, unb64, PEOPLE_MAX, CLASS_MAX } from './link.js';
import { Watch, guard, applyGuard, approve, reject, copyBoard, mirror, CURSOR_COLORS } from './rules.js';
import { getFile, saveFile } from '../store.js';

const FAST_MS = 100, SLOW_MS = 250;
const SYNC_MS = 10_000;          // the two sides compare what they have this often
const HOST_WAIT_MS = 60_000;     // guests wait this long for a host whose connection dropped
const MAX_FILE = 20 * 1024 * 1024;
export const REMOTE = Symbol('live-remote');
export const GUARD = Symbol('live-guard');
const MIRROR = Symbol('live-mirror');

const blobToB64 = async blob => b64(new Uint8Array(await blob.arrayBuffer()));
const emptyUpdate = u => u.length <= 2;

class Emitter {
  constructor() { this.fns = new Set(); }
  watch(fn) { this.fns.add(fn); return () => this.fns.delete(fn); }
  emit(what) { for (const f of this.fns) try { f(what); } catch { /* a screen that has gone */ } }
}

// ════════ the host ════════
//  kind 'people' (up to 4 guests) or 'class' (up to 39) · mode: what guests can do (rules.js)
export class HostSession extends Emitter {
  constructor({ doc, noteId, title, kind = 'people', mode = 'approve', keep = false, name = '' }) {
    super();
    this.noteId = noteId; this.stored = doc;
    this.doc = new Y.Doc();
    copyBoard(doc, this.doc);
    this.stopMirror = mirror(this.doc, doc, MIRROR);
    this.watch_ = new Watch(this.doc, o => o instanceof Link);
    this.s = { code: '', kind, mode, keep, locked: false, follow: false, title, name, error: '' };
    this.requests = [];                 // { id, name, words }
    this.colors = new Map();            // guest id → colour
    this.cursors = new Map();           // id → { x, y, at }  ('h' is the host)
    this.queues = new Map();            // link → [updates]  (guests connected directly)
    this.group = [];                    // updates for everyone on the relay
    this.curDirect = new Set(); this.curGroup = new Set();
    this.lastGroup = 0; this.needs = new Map();   // picture id → links waiting for it
    this.ended = false;
    this.doc.on('update', this.onUpdate = (u, origin) => {
      for (const l of this.host.admitted()) if (l !== origin && l.direct) this.queue(l).push(u);
      if (this.host.admitted().some(l => !l.direct)) this.group.push(u);
      this.emit('board');
    });
    const max = kind === 'class' ? CLASS_MAX : PEOPLE_MAX;
    this.host = new LiveHost(name, {
      code: code => { this.s.code = code; this.emit('state'); },
      request: r => { this.requests = this.requests.filter(x => x.id !== r.id).concat(r); this.emit('request'); },
      admitted: (link, returning) => this.welcome(link, returning),
      message: (link, m) => this.message(link, m),
      left: link => { this.cursors.delete(link.id); this.curDirect.add(link.id); this.curGroup.add(link.id); this.sendPeople(); this.emit('state'); },
      changed: () => { this.requests = this.requests.filter(r => this.host.links.has(r.id) && !this.host.links.get(r.id).admitted); this.emit('state'); },
      error: why => { this.s.error = why; this.emit('state'); },
    }, max);
    this.timer = setInterval(() => this.flush(), FAST_MS);
  }
  async start() { await this.host.start(); }
  queue(l) { let q = this.queues.get(l); if (!q) { q = []; this.queues.set(l, q); } return q; }
  isGuest(o) { return o instanceof Link; }

  // what the panel shows
  list() {
    return this.host.admitted().map(l => ({ id: l.id, name: l.name, color: this.colors.get(l.id), direct: l.direct, away: !!l.away && !l.direct }));
  }
  everyone() {
    return [{ id: 'h', name: this.s.name, color: CURSOR_COLORS[0], host: true }, ...this.host.admitted().map(l => ({ id: l.id, name: l.name, color: this.colors.get(l.id) }))];
  }
  sendPeople() { this.toAll({ t: 'set', people: this.everyone() }); }
  settings() { const { mode, locked, follow, keep, title, kind } = this.s; return { mode, locked, follow, keep, title, kind, hostName: this.s.name }; }

  welcome(link, returning) {
    if (!this.colors.has(link.id)) this.colors.set(link.id, CURSOR_COLORS[(this.colors.size + 1) % CURSOR_COLORS.length]);
    this.requests = this.requests.filter(r => r.id !== link.id);
    this.queues.delete(link);
    link.send({
      t: 'welcome', state: b64(Y.encodeStateAsUpdate(this.doc)), sv: b64(Y.encodeStateVector(this.doc)),
      ...this.settings(), people: this.everyone(), me: { id: link.id, name: link.name, color: this.colors.get(link.id) },
      cur: [...this.cursors].map(([id, c]) => [id, c.x, c.y]), bk: this.host.boardKeyRaw,
    });
    if (!returning) this.sendPeople();
    this.emit('state');
  }

  async message(link, m) {
    if (!link.admitted) return;
    if (m.t === 'tick') {
      if (m.f) for (const f of m.f) await this.gotFile(link, f);
      if (m.u) this.fromGuest(link, m.u, !!m.offline);
      if (m.c !== undefined) this.cursor(link.id, m.c);
    } else if (m.t === 'sv') {
      try {
        const diff = Y.encodeStateAsUpdate(this.doc, unb64(m.sv));
        if (!emptyUpdate(diff)) link.send({ t: 'tick', u: b64(diff) });
        if (!m.reply) link.send({ t: 'sv', sv: b64(Y.encodeStateVector(this.doc)), reply: true });
      } catch { /* a broken message */ }
    } else if (m.t === 'need' && typeof m.f === 'string') this.sendFile(link, m.f);
    else if (m.t === 'file') this.gotFile(link, m);
    else if (m.t === 'leaving') this.host.drop(link);
  }
  // a guest's change, checked against what guests can do
  fromGuest(link, u, offline) {
    try { Y.applyUpdate(this.doc, unb64(u), link); } catch { return; }
    const changes = this.watch_.take();
    const answer = guard(changes, { guest: link.id, name: link.name, mode: this.s.mode, locked: this.s.locked, offline });
    applyGuard(this.doc, answer, GUARD);
    if (answer.restore.length || answer.drop.length) link.send({ t: 'blocked' });
    // pictures it added that this device doesn't have yet
    for (const c of changes) {
      if (!c.after) continue;
      const it = JSON.parse(c.after);
      if (it.type === 'image' && it.file) getFile(it.file).then(f => { if (!f) link.send({ t: 'need', f: it.file }); }).catch(() => {});
    }
  }
  async gotFile(link, m) {
    if (typeof m.f !== 'string' || typeof m.d !== 'string' || m.d.length > MAX_FILE * 1.4) return;
    try {
      const have = await getFile(m.f).catch(() => null);
      if (!have) await saveFile(this.noteId, new Blob([unb64(m.d)], { type: String(m.type || 'image/webp') }), m.f);
    } catch { return; }
    this.emit('files');
    const waiting = this.needs.get(m.f);
    if (waiting) { this.needs.delete(m.f); for (const l of waiting) if (l !== link) this.sendFile(l, m.f); }
  }
  async sendFile(link, fid) {
    const f = await getFile(fid).catch(() => null);
    if (f?.blob && f.note === this.noteId) { link.send({ t: 'file', f: fid, type: f.type, d: await blobToB64(f.blob) }); return; }
    let w = this.needs.get(fid);
    if (!w) { w = new Set(); this.needs.set(fid, w); }
    w.add(link);
  }
  cursor(id, c) {
    if (Array.isArray(c) && c.length === 2 && c.every(Number.isFinite)) this.cursors.set(id, { x: Math.round(c[0]), y: Math.round(c[1]), at: Date.now() });
    else this.cursors.delete(id);
    this.curDirect.add(id); this.curGroup.add(id);
    if (id !== 'h') this.emit('cursors');
  }
  // the host's own pointer (null: off the board)
  pointer(x, y) { this.cursor('h', x == null ? null : [x, y]); }

  flush() {
    if (this.ended) return;
    const links = this.host.admitted(), now = Date.now();
    const cur = set => [...set].map(id => { const c = this.cursors.get(id); return c ? [id, c.x, c.y] : [id, null, null]; });
    for (const l of links) {
      if (!l.direct) continue;
      const q = this.queues.get(l) || [];
      const p = cur(this.curDirect).filter(e => e[0] !== l.id);
      if (!q.length && !p.length) continue;
      const m = { t: 'tick' };
      if (q.length) m.u = b64(q.length === 1 ? q[0] : Y.mergeUpdates(q));
      if (p.length) m.p = p;
      this.queues.set(l, []);
      l.send(m);
    }
    this.curDirect.clear();
    if (now - this.lastGroup >= SLOW_MS && links.some(l => !l.direct) && (this.group.length || this.curGroup.size)) {
      const m = { t: 'tick' };
      if (this.group.length) m.u = b64(this.group.length === 1 ? this.group[0] : Y.mergeUpdates(this.group));
      if (this.curGroup.size) m.p = cur(this.curGroup);
      this.group = []; this.curGroup.clear(); this.lastGroup = now;
      this.host.group.send(m);
    } else if (!links.some(l => !l.direct)) { this.group = []; this.curGroup.clear(); }
  }
  // a message for everyone let in: one by one to those connected directly, once for the rest
  toAll(m) {
    const links = this.host.admitted();
    for (const l of links) if (l.direct) l.send(m);
    if (links.some(l => !l.direct)) this.host.group.send(m);
  }

  // ── the host's choices ──
  set(patch) {
    Object.assign(this.s, patch);
    this.toAll({ t: 'set', ...patch });
    if (patch.follow && this.lastView) this.toAll({ t: 'view', ...this.lastView });
    this.emit('state');
  }
  view(v) {
    this.lastView = v;
    if (!this.s.follow) return;
    clearTimeout(this.viewTimer);
    this.viewTimer = setTimeout(() => this.toAll({ t: 'view', ...v }), 120);
  }
  letIn(id) { this.host.letIn(id); }
  letAllIn() { for (const r of [...this.requests]) this.host.letIn(r.id); }
  refuse(id) { this.requests = this.requests.filter(r => r.id !== id); this.host.refuse(id); this.emit('state'); }
  remove(id) { this.host.remove(id); }
  approve(by = null) { approve(this.doc, by, GUARD); this.emit('state'); }
  reject(by = null) { reject(this.doc, by, GUARD); this.emit('state'); }
  async end() {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.timer);
    this.flush();
    try { await this.host.end(this.s.keep); } catch { /* the relay is already gone */ }
    this.stopMirror(); this.watch_.stop();
    this.doc.off('update', this.onUpdate);
    this.emit('ended');
  }
}

// ════════ a guest ════════
//  state.s: 'connecting' → 'waiting' (check words) → 'live' → 'ended' (why) · or 'error' (why)
export class GuestSession extends Emitter {
  constructor(code, name) {
    super();
    this.code = code; this.name = name;
    this.doc = new Y.Doc();
    this.state = { s: 'connecting' };
    this.set_ = {};                       // the host's choices: mode, locked, follow, keep, title, kind, hostName
    this.people = []; this.me = null;
    this.cursors = new Map();             // id → { x, y, at }
    this.files = new Map();               // picture id → Blob (only in memory)
    this.asked = new Set(); this.urls = new Map();
    this.queue = []; this.offlineQueued = false; this.outFiles = [];
    this.myCursor = undefined; this.lastFlush = 0;
    this.connected = false; this.direct = false; this.hostAway = false; this.following = true;
    this.doc.on('update', (u, origin) => {
      if (origin === REMOTE) return;
      this.queue.push(u);
      if (!this.ready) this.offlineQueued = true;
    });
    this.g = new LiveGuest(code, name, {
      hello: (hostName, words) => { if (this.state.s !== 'live') this.setState({ s: 'waiting', hostName, words }); this.connected = true; this.emit('state'); },
      message: m => this.message(m),
      direct: d => { this.direct = d; this.emit('state'); },
      connection: ok => { this.connected = ok || this.g.connected; this.emit('state'); },
      away: () => {
        this.hostAway = true; this.emit('state');
        clearTimeout(this.awayTimer);
        this.awayTimer = setTimeout(() => { if (this.hostAway && this.state.s === 'live') this.finish('host'); }, HOST_WAIT_MS);
      },
      error: why => { if (this.state.s === 'live') this.finish(why === 'expired' ? 'expired' : 'host'); else this.setState({ s: 'error', why }); },
    });
    this.timer = setInterval(() => this.flush(), FAST_MS);
  }
  setState(s) { this.state = s; this.emit('state'); }
  async start() { await this.g.start(); }
  // ready to send: let in, connected, and the host is there
  get ready() { return this.state.s === 'live' && this.connected && !this.hostAway; }
  get offline() { return this.state.s === 'live' && !this.connected; }

  async message(m) {
    if (this.hostAway) { this.hostAway = false; clearTimeout(this.awayTimer); this.emit('state'); }
    if (m.t === 'welcome') {
      try { Y.applyUpdate(this.doc, unb64(m.state), REMOTE); } catch { /* a broken board */ }
      await this.g.admitted(m.bk);
      this.me = m.me; this.people = m.people || [];
      const { t: _t, state: _s, sv: _v, people: _p, me: _m, cur, bk: _b, ...rest } = m;
      this.set_ = { ...this.set_, ...rest };
      for (const [id, x, y] of cur || []) if (x != null) this.cursors.set(id, { x, y, at: Date.now() });
      this.connected = true;
      if (this.state.s !== 'live') { this.setState({ s: 'live' }); clearInterval(this.syncTimer); this.syncTimer = setInterval(() => this.sync(), SYNC_MS); }
      else this.emit('state');
      this.sync();
      return;
    }
    if (this.state.s !== 'live') return;
    if (m.t === 'tick') {
      if (m.u) try { Y.applyUpdate(this.doc, unb64(m.u), REMOTE); } catch { /* a broken update */ }
      if (m.p) { for (const [id, x, y] of m.p) { if (id === this.me?.id) continue; if (x == null) this.cursors.delete(id); else this.cursors.set(id, { x, y, at: Date.now() }); } this.emit('cursors'); }
    } else if (m.t === 'set') {
      const { t: _t, people, ...rest } = m;
      if (people) this.people = people;
      const wasFollow = this.set_.follow;
      this.set_ = { ...this.set_, ...rest };
      if (rest.follow && !wasFollow) this.following = true;
      this.emit('state');
    } else if (m.t === 'view') { if (this.set_.follow && this.following) this.emit({ view: m }); }
    else if (m.t === 'blocked') this.emit('blocked');
    else if (m.t === 'sv') {
      try { const diff = Y.encodeStateAsUpdate(this.doc, unb64(m.sv)); if (!emptyUpdate(diff)) this.g.link.send({ t: 'tick', u: b64(diff) }); } catch { /* broken */ }
    } else if (m.t === 'file') {
      if (typeof m.f === 'string' && typeof m.d === 'string') { this.files.set(m.f, new Blob([unb64(m.d)], { type: String(m.type || 'image/webp') })); this.emit('files'); }
    } else if (m.t === 'need' && typeof m.f === 'string') {
      const b = this.files.get(m.f);
      if (b) blobToB64(b).then(d => this.g.link.send({ t: 'file', f: m.f, type: b.type, d }));
    } else if (m.t === 'bye') this.finish(m.why === 'removed' ? 'removed' : 'ended', !!m.keep);
  }
  sync() { if (this.ready) this.g.link.send({ t: 'sv', sv: b64(Y.encodeStateVector(this.doc)) }); }
  flush() {
    if (!this.ready) return;
    const now = Date.now();
    if (!this.direct && now - this.lastFlush < SLOW_MS) return;
    if (!this.queue.length && this.myCursor === undefined && !this.outFiles.length) return;
    const m = { t: 'tick' };
    if (this.outFiles.length) { m.f = this.outFiles; this.outFiles = []; }
    if (this.queue.length) { m.u = b64(this.queue.length === 1 ? this.queue[0] : Y.mergeUpdates(this.queue)); if (this.offlineQueued) m.offline = true; }
    if (this.myCursor !== undefined) m.c = this.myCursor;
    this.queue = []; this.offlineQueued = false; this.myCursor = undefined; this.lastFlush = now;
    this.g.link.send(m);
  }
  pointer(x, y) { this.myCursor = x == null ? null : [Math.round(x), Math.round(y)]; }
  // pictures: kept in memory, and sent to the host
  async saveFile(blob) {
    const fid = 'g' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);
    this.files.set(fid, blob);
    this.outFiles.push({ f: fid, type: blob.type, d: await blobToB64(blob) });
    return fid;
  }
  fileURL(fid) {
    if (this.urls.has(fid)) return Promise.resolve(this.urls.get(fid));
    const b = this.files.get(fid);
    if (b) { const u = URL.createObjectURL(b); this.urls.set(fid, u); return Promise.resolve(u); }
    if (!this.asked.has(fid) && this.ready) { this.asked.add(fid); this.g.link.send({ t: 'need', f: fid }); setTimeout(() => this.asked.delete(fid), 15000); }
    return Promise.resolve(null);
  }
  finish(why, keep = false) {
    clearInterval(this.timer); clearInterval(this.syncTimer); clearTimeout(this.awayTimer);
    this.g.stop();
    this.cursors.clear();
    this.setState({ s: 'ended', why, keep });
  }
  async leave() {
    if (this.state.s === 'live' && this.ready) { this.flush(); await this.g.link.send({ t: 'leaving' }); }
    this.finish('left', !!this.set_.keep);
  }
  // for the tests: lose the connection for a while
  dropFor(ms) { this.connected = false; this.g.dropFor(ms); this.emit('state'); }
  // the board as it is now (for keeping a copy)
  items() { return B.read(this.doc); }
}

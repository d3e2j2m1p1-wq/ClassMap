// ClassMap Notes live boards: the relay's live rooms (worker/index.js, ?kind=live).
// Plain WebSockets against the local Worker (wrangler dev on 8799, started by playwright.config.js).
import { test, expect } from '@playwright/test';

const BASE = 'ws://127.0.0.1:8799/api/share/';
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * 31)]).join('');
const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');

// One connection: remembers every message and how it closed
function connect(code, role, id, kind = 'live', extra = '') {
  const ws = new WebSocket(`${BASE}${code}?kind=${kind}&role=${role}${id ? '&id=' + id : ''}${extra}`);
  const c = { ws, id, got: [], closed: null };
  ws.onmessage = e => c.got.push(String(e.data));
  ws.onclose = e => { c.closed = e.code; };
  c.open = new Promise(r => { ws.onopen = () => r(true); setTimeout(() => r(false), 5000); });
  c.next = async (match, ms = 5000) => {
    const t0 = Date.now();
    for (;;) {
      const i = c.got.findIndex(m => (typeof match === 'string' ? m.includes(match) : match.test(m)));
      if (i >= 0) return c.got.splice(i, 1)[0];
      if (Date.now() - t0 > ms) throw new Error(`no message like ${match}; got ${JSON.stringify(c.got)}`);
      await new Promise(r => setTimeout(r, 25));
    }
  };
  c.closedWith = async (ms = 5000) => {
    const t0 = Date.now();
    while (c.closed === null && Date.now() - t0 < ms) await new Promise(r => setTimeout(r, 25));
    return c.closed;
  };
  c.send = (s) => ws.send(s);
  return c;
}

test('live room: host and guests meet, messages go to the right people, and the room says who came and went', async () => {
  const code = newCode();
  const host = connect(code, 'host', newId());
  expect(await host.open).toBe(true);

  const a = connect(code, 'guest', newId());
  await a.open;
  expect(await host.next('"t":"join"')).toBe(`@\n{"t":"join","id":"${a.id}"}`);
  const b = connect(code, 'guest', newId());
  await b.open;
  await host.next(`"id":"${b.id}"`);

  // guest → host, labelled with who sent it (whatever the guest put before the line break)
  a.send('x\nhello from a');
  expect(await host.next('hello from a')).toBe(`${a.id}\nhello from a`);
  // host → one guest
  host.send(`${b.id}\njust for b`);
  expect(await b.next('just for b')).toBe('h\njust for b');
  // host → everyone
  host.send('*\nfor all');
  expect(await a.next('for all')).toBe('h\nfor all');
  expect(await b.next('for all')).toBe('h\nfor all');
  await new Promise(r => setTimeout(r, 300));
  expect(a.got.some(m => m.includes('just for b'))).toBe(false);
  // a message without "<to>\n" is dropped
  host.send('no line break');
  await new Promise(r => setTimeout(r, 300));
  expect([...a.got, ...b.got].some(m => m.includes('no line break'))).toBe(false);

  // a guest leaving is news for the host
  a.ws.close(1000);
  expect(await host.next('"t":"leave"')).toBe(`@\n{"t":"leave","id":"${a.id}"}`);

  // the host stepping away: guests are told and can wait; the host coming back is news too
  host.ws.close(1000);
  await b.next('"t":"away"');
  const host2 = connect(code, 'host', host.id);
  expect(await host2.open).toBe(true);
  await b.next('"t":"host"');
  host2.send('*\nback');
  await b.next('back');
  b.ws.close(1000); host2.ws.close(1000);
});

test('live room: no host means no room; one host per code; 5 people at most; a device coming back takes its old place', async () => {
  const code = newCode();
  const lonely = connect(code, 'guest', newId());
  expect(await lonely.closedWith()).toBe(4004);

  const host = connect(code, 'host', newId());
  await host.open;
  const other = connect(code, 'host', newId());
  expect(await other.closedWith()).toBe(4009);
  // send/receive can't use a code a live board has
  const sender = connect(code, 'send', null, 'notes');
  expect(await sender.closedWith()).toBe(4009);

  const guests = [];
  for (let i = 0; i < 4; i++) { const g = connect(code, 'guest', newId()); await g.open; guests.push(g); }
  for (const g of guests) await host.next(`"id":"${g.id}"`);
  const sixth = connect(code, 'guest', newId());
  expect(await sixth.closedWith()).toBe(4008);

  // guest 0's screen slept: its new connection replaces the old one, with no "leave" for the host
  const again = connect(code, 'guest', guests[0].id);
  expect(await again.open).toBe(true);
  // the old connection is told it was replaced (and closed, where the platform passes the close on)
  await guests[0].next('"t":"replaced"');
  await host.next(`"t":"join","id":"${guests[0].id}"`);
  await new Promise(r => setTimeout(r, 300));
  expect(host.got.some(m => m.includes('"t":"leave"'))).toBe(false);
  host.send(`${guests[0].id}\nstill you`);
  await again.next('still you');

  // bad ids are refused before reaching a room
  const bad = new WebSocket(`${BASE}${code}?kind=live&role=guest&id=NOPE`);
  const opened = await new Promise(r => { bad.onopen = () => r(true); bad.onerror = () => r(false); setTimeout(() => r(false), 3000); });
  expect(opened).toBe(false);

  [host, again, ...guests.slice(1)].forEach(c => c.ws.close(1000));
});

test('live room: too-big messages close only that connection; the send/receive rooms still work', async () => {
  const code = newCode();
  const host = connect(code, 'host', newId());
  await host.open;
  const g = connect(code, 'guest', newId());
  await g.open;
  g.send('x\n' + 'a'.repeat(300 * 1024));
  expect(await g.closedWith()).toBe(4013);
  expect(host.closed).toBe(null);
  host.ws.close(1000);

  // the old two-device rooms are untouched
  const code2 = newCode();
  const s = connect(code2, 'send', null, 'notes');
  await s.open;
  const r = connect(code2, 'recv', null, 'notes');
  await r.open;
  await s.next('"t":"joined"');
  r.send('{"t":"hello"}');
  expect(await s.next('hello')).toBe('{"t":"hello"}');
  const live = connect(code2, 'guest', newId());
  expect(await live.closedWith()).toBe(4009);
  s.ws.close(1000); r.ws.close(1000);
});

test('live room for a class: the host asks for up to 40 people; never more', async () => {
  const code = newCode();
  const host = connect(code, 'host', newId(), 'live', '&max=40');
  await host.open;
  const guests = [];
  for (let i = 0; i < 39; i++) guests.push(connect(code, 'guest', newId()));
  expect((await Promise.all(guests.map(g => g.open))).every(Boolean)).toBe(true);
  const fortyFirst = connect(code, 'guest', newId());
  expect(await fortyFirst.closedWith()).toBe(4008);
  // one message from the host to everyone
  host.send('*\nhello class');
  for (const g of guests) await g.next('hello class');
  [host, ...guests].forEach(c => c.ws.close(1000));

  // asking for more than 40 still means 40
  const code2 = newCode();
  const big = connect(code2, 'host', newId(), 'live', '&max=500');
  await big.open;
  const many = [];
  for (let i = 0; i < 40; i++) many.push(connect(code2, 'guest', newId()));
  await Promise.all(many.map(g => g.open));
  // the one past the limit is closed a moment after it opens. Count who is still in the room: with 40
  // arriving at once, a busy local Worker can deliver that close without its 4008 code
  // (a socket stops being open a moment before its close event arrives, so wait for both together)
  await expect.poll(() => [many.filter(g => g.ws.readyState === WebSocket.OPEN).length, many.filter(g => g.closed !== null).length], { timeout: 10000 }).toEqual([39, 1]);
  [big, ...many].forEach(c => { try { c.ws.close(1000); } catch {} });
});

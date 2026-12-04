// ═══════════════════════════════════════════════
//  ClassMap Slides: live questions and reactions from the class (Slides 15).
//    The computer that's presenting opens a room on ClassMap's relay (/api/share/CODE?kind=live,
//    up to 40 people). Students open classmap.dev/slides/#ask=CODE (or scan the QR code), and send
//    reactions (👍 ❤️ 🎉 😮 🤔 👏) and questions. Names are optional.
//    Each phone and the computer agree on a key between themselves; the relay passes locked
//    messages along unread and keeps nothing. Questions live only in the presenting computer's
//    memory and are gone when the show ends (unless the teacher copies them).
// ═══════════════════════════════════════════════
import { relayUrl, newCode, formatCode, cleanCode, newKeyPair, sharedKey, lock, unlock } from '../share/transfer.js';
import { t } from './i18n.js';
import { $, $$, el, esc } from './ui.js';
import { REACTIONS } from './model.js';
import { qrSVG } from './clicker.js';

const APP = 'slides-ask';
export const askLink = code => `${location.origin}/slides/#ask=${code}`;
const peerId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
const send = (ws, to, obj) => { if (ws?.readyState === 1) ws.send(`${to}\n${JSON.stringify(obj)}`); };
const MAX_Q = 280, MAX_NAME = 40;

// ── The computer (presenting) ──
// on: { code(code), react(emoji), questions(list), people(n), error(msg) }
export function hostAudience(on = {}) {
  const emit = (e, ...a) => on[e]?.(...a);
  const id = peerId();
  let ws = null, keys = null, code = newCode(), closed = false, tries = 0;
  let allow = { ask: true, react: true }, state = null;
  const guests = new Map();      // id → { key, lastReact }
  const qs = [];                 // { id, text, name, votes: Set, at, shown, done }
  const lastAsk = new Map();
  const box = async (to, obj) => { const g = guests.get(to); if (g?.key) send(ws, to, { t: 'box', ...(await lock(g.key, obj)) }); };
  const publicList = () => qs.filter(q => !q.done).map(q => ({ id: q.id, text: q.text, name: q.name, votes: q.votes.size }));
  const tellAll = async () => { const msg = { t: 'state', allow, slide: state, questions: allow.ask ? publicList() : [] }; for (const g of guests.keys()) await box(g, msg); };
  const changed = () => { emit('questions', qs.filter(q => !q.done)); tellAll(); };
  const connect = async () => {
    keys ||= await newKeyPair();
    ws = new WebSocket(relayUrl(code, 'host', 'live') + `&id=${id}&max=40`);
    ws.onopen = () => { tries = 0; emit('code', code); };
    ws.onmessage = async ev => {
      const s = String(ev.data), nl = s.indexOf('\n');
      if (nl < 1) return;
      const from = s.slice(0, nl);
      let m; try { m = JSON.parse(s.slice(nl + 1)); } catch { return; }
      if (from === '@') {
        if (m.t === 'leave') { guests.delete(m.id); emit('people', guests.size); }
        return;
      }
      if (m.t === 'hello' && m.pub && m.app === APP) {
        guests.set(from, { key: await sharedKey(keys.kp, m.pub, code), lastReact: 0 });
        send(ws, from, { t: 'hello', pub: keys.pub, app: APP });
        emit('people', guests.size);
        await box(from, { t: 'state', allow, slide: state, questions: allow.ask ? publicList() : [] });
        return;
      }
      const g = guests.get(from);
      if (m.t !== 'box' || !g) return;
      let c; try { c = await unlock(g.key, m); } catch { return; }
      const now = Date.now();
      if (c.t === 'react' && allow.react && REACTIONS.includes(c.e) && now - g.lastReact > 700) { g.lastReact = now; emit('react', c.e); }
      if (c.t === 'ask' && allow.ask) {
        const text = String(c.text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_Q);
        if (!text || now - (lastAsk.get(from) || 0) < 5000 || qs.filter(q => q.from === from).length >= 10) return;
        lastAsk.set(from, now);
        qs.push({ id: peerId(), from, text, name: String(c.name || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME), votes: new Set([from]), at: now, shown: false, done: false });
        changed();
      }
      if (c.t === 'vote' && allow.ask) {
        const q = qs.find(x => x.id === c.id && !x.done);
        if (q) { if (q.votes.has(from)) q.votes.delete(from); else q.votes.add(from); changed(); }
      }
    };
    ws.onclose = ev => {
      if (closed) return;
      guests.clear(); emit('people', 0);
      if (ev.code === 4009) { code = newCode(); connect(); return; }
      if (ev.code === 4010) { emit('error', t('The class code has run out. Start it again.')); return; }
      if (tries++ < 20) setTimeout(() => { if (!closed) connect(); }, Math.min(10000, 500 * tries));
      else emit('error', t("Couldn't reach ClassMap's relay. Check the internet connection."));
    };
  };
  connect().catch(() => emit('error', t("Couldn't reach ClassMap's relay. Check the internet connection.")));
  return {
    get code() { return code; },
    get allow() { return { ...allow }; },
    get questions() { return qs.filter(q => !q.done); },
    setAllow(a) { allow = { ...allow, ...a }; tellAll(); },
    slide(s) { state = s; tellAll(); },
    done(qid) { const q = qs.find(x => x.id === qid); if (q) { q.done = true; changed(); } },
    shown(qid) { qs.forEach(q => { q.shown = q.id === qid; }); },
    stop() { closed = true; try { ws?.close(1000); } catch { /* */ } },
  };
}

// The panel on the Present screen: the code and QR, who's here, questions, and what to allow
export function audiencePanel(aud, { onShow, onClose }) {
  const p = el('div', { class: 'sl-aud', role: 'dialog', 'aria-label': t('Questions and reactions') });
  let code = '', n = 0;
  const paintTop = () => {
    const link = code ? askLink(code) : '';
    $('.sl-aud-join', p).innerHTML = code ? `<div class="sl-aud-qr">${qrSVG(link, 150)}</div><div><p>${esc(t('Students go to'))}</p><b class="sl-aud-url">${esc(link.replace(/^https?:\/\//, '').replace(/#ask=.*/, ''))}</b><p>${esc(t('and type the code'))}</p><b class="sl-aud-code">${esc(formatCode(code))}</b><p class="sl-aud-n">${esc(t('{} connected', n))}</p></div>`
      : `<p>${esc(t('Connecting…'))}</p>`;
  };
  p.innerHTML = `<div class="sl-aud-head"><b>${esc(t('Questions and reactions'))}</b><button type="button" class="sl-aud-x" aria-label="${esc(t('Close'))}">×</button></div>
    <div class="sl-aud-join"></div>
    <div class="sl-aud-opts"><label><input type="checkbox" data-allow="ask" checked> ${esc(t('Questions'))}</label><label><input type="checkbox" data-allow="react" checked> ${esc(t('Reactions'))}</label></div>
    <ol class="sl-aud-list" aria-live="polite"></ol>
    <div class="sl-aud-foot"><button type="button" class="sl-aud-copy" hidden>${esc(t('Copy the questions'))}</button><p>${esc(t('Questions are kept only on this computer, and are gone when you stop presenting.'))}</p></div>`;
  paintTop();
  const list = $('.sl-aud-list', p);
  const paintList = qs => {
    const sorted = [...qs].sort((a, b) => b.votes.size - a.votes.size || a.at - b.at);
    list.innerHTML = sorted.length ? sorted.map(q => `<li data-q="${esc(q.id)}"><span class="sl-aud-votes" title="${esc(t('Votes'))}">${q.votes.size}</span><div><p>${esc(q.text)}</p><small>${esc(q.name || t('Anonymous'))}</small></div>
      <button type="button" data-qa="show">${esc(t('Show'))}</button><button type="button" data-qa="done">${esc(t('Answered'))}</button></li>`).join('')
      : `<li class="sl-aud-empty">${esc(t('No questions yet.'))}</li>`;
    $('.sl-aud-copy', p).hidden = !qs.length;
  };
  paintList([]);
  p.addEventListener('click', e => {
    if (e.target.closest('.sl-aud-x')) return onClose?.();
    const b = e.target.closest('[data-qa]');
    if (b) {
      const id = b.closest('[data-q]').dataset.q;
      if (b.dataset.qa === 'done') aud.done(id);
      if (b.dataset.qa === 'show') { aud.shown(id); onShow?.(aud.questions.find(q => q.id === id)); }
      return;
    }
    if (e.target.closest('.sl-aud-copy')) navigator.clipboard?.writeText(aud.questions.map(q => `${q.text}${q.name ? ` (${q.name})` : ''}`).join('\n')).catch(() => {});
  });
  p.addEventListener('change', e => { const a = e.target.dataset.allow; if (a) aud.setAllow({ [a]: e.target.checked }); });
  p.addEventListener('pointerdown', e => e.stopPropagation());
  p.addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); });
  return {
    el: p,
    code(c) { code = c; paintTop(); },
    people(x) { n = x; paintTop(); },
    questions(qs) { paintList(qs); },
  };
}

// ── The student's phone (or laptop): #ask=CODE ──
export function askPage(root, codeIn) {
  const code = cleanCode(codeIn);
  const id = (() => { try { const k = 'slides-ask-id'; let v = sessionStorage.getItem(k); if (!v) { v = peerId(); sessionStorage.setItem(k, v); } return v; } catch { return peerId(); } })();
  let ws = null, keys = null, key = null, stopped = false, tries = 0, st = { allow: { ask: true, react: true }, slide: null, questions: [] };
  const mine = new Set();
  document.title = t('Ask and react') + ' — ClassMap Slides';
  root.innerHTML = `<div class="sl-ask">
    <header><b>${esc(t('Ask and react'))}</b><span class="sl-ask-status" aria-live="polite">${esc(t('Connecting…'))}</span></header>
    <p class="sl-ask-slide"></p>
    <div class="sl-ask-react" role="group" aria-label="${esc(t('Reactions'))}">${REACTIONS.map(e => `<button type="button" data-e="${e}" aria-label="${esc(t('Send {}', e))}">${e}</button>`).join('')}</div>
    <form class="sl-ask-form">
      <label><span>${esc(t('Your question'))}</span><textarea maxlength="${MAX_Q}" rows="3" required></textarea></label>
      <label><span>${esc(t('Your name (you can leave it empty)'))}</span><input type="text" maxlength="${MAX_NAME}" autocomplete="off"></label>
      <button type="submit">${esc(t('Send the question'))}</button>
      <p class="sl-ask-sent" role="status"></p>
    </form>
    <h2>${esc(t('Questions'))}</h2>
    <ol class="sl-ask-list"></ol>
    <p class="sl-ask-note">${esc(t('Your question goes only to the teacher’s screen. Nothing is saved.'))}</p>
  </div>`;
  const status = $('.sl-ask-status', root);
  const paint = () => {
    status.textContent = key ? t('Connected') : t('Connecting…');
    $('.sl-ask-slide', root).textContent = st.slide ? t('Slide {} of {}', st.slide.i + 1, st.slide.n) + (st.slide.title ? ': ' + st.slide.title : '') : '';
    $('.sl-ask-react', root).hidden = !st.allow.react;
    $('.sl-ask-form', root).hidden = !st.allow.ask;
    $('.sl-ask-list', root).innerHTML = st.allow.ask ? (st.questions || []).map(q => `<li><button type="button" data-v="${esc(q.id)}" aria-pressed="${mine.has(q.id)}" aria-label="${esc(t('Me too'))}">▲ ${q.votes}</button><span>${esc(q.text)}</span></li>`).join('') : `<li>${esc(t('Questions are off right now.'))}</li>`;
    root.querySelector('.sl-ask').classList.toggle('ready', !!key);
  };
  const boxed = async obj => { if (key && ws?.readyState === 1) ws.send(`h\n${JSON.stringify({ t: 'box', ...(await lock(key, obj)) })}`); };
  const connect = async () => {
    keys ||= await newKeyPair();
    ws = new WebSocket(relayUrl(code, 'guest', 'live') + `&id=${id}`);
    ws.onopen = () => { tries = 0; send(ws, 'h', { t: 'hello', pub: keys.pub, app: APP }); };
    ws.onmessage = async ev => {
      const s = String(ev.data), nl = s.indexOf('\n');
      let m; try { m = JSON.parse(s.slice(nl + 1)); } catch { return; }
      if (s.slice(0, nl) === '@') { if (m.t === 'host' && !key) send(ws, 'h', { t: 'hello', pub: keys.pub, app: APP }); if (m.t === 'away') { status.textContent = t('Waiting for the teacher…'); } return; }
      if (m.t === 'hello' && m.pub) { key = await sharedKey(keys.kp, m.pub, code); paint(); return; }
      if (m.t === 'box' && key) { try { const c = await unlock(key, m); if (c?.t === 'state') { st = c; paint(); } } catch { /* */ } }
    };
    ws.onclose = ev => {
      if (stopped) return;
      key = null; paint();
      if (ev.code === 4004) { status.textContent = t("That code isn't active. Check it with your teacher."); return; }
      if (ev.code === 4008) { status.textContent = t('This class is full.'); return; }
      if (ev.code === 4010) { status.textContent = t('That code has run out.'); return; }
      if (ev.code === 4011) return;
      if (tries++ < 50) setTimeout(() => { if (!stopped && document.visibilityState !== 'hidden') connect(); }, Math.min(8000, 400 * tries));
    };
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (!ws || ws.readyState > 1)) { tries = 0; connect(); } });
  root.addEventListener('click', e => {
    const r = e.target.closest('[data-e]');
    if (r) { navigator.vibrate?.(10); boxed({ t: 'react', e: r.dataset.e }); r.classList.remove('sent'); void r.offsetWidth; r.classList.add('sent'); return; }
    const v = e.target.closest('[data-v]');
    if (v) { if (mine.has(v.dataset.v)) mine.delete(v.dataset.v); else mine.add(v.dataset.v); boxed({ t: 'vote', id: v.dataset.v }); }
  });
  $('.sl-ask-form', root).addEventListener('submit', async e => {
    e.preventDefault();
    const ta = $('textarea', e.target), name = $('input', e.target);
    const text = ta.value.trim();
    if (!text || !key) return;
    await boxed({ t: 'ask', text, name: name.value.trim() });
    ta.value = '';
    $('.sl-ask-sent', root).textContent = t('Sent. Thank you!');
    setTimeout(() => { $('.sl-ask-sent', root).textContent = ''; }, 4000);
  });
  paint();
  connect();
  void $$;
  return { stop() { stopped = true; try { ws?.close(1000); } catch { /* */ } } };
}

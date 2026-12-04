// ═══════════════════════════════════════════════
//  ClassMap Slides: presenter view. A second window on the same computer (the audience sees the
//  present window on the projector; this one stays on the laptop): the slide now, the next one,
//  speaker notes, a timer and the clock, and how long each slide took (this run and the last).
//  It stays in step with the present window through a BroadcastChannel (same browser, same
//  computer: nothing goes over the network). With no present window open, it works on its own,
//  for rehearsing.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { $, esc, ICONS } from './ui.js';
import { loadDeck } from './store.js';
import { slideTitle } from './model.js';
import { thumb, ensureFonts } from './render.js';
import { CHANNEL } from './present.js';

const mmss = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

export async function presenterView(root, deckId) {
  let deck;
  try { deck = await loadDeck(deckId); } catch { root.innerHTML = `<p class="sl-pv-msg">${esc(t('That deck is no longer on this device.'))}</p>`; return; }
  await ensureFonts(deck);
  document.title = t('Presenter view') + ' — ' + (deck.title || t('Untitled deck'));
  const TIMES = 'slides:times:' + deck.id;
  let last = []; try { last = JSON.parse(localStorage.getItem(TIMES) || '[]'); } catch { /* none */ }
  const times = deck.slides.map(() => 0);
  let i = 0, screen = '', linked = false, ended = false, builds = { at: 0, n: 0 };
  let running = true, elapsed = 0, since = Date.now(), slideSince = Date.now(), fontSize = 22;
  root.innerHTML = `<div class="sl-pv">
    <header class="sl-pv-top">
      <b class="sl-pv-title">${esc(deck.title || t('Untitled deck'))}</b>
      <span class="sl-pv-link" aria-live="polite"></span>
      <span class="sl-pv-timer"><span class="sl-pv-elapsed">0:00</span>
        <button type="button" data-a="pause">${esc(t('Pause'))}</button><button type="button" data-a="reset">${esc(t('Reset'))}</button></span>
      <span class="sl-pv-clock"></span>
      <button type="button" data-a="prompter" class="sl-pv-tp-btn">${esc(t('Teleprompter'))}</button>
    </header>
    <section class="sl-tp" hidden aria-label="${esc(t('Teleprompter'))}">
      <div class="sl-tp-bar">
        <span class="sl-tp-count"></span>
        <button type="button" data-tp="slower" aria-label="${esc(t('Scroll slower'))}">−</button><span class="sl-tp-speed"></span><button type="button" data-tp="faster" aria-label="${esc(t('Scroll faster'))}">+</button>
        <button type="button" data-tp="smaller" aria-label="${esc(t('Smaller notes'))}">A−</button><button type="button" data-tp="bigger" aria-label="${esc(t('Bigger notes'))}">A+</button>
        <button type="button" data-tp="mirror" aria-pressed="false">${esc(t('Mirror'))}</button>
        <button type="button" data-tp="close">${esc(t('Back to presenter view'))}</button>
      </div>
      <div class="sl-tp-scroll"><div class="sl-tp-text"></div></div>
      <p class="sl-tp-hint">${esc(t('The notes scroll by themselves. ↑ ↓ change the speed; S stops and starts; → and ← change slides.'))}</p>
    </section>
    <section class="sl-pv-now"><div class="sl-pv-cur"></div><div class="sl-pv-screen" hidden></div></section>
    <aside class="sl-pv-side">
      <p class="sl-pv-label">${esc(t('Next'))}</p><div class="sl-pv-next"></div>
      <p class="sl-pv-label">${esc(t('Speaker notes'))} <button type="button" data-a="smaller" aria-label="${esc(t('Smaller notes'))}">A−</button><button type="button" data-a="bigger" aria-label="${esc(t('Bigger notes'))}">A+</button></p>
      <div class="sl-pv-notes"></div>
      <details class="sl-pv-times"><summary>${esc(t('Time on each slide'))}</summary><table></table></details>
    </aside>
    <footer class="sl-pv-bar">
      <button type="button" data-a="prev">${ICONS.prev}<span>${esc(t('Back'))}</span></button>
      <span class="sl-pv-count"></span>
      <button type="button" data-a="next" class="big">${esc(t('Next'))}${ICONS.next}</button>
      <button type="button" data-a="black">${esc(t('Black screen'))}</button>
      <button type="button" data-a="white">${esc(t('White screen'))}</button>
    </footer>
  </div>`;
  const chan = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null;
  const send = (c, arg) => chan?.postMessage({ t: 'cmd', deck: deck.id, c, i: arg });
  const box = (el, s) => { el.innerHTML = ''; if (!s) { el.innerHTML = `<p class="sl-pv-end">${esc(t('The end'))}</p>`; return; } const w = el.clientWidth || 300; el.append(thumb(deck, s, w)); };
  const count = () => { const now = Date.now(); if (running) times[i] += (now - slideSince) / 1000; slideSince = now; };
  const paint = () => {
    box($('.sl-pv-cur', root), deck.slides[i]);
    box($('.sl-pv-next', root), deck.slides[i + 1]);
    $('.sl-pv-notes', root).textContent = deck.slides[i].notes || t('No notes for this slide.');
    $('.sl-pv-notes', root).classList.toggle('none', !deck.slides[i].notes);
    $('.sl-pv-count', root).textContent = t('{} of {}', i + 1, deck.slides.length) + (linked && builds.n ? ' · ' + t('Animation {} of {}', builds.at, builds.n) : '');
    const sc = $('.sl-pv-screen', root);
    sc.hidden = !screen; sc.className = 'sl-pv-screen ' + screen; sc.textContent = screen === 'black' ? t('The screen is black') : screen === 'white' ? t('The screen is white') : '';
    $('.sl-pv-link', root).textContent = ended ? t('The presentation has ended') : linked ? t('In step with the presentation') : t('Rehearsing: no presentation open');
    $('.sl-pv-link', root).classList.toggle('on', linked && !ended);
    paintTimes();
    if (tp.on) tpPaint(true);
  };
  // ── Teleprompter (Slides 15): the notes, big, scrolling by themselves; mirrored for a glass prompter ──
  const TP = 'slides:prompter';
  let tp = { on: false, speed: 2, size: 48, mirror: false, run: true }, tpY = 0, tpLast = 0;
  try { tp = { ...tp, ...JSON.parse(localStorage.getItem(TP) || '{}'), on: false, run: true }; } catch { /* */ }
  const tpSave = () => { try { localStorage.setItem(TP, JSON.stringify({ speed: tp.speed, size: tp.size, mirror: tp.mirror })); } catch { /* */ } };
  const tpPaint = (fresh = false) => {
    const sec = $('.sl-tp', root);
    sec.hidden = !tp.on;
    root.querySelector('.sl-pv').classList.toggle('prompting', tp.on);
    if (!tp.on) return;
    const txt = $('.sl-tp-text', root);
    if (fresh) { txt.textContent = deck.slides[i].notes || t('No notes for this slide.'); tpY = 0; }
    txt.style.fontSize = tp.size + 'px';
    $('.sl-tp-scroll', root).classList.toggle('mirror', tp.mirror);
    $('[data-tp="mirror"]', root).setAttribute('aria-pressed', String(tp.mirror));
    $('.sl-tp-speed', root).textContent = tp.run ? t('Speed {}', tp.speed) : t('Stopped');
    $('.sl-tp-count', root).textContent = t('{} of {}', i + 1, deck.slides.length);
    $('.sl-tp-scroll', root).scrollTop = tpY;
  };
  const tpFrame = now => {
    if (tp.on && tp.run && tpLast) {
      const sc = $('.sl-tp-scroll', root);
      tpY = Math.min(sc.scrollHeight - sc.clientHeight, tpY + (now - tpLast) / 1000 * tp.speed * 14);
      sc.scrollTop = tpY;
    }
    tpLast = now;
    requestAnimationFrame(tpFrame);
  };
  requestAnimationFrame(tpFrame);
  const tpAct = a => {
    if (a === 'slower') tp.speed = Math.max(1, tp.speed - 1);
    if (a === 'faster') tp.speed = Math.min(10, tp.speed + 1);
    if (a === 'smaller') tp.size = Math.max(24, tp.size - 6);
    if (a === 'bigger') tp.size = Math.min(110, tp.size + 6);
    if (a === 'mirror') tp.mirror = !tp.mirror;
    if (a === 'run') tp.run = !tp.run;
    if (a === 'close') tp.on = false;
    tpSave(); tpPaint();
  };
  const paintTimes = () => {
    $('.sl-pv-times table', root).innerHTML = `<tr><th>${esc(t('Slide'))}</th><th>${esc(t('This time'))}</th><th>${esc(t('Last time'))}</th></tr>` +
      deck.slides.map((s, n) => `<tr class="${n === i ? 'on' : ''}"><td>${n + 1}. ${esc((slideTitle(s) || '').slice(0, 40))}</td><td>${mmss(times[n])}</td><td>${last[n] != null ? mmss(last[n]) : '—'}</td></tr>`).join('');
  };
  const setI = j => { if (j === i) return; count(); i = j; paint(); try { localStorage.setItem(TIMES, JSON.stringify(times.map(Math.round))); } catch { /* */ } };
  // the present window says where it is; without one, this window moves on its own
  chan?.addEventListener('message', ev => {
    const m = ev.data;
    if (m?.deck !== deck.id || m.t !== 'state') return;
    if (m.ended) { linked = false; ended = true; paint(); return; }
    linked = true; ended = false;
    screen = m.screen || '';
    builds = { at: m.step || 0, n: m.steps || 0 };
    if (m.i !== i) setI(m.i); else paint();
  });
  const act = a => {
    if (a === 'next' || a === 'prev') { if (linked) send(a); else setI(Math.max(0, Math.min(deck.slides.length - 1, i + (a === 'next' ? 1 : -1)))); }
    if (a === 'black' || a === 'white') { if (linked) send(a); }
    if (a === 'pause') { count(); if (running) { elapsed += (Date.now() - since) / 1000; running = false; } else { since = Date.now(); slideSince = Date.now(); running = true; } $('[data-a="pause"]', root).textContent = running ? t('Pause') : t('Resume'); }
    if (a === 'reset') { elapsed = 0; since = Date.now(); slideSince = Date.now(); times.fill(0); paintTimes(); }
    if (a === 'smaller' || a === 'bigger') { fontSize = Math.max(14, Math.min(44, fontSize + (a === 'bigger' ? 3 : -3))); $('.sl-pv-notes', root).style.fontSize = fontSize + 'px'; }
  };
  root.addEventListener('click', e => {
    const p2 = e.target.closest('[data-tp]')?.dataset.tp;
    if (p2) { tpAct(p2); return; }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'prompter') { tp.on = true; tp.run = true; tpPaint(true); return; }
    if (a) act(a);
  });
  addEventListener('keydown', e => {
    if (tp.on) {
      if (e.key === 'ArrowUp') { e.preventDefault(); tpAct('faster'); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); tpAct('slower'); return; }
      if (e.key === 's' || e.key === 'S' || e.key === ' ') { e.preventDefault(); tpAct('run'); return; }
      if (e.key === 'Escape') { tpAct('close'); return; }
    }
    if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'n'].includes(e.key)) { e.preventDefault(); act('next'); }
    if (['ArrowLeft', 'ArrowUp', 'PageUp', 'p'].includes(e.key)) { e.preventDefault(); act('prev'); }
    if (['b', '.'].includes(e.key)) act('black');
    if (['w', ','].includes(e.key)) act('white');
  });
  const tick = () => {
    const total = elapsed + (running ? (Date.now() - since) / 1000 : 0);
    $('.sl-pv-elapsed', root).textContent = mmss(total);
    $('.sl-pv-clock', root).textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  };
  setInterval(tick, 500);
  addEventListener('resize', paint);
  addEventListener('pagehide', () => { count(); try { localStorage.setItem(TIMES, JSON.stringify(times.map(Math.round))); } catch { /* */ } });
  paint(); tick();
  chan?.postMessage({ t: 'hello', deck: deck.id });
  return { get index() { return i; } };
}

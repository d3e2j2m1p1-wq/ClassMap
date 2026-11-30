// ═══════════════════════════════════════════════
//  ClassMap Slides: classroom blocks. They work live on the slide when presenting:
//    timer      { seconds, label }                 a countdown with Start, Pause and Reset, and a chime
//    picker     { classId, names }                 picks a student from the real class (absent ones skipped)
//    seating    { classId }                        today's seating chart from ClassMap
//    tally      { options: [label] }               hands-up counts, with bars
//    gameboard  { cats: [{ name, items: [{ q, a }] }], step }   a review game board with team scores
//    flashcards { cards: [{ front, back }] }       tap to flip, arrows to move, shuffle
//  What happens while presenting (counts, picks, scores) isn't saved into the deck.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { loadClassData, pickClass, absentToday, todaysChart, seatingSVG } from './classroom.js';
import { unlockAudio, playChime, chimeSettings, stopChime } from '../tools/chime.js';

export const CLASS_TYPES = ['timer', 'picker', 'seating', 'tally', 'gameboard', 'flashcards'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mk = (cls, html = '') => { const e = document.createElement('div'); e.className = 'sl-classroom ' + cls; e.innerHTML = html; return e; };
const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
const stop = e => e.stopPropagation();

// What's happened while presenting, per block (kept while the page is open, not in the deck)
const live = new Map();
const liveOf = (id, init) => { if (!live.has(id)) live.set(id, init()); return live.get(id); };
export const resetLive = () => live.clear();

export function renderClassBlock(b) {
  const make = { timer: timerEl, picker: pickerEl, seating: seatingEl, tally: tallyEl, gameboard: gameEl, flashcards: cardsEl }[b.type];
  const e = make ? make(b) : mk('');
  e.classList.add('size-' + (b.size || (b.type === 'timer' || b.type === 'picker' ? 'm' : 'l')));
  return e;
}

function timerEl(b) {
  const total = Math.max(5, b.seconds || 300);
  const st = liveOf(b.id, () => ({ left: total, end: 0, run: false }));
  const e = mk('sl-timer', `${b.label ? `<p class="sl-timer-label">${esc(b.label)}</p>` : ''}<p class="sl-timer-time" aria-live="off">${mmss(st.left)}</p>
    <div class="sl-cl-btns"><button type="button" data-t="go">${esc(st.run ? t('Pause') : t('Start'))}</button><button type="button" data-t="reset">${esc(t('Reset'))}</button></div>`);
  const time = e.querySelector('.sl-timer-time'), go = e.querySelector('[data-t="go"]');
  let iv = 0;
  const tick = () => {
    if (!e.isConnected) { clearInterval(iv); return; }
    if (st.run) st.left = Math.max(0, Math.ceil((st.end - Date.now()) / 1000));
    time.textContent = mmss(st.left);
    e.classList.toggle('done', st.left === 0);
    e.classList.toggle('low', st.left > 0 && st.left <= 10);
    if (st.run && st.left === 0) {
      st.run = false; go.textContent = t('Start');
      const c = chimeSettings();
      if (c.on) playChime(c.sound, Math.min(3, c.loops));
    }
  };
  if (st.run) iv = setInterval(tick, 250);
  e.addEventListener('pointerup', stop);
  e.addEventListener('click', ev => {
    const a = ev.target.closest('[data-t]')?.dataset.t;
    if (!a) return;
    ev.stopPropagation();
    unlockAudio();
    if (a === 'go') {
      if (st.run) { st.run = false; st.left = Math.max(0, Math.ceil((st.end - Date.now()) / 1000)); clearInterval(iv); }
      else { if (!st.left) st.left = total; st.end = Date.now() + st.left * 1000; st.run = true; clearInterval(iv); iv = setInterval(tick, 250); }
      go.textContent = st.run ? t('Pause') : t('Start');
    }
    if (a === 'reset') { st.run = false; st.left = total; clearInterval(iv); stopChime(); go.textContent = t('Start'); }
    tick();
  });
  return e;
}

function pickerEl(b) {
  const st = liveOf(b.id, () => ({ used: new Set(), last: '' }));
  const e = mk('sl-picker', `<p class="sl-picker-class"></p><p class="sl-picker-name" aria-live="polite">${esc(st.last || '?')}</p>
    <div class="sl-cl-btns"><button type="button" data-p="pick">${esc(t('Pick a name'))}</button><button type="button" data-p="reset" class="ghost">${esc(t('Start over'))}</button></div>`);
  const nameEl = e.querySelector('.sl-picker-name'), cls = e.querySelector('.sl-picker-class');
  let pool = null;
  const load = async () => {
    if (b.names?.trim()) { pool = b.names.split('\n').map(x => x.trim()).filter(Boolean).map((n, i) => ({ id: 'n' + i, name: n })); cls.textContent = t('Your list'); return; }
    const data = await loadClassData();
    const c = pickClass(data, b.classId);
    if (!c) { pool = []; cls.textContent = t('No class yet: make one in ClassMap seating charts, or type names in this block.'); return; }
    const away = absentToday(c.id);
    pool = (c.students || []).filter(s => !away.has(s.id));
    cls.textContent = c.name + (away.size ? ' · ' + t('{} absent today', away.size) : '');
  };
  const ready = load();
  e.addEventListener('pointerup', stop);
  e.addEventListener('click', async ev => {
    const a = ev.target.closest('[data-p]')?.dataset.p;
    if (!a) return;
    ev.stopPropagation();
    await ready;
    if (a === 'reset') { st.used.clear(); st.last = ''; nameEl.textContent = '?'; return; }
    if (!pool.length) return;
    let left = pool.filter(s => !st.used.has(s.id));
    if (!left.length) { st.used.clear(); left = pool.slice(); }
    const pick = left[Math.floor(Math.random() * left.length)];
    st.used.add(pick.id);
    // a quick shuffle through names, then the pick
    e.classList.add('rolling');
    for (let i = 0; i < 8; i++) { nameEl.textContent = pool[Math.floor(Math.random() * pool.length)].name; await new Promise(r => setTimeout(r, 40 + i * 12)); }
    e.classList.remove('rolling');
    st.last = pick.name;
    nameEl.textContent = pick.name;
    e.dataset.picked = pick.id;
  });
  return e;
}

function seatingEl(b) {
  const e = mk('sl-seating', `<p class="sl-seating-msg">${esc(t('Loading the seating chart…'))}</p>`);
  loadClassData().then(data => {
    const c = pickClass(data, b.classId);
    const chart = c && todaysChart(data, c.id);
    if (!chart) { e.innerHTML = `<p class="sl-seating-msg">${esc(c ? t('{} has no seating chart yet. Make one in ClassMap seating charts.', c.name) : t('No class yet: make one in ClassMap seating charts.'))}</p>`; return; }
    e.innerHTML = `<p class="sl-seating-title">${esc(c.name)} · ${esc(chart.name || '')}</p>` + seatingSVG(chart, c, { board: t('Board'), teacher: t('Teacher'), door: t('Door'), aria: t('Seating chart for {}', c.name), absent: absentToday(c.id) });
  });
  return e;
}

function tallyEl(b) {
  const opts = (b.options?.length ? b.options : [t('Yes'), t('No')]).slice(0, 8);
  const st = liveOf(b.id, () => opts.map(() => 0));
  const e = mk('sl-tally');
  const draw = () => {
    const max = Math.max(1, ...st);
    e.innerHTML = opts.map((o, i) => `<div class="sl-tally-row"><span class="sl-tally-label">${esc(o)}</span>
      <span class="sl-tally-bar"><i style="width:${(st[i] / max) * 100}%"></i></span><b class="sl-tally-n">${st[i] || 0}</b>
      <button type="button" data-d="-1" data-i="${i}" aria-label="${esc(t('One less for {}', o))}">−</button><button type="button" data-d="1" data-i="${i}" aria-label="${esc(t('One more for {}', o))}">+</button></div>`).join('')
      + `<div class="sl-cl-btns"><button type="button" data-d="0" class="ghost">${esc(t('Clear'))}</button></div>`;
  };
  e.addEventListener('pointerup', stop);
  e.addEventListener('click', ev => {
    const btn = ev.target.closest('[data-d]');
    if (!btn) return;
    ev.stopPropagation();
    const d = +btn.dataset.d;
    if (!d) st.fill(0); else st[+btn.dataset.i] = Math.max(0, (st[+btn.dataset.i] || 0) + d);
    draw();
  });
  draw();
  return e;
}

function gameEl(b) {
  const cats = (b.cats || []).slice(0, 6), step = b.step || 100;
  const rows = Math.max(0, ...cats.map(c => c.items.length));
  const st = liveOf(b.id, () => ({ used: new Set(), scores: [0, 0, 0] }));
  const e = mk('sl-game');
  const draw = () => {
    e.innerHTML = `<div class="sl-game-grid" style="grid-template-columns:repeat(${Math.max(1, cats.length)}, 1fr)">
      ${cats.map(c => `<div class="sl-game-cat">${esc(c.name)}</div>`).join('')}
      ${Array.from({ length: rows }, (_, r) => cats.map((c, ci) => { const it = c.items[r]; const k = ci + ':' + r; return it ? `<button type="button" class="sl-game-tile${st.used.has(k) ? ' used' : ''}" data-k="${k}">${st.used.has(k) ? '' : step * (r + 1)}</button>` : '<span></span>'; }).join('')).join('')}
    </div>
    <div class="sl-game-scores">${st.scores.map((s, i) => `<span class="sl-game-team">${esc(t('Team {}', i + 1))} <b>${s}</b>
      <button type="button" data-team="${i}" data-d="-1" aria-label="${esc(t('Take {} points from team {}', step, i + 1))}">−</button><button type="button" data-team="${i}" data-d="1" aria-label="${esc(t('Give {} points to team {}', step, i + 1))}">+</button></span>`).join('')}</div>`;
  };
  const open = k => {
    const [ci, r] = k.split(':').map(Number), it = cats[ci].items[r];
    const ov = mk('sl-game-q', `<p class="sl-game-qcat">${esc(cats[ci].name)} · ${step * (r + 1)}</p><p class="sl-game-qtext">${esc(it.q)}</p>
      <p class="sl-game-a" hidden>${esc(it.a)}</p><div class="sl-cl-btns"><button type="button" data-q="show">${esc(t('Show the answer'))}</button><button type="button" data-q="close" class="ghost">${esc(t('Back to the board'))}</button></div>`);
    ov.addEventListener('click', ev => {
      const q = ev.target.closest('[data-q]')?.dataset.q;
      ev.stopPropagation();
      if (q === 'show') { ov.querySelector('.sl-game-a').hidden = false; ev.target.closest('button').hidden = true; }
      if (q === 'close') { st.used.add(k); ov.remove(); draw(); }
    });
    e.append(ov);
  };
  e.addEventListener('pointerup', stop);
  e.addEventListener('click', ev => {
    const tile = ev.target.closest('[data-k]');
    if (tile && !tile.classList.contains('used')) { ev.stopPropagation(); open(tile.dataset.k); return; }
    const sc = ev.target.closest('[data-team]');
    if (sc) { ev.stopPropagation(); st.scores[+sc.dataset.team] += +sc.dataset.d * step; draw(); }
  });
  draw();
  return e;
}

function cardsEl(b) {
  const cards = (b.cards || []).filter(c => c.front || c.back);
  const st = liveOf(b.id, () => ({ i: 0, flip: false, order: cards.map((_, i) => i) }));
  const e = mk('sl-cards');
  const draw = () => {
    if (!cards.length) { e.innerHTML = `<p>${esc(t('No cards yet'))}</p>`; return; }
    const c = cards[st.order[st.i]] || cards[0];
    e.innerHTML = `<button type="button" class="sl-card-face${st.flip ? ' back' : ''}" data-f="flip" aria-label="${esc(st.flip ? t('Show the front') : t('Show the back'))}"><span class="sl-card-side">${esc(st.flip ? t('Back') : t('Front'))}</span><span class="sl-card-text">${esc(st.flip ? c.back : c.front)}</span></button>
      <div class="sl-cl-btns"><button type="button" data-f="prev" aria-label="${esc(t('Previous card'))}"><svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button><span class="sl-cards-n">${st.i + 1} / ${cards.length}</span><button type="button" data-f="next" aria-label="${esc(t('Next card'))}"><svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button><button type="button" data-f="shuffle" class="ghost">${esc(t('Shuffle'))}</button></div>`;
  };
  e.addEventListener('pointerup', stop);
  e.addEventListener('click', ev => {
    const f = ev.target.closest('[data-f]')?.dataset.f;
    if (!f) return;
    ev.stopPropagation();
    if (f === 'flip') st.flip = !st.flip;
    if (f === 'next') { st.i = (st.i + 1) % cards.length; st.flip = false; }
    if (f === 'prev') { st.i = (st.i - 1 + cards.length) % cards.length; st.flip = false; }
    if (f === 'shuffle') { st.order.sort(() => Math.random() - 0.5); st.i = 0; st.flip = false; }
    draw();
  });
  draw();
  return e;
}

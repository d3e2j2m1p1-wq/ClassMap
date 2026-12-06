// ═══════════════════════════════════════════════
//  Seating charts, in small: the app's Assign screen with a sample class.
//  Drag a name onto a seat (or tap a name, then a seat), Auto-Assign mixes every pair,
//  Clear empties the room. "Keep going" carries this class into the real app (cm-handoff,
//  the same way the old "Try it" did). Nothing is saved or sent anywhere.
// ═══════════════════════════════════════════════
import { lang, onLang } from '../shell.js';
import { terms } from '../terms.js';

const PEOPLE = [
  ['Lucas', 'LD', 'b'], ['Chloe', 'CN', 'g'], ['Ava', 'AV', 'g'], ['Liam', 'LB', 'b'],
  ['Noah', 'NC', 'b'], ['Emma', 'EW', 'g'], ['Leo', 'LH', 'b'], ['Olivia', 'OY', 'g'],
  ['Samuel', 'SK', 'b'], ['Sofia', 'SS', 'g'], ['Mateo', 'MF', 'b'], ['Mia', 'MT', 'g'],
  ['Ethan', 'EE', 'b'], ['Camila', 'CP', 'g'], ['Grace', 'GL', 'g'], ['Owen', 'OJ', 'b'],
];
const TABLES = [[27, 36], [73, 36], [27, 78], [73, 78]];
const SEATS = [[10, 8], [66, 8], [10, 66], [66, 66]];
// the app's line icons (src/ui/icons.js), small
const IC = {
  bolt: '<path d="M13 2.5L4.5 13.5h6.5l-1 8 8.5-11h-6.5z"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  print: '<path d="M6.5 9V3.5h11V9"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6.5 14h11v6.5h-11z"/>',
  present: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M10 8.2l5 2.8-5 2.8z" fill="currentColor"/><path d="M8.5 21h7M12 17v4"/>',
  send: '<path d="M12 15V4M7 9l5-5 5 5"/><path d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="M21 15.5l-4.8-4.8L7 20"/>',
};
const ic = (n, s = 14) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const T = {
  en: { cls: 'Sample class', roster: 'Roster', rules: 'Rules', layout: 'Layout', assign: 'Assign', auto: 'Auto-Assign', clear: 'Clear Assignments', pic: 'Save as picture', seated: 'Seated', empty: 'Empty', unplaced: 'Unplaced students', all: 'All students placed!', hint: 'Tap a name, then tap a seat — or drag it.', board: 'Board', emptySeat: 'Empty seat' },
  es: { cls: 'Clase de ejemplo', roster: 'Nombres', rules: 'Reglas', layout: 'Diseño', assign: 'Asignar', auto: 'Asignar automáticamente', clear: 'Quitar asignaciones', pic: 'Guardar como imagen', seated: 'Sentados', empty: 'Libres', unplaced: 'Alumnos sin asiento', all: '¡Todos tienen asiento!', hint: 'Toca un nombre y luego un asiento, o arrástralo.', board: 'Pizarra', emptySeat: 'Asiento libre' },
};

export function mountSeating(root, { tutorial = false } = {}) {
  let seats = PEOPLE.slice(0, 14).map((_, i) => i).concat([null, null]);
  let sel = null, drag = null, tutorTimers = [], touched = false;
  root.classList.add('dm', 'dm-seat');
  // in the visitor's words for lists and people (Make it yours)
  const tx = () => Object.fromEntries(Object.entries(T[lang()]).map(([k, v]) => [k, typeof v === 'string' ? terms(v, lang()) : v]));

  function chip(i, cls) {
    const [name, ini, kind] = PEOPLE[i];
    return `<button type="button" class="ds-chip ${cls} ${kind}${sel && sel.id === i ? ' sel' : ''}" data-person="${i}" aria-label="${name}"><b>${ini}</b>${cls === 'in-seat' ? `<small>${name}</small>` : ''}</button>`;
  }
  function render() {
    const t = tx(), placed = seats.filter(v => v !== null);
    const tray = PEOPLE.map((_, i) => i).filter(i => !placed.includes(i));
    root.innerHTML = `
      <div class="ds-top"><img src="/art/wren.webp" width="804" height="728" alt=""><b>ClassMap</b><i></i><span>${t.cls}</span>
        <div class="ds-tabs" aria-hidden="true"><span>${t.roster}</span><span>${t.rules}</span><span>${t.layout}</span><span class="on">${t.assign}</span></div>
        <div class="ds-icons" aria-hidden="true"><i>${ic('undo')}</i><i>${ic('print')}</i><i>${ic('present')}</i><i>${ic('send')}</i></div></div>
      <div class="ds-body">
        <div class="ds-panel">
          <div class="ds-ph">${ic('bolt')}${t.auto}</div>
          <button type="button" class="ds-auto" data-act="auto">${ic('bolt')}${t.auto}</button>
          <button type="button" class="ds-clear" data-act="clear">${t.clear}</button>
          <div class="ds-pills"><span>${t.seated} ${placed.length}/16</span><span>${t.empty} ${16 - placed.length}</span></div>
          <div class="ds-label">${t.unplaced}</div>
          <div class="ds-tray" data-tray>${tray.map(i => chip(i, 'in-tray')).join('') || `<span class="ds-all">${t.all}</span>`}</div>
          <p class="ds-hint">${t.hint}</p>
          <span class="ds-pic" aria-hidden="true">${ic('image')}${t.pic}</span>
        </div>
        <div class="ds-room">
          <div class="ds-board">▲ ${t.board}</div>
          ${TABLES.map(([x, y], ti) => `<div class="ds-table" style="left:${x}%;top:${y}%"><i class="ra"></i><i class="rb"></i><em class="la">A</em><em class="lb">B</em>${
            SEATS.map(([sx, sy], k) => { const i = ti * 4 + k, who = seats[i];
              return `<div class="ds-seat" data-seat="${i}" style="left:${sx}px;top:${sy}px">${who === null ? `<button type="button" class="ds-free" data-free="${i}" aria-label="${t.emptySeat}">+</button>` : chip(who, 'in-seat')}</div>`; }).join('')}</div>`).join('')}
        </div>
      </div>
      <div class="ds-ghost" hidden></div><div class="ds-cursor" hidden><div class="ds-carry"></div><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3l14 7-6 2-2 6z" fill="#fff" stroke="#2B1D1A" stroke-width="1.8" stroke-linejoin="round"/></svg></div>`;
  }
  function wobble(list, step = 0) {
    requestAnimationFrame(() => list.forEach((i, k) => root.querySelector(`[data-seat="${i}"]`)?.animate?.(
      [{ transform: 'scale(1,1)' }, { transform: 'scale(1.2,0.82)' }, { transform: 'scale(0.9,1.12)' }, { transform: 'scale(1.04,0.97)' }, { transform: 'scale(1,1)' }],
      { duration: 560, delay: k * step, easing: 'cubic-bezier(.2,.9,.3,1.2)' })));
  }
  function moveTo(id, from, target) {
    if (target === 'tray') { if (typeof from === 'number') seats[from] = null; }
    else {
      const occ = seats[target];
      if (occ === id) return;
      if (typeof from === 'number') seats[from] = occ;
      seats[target] = id;
    }
    sel = null; render();
    if (target !== 'tray') wobble([target]);
  }
  function stopTutor() { touched = true; tutorTimers.forEach(clearTimeout); tutorTimers = []; const c = root.querySelector('.ds-cursor'); if (c) c.hidden = true; }
  function autoAssign() {
    const ids = PEOPLE.map((_, i) => i).sort(() => Math.random() - 0.5);
    const g = ids.filter(i => PEOPLE[i][2] === 'g'), b = ids.filter(i => PEOPLE[i][2] === 'b'), mixed = [];
    while (g.length || b.length) { if (b.length) mixed.push(b.shift()); if (g.length) mixed.push(g.shift()); }
    const order = [0, 1, 3, 2];            // each pair (A on top, B below) gets one of each
    seats = new Array(16).fill(null);
    mixed.forEach((id, k) => { seats[Math.floor(k / 4) * 4 + order[k % 4]] = id; });
    sel = null; render(); wobble([...Array(16).keys()], 35);
  }

  // ── pointer: drag a name, or tap it ──
  root.addEventListener('pointerdown', e => {
    const c = e.target.closest('[data-person]'); if (!c) return;
    e.preventDefault(); stopTutor();
    const seat = c.closest('[data-seat]');
    drag = { id: +c.dataset.person, from: seat ? +seat.dataset.seat : 'tray', sx: e.clientX, sy: e.clientY, moved: false, el: c };
  });
  const onMove = e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
    const g = root.querySelector('.ds-ghost'), r = root.getBoundingClientRect();
    if (!drag.moved) { drag.moved = true; const [, ini, kind] = PEOPLE[drag.id]; g.className = 'ds-ghost ' + kind; g.textContent = ini; g.hidden = false; drag.el.style.opacity = 0.3; }
    g.style.left = (e.clientX - r.left) + 'px'; g.style.top = (e.clientY - r.top) + 'px';
  };
  const onUp = e => {
    if (!drag) return;
    const d = drag; drag = null;
    root.querySelector('.ds-ghost').hidden = true;
    if (!d.moved) {
      if (sel && sel.id !== d.id && typeof d.from === 'number') { moveTo(sel.id, sel.from, d.from); return; }
      sel = sel && sel.id === d.id ? null : { id: d.id, from: d.from }; render(); return;
    }
    const els = document.elementsFromPoint(e.clientX, e.clientY);
    const seat = els.find(el => el.dataset?.seat !== undefined && root.contains(el));
    const tray = els.find(el => el.dataset?.tray !== undefined && root.contains(el));
    if (seat) moveTo(d.id, d.from, +seat.dataset.seat);
    else if (tray && d.from !== 'tray') moveTo(d.id, d.from, 'tray');
    else render();
  };
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onUp);
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act === 'auto') { stopTutor(); autoAssign(); }
    else if (b.dataset.act === 'clear') { stopTutor(); seats = new Array(16).fill(null); sel = null; render(); }
    else if (b.dataset.free !== undefined && sel) { stopTutor(); moveTo(sel.id, sel.from, +b.dataset.free); }
    else if (b.dataset.person !== undefined && e.detail === 0) {
      // keyboard: Enter on a name picks it, Enter on another name's seat swaps them
      stopTutor();
      const id = +b.dataset.person, seat = b.closest('[data-seat]'), from = seat ? +seat.dataset.seat : 'tray';
      if (sel && sel.id !== id && typeof from === 'number') moveTo(sel.id, sel.from, from);
      else { sel = sel && sel.id === id ? null : { id, from }; render(); root.querySelector(`[data-person="${id}"]`)?.focus(); }
    }
  });

  // ── the ghost cursor shows the trick once (first time the card is in view) ──
  function runTutor() {
    if (touched) return;
    const id = PEOPLE.map((_, i) => i).find(i => !seats.includes(i)), target = seats.indexOf(null);
    const chipEl = root.querySelector(`[data-person="${id}"]`), seatEl = root.querySelector(`[data-seat="${target}"]`), cur = root.querySelector('.ds-cursor');
    if (id === undefined || target < 0 || !chipEl || !seatEl) return;
    try { sessionStorage.setItem('cm-seat-tutor', '1'); } catch { /* private mode */ }
    const R = root.getBoundingClientRect(), a = chipEl.getBoundingClientRect(), b = seatEl.getBoundingClientRect();
    const at = (x, y, ms) => { cur.style.transition = ms ? `left ${ms}ms cubic-bezier(.5,0,.3,1), top ${ms}ms cubic-bezier(.5,0,.3,1)` : 'none'; cur.style.left = x + 'px'; cur.style.top = y + 'px'; };
    const fx = a.left - R.left + a.width / 2, fy = a.top - R.top + a.height / 2;
    const carry = cur.querySelector('.ds-carry');
    carry.hidden = true; carry.className = 'ds-carry ' + PEOPLE[id][2]; carry.textContent = PEOPLE[id][1];
    at(fx + 40, fy + 30, 0); cur.hidden = false;
    const T2 = (ms, fn) => tutorTimers.push(setTimeout(fn, ms));
    T2(60, () => at(fx, fy, 600));
    T2(800, () => { carry.hidden = false; chipEl.style.opacity = 0.3; });
    T2(1000, () => at(b.left - R.left + b.width / 2, b.top - R.top + b.height / 2, 1000));
    T2(2100, () => { cur.hidden = true; moveTo(id, 'tray', target); });
  }
  let io = null;
  let seen = false; try { seen = sessionStorage.getItem('cm-seat-tutor') === '1'; } catch { /* private mode */ }
  if (tutorial && !seen && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.calm !== '1') {
    io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); tutorTimers.push(setTimeout(runTutor, 700)); } }, { threshold: 0.6 });
    io.observe(root);
  }

  const off = onLang(render);
  const onTerms = () => render();
  addEventListener('cm-terms', onTerms);   // new words picked in Make it yours
  render();
  return {
    // the class as it is now, for "Keep going in Seating charts"
    names: () => PEOPLE.map(p => p[0]),
    destroy() { off(); removeEventListener('cm-terms', onTerms); io?.disconnect(); tutorTimers.forEach(clearTimeout); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); },
  };
}

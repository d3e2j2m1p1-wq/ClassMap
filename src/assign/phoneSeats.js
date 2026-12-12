// ═══════════════════════════════════════════════
//  Seating someone on a phone, without tiny targets (the phone kit's sheets, src/site/phone)
//  · Tap a seated person → a sheet with their name: tap any seat in the room to move them
//    (or someone to swap), or pick a table with an empty seat from the list; Unseat; Pin.
//    The sheet leaves the room usable, so the tap on a seat works while it is open.
//  · Tap an empty seat (nobody picked) → "Who sits here?": the people not seated yet, then
//    everyone else (they move here).
//  Dragging still works the same. On a computer nothing here runs.
// ═══════════════════════════════════════════════
import { store } from '../core/store.js';
import { esc, state } from '../core/state.js';
import { isPhone, openSheet } from '../site/phone/index.js';
import { getAllSeats } from './seats.js';
import { placeStudent, togglePin, unseatStudent } from './interactions.js';
import { renderAssignPanel } from './panel.js';

let open = null;   // { seatId, sheet }

const person = id => state.students.find(s => s.id === id);

// Tables in reading order (top row first, left to right), named as the teacher named them
function tableNames() {
  const tables = state.layoutItems.filter(i => i.type === 'table')
    .map(i => ({ i, cy: i.y, cx: i.x }))
    .sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  const rows = [];
  tables.forEach(t => { const r = rows.at(-1); if (r && Math.abs(t.cy - r[0].cy) < 60) r.push(t); else rows.push([t]); });
  const names = new Map();
  let n = 0;
  rows.forEach(r => r.sort((a, b) => a.cx - b.cx).forEach(t => { n++; names.set(t.i.id, t.i.label || `Table ${n}`); }));
  return names;
}
// Where a seat is, in words: "Table 2", or "Single seat"
function placeOf(seat, names) { return seat.tableId ? names.get(seat.tableId) : 'Single seat'; }

// Tables (and single seats) with room, in reading order: [{ label, seats: [seatId…] }]
function emptyByTable() {
  const names = tableNames();
  const groups = new Map();
  getAllSeats().filter(s => !state.assignments[s.seatId]).forEach(s => {
    const key = s.tableId || 'single';
    if (!groups.has(key)) groups.set(key, { label: placeOf(s, names), order: s.tableId ? [...names.keys()].indexOf(s.tableId) : 1e6, seats: [] });
    groups.get(key).seats.push(s.seatId);
  });
  return [...groups.values()].sort((a, b) => a.order - b.order);
}

function close(quick = true) { if (open) { const o = open; open = null; o.sheet.close(quick); } }

function seatSheetBody(seatId) {
  const st = person(state.assignments[seatId]);
  const pinned = (state.pins || []).includes(st.id);
  const free = emptyByTable();
  return `<p class="ph-sheet-hint">Tap a seat in the room to move them there, or tap someone to swap.</p>
    <div class="ph-sheet-actions">
      <button type="button" class="ph-btn" data-act="unseat">Unseat</button>
      <button type="button" class="ph-btn" data-act="pin">${pinned ? 'Unpin' : '📌 Pin'}</button>
    </div>
    ${free.length ? `<p class="ph-row-group">Empty seats</p>${free.map((g, i) => `<button type="button" class="ph-row" data-free="${i}"><span>${esc(g.label)}</span><small>${g.seats.length === 1 ? '1 empty' : `${g.seats.length} empty`}</small></button>`).join('')}` : ''}`;
}

function openSeatSheet(seatId) {
  const st = person(state.assignments[seatId]);
  if (!st) return;
  close();
  const sheet = openSheet({ title: st.name, modal: false, className: 'ph-seat-sheet', onClose: () => {
    if (open?.seatId === seatId) open = null;
    if (store.selectedSeatId === seatId) { store.selectedSeatId = null; renderAssignPanel(); }
  } });
  sheet.el.querySelector('.ph-sheet-title').setAttribute('data-no-i18n', '');
  open = { seatId, sheet };
  wire(seatId);
}
function wire(seatId) {
  const { body } = open.sheet;
  const st = person(state.assignments[seatId]);
  body.innerHTML = seatSheetBody(seatId);
  const free = emptyByTable();
  body.querySelector('[data-act=unseat]').onclick = () => { close(); unseatStudent(seatId); };
  body.querySelector('[data-act=pin]').onclick = () => togglePin(st.id);
  body.querySelectorAll('[data-free]').forEach(b => { b.onclick = () => { const g = free[+b.dataset.free]; close(); placeStudent(st.id, g.seats[0]); }; });
}

function openWhoSheet(seatId) {
  close();
  const names = tableNames();
  const seatOf = {};
  getAllSeats().forEach(s => { const id = state.assignments[s.seatId]; if (id) seatOf[id] = s; });
  const byName = (a, b) => a.name.localeCompare(b.name);
  const waiting = state.students.filter(s => !seatOf[s.id]).sort(byName);
  const seated = state.students.filter(s => seatOf[s.id]).sort(byName);
  const row = s => `<button type="button" class="ph-row" data-id="${esc(s.id)}"><span data-no-i18n>${esc(s.name)}</span>${seatOf[s.id] ? `<small>${esc(placeOf(seatOf[s.id], names))}</small>` : ''}</button>`;
  const html = (waiting.length ? `<p class="ph-row-group">Not seated yet</p>${waiting.map(row).join('')}` : '<p class="ph-sheet-hint">Everyone is seated.</p>')
    + (seated.length ? `<p class="ph-row-group">Move here</p>${seated.map(row).join('')}` : '');
  const sheet = openSheet({ title: 'Who sits here?', content: html, modal: true, snap: waiting.length + seated.length > 6 ? 'half' : 'auto' });
  sheet.body.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => { sheet.close(true); placeStudent(b.dataset.id, seatId); }; });
}

// panel.js asks first: true = the phone handled this tap
export function phoneSeatTap(seatId) {
  if (!isPhone()) return false;
  if (state.assignments[seatId]) {
    // a second tap on the same person puts the sheet away
    if (store.selectedSeatId === seatId) { close(); store.selectedSeatId = null; renderAssignPanel(); return true; }
    // someone picked in the room: tapping another person swaps the two, as the sheet says
    if (store.selectedSeatId && state.assignments[store.selectedSeatId]) { const who = state.assignments[store.selectedSeatId]; close(); placeStudent(who, seatId); return true; }
    if (store.selectedStudentId) return false;     // someone from the list: they take this seat, as before
    store.selectedSeatId = seatId; store.selectedStudentId = null;
    renderAssignPanel();
    openSeatSheet(seatId);
    return true;
  }
  if (store.selectedStudentId || store.selectedSeatId) return false;       // someone is waiting: the tap seats them
  openWhoSheet(seatId);
  return true;
}

// After each redraw of the room: the sheet follows (closes when its person moved, refreshes Pin)
export function afterAssignRender() {
  if (!open) return;
  if (store.selectedSeatId !== open.seatId || !state.assignments[open.seatId]) close();
  else wire(open.seatId);
}

export function initPhoneSeats() {
  // switching tabs or going home puts the sheet away
  document.addEventListener('click', e => { if (e.target.closest('.tab-btn, .hb-home')) close(); }, true);
}

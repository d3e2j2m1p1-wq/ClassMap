// ═══════════════════════════════════════════════
//  A small drawing of a saved chart's room for its card on the home page:
//  walls, the board, tables and seats (filled when someone sits there). Colours come from CSS.
// ═══════════════════════════════════════════════
import { getAllSeats } from '../assign/seats.js';
import { tableBBox } from '../layout/tables.js';
import { fixtureSize } from '../layout/fixtures.js';
import { roomPoints } from '../layout/roomShape.js';

const SEAT = 52;
const n = v => Math.round(v * 10) / 10;

export function chartPreview(data) {
  const items = data?.layoutItems || [];
  if (!items.some(i => i.type === 'table' || i.type === 'seat')) return '<div class="cp-empty" aria-hidden="true"></div>';
  const taken = new Set(Object.keys(data.assignments || {}));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  const parts = [];
  const rot = (it, w, h) => it.rotation ? ` transform="rotate(${it.rotation} ${n(it.x + w / 2)} ${n(it.y + h / 2)})"` : '';
  const corners = (it, w, h) => {
    const a = (it.rotation || 0) * Math.PI / 180, cx = it.x + w / 2, cy = it.y + h / 2, c = Math.cos(a), s = Math.sin(a);
    [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].forEach(([dx, dy]) => grow(cx + dx * c - dy * s, cy + dx * s + dy * c));
  };

  for (const it of items) {
    if (it.type === 'room') {
      const pts = roomPoints(it);
      pts.forEach(([x, y]) => grow(x, y));
      parts.unshift(`<polygon class="cp-room" points="${pts.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}"/>`);
    } else if (it.type === 'table') {
      const { w, h } = tableBBox(it);
      corners(it, w, h);
      parts.push(`<rect class="cp-table" x="${n(it.x)}" y="${n(it.y)}" width="${n(w)}" height="${n(h)}" rx="10"${rot(it, w, h)}/>`);
    } else if (it.type !== 'seat' && it.type !== 'outlet') {
      const [w, h] = fixtureSize(it);
      if (!w || !h) continue;
      corners(it, w, h);
      parts.push(`<rect class="cp-${it.type}" x="${n(it.x)}" y="${n(it.y)}" width="${n(w)}" height="${n(h)}" rx="4"${rot(it, w, h)}/>`);
    }
  }
  for (const s of getAllSeats(items)) {
    grow(s.x, s.y); grow(s.x + SEAT, s.y + SEAT);
    parts.push(`<circle class="cp-seat${taken.has(s.seatId) ? ' on' : ''}" cx="${n(s.x + SEAT / 2)}" cy="${n(s.y + SEAT / 2)}" r="19"/>`);
  }
  const pad = 24, w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2;
  return `<svg class="cp" viewBox="${n(x0 - pad)} ${n(y0 - pad)} ${n(w)} ${n(h)}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">${parts.join('')}</svg>`;
}

// ═══════════════════════════════════════════════
//  A seating chart as a drawing (SVG), with the same geometry as the seating app.
//  Shared by Slides (the live seating chart block) and the catalog (a chart as a picture).
//    seatingSVG(chart, list, labels)              classes for the page's own styles (Slides)
//    seatingSVG(chart, list, labels, { inline })  colours written in, so it stands alone as a picture
//  labels: { board, teacher, door, aria, absent: Set of ids drawn faded }
// ═══════════════════════════════════════════════
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SEAT = 52, PAD = 14;
const FIX = { board: [148, 28], teacher: [48, 48], door: [56, 16], window: [112, 14], outlet: [24, 24], zone: [168, 112], room: [840, 560] };
function tableBox(item) {
  if (!item.seatPositions?.length) return { w: 110, h: 90 };
  let mx = 0, my = 0;
  item.seatPositions.forEach(p => { mx = Math.max(mx, p.x + SEAT); my = Math.max(my, p.y + SEAT); });
  return { w: mx + PAD, h: my + PAD };
}
// Short names that are still unique: "Mia", or "Mia R." when there are two Mias
export function shortNames(people) {
  const first = s => String(s.name || '').trim().split(/\s+/)[0] || '?';
  const count = new Map();
  people.forEach(s => count.set(first(s), (count.get(first(s)) || 0) + 1));
  return new Map(people.map(s => { const f = first(s), rest = String(s.name || '').trim().split(/\s+/).slice(1).join(' '); return [s.id, count.get(f) > 1 && rest ? `${f} ${rest[0]}.` : f]; }));
}

// The colours of a stand-alone picture: ClassMap's paper and teal
const INK = '#2b2118', RULE = '#9c8b78', CARD = '#fffaf0', BG = '#ffffff', ACCENT = '#0e8a9e', FONT = 'Nunito, Arial, sans-serif';
const STYLE = {
  room: `fill="none" stroke="${RULE}" stroke-width="4"`,
  table: `fill="${CARD}" stroke="${RULE}" stroke-width="2"`,
  fixture: `fill="${RULE}" opacity="0.8"`,
  zone: `fill="${RULE}" opacity="0.3"`,
  seat: `fill="${BG}" stroke="${RULE}" stroke-width="2"`,
  taken: `fill="${CARD}" stroke="${ACCENT}" stroke-width="2"`,
  text: `fill="${INK}" font-weight="800" font-family="${FONT}"`,
};

export function seatingSVG(chart, list, labels = {}, { inline = false } = {}) {
  const items = chart?.data?.layoutItems || [];
  const asg = chart?.data?.assignments || {};
  const names = shortNames(list?.students || []);
  const shapes = [], seats = [];
  for (const it of items) {
    if (it.type === 'seat') seats.push({ id: it.id, x: it.x, y: it.y, r: 0 });
    else if (it.type === 'table') {
      const bb = tableBox(it), cx = bb.w / 2, cy = bb.h / 2, th = (it.rotation || 0) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
      shapes.push({ kind: 'table', x: it.x, y: it.y, w: bb.w, h: bb.h, r: it.rotation || 0 });
      (it.seatPositions || []).forEach((p, i) => {
        const lx = p.x + SEAT / 2 - cx, ly = p.y + SEAT / 2 - cy;
        seats.push({ id: it.id + '_' + i, x: it.x + cx + lx * c - ly * s - SEAT / 2, y: it.y + cy + lx * s + ly * c - SEAT / 2, r: it.rotation || 0 });
      });
    } else if (FIX[it.type]) {
      const [w, h] = it.type === 'room' || it.type === 'zone' || it.w ? [it.w || FIX[it.type][0], it.h || FIX[it.type][1]] : FIX[it.type];
      shapes.push({ kind: it.type, x: it.x, y: it.y, w, h, r: it.rotation || 0, label: it.label });
    }
  }
  const xs = [...shapes.map(b => b.x), ...seats.map(b => b.x)], ys = [...shapes.map(b => b.y), ...seats.map(b => b.y)];
  const xe = [...shapes.map(b => b.x + b.w), ...seats.map(b => b.x + SEAT)], ye = [...shapes.map(b => b.y + b.h), ...seats.map(b => b.y + SEAT)];
  if (!xs.length) return '';
  const x0 = Math.min(...xs) - 16, y0 = Math.min(...ys) - 16, W = Math.max(...xe) - x0 + 16, H = Math.max(...ye) - y0 + 16;
  const rot = b => (b.r ? ` transform="rotate(${b.r} ${b.x + b.w / 2} ${b.y + b.h / 2})"` : '');
  const label = { board: labels.board || 'Board', teacher: labels.teacher || 'Teacher', door: labels.door || 'Door', window: '', outlet: '', zone: '' };
  const look = (kind, cls) => (inline ? STYLE[kind] : `class="${cls}"`);
  let out = inline ? `<rect x="${x0}" y="${y0}" width="${W}" height="${H}" fill="${BG}"/>` : '';
  for (const b of shapes.filter(s => s.kind === 'room')) out += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" ${look('room', 'sc-room')}${rot(b)}/>`;
  for (const b of shapes.filter(s => s.kind !== 'room')) {
    const kind = b.kind === 'table' ? 'table' : b.kind === 'zone' ? 'zone' : 'fixture';
    out += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.kind === 'table' ? 12 : 4}" ${look(kind, 'sc-' + b.kind)}${rot(b)}/>`;
    const l = b.kind === 'zone' ? b.label || '' : label[b.kind];
    // the label shrinks to fit its fixture (a teacher's desk is small; "Docente" or "Pizarra" must still fit)
    const fs = l ? Math.max(8, Math.min(14, (b.w - 6) / (l.length * 0.62))) : 0;
    if (l) out += `<text x="${b.x + b.w / 2}" y="${b.y + b.h / 2 + fs * 0.4}" text-anchor="middle" ${look('text', 'sc-label')} font-size="${fs.toFixed(1)}"${rot(b)}>${esc(l)}</text>`;
  }
  for (const s of seats) {
    const sid = asg[s.id], name = sid ? names.get(sid) : '', away = name && labels.absent?.has(sid);
    const seatLook = inline ? (name ? STYLE.taken : STYLE.seat) + (away ? ' stroke-dasharray="5 4" opacity="0.5"' : '') : `class="sc-seat${name ? ' taken' : ''}${away ? ' away' : ''}"`;
    out += `<g${s.r ? ` transform="rotate(${s.r} ${s.x + SEAT / 2} ${s.y + SEAT / 2})"` : ''}><rect x="${s.x + 2}" y="${s.y + 2}" width="${SEAT - 4}" height="${SEAT - 4}" rx="9" ${seatLook}/></g>`;
    if (name) {
      const nameLook = inline ? STYLE.text + (away ? ' opacity="0.45"' : '') : `class="sc-name${away ? ' away' : ''}"`;
      out += `<text x="${s.x + SEAT / 2}" y="${s.y + SEAT / 2 + 5}" text-anchor="middle" ${nameLook} font-size="${name.length > 7 ? 11 : 13}">${esc(name.length > 10 ? name.slice(0, 9) + '…' : name)}</text>`;
    }
  }
  const size = inline ? ` width="${Math.round(W)}" height="${Math.round(H)}"` : '';
  return `<svg viewBox="${x0} ${y0} ${W} ${H}"${size} class="sl-seating-svg" role="img" aria-label="${esc(labels.aria || 'Seating chart')}" xmlns="http://www.w3.org/2000/svg">${out}</svg>`;
}

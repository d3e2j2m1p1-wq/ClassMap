// ═══════════════════════════════════════════════
//  ClassMap Slides: the teacher's real classes, from ClassMap's seating charts on this device
//  (same site, so read straight from the browser's storage; nothing is copied into the deck
//  or sent anywhere). Used by the name picker and the seating chart slide.
//  Students marked absent today (Attendance in ClassMap) are skipped by the name picker.
// ═══════════════════════════════════════════════
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function readIDB() {
  return new Promise(resolve => {
    let req;
    try { req = indexedDB.open('classmap', 1); } catch { resolve(null); return; }
    req.onupgradeneeded = () => req.result.createObjectStore('kv');     // the same shape the seating app makes
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const q = db.transaction('kv').objectStore('kv').get('landingData');
        q.onsuccess = () => { db.close(); resolve(q.result || null); };
        q.onerror = () => { db.close(); resolve(null); };
      } catch { db.close(); resolve(null); }
    };
  });
}
// { classes: [{ id, name, color, students: [{ id, name }] }], charts: [...] }
export async function loadClassData() {
  let d = await readIDB();
  if (!d) { try { d = JSON.parse(localStorage.getItem('classmap_data') || 'null'); } catch { d = null; } }
  return { classes: Array.isArray(d?.classes) ? d.classes : [], charts: Array.isArray(d?.charts) ? d.charts : [] };
}
export const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
export function absentToday(classId) {
  try { return new Set(JSON.parse(localStorage.getItem('cm-att-' + classId) || '{}')[today()]?.absent || []); } catch { return new Set(); }
}
export const pickClass = (data, id) => data.classes.find(c => c.id === id) || data.classes[0] || null;
// Today's chart for a class, or its most recent one
export function todaysChart(data, classId) {
  const list = data.charts.filter(c => c.classId === classId);
  return list.find(c => c.date === today()) || list.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0] || null;
}

// ── Drawing a seating chart (the same geometry as the seating app) ──
const SEAT = 52, PAD = 14;
const FIX = { board: [148, 28], teacher: [48, 48], door: [56, 16], window: [112, 14], outlet: [24, 24], zone: [168, 112], room: [840, 560] };
function tableBox(item) {
  if (!item.seatPositions?.length) return { w: 110, h: 90 };
  let mx = 0, my = 0;
  item.seatPositions.forEach(p => { mx = Math.max(mx, p.x + SEAT); my = Math.max(my, p.y + SEAT); });
  return { w: mx + PAD, h: my + PAD };
}
// short names that are still unique: "Mia", or "Mia R." when there are two Mias
function shortNames(students) {
  const first = s => String(s.name || '').trim().split(/\s+/)[0] || '?';
  const count = new Map();
  students.forEach(s => count.set(first(s), (count.get(first(s)) || 0) + 1));
  return new Map(students.map(s => { const f = first(s), rest = String(s.name || '').trim().split(/\s+/).slice(1).join(' '); return [s.id, count.get(f) > 1 && rest ? `${f} ${rest[0]}.` : f]; }));
}
export function seatingSVG(chart, cls, labels = {}) {
  const items = chart?.data?.layoutItems || [];
  const asg = chart?.data?.assignments || {};
  const names = shortNames(cls?.students || []);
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
  let out = '';
  for (const b of shapes.filter(s => s.kind === 'room')) out += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" class="sc-room"${rot(b)}/>`;
  for (const b of shapes.filter(s => s.kind !== 'room')) {
    out += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.kind === 'table' ? 12 : 4}" class="sc-${b.kind}"${rot(b)}/>`;
    const l = b.kind === 'zone' ? b.label || '' : label[b.kind];
    // the label shrinks to fit its fixture (a teacher's desk is small; "Docente" or "Pizarra" must still fit)
    const fs = l ? Math.max(8, Math.min(14, (b.w - 6) / (l.length * 0.62))) : 0;
    if (l) out += `<text x="${b.x + b.w / 2}" y="${b.y + b.h / 2 + fs * 0.4}" text-anchor="middle" class="sc-label" font-size="${fs.toFixed(1)}"${rot(b)}>${esc(l)}</text>`;
  }
  for (const s of seats) {
    const sid = asg[s.id], name = sid ? names.get(sid) : '', away = name && labels.absent?.has(sid);
    out += `<g${s.r ? ` transform="rotate(${s.r} ${s.x + SEAT / 2} ${s.y + SEAT / 2})"` : ''}><rect x="${s.x + 2}" y="${s.y + 2}" width="${SEAT - 4}" height="${SEAT - 4}" rx="9" class="sc-seat${name ? ' taken' : ''}${away ? ' away' : ''}"/></g>`;
    if (name) out += `<text x="${s.x + SEAT / 2}" y="${s.y + SEAT / 2 + 5}" text-anchor="middle" class="sc-name${away ? ' away' : ''}" font-size="${name.length > 7 ? 11 : 13}">${esc(name.length > 10 ? name.slice(0, 9) + '…' : name)}</text>`;
  }
  return `<svg viewBox="${x0} ${y0} ${W} ${H}" class="sl-seating-svg" role="img" aria-label="${esc(labels.aria || 'Seating chart')}" xmlns="http://www.w3.org/2000/svg">${out}</svg>`;
}

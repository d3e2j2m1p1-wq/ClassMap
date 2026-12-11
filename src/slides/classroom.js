// ═══════════════════════════════════════════════
//  ClassMap Slides: the teacher's real classes, from ClassMap's seating charts on this device
//  (same site, so read straight from the browser's storage; nothing is copied into the deck
//  or sent anywhere). Used by the name picker and the seating chart slide.
//  Students marked absent today (Attendance in ClassMap) are skipped by the name picker.
// ═══════════════════════════════════════════════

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

// ── Drawing a seating chart: shared with the catalog (src/site/seatingdraw.js) ──
export { seatingSVG } from '../site/seatingdraw.js';

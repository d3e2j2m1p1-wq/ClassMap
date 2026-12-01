// ═══════════════════════════════════════════════
//  ClassMap Library: the teacher's classes, from ClassMap's seating charts on this device
//  (same site, so read straight from the browser's storage; nothing is copied or sent anywhere).
//  Checkouts and reading logs point at a class and a student, and keep the student's name too.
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
// [{ id, name, students: [{ id, name }] }]
export async function loadClasses() {
  let d = await readIDB();
  if (!d) { try { d = JSON.parse(localStorage.getItem('classmap_data') || 'null'); } catch { d = null; } }
  const classes = Array.isArray(d?.classes) ? d.classes : [];
  return classes.filter(c => c && c.id).map(c => ({
    id: String(c.id), name: String(c.name || ''),
    students: (Array.isArray(c.students) ? c.students : []).filter(s => s && s.id && String(s.name || '').trim()).map(s => ({ id: String(s.id), name: String(s.name).trim() })),
  }));
}

// Short names that are still unique in the class: "Mia", or "Mia R." when there are two Mias
export function shortNames(students) {
  const first = s => s.name.split(/\s+/)[0];
  const count = new Map();
  students.forEach(s => count.set(first(s), (count.get(first(s)) || 0) + 1));
  return new Map(students.map(s => {
    const f = first(s), rest = s.name.split(/\s+/).slice(1).join(' ');
    return [s.id, count.get(f) > 1 && rest ? `${f} ${rest[0]}.` : f];
  }));
}

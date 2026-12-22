// A year of fake notes for tests/notes-n3.spec.js ("done when": a calm home screen), made through the
// new Notes' own store: 52 weekly sub plans, 40 staff meetings, 30 other pages, 12 lists, two pinned.
window.__makeYear = async () => {
  const N = window.__notes, DAY = 864e5, now = Date.now();
  const names = [];
  for (let w = 0; w < 52; w++) names.push(['page', 'Sub plan', w * 7 + 1]);
  for (let w = 0; w < 40; w++) names.push(['page', 'Staff meeting notes', w * 9 + 3]);
  for (let i = 0; i < 30; i++) names.push(['page', ['Parent email ideas', 'Unit 4 plan', 'Field trip', 'Seating ideas', 'Book list', 'Bulletin board', 'Grant draft', 'Conference notes', 'Lab safety', 'Rubric draft'][i % 10] + (i >= 10 ? ' ' + Math.floor(i / 10 + 1) : ''), i * 12 + 5]);
  for (let i = 0; i < 12; i++) names.push(['list', ['Groceries', 'Classroom supplies', 'Party', 'Hardware store', 'Target run', 'Costco'][i % 6], i * 30 + 2]);
  for (const [kind, title, ago] of names) {
    const n = await N.createNote({ kind, title });
    const at = now - ago * DAY;
    await N.updateNote(n.id, { createdAt: at, updatedAt: at, openedAt: at, preview: kind === 'page' ? ['Period 2', 'Warm-up on the board'] : ['Milk', 'Eggs'], total: kind === 'list' ? 6 : 0, left: kind === 'list' ? (ago < 60 ? 3 : 0) : 0, text: title }, { touch: false });
  }
  const all = await N.listNotes();
  for (const t of ['Book list', 'Lab safety']) { const n = all.find(x => x.title === t); if (n) await N.updateNote(n.id, { pinned: true }, { touch: false }); }
  return all.length;
};

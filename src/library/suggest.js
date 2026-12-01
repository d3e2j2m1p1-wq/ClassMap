// ═══════════════════════════════════════════════
//  ClassMap Library: "Try next" for a student, by simple rules (no AI).
//    • books at the level the student has been reading lately (or one level up)
//    • books that classmates who read the same books as the student finished
//    • books in the genres the student finished
//    • not ones the student already read or has, and only ones with a copy on the shelf
//  Each suggestion says why, in plain words.
// ═══════════════════════════════════════════════
const key = (classId, studentId) => classId + '|' + studentId;

// levels in their natural order (A, B… or 300L, 450L… or Grade 2, Grade 3…)
export const levelOrder = levels => [...new Set(levels.filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

// → [{ book, reasons: [{ k, v }] }] best first; k: 'level' | 'levelUp' | 'readers' | 'genre'
export function suggestFor({ classId, studentId }, { books, loans, logs, available }, max = 5) {
  const me = key(classId, studentId);
  const byId = new Map(books.map(b => [b.id, b]));
  const mine = new Set([...loans.filter(l => key(l.classId, l.studentId) === me).map(l => l.bookId), ...logs.filter(g => key(g.classId, g.studentId) === me).map(g => g.bookId)].filter(Boolean));
  const finished = logs.filter(g => key(g.classId, g.studentId) === me && g.finished && byId.has(g.bookId)).sort((a, b) => b.date.localeCompare(a.date));
  // the level they've been reading: the most common among their last 5 books
  const recent = [...new Set([...finished.map(g => g.bookId), ...loans.filter(l => key(l.classId, l.studentId) === me).sort((a, b) => b.out - a.out).map(l => l.bookId)])].slice(0, 5).map(id => byId.get(id)).filter(Boolean);
  const tally = new Map();
  recent.forEach(b => b.level && tally.set(b.level, (tally.get(b.level) || 0) + 1));
  const level = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  const order = levelOrder(books.map(b => b.level));
  const up = level ? order[order.indexOf(level) + 1] || '' : '';
  // readers like them: classmates who finished a book they finished
  const myFinished = new Set(finished.map(g => g.bookId));
  const doneBy = new Map();      // reader → set of finished books
  for (const g of logs) if (g.finished && g.bookId) { const k = key(g.classId, g.studentId); if (k === me) continue; if (!doneBy.has(k)) doneBy.set(k, new Set()); doneBy.get(k).add(g.bookId); }
  const alike = [...doneBy.values()].filter(set => [...set].some(id => myFinished.has(id)));
  const genres = new Set(finished.flatMap(g => byId.get(g.bookId)?.genres || []));

  const out = [];
  for (const b of books) {
    if (mine.has(b.id) || available(b) < 1) continue;
    const reasons = [];
    let score = 0;
    if (level && b.level === level) { score += 3; reasons.push({ k: 'level', v: level }); }
    else if (up && b.level === up) { score += 2; reasons.push({ k: 'levelUp', v: up }); }
    const n = alike.filter(set => set.has(b.id)).length;
    if (n) {
      score += 2 * n;
      const shared = finished.find(g => alike.some(set => set.has(b.id) && set.has(g.bookId)));
      reasons.push({ k: 'readers', v: byId.get(shared?.bookId)?.title || '' });
    }
    const g = b.genres.find(x => genres.has(x));
    if (g) { score += 1; reasons.push({ k: 'genre', v: g }); }
    if (!score) continue;
    if (b.favorite) score += 0.5;
    out.push({ book: b, reasons, score });
  }
  return out.sort((a, b) => b.score - a.score || a.book.title.localeCompare(b.book.title)).slice(0, max);
}

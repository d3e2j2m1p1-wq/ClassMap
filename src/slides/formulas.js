// ═══════════════════════════════════════════════
//  ClassMap Slides 18: formulas in tables, like a small spreadsheet.
//    A cell that starts with "=" is worked out:  =B2+B3   =SUM(B2:B6)   =AVERAGE(B:B)   =IF(C2>=70,"Pass","Try again")
//  Cells are named like a spreadsheet: columns A, B, C… and rows 1, 2, 3… (the header row is row 1).
//  Spanish names work too (SUMA, PROMEDIO, SI…), and ";" can stand between the parts.
//  Everything is worked out here, on this device. Nothing is sent anywhere.
// ═══════════════════════════════════════════════

export const colName = c => { let s = ''; c++; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
const colIndex = s => [...s.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
export const cellName = (r, c) => colName(c) + (r + 1);
export const isFormula = v => typeof v === 'string' && /^=./.test(v.trim());

class Oops { constructor(code) { this.code = code; } }
const oops = code => { throw new Oops(code); };

// A typed value as a number ("1,200" → 1200, "45%" → 0.45, "$3.50" → 3.5); null when it isn't one
export function asNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const s = String(v ?? '').trim();
  if (!s || !/^[-+]?[$€£¥]?\s*[-+]?[\d.,\s]*\d[\d.,\s]*%?$/.test(s)) return null;
  const pct = s.endsWith('%');
  const n = parseFloat(s.replace(/[,\s$€£¥%]/g, ''));
  return Number.isFinite(n) ? (pct ? n / 100 : n) : null;
}

// ── Reading a formula ──
const TOKEN = /\s*(?:(\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)|("(?:[^"]|"")*")|(\$?[A-Za-z]{1,2}\$?\d+(?::\$?[A-Za-z]{1,2}\$?\d+)?|[A-Za-z]{1,2}:[A-Za-z]{1,2})(?![A-Za-z0-9_(])|([A-Za-zÀ-ÿ_][A-Za-zÀ-ÿ0-9_.]*)|(<=|>=|<>|[-+*/^&%(),;<>=:]))/y;
function tokens(src) {
  if (/#REF!/i.test(src.replace(/"(?:[^"]|"")*"/g, ''))) oops('#REF!');
  const out = []; let i = 0;
  while (i < src.length) {
    TOKEN.lastIndex = i;
    const m = TOKEN.exec(src);
    if (!m) { if (src.slice(i).trim()) oops('#ERROR!'); break; }
    i = TOKEN.lastIndex;
    if (m[1] != null) out.push({ t: 'num', v: +m[1] });
    else if (m[2] != null) out.push({ t: 'str', v: m[2].slice(1, -1).replace(/""/g, '"') });
    else if (m[3] != null) out.push({ t: 'ref', v: m[3].replace(/\$/g, '').toUpperCase() });
    else if (m[4] != null) out.push({ t: 'name', v: m[4].toUpperCase() });
    else out.push({ t: 'op', v: m[5] === ';' ? ',' : m[5] });
  }
  return out;
}

// Function names, with their Spanish twins
const FN = {
  SUM: a => nums(a).reduce((s, n) => s + n, 0),
  AVERAGE: a => { const n = nums(a); return n.length ? n.reduce((s, x) => s + x, 0) / n.length : oops('#DIV/0!'); },
  MIN: a => { const n = nums(a); return n.length ? Math.min(...n) : 0; },
  MAX: a => { const n = nums(a); return n.length ? Math.max(...n) : 0; },
  COUNT: a => nums(a).length,
  COUNTA: a => a.flat().filter(v => v !== '' && v != null).length,
  MEDIAN: a => { const n = nums(a).sort((x, y) => x - y); if (!n.length) oops('#NUM!'); const h = n.length >> 1; return n.length % 2 ? n[h] : (n[h - 1] + n[h]) / 2; },
  PRODUCT: a => nums(a).reduce((s, n) => s * n, 1),
  ROUND: a => { const k = 10 ** Math.round(one(a[1] ?? 0)); return Math.round(one(a[0]) * k) / k; },
  ABS: a => Math.abs(one(a[0])),
  SQRT: a => { const n = one(a[0]); return n < 0 ? oops('#NUM!') : Math.sqrt(n); },
  IF: a => (truthy(a[0]) ? a[1] ?? true : a[2] ?? false),
  AND: a => a.flat().every(truthy),
  OR: a => a.flat().some(truthy),
  NOT: a => !truthy(a[0]),
  CONCAT: a => a.flat().map(text).join(''),
};
const ALIAS = { AVG: 'AVERAGE', MEAN: 'AVERAGE', SUMA: 'SUM', PROMEDIO: 'AVERAGE', MÍN: 'MIN', MÁX: 'MAX', CONTAR: 'COUNT', CONTARA: 'COUNTA', MEDIANA: 'MEDIAN', PRODUCTO: 'PRODUCT', REDONDEAR: 'ROUND', RAIZ: 'SQRT', RAÍZ: 'SQRT', SI: 'IF', Y: 'AND', O: 'OR', NO: 'NOT', CONCATENAR: 'CONCAT', CONCATENATE: 'CONCAT' };
export const FUNCTION_NAMES = Object.keys(FN);

// the numbers in the arguments (ranges skip words and blanks; a number typed straight in counts)
const nums = a => a.flatMap(v => (Array.isArray(v) ? v.map(x => (typeof x === 'number' ? x : asNumber(x))).filter(x => x != null) : [one(v)]));
function one(v) {
  if (Array.isArray(v)) { if (v.length !== 1) oops('#VALUE!'); v = v[0]; }
  if (v === '' || v == null) return 0;
  const n = asNumber(v);
  return n == null ? oops('#VALUE!') : n;
}
const truthy = v => (Array.isArray(v) ? truthy(v[0]) : typeof v === 'string' ? (asNumber(v) != null ? asNumber(v) !== 0 : /^(true|verdadero)$/i.test(v)) : !!v);
const text = v => (Array.isArray(v) ? text(v[0]) : typeof v === 'number' ? show(v) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v ?? ''));

// ── Working it out (a tiny recursive reader: compare < & < + − < × ÷ < ^ < −x < % ) ──
function evaluate(src, cell) {
  const tk = tokens(src);
  let p = 0;
  const peek = () => tk[p], is = v => tk[p]?.t === 'op' && tk[p].v === v;
  const take = v => { if (!is(v)) oops('#ERROR!'); p++; };
  // after a part that went wrong, move on to the next "," or the ")" that closes it
  const skip = () => { let depth = 0; while (p < tk.length) { const x = tk[p]; if (x.t === 'op') { if (x.v === '(') depth++; else if (x.v === ')') { if (!depth) return; depth--; } else if (x.v === ',' && !depth) return; } p++; } };
  const cmp = () => {
    let a = cat();
    while (['=', '<>', '<', '>', '<=', '>='].includes(peek()?.v) && peek().t === 'op') {
      const op = tk[p++].v, b = cat();
      const x = Array.isArray(a) ? a[0] : a, y = Array.isArray(b) ? b[0] : b;
      // an empty cell counts as 0 next to a number (=IF(C4=0, …) is true for a blank C4)
      let nx = asNumber(x), ny = asNumber(y);
      if (nx == null && ny != null && (x === '' || x == null)) nx = 0;
      if (ny == null && nx != null && (y === '' || y == null)) ny = 0;
      const [l, r] = nx != null && ny != null ? [nx, ny] : [text(x).toLowerCase(), text(y).toLowerCase()];
      a = op === '=' ? l === r : op === '<>' ? l !== r : op === '<' ? l < r : op === '>' ? l > r : op === '<=' ? l <= r : l >= r;
    }
    return a;
  };
  const cat = () => { let a = add(); while (is('&')) { p++; a = text(a) + text(add()); } return a; };
  const add = () => { let a = mul(); while (is('+') || is('-')) { const op = tk[p++].v, b = mul(); a = op === '+' ? one(a) + one(b) : one(a) - one(b); } return a; };
  const mul = () => {
    let a = pow();
    while (is('*') || is('/')) { const op = tk[p++].v, b = pow(); if (op === '*') a = one(a) * one(b); else { const d = one(b); if (d === 0) oops('#DIV/0!'); a = one(a) / d; } }
    return a;
  };
  const pow = () => { let a = unary(); while (is('^')) { p++; a = one(a) ** one(unary()); } return a; };
  const unary = () => { if (is('-')) { p++; return -one(unary()); } if (is('+')) { p++; return one(unary()); } return post(); };
  const post = () => { let a = prim(); while (is('%')) { p++; a = one(a) / 100; } return a; };
  const prim = () => {
    const x = tk[p++];
    if (!x) oops('#ERROR!');
    if (x.t === 'num' || x.t === 'str') return x.v;
    if (x.t === 'ref') return cell.range(x.v);
    if (x.t === 'name') {
      if (x.v === 'TRUE' || x.v === 'VERDADERO') return true;
      if (x.v === 'FALSE' || x.v === 'FALSO') return false;
      const f = FN[ALIAS[x.v] || x.v];
      if (!f || !is('(')) oops('#NAME?');
      p++;
      // each part is worked out on its own, so IF can skip the side it doesn't need (=IF(B2=0,0,C2/B2))
      const part = () => { try { return cmp(); } catch (e) { if (e instanceof Oops) { skip(); return e; } throw e; } };
      const args = [];
      if (!is(')')) { args.push(part()); while (is(',')) { p++; args.push(part()); } }
      take(')');
      if (f === FN.IF) { if (args[0] instanceof Oops) throw args[0]; const v = truthy(args[0]) ? args[1] ?? true : args[2] ?? false; if (v instanceof Oops) throw v; return v; }
      const bad = args.find(x => x instanceof Oops);
      if (bad) throw bad;
      return f(args);
    }
    if (x.t === 'op' && x.v === '(') { const v = cmp(); take(')'); return v; }
    oops('#ERROR!');
  };
  const v = cmp();
  if (p < tk.length) oops('#ERROR!');
  return v;
}

// A number shown the friendly way: whole numbers as they are, others to two places
export const show = n => {
  if (typeof n !== 'number') return n === true ? 'TRUE' : n === false ? 'FALSE' : String(n ?? '');
  if (!Number.isFinite(n)) return '#NUM!';
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
};

// Work out every cell of a table. Returns a grid of what each cell shows.
export function tableValues(rows) {
  const R = rows.length, C = Math.max(0, ...rows.map(r => r.length));
  const memo = new Map(), busy = new Set();
  const raw = (r, c) => rows[r]?.[c] ?? '';
  const value = (r, c) => {
    const k = r * 1000 + c;
    if (memo.has(k)) return memo.get(k);
    const s = raw(r, c);
    if (!isFormula(s)) { memo.set(k, s); return s; }
    if (busy.has(k)) throw new Oops('#CYCLE!');
    busy.add(k);
    let v;
    try { v = evaluate(s.trim().slice(1), cellApi); if (Array.isArray(v)) v = v.length === 1 ? v[0] : oops('#VALUE!'); }
    catch (e) { if (!(e instanceof Oops)) throw e; v = new Oops(e.code); }
    finally { busy.delete(k); }
    memo.set(k, v);
    return v;
  };
  const get = (r, c) => { const v = value(r, c); if (v instanceof Oops) throw new Oops(v.code); return v; };
  const cellApi = {
    range(ref) {
      const [a, b = a] = ref.split(':');
      const pa = parse(a, 0), pb = parse(b, R - 1);
      if (!pa || !pb) oops('#REF!');
      const r0 = Math.min(pa[0], pb[0]), r1 = Math.max(pa[0], pb[0]), c0 = Math.min(pa[1], pb[1]), c1 = Math.max(pa[1], pb[1]);
      if (r0 >= R || c0 >= C) oops('#REF!');
      const out = [];
      for (let r = r0; r <= Math.min(r1, R - 1); r++) for (let c = c0; c <= Math.min(c1, C - 1); c++) out.push(get(r, c));
      return ref.includes(':') ? out : out[0];
    },
  };
  // "B3" → [2, 1]; a whole column "B" → its first or last row
  function parse(s, rowIfColumn) {
    const m = /^([A-Z]{1,2})(\d+)?$/.exec(s);
    if (!m) return null;
    return [m[2] ? +m[2] - 1 : rowIfColumn, colIndex(m[1])];
  }
  return rows.map((row, r) => row.map((_, c) => {
    let v;
    try { v = value(r, c); } catch (e) { if (!(e instanceof Oops)) throw e; v = e; }
    return v instanceof Oops ? v.code : isFormula(raw(r, c)) ? show(v) : v;
  }));
}
export const hasFormulas = rows => rows.some(r => r.some(isFormula));
// What a table shows: worked-out values when it has formulas, else the rows as typed
export const shownRows = rows => (hasFormulas(rows) ? tableValues(rows) : rows);

// Σ: a sum of the numbers just above this cell (or, when there are none, just to its left)
export function autoSum(rows, r, c) {
  const isNum = (rr, cc) => asNumber(shownRows(rows)[rr]?.[cc]) != null;
  let top = r;
  while (top - 1 >= 0 && isNum(top - 1, c)) top--;
  if (top < r) return `=SUM(${cellName(top, c)}:${cellName(r - 1, c)})`;
  let left = c;
  while (left - 1 >= 0 && isNum(r, left - 1)) left--;
  if (left < c) return `=SUM(${cellName(r, left)}:${cellName(r, c - 1)})`;
  return '=SUM()';
}

// When a row or column is added or taken away, formulas keep pointing at the same cells (like a spreadsheet).
// axis 'row' | 'col'; at: the index of the new (or removed) row or column; by: +1 added, -1 taken away
// self: where the formula's own cell is along that axis; a total below a list grows when a row is added at the end of the list
export function shiftFormula(f, axis, at, by, self = -1) {
  if (!isFormula(f)) return f;
  const move = (i, end) => {
    if (by > 0) return i >= at ? i + 1 : i;
    if (i < at) return i;
    if (i > at) return i - 1;
    return end ? i - 1 : i;   // the removed one: a range shrinks around it
  };
  const one = (col, row, end) => {
    let c = colIndex(col.replace(/\$/g, '')), r = row ? +row.replace(/\$/g, '') - 1 : null;
    if (axis === 'col') c = move(c, end); else if (r != null) r = move(r, end);
    return c < 0 || (r != null && r < 0) ? null : colName(c) + (r != null ? r + 1 : '');
  };
  const gone = (col, row) => by < 0 && (axis === 'col' ? colIndex(col) === at : row && +row - 1 === at);
  return f.split(/("(?:[^"]|"")*")/).map((part, k) => (k % 2 ? part : part.replace(
    /\$?([A-Za-z]{1,2})\$?(\d+)?(?::\$?([A-Za-z]{1,2})\$?(\d+)?)?(?![A-Za-z0-9_(])/g,
    (m, c1, r1, c2, r2) => {
      const isRange = c2 != null;
      if (!isRange && r1 == null) return m;              // a word, not a cell
      if (isRange && (r1 == null) !== (r2 == null)) return m;
      if (!isRange) return gone(c1.toUpperCase(), r1) ? '#REF!' : one(c1.toUpperCase(), r1, false) ?? '#REF!';
      const a = one(c1.toUpperCase(), r1, false);
      let b = one(c2.toUpperCase(), r2, true);
      const endAt = axis === 'col' ? colIndex(c2.toUpperCase()) : r2 != null ? +r2 - 1 : null;
      if (b && by > 0 && endAt === at - 1 && self >= at) b = axis === 'col' ? colName(at) + (r2 ?? '') : c2.toUpperCase() + (at + 1);
      if (!a || !b) return '#REF!';
      // a range that was only the removed row or column is gone
      if (by < 0 && gone(c1.toUpperCase(), r1) && gone(c2.toUpperCase(), r2)) return '#REF!';
      return a + ':' + b;
    }))).join('');
}
export const shiftTable = (rows, axis, at, by) => rows.map((r, i) => r.map((v, j) => shiftFormula(v, axis, at, by, axis === 'row' ? i : j)));

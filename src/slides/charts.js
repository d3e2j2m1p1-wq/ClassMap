// ═══════════════════════════════════════════════
//  ClassMap Slides: charts, drawn as SVG from a small table.
//    chart { kind: 'bar' | 'hbar' | 'stacked' | 'line' | 'area' | 'pie' | 'donut' | 'scatter' | 'number',
//            head: ['', 'Series 1', …], rows: [['Label', '12', …], …], from?: id of the table it follows }
//  Numbers are kept as typed ("1,200", "45%") and read when drawn. Colours come from the theme.
// ═══════════════════════════════════════════════
const COLORS = ['var(--s-c-teal)', 'var(--s-c-coral)', 'var(--s-c-amber)', 'var(--s-c-green)', 'var(--s-accent)', 'var(--s-c-ink)'];
export const CHART_KINDS = [['bar', 'Columns'], ['hbar', 'Bars'], ['stacked', 'Stacked'], ['line', 'Line'], ['area', 'Area'], ['pie', 'Pie'], ['donut', 'Donut'], ['scatter', 'Scatter'], ['number', 'Big number']];
// a nice round axis for numbers from lo to hi
function axis(lo, hi) {
  if (hi === lo) hi = lo + 1;
  const step = niceStep(hi - lo);
  return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step };
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const num = v => { const n = parseFloat(String(v ?? '').replace(/[,\s$€£¥]/g, '').replace(/%$/, '')); return Number.isFinite(n) ? n : null; };
const unitOf = rows => (rows.some(r => r.slice(1).some(v => /%\s*$/.test(String(v)))) ? '%' : '');
const fmt = (n, unit) => (Math.abs(n) >= 1000 ? n.toLocaleString('en-US', { maximumFractionDigits: 1 }) : String(Math.round(n * 100) / 100)) + unit;
// round axis steps: 1, 2, 5 × 10ⁿ
function niceStep(range, ticks = 5) {
  const raw = range / ticks || 1, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

export const sampleChart = () => ({ kind: 'bar', head: ['', 'Students'], rows: [['Sun', '8'], ['Rain', '5'], ['Snow', '3'], ['Clouds', '6']] });

// Wrap a label into at most two lines of about `n` characters
const wrap = (s, n) => { s = String(s); if (s.length <= n) return [s]; const i = s.lastIndexOf(' ', n); return i > 0 ? [s.slice(0, i), s.slice(i + 1, i + 1 + n)] : [s.slice(0, n), s.slice(n, 2 * n)]; };

export function chartSVG(c) {
  const kind = c.kind || 'bar';
  const head = c.head || [''], rows = (c.rows || []).filter(r => r.some(x => String(x).trim()));
  const series = head.slice(1).map((h, i) => ({ name: h || '', i: i + 1 })).filter(s => rows.some(r => num(r[s.i]) != null));
  const unit = unitOf(rows);
  const W = 800, H = 450;
  const svg = inner => `<svg class="sl-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(chartLabel(c))}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
  if (!rows.length || !series.length) return svg(`<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="ct-empty">—</text>`);

  if (kind === 'number') {
    const items = rows.slice(0, 4), n = items.length, w = W / n;
    return svg(items.map((r, k) => {
      const v = r[series[0].i];
      return `<text x="${w * k + w / 2}" y="${H / 2 + 20}" text-anchor="middle" class="ct-big" fill="${COLORS[k % COLORS.length]}" font-size="${n > 2 ? 110 : 150}">${esc(v)}</text>`
        + wrap(r[0], n > 2 ? 14 : 24).map((l, j) => `<text x="${w * k + w / 2}" y="${H / 2 + 80 + j * 30}" text-anchor="middle" class="ct-label">${esc(l)}</text>`).join('');
    }).join(''));
  }
  if (kind === 'pie' || kind === 'donut') {
    const s = series[0], vals = rows.map(r => Math.max(0, num(r[s.i]) || 0)), total = vals.reduce((a, b) => a + b, 0) || 1;
    const cx = 225, cy = H / 2, R = 190, r0 = kind === 'donut' ? 108 : 0;
    let a0 = -Math.PI / 2, out = '';
    vals.forEach((v, k) => {
      const a1 = a0 + (v / total) * Math.PI * 2, col = COLORS[k % COLORS.length];
      if (v / total > 0.9999) out += r0 ? `<circle cx="${cx}" cy="${cy}" r="${(R + r0) / 2}" fill="none" stroke="${col}" stroke-width="${R - r0}"/>` : `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${col}"/>`;
      else if (v > 0) {
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const P = (r, a) => `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
        const d = r0 ? `M${P(R, a0)} A${R},${R} 0 ${large} 1 ${P(R, a1)} L${P(r0, a1)} A${r0},${r0} 0 ${large} 0 ${P(r0, a0)} Z` : `M${cx},${cy} L${P(R, a0)} A${R},${R} 0 ${large} 1 ${P(R, a1)} Z`;
        out += `<path d="${d}" fill="${col}" stroke="var(--s-bg)" stroke-width="3"/>`;
        const m = (a0 + a1) / 2, pct = Math.round(v / total * 100), at = r0 ? (R + r0) / 2 : R * 0.62;
        if (pct >= 6) out += `<text x="${cx + at * Math.cos(m)}" y="${cy + at * Math.sin(m) + 9}" text-anchor="middle" class="ct-in">${pct}%</text>`;
      }
      a0 = a1;
    });
    const lh = Math.min(46, (H - 40) / rows.length);
    out += rows.map((r, k) => `<rect x="470" y="${cy - (rows.length * lh) / 2 + k * lh + 6}" width="24" height="24" rx="5" fill="${COLORS[k % COLORS.length]}"/>
      <text x="506" y="${cy - (rows.length * lh) / 2 + k * lh + 26}" class="ct-label">${esc(String(r[0]).slice(0, 22))} · ${esc(r[s.i])}</text>`).join('');
    if (r0) out += `<text x="${cx}" y="${cy + 14}" text-anchor="middle" class="ct-big" font-size="44" fill="var(--s-fg)">${esc(fmt(vals.reduce((a, b) => a + b, 0), unit))}</text>`;
    return svg(out);
  }
  if (kind === 'scatter') return svg(scatter(c, rows, series, W, H));
  if (kind === 'hbar') return svg(hbars(rows, series, unit, W, H));
  // columns, stacked, line and area: axes
  const stacked = kind === 'stacked';
  // stacked columns reach as high as each row's total
  const vals = stacked ? rows.flatMap(r => [series.reduce((a, s) => a + Math.max(0, num(r[s.i]) || 0), 0), series.reduce((a, s) => a + Math.min(0, num(r[s.i]) || 0), 0)])
    : rows.flatMap(r => series.map(s => num(r[s.i]))).filter(v => v != null);
  const { lo, hi, step } = axis(Math.min(0, ...vals), Math.max(0, ...vals));
  const legend = series.length > 1;
  const L = 78, R = 20, T = legend ? 58 : 24, B = 64;
  const pw = W - L - R, ph = H - T - B;
  const y = v => T + ph - ((v - lo) / (hi - lo)) * ph;
  let out = '';
  for (let v = lo; v <= hi + step / 2; v += step) out += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="ct-grid"/><text x="${L - 12}" y="${y(v) + 8}" text-anchor="end" class="ct-tick">${esc(fmt(v, unit))}</text>`;
  const bw = pw / rows.length;
  rows.forEach((r, k) => wrap(r[0], Math.max(6, Math.floor(bw / 12))).forEach((l, j) => {
    out += `<text x="${L + bw * k + bw / 2}" y="${H - B + 30 + j * 24}" text-anchor="middle" class="ct-label">${esc(l)}</text>`;
  }));
  if (kind === 'line' || kind === 'area') {
    series.forEach((s, n) => {
      const pts = rows.map((r, k) => [L + bw * k + bw / 2, num(r[s.i])]).filter(p => p[1] != null).map(([x, v]) => [x, y(v)]);
      if (kind === 'area' && pts.length) out += `<polygon points="${pts[0][0]},${y(0)} ${pts.map(p => p.join(',')).join(' ')} ${pts[pts.length - 1][0]},${y(0)}" fill="${COLORS[n % COLORS.length]}" fill-opacity="${series.length > 1 ? 0.28 : 0.4}"/>`;
      out += `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${COLORS[n % COLORS.length]}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`
        + pts.map(([x, yy]) => `<circle cx="${x}" cy="${yy}" r="8" fill="var(--s-bg)" stroke="${COLORS[n % COLORS.length]}" stroke-width="5"/>`).join('');
    });
  } else if (stacked) {
    const gw = bw * 0.62;
    rows.forEach((r, k) => {
      let up = 0, down = 0;
      series.forEach((s, n) => {
        const v = num(r[s.i]);
        if (!v) return;
        const from = v > 0 ? up : down, to = from + v;
        if (v > 0) up = to; else down = to;
        const top = Math.min(y(from), y(to)), h = Math.abs(y(from) - y(to));
        out += `<rect x="${L + bw * k + (bw - gw) / 2}" y="${top}" width="${gw}" height="${Math.max(1, h)}" fill="${COLORS[n % COLORS.length]}" stroke="var(--s-bg)" stroke-width="2"/>`;
      });
      if (rows.length <= 10 && up) out += `<text x="${L + bw * k + bw / 2}" y="${y(up) - 10}" text-anchor="middle" class="ct-val">${esc(fmt(up, unit))}</text>`;
    });
  } else {
    const gw = bw * 0.72, w1 = gw / series.length;
    rows.forEach((r, k) => series.forEach((s, n) => {
      const v = num(r[s.i]);
      if (v == null) return;
      const x = L + bw * k + (bw - gw) / 2 + w1 * n, y0 = y(Math.max(0, Math.min(v, 0) === v ? v : 0)), y1 = y(v), top = Math.min(y(0), y1), h = Math.abs(y(0) - y1);
      out += `<rect x="${x + 2}" y="${top}" width="${Math.max(2, w1 - 4)}" height="${Math.max(1, h)}" rx="5" fill="${COLORS[n % COLORS.length]}"/>`;
      if (series.length === 1 && rows.length <= 10) out += `<text x="${x + w1 / 2}" y="${v >= 0 ? top - 10 : top + h + 26}" text-anchor="middle" class="ct-val">${esc(fmt(v, unit))}</text>`;
      void y0;
    }));
  }
  out += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" class="ct-axis"/>`;
  if (legend) out += legendOf(series, L);
  return svg(out);
}
function legendOf(series, x) {
  return series.map((s, n) => { const g = `<rect x="${x}" y="14" width="22" height="22" rx="5" fill="${COLORS[n % COLORS.length]}"/><text x="${x + 30}" y="33" class="ct-label">${esc(s.name)}</text>`; x += 60 + String(s.name).length * 13; return g; }).join('');
}
// Bars that go across, with the labels on the left
function hbars(rows, series, unit, W, H) {
  const vals = rows.flatMap(r => series.map(s => num(r[s.i]))).filter(v => v != null);
  const { lo, hi, step } = axis(Math.min(0, ...vals), Math.max(0, ...vals));
  const legend = series.length > 1;
  const longest = Math.max(...rows.map(r => String(r[0]).length));
  const L = Math.min(240, 30 + Math.max(4, longest) * 13), R = 70, T = legend ? 58 : 16, B = 50;
  const pw = W - L - R, ph = H - T - B, bh = ph / rows.length;
  const x = v => L + ((v - lo) / (hi - lo)) * pw;
  let out = '';
  for (let v = lo; v <= hi + step / 2; v += step) out += `<line y1="${T}" y2="${H - B}" x1="${x(v)}" x2="${x(v)}" class="ct-grid"/><text y="${H - B + 34}" x="${x(v)}" text-anchor="middle" class="ct-tick">${esc(fmt(v, unit))}</text>`;
  const gh = bh * 0.72, h1 = gh / series.length;
  rows.forEach((r, k) => {
    out += `<text x="${L - 14}" y="${T + bh * k + bh / 2 + 8}" text-anchor="end" class="ct-label">${esc(String(r[0]).slice(0, 18))}</text>`;
    series.forEach((s, n) => {
      const v = num(r[s.i]);
      if (v == null) return;
      const yy = T + bh * k + (bh - gh) / 2 + h1 * n, a = Math.min(x(0), x(v)), w = Math.abs(x(v) - x(0));
      out += `<rect y="${yy + 2}" x="${a}" height="${Math.max(2, h1 - 4)}" width="${Math.max(1, w)}" rx="5" fill="${COLORS[n % COLORS.length]}"/>`;
      if (series.length === 1 && rows.length <= 12) out += `<text y="${yy + h1 / 2 + 8}" x="${v >= 0 ? a + w + 10 : a - 10}" text-anchor="${v >= 0 ? 'start' : 'end'}" class="ct-val">${esc(fmt(v, unit))}</text>`;
    });
  });
  out += `<line y1="${T}" y2="${H - B}" x1="${x(0)}" x2="${x(0)}" class="ct-axis"/>`;
  if (legend) out += legendOf(series, L);
  return out;
}
// Dots: across is the first series (or the labels, when they're numbers), up is the next one
export function scatterPoints(c) {
  const head = c.head || [''], rows = (c.rows || []).filter(r => r.some(x => String(x).trim()));
  const cols = head.map((_, i) => i).filter(i => i > 0 && rows.some(r => num(r[i]) != null));
  const labelsAreNumbers = rows.length && rows.every(r => num(r[0]) != null);
  // one series and word labels: the dots go along in order, each with its label
  const inOrder = cols.length < 2 && !labelsAreNumbers;
  const [xi, yi] = cols.length >= 2 && !labelsAreNumbers ? [cols[0], cols[1]] : [0, cols[0]];
  const pts = rows.map((r, k) => ({ x: inOrder ? k + 1 : num(r[xi]), y: num(r[yi]), label: xi || inOrder ? String(r[0]) : '' })).filter(p => p.x != null && p.y != null);
  return { pts, xName: inOrder ? '' : head[xi] || '', yName: head[yi] || '' };
}
function scatter(c, rows, series, W, H) {
  const { pts, xName, yName } = scatterPoints(c);
  if (!pts.length) return `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="ct-empty">—</text>`;
  const ax = axis(Math.min(...pts.map(p => p.x), ...(pts.some(p => p.x < 0) ? [] : [0])), Math.max(...pts.map(p => p.x)));
  const ay = axis(Math.min(0, ...pts.map(p => p.y)), Math.max(...pts.map(p => p.y)));
  const L = 90, R = 30, T = 24, B = 84;
  const pw = W - L - R, ph = H - T - B;
  const x = v => L + ((v - ax.lo) / (ax.hi - ax.lo)) * pw, y = v => T + ph - ((v - ay.lo) / (ay.hi - ay.lo)) * ph;
  let out = '';
  for (let v = ay.lo; v <= ay.hi + ay.step / 2; v += ay.step) out += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="ct-grid"/><text x="${L - 12}" y="${y(v) + 8}" text-anchor="end" class="ct-tick">${esc(fmt(v, ''))}</text>`;
  for (let v = ax.lo; v <= ax.hi + ax.step / 2; v += ax.step) out += `<text x="${x(v)}" y="${H - B + 32}" text-anchor="middle" class="ct-tick">${esc(fmt(v, ''))}</text>`;
  out += `<line x1="${L}" x2="${W - R}" y1="${y(ay.lo)}" y2="${y(ay.lo)}" class="ct-axis"/><line x1="${L}" x2="${L}" y1="${T}" y2="${H - B}" class="ct-axis"/>`;
  if (xName) out += `<text x="${L + pw / 2}" y="${H - 14}" text-anchor="middle" class="ct-label">${esc(xName)}</text>`;
  if (yName) out += `<text x="22" y="${T + ph / 2}" text-anchor="middle" class="ct-label" transform="rotate(-90 22 ${T + ph / 2})">${esc(yName)}</text>`;
  out += pts.map(p => `<circle cx="${x(p.x)}" cy="${y(p.y)}" r="11" fill="${COLORS[0]}" fill-opacity="0.85" stroke="var(--s-bg)" stroke-width="3"/>`
    + (p.label && pts.length <= 14 ? `<text x="${x(p.x) + 16}" y="${y(p.y) - 12}" class="ct-tick">${esc(p.label.slice(0, 14))}</text>` : '')).join('');
  void rows; void series;
  return out;
}
// Words a screen reader hears (and search finds)
export function chartLabel(c) {
  const head = c.head || [];
  return (c.rows || []).map(r => r[0] + ': ' + r.slice(1).map((v, i) => (head[i + 1] ? head[i + 1] + ' ' : '') + v).join(', ')).join('; ');
}

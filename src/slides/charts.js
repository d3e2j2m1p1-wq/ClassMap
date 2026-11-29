// ═══════════════════════════════════════════════
//  ClassMap Slides: charts, drawn as SVG from a small table.
//    chart { kind: 'bar' | 'line' | 'pie' | 'number', head: ['', 'Series 1', …], rows: [['Label', '12', …], …] }
//  Numbers are kept as typed ("1,200", "45%") and read when drawn. Colours come from the theme.
// ═══════════════════════════════════════════════
const COLORS = ['var(--s-c-teal)', 'var(--s-c-coral)', 'var(--s-c-amber)', 'var(--s-c-green)', 'var(--s-accent)', 'var(--s-c-ink)'];
export const CHART_KINDS = [['bar', 'Bar'], ['line', 'Line'], ['pie', 'Pie'], ['number', 'Big number']];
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
  if (kind === 'pie') {
    const s = series[0], vals = rows.map(r => Math.max(0, num(r[s.i]) || 0)), total = vals.reduce((a, b) => a + b, 0) || 1;
    const cx = 225, cy = H / 2, R = 190;
    let a0 = -Math.PI / 2, out = '';
    vals.forEach((v, k) => {
      const a1 = a0 + (v / total) * Math.PI * 2, col = COLORS[k % COLORS.length];
      if (v / total > 0.9999) out += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${col}"/>`;
      else if (v > 0) {
        const large = a1 - a0 > Math.PI ? 1 : 0;
        out += `<path d="M${cx},${cy} L${cx + R * Math.cos(a0)},${cy + R * Math.sin(a0)} A${R},${R} 0 ${large} 1 ${cx + R * Math.cos(a1)},${cy + R * Math.sin(a1)} Z" fill="${col}" stroke="var(--s-bg)" stroke-width="3"/>`;
        const m = (a0 + a1) / 2, pct = Math.round(v / total * 100);
        if (pct >= 6) out += `<text x="${cx + R * 0.62 * Math.cos(m)}" y="${cy + R * 0.62 * Math.sin(m) + 9}" text-anchor="middle" class="ct-in">${pct}%</text>`;
      }
      a0 = a1;
    });
    const lh = Math.min(46, (H - 40) / rows.length);
    out += rows.map((r, k) => `<rect x="470" y="${cy - (rows.length * lh) / 2 + k * lh + 6}" width="24" height="24" rx="5" fill="${COLORS[k % COLORS.length]}"/>
      <text x="506" y="${cy - (rows.length * lh) / 2 + k * lh + 26}" class="ct-label">${esc(String(r[0]).slice(0, 22))} · ${esc(r[s.i])}</text>`).join('');
    return svg(out);
  }
  // bar and line: axes
  const vals = rows.flatMap(r => series.map(s => num(r[s.i]))).filter(v => v != null);
  let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  if (hi === lo) hi = lo + 1;
  const step = niceStep(hi - lo);
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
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
  if (kind === 'line') {
    series.forEach((s, n) => {
      const pts = rows.map((r, k) => [L + bw * k + bw / 2, num(r[s.i])]).filter(p => p[1] != null).map(([x, v]) => [x, y(v)]);
      out += `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${COLORS[n % COLORS.length]}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>`
        + pts.map(([x, yy]) => `<circle cx="${x}" cy="${yy}" r="8" fill="var(--s-bg)" stroke="${COLORS[n % COLORS.length]}" stroke-width="5"/>`).join('');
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
  if (legend) {
    let x = L;
    out += series.map((s, n) => { const g = `<rect x="${x}" y="14" width="22" height="22" rx="5" fill="${COLORS[n % COLORS.length]}"/><text x="${x + 30}" y="33" class="ct-label">${esc(s.name)}</text>`; x += 60 + String(s.name).length * 13; return g; }).join('');
  }
  return svg(out);
}
// Words a screen reader hears (and search finds)
export function chartLabel(c) {
  const head = c.head || [];
  return (c.rows || []).map(r => r[0] + ': ' + r.slice(1).map((v, i) => (head[i + 1] ? head[i + 1] + ' ' : '') + v).join(', ')).join('; ');
}

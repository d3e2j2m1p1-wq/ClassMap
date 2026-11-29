// ═══════════════════════════════════════════════
//  ClassMap Slides: diagrams from text. The block keeps the text you typed (an indented list);
//  the picture is drawn from it every time, so a diagram is always editable and can switch
//  between flowchart, steps, cycle, org chart, mind map and Venn without losing anything.
//    diagram { kind, text }
// ═══════════════════════════════════════════════
export const DIAGRAM_KINDS = [['flow', 'Flowchart'], ['steps', 'Steps'], ['cycle', 'Cycle'], ['org', 'Org chart'], ['mind', 'Mind map'], ['venn', 'Venn']];
export const DIAGRAM_SAMPLES = {
  flow: 'Question\nHypothesis\nExperiment\n  Change one thing\nConclusion',
  steps: 'Read the problem\nDraw a picture\nSolve it\nCheck your answer',
  cycle: 'Evaporation\nCondensation\nPrecipitation\nCollection',
  org: 'Principal\n  Grade 4 team\n    Room 12\n    Room 14\n  Grade 5 team\n    Room 15',
  mind: 'Plants\n  Roots\n    drink water\n  Leaves\n    make food\n  Flowers\n  Seeds',
  venn: 'Frogs\n  live in water and on land\n  smooth skin\nToads\n  live on land\n  bumpy skin\nBoth\n  amphibians\n  lay eggs',
};
const COLORS = ['var(--s-c-teal)', 'var(--s-c-coral)', 'var(--s-c-amber)', 'var(--s-c-green)', 'var(--s-accent)', 'var(--s-c-ink)'];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// "Parent\n  child\n  child" → [{ text, children }]
export function parseOutline(text) {
  const root = { children: [], depth: -1 }, stack = [root];
  for (const raw of String(text || '').replace(/\t/g, '  ').split('\n')) {
    if (!raw.trim()) continue;
    const depth = raw.match(/^ */)[0].length;
    const t = raw.trim().replace(/^([-*•+]|\d+[.)])\s+/, '');
    while (stack.length > 1 && stack.at(-1).depth >= depth) stack.pop();
    const node = { text: t, children: [], depth };
    stack.at(-1).children.push(node);
    stack.push(node);
  }
  return root.children;
}
export const outlineWords = text => parseOutline(text).flatMap(function f(n) { return [n.text, ...n.children.flatMap(f)]; });

function wrapText(s, n) {
  const words = String(s).split(/\s+/), lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= n) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.flatMap(l => (l.length > n ? l.match(new RegExp(`.{1,${n}}`, 'g')) : [l]));
}
const textLines = (x, y, lines, size, cls = 'dg-text', anchor = 'middle') =>
  lines.map((l, i) => `<text x="${x}" y="${y + i * size * 1.2}" text-anchor="${anchor}" font-size="${size}" class="${cls}">${esc(l)}</text>`).join('');
// a box with a title and (smaller) sub-points
function box(x, y, w, node, color, { size = 27, chars } = {}) {
  const n = chars || Math.max(6, Math.floor((w - 16) / (size * 0.62)));
  const title = wrapText(node.text, n), sub = node.children.flatMap(c => wrapText('• ' + c.text, Math.floor(n * 1.2)));
  const h = 28 + title.length * size * 1.2 + (sub.length ? 8 + sub.length * size * 0.8 * 1.2 : 0);
  return {
    h,
    svg: `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" class="dg-box" style="stroke:${color}"/>`
      + textLines(x + w / 2, y + 14 + size, title, size, 'dg-text dg-strong')
      + (sub.length ? textLines(x + 16, y + 22 + title.length * size * 1.2 + size * 0.8, sub, size * 0.8, 'dg-text', 'start') : ''),
  };
}
const arrowDef = '<defs><marker id="dg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="dg-head"/></marker></defs>';
const line = (x1, y1, x2, y2, arrow = true) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="dg-line"${arrow ? ' marker-end="url(#dg-arrow)"' : ''}/>`;

export function diagramSVG(d) {
  const nodes = parseOutline(d.text);
  const W = 800;
  const wrapSvg = (h, inner) => `<svg class="sl-diagram-svg" viewBox="0 0 ${W} ${Math.ceil(h)}" role="img" aria-label="${esc(outlineWords(d.text).join(', '))}" xmlns="http://www.w3.org/2000/svg">${arrowDef}${inner}</svg>`;
  if (!nodes.length) return wrapSvg(120, `<text x="${W / 2}" y="70" text-anchor="middle" class="dg-text">—</text>`);
  const kind = d.kind || 'flow';

  if (kind === 'flow') {
    const per = nodes.length <= 4 ? nodes.length : nodes.length <= 6 ? 3 : 4;
    const gap = 56, bw = (W - 20 - gap * (per - 1)) / per;
    let y = 10, out = '', prev = null;
    for (let r = 0; r * per < nodes.length; r++) {
      const row = nodes.slice(r * per, r * per + per);
      const ltr = r % 2 === 0;
      const boxes = row.map((n, k) => {
        const col = ltr ? k : per - 1 - k;
        const x = 10 + col * (bw + gap);
        return { x, ...box(x, y, bw, n, COLORS[(r * per + k) % COLORS.length]) };
      });
      const rh = Math.max(...boxes.map(b => b.h));
      for (const b of boxes) {
        out += b.svg;
        if (prev) {
          if (prev.row === r) out += line(ltr ? prev.x + bw : prev.x, y + 40, ltr ? b.x : b.x + bw, y + 40);
          else out += line(prev.x + bw / 2, prev.y + prev.h, b.x + bw / 2, y);
        }
        prev = { x: b.x, y, h: b.h, row: r };
      }
      y += rh + 50;
    }
    return wrapSvg(y - 40, out);
  }
  if (kind === 'steps') {
    const n = nodes.length, gap = 14, bw = (W - 20 - gap * (n - 1)) / n, rise = Math.min(46, 200 / n);
    const bs = nodes.map((nd, k) => ({ k, ...box(10 + k * (bw + gap), 0, bw, nd, COLORS[k % COLORS.length], { size: n > 4 ? 21 : 26 }) }));
    const tallest = Math.max(...bs.map(b => b.h));
    let out = '';
    bs.forEach(b => {
      const y = 50 + (n - 1 - b.k) * rise;
      const x = 10 + b.k * (bw + gap);
      out += `<rect x="${x}" y="${y + tallest + 6}" width="${bw}" height="${(b.k + 1) * rise + 10}" rx="8" fill="${COLORS[b.k % COLORS.length]}"/>`;
      out += `<g transform="translate(0 ${y})">${b.svg}</g>`;
      out += `<circle cx="${x + 22}" cy="${y - 4}" r="20" fill="${COLORS[b.k % COLORS.length]}"/><text x="${x + 22}" y="${y + 4}" text-anchor="middle" font-size="22" class="dg-num">${b.k + 1}</text>`;
    });
    return wrapSvg(50 + (n - 1) * rise + tallest + 6 + n * rise + 20, out);
  }
  if (kind === 'cycle') {
    const n = nodes.length, cx = W / 2, R = n <= 3 ? 150 : n <= 6 ? 190 : 210, bw = n <= 4 ? 220 : n <= 6 ? 180 : 150;
    const pts = nodes.map((_, k) => { const a = -Math.PI / 2 + (k / n) * Math.PI * 2; return [cx + R * 1.35 * Math.cos(a), R + 90 + R * Math.sin(a)]; });
    let out = `<circle cx="${cx}" cy="${R + 90}" r="${R}" class="dg-ring"/>`;
    // arrows along the ring, between the boxes
    for (let k = 0; k < n; k++) {
      const a0 = -Math.PI / 2 + ((k + 0.32) / n) * Math.PI * 2, a1 = -Math.PI / 2 + ((k + 0.68) / n) * Math.PI * 2;
      out += `<path d="M${cx + R * Math.cos(a0)},${R + 90 + R * Math.sin(a0)} A${R},${R} 0 0 1 ${cx + R * Math.cos(a1)},${R + 90 + R * Math.sin(a1)}" class="dg-line" marker-end="url(#dg-arrow)"/>`;
    }
    let maxY = 0;
    nodes.forEach((nd, k) => {
      const b = box(0, 0, bw, nd, COLORS[k % COLORS.length], { size: 25 });
      const x = Math.max(4, Math.min(W - bw - 4, pts[k][0] - bw / 2)), y = Math.max(4, pts[k][1] - b.h / 2);
      out += `<g transform="translate(${x} ${y})">${b.svg}</g>`;
      maxY = Math.max(maxY, y + b.h);
    });
    return wrapSvg(Math.max(maxY, 2 * R + 180) + 10, out);
  }
  if (kind === 'org') {
    // tidy tree: leaves side by side, parents centred over their children
    const bw = 150, gx = 16, gy = 70;
    let leaf = 0;
    const place = (n, depth) => {
      n.depth = depth;
      if (!n.children.length) { n.x = leaf++ * (bw + gx); return; }
      n.children.forEach(c => place(c, depth + 1));
      n.x = (n.children[0].x + n.children.at(-1).x) / 2;
    };
    nodes.forEach(n => place(n, 0));
    const all = [];
    (function walk(list) { for (const n of list) { all.push(n); walk(n.children); } })(nodes);
    const width = leaf * (bw + gx) - gx, k = Math.min(1, (W - 20) / Math.max(width, 1));
    const sz = Math.max(13, 20 * k), w = bw * k;
    const heights = [];
    const boxes = all.map(n => { const b = box(0, 0, w, { text: n.text, children: [] }, COLORS[n.depth % COLORS.length], { size: sz }); heights[n.depth] = Math.max(heights[n.depth] || 0, b.h); return [n, b]; });
    const ys = []; heights.reduce((acc, h, i) => { ys[i] = acc; return acc + h + gy * k; }, 10);
    const ox = (W - width * k) / 2;
    let out = '';
    for (const [n, b] of boxes) {
      const x = ox + n.x * k, y = ys[n.depth];
      out += `<g transform="translate(${x} ${y})">${b.svg}</g>`;
      for (const c of n.children) {
        const cx = ox + c.x * k + w / 2, cy = ys[c.depth], my = y + heights[n.depth] + (gy * k) / 2;
        out += `<path d="M${x + w / 2},${y + b.h} V${my} H${cx} V${cy}" class="dg-line" fill="none"/>`;
      }
    }
    return wrapSvg(ys.at(-1) + heights.at(-1) + 10, out);
  }
  if (kind === 'mind') {
    const center = nodes[0];
    const branches = [...center.children, ...nodes.slice(1)];
    const left = branches.filter((_, i) => i % 2 === 1), right = branches.filter((_, i) => i % 2 === 0);
    const bw = 200, cw = 210;
    const col = list => { let y = 0; return list.map(n => { const b = box(0, 0, bw, n, '', { size: 23 }); const r = { n, b, y }; y += b.h + 22; return r; }); };
    const L = col(left), Rr = col(right);
    const hL = L.length ? L.at(-1).y + L.at(-1).b.h : 0, hR = Rr.length ? Rr.at(-1).y + Rr.at(-1).b.h : 0;
    const H = Math.max(hL, hR, 120) + 20;
    const cb = box(0, 0, cw, { text: center.text, children: [] }, 'var(--s-accent)', { size: 30 });
    const cx = W / 2, cy = H / 2;
    let out = '';
    const side = (list, h, dir) => list.forEach((r, i) => {
      const k = branches.indexOf(r.n), color = COLORS[k % COLORS.length];
      const x = dir > 0 ? W - bw - 6 : 6, y = (H - h) / 2 + r.y;
      const bx = dir > 0 ? x : x + bw, by = y + r.b.h / 2;
      out += `<path d="M${cx + (dir * cw) / 2},${cy} C${cx + dir * 170},${cy} ${bx - dir * 80},${by} ${bx},${by}" class="dg-branch" style="stroke:${color}"/>`;
      out += `<g transform="translate(${x} ${y})">${box(0, 0, bw, r.n, color, { size: 23 }).svg}</g>`;
      void i;
    });
    side(L, hL, -1); side(Rr, hR, 1);
    out += `<g transform="translate(${cx - cw / 2} ${cy - cb.h / 2})">${cb.svg}</g>`;
    return wrapSvg(H, out);
  }
  // Venn: two or three circles; an item called "Both" / "All" / "Ambos"… goes in the middle
  const shared = nodes.find(n => /^(both|all|shared|in common|ambos|ambas|todos|todas|en común)\b/i.test(n.text));
  const sets = nodes.filter(n => n !== shared).slice(0, 3);
  const three = sets.length === 3, R = three ? 170 : 200, cy = three ? 210 : 230;
  const centers = three ? [[W / 2 - 110, cy], [W / 2 + 110, cy], [W / 2, cy + 180]] : [[W / 2 - 130, cy], [W / 2 + 130, cy]];
  let out = '';
  sets.forEach((s, k) => { out += `<circle cx="${centers[k][0]}" cy="${centers[k][1]}" r="${R}" class="dg-venn" style="fill:${COLORS[k]};stroke:${COLORS[k]}"/>`; });
  sets.forEach((s, k) => {
    const [x, y] = centers[k], dx = three ? (k === 2 ? 0 : (k ? 1 : -1) * 70) : (k ? 1 : -1) * 90, dy = three ? (k === 2 ? 90 : -60) : -10;
    out += textLines(x + dx, y + dy - (three && k < 2 ? 40 : 60), wrapText(s.text, 14), 26, 'dg-vtext dg-strong');
    out += textLines(x + dx, y + dy - (three && k < 2 ? 4 : 20), s.children.flatMap(c => wrapText(c.text, 14)).slice(0, 6), 18, 'dg-vtext');
  });
  if (shared) {
    const mx = W / 2, my = three ? cy + 70 : cy;
    out += textLines(mx, my - 20, wrapText(shared.text, 10), 22, 'dg-vtext dg-strong');
    out += textLines(mx, my + 10, shared.children.flatMap(c => wrapText(c.text, 11)).slice(0, 5), 17, 'dg-vtext');
  }
  return wrapSvg(three ? cy + 180 + R + 10 : cy + R + 20, out);
}

// ═══════════════════════════════════════════════
//  The new ClassMap Notes: pen strokes, the same way Slides draws them (src/slides/blocks.js,
//  strokePath and strokeWidth; src/slides/draw.js, the eraser). Copied here, not imported, because
//  Slides stays untouched until it retires and its blocks.js brings the whole Slides editor with it.
//  The stroke format is the same: { pts: [x, y, pressure 0–100, …], c: colour, s: size, hl: highlighter },
//  so a drawing could move between the two.
// ═══════════════════════════════════════════════

// A pen stroke as a smooth path
export function strokePath(pts) {
  const n = pts.length / 3;
  if (n < 1) return '';
  if (n === 1) return `M${pts[0]},${pts[1]} l0.01,0`;
  let d = `M${pts[0]},${pts[1]}`;
  for (let i = 1; i < n - 1; i++) {
    const x = pts[i * 3], y = pts[i * 3 + 1], nx = pts[i * 3 + 3], ny = pts[i * 3 + 4];
    d += ` Q${x},${y} ${(x + nx) / 2},${(y + ny) / 2}`;
  }
  return d + ` L${pts[(n - 1) * 3]},${pts[(n - 1) * 3 + 1]}`;
}

// Its width: the pen's size, a little thicker where it was pressed harder
export const strokeWidth = s => { const n = s.pts.length / 3; let p = 0; for (let i = 0; i < n; i++) p += s.pts[i * 3 + 2]; return Math.max(1, s.s * (0.55 + (n ? p / n / 100 : 0.5) * 0.9)); };

// Does the eraser at (x, y), with this reach, touch the stroke?
export function touches(s, x, y, reach) {
  const r = reach + strokeWidth(s) / 2;
  for (let i = 0; i < s.pts.length; i += 3) if (Math.hypot(s.pts[i] - x, s.pts[i + 1] - y) < r) return true;
  return false;
}

// The box around a stroke: { x, y, w, h }
export function strokeBox(s) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < s.pts.length; i += 3) { x0 = Math.min(x0, s.pts[i]); y0 = Math.min(y0, s.pts[i + 1]); x1 = Math.max(x1, s.pts[i]); y1 = Math.max(y1, s.pts[i + 1]); }
  const pad = strokeWidth(s) / 2;
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
}

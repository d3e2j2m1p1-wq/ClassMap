// ═══════════════════════════════════════════════
//  ClassMap Slides 21: reading order. On a freeform slide, things are stacked in layers (what's in
//  front), but screen readers and the Tab key go through them in reading order. Until a teacher sets
//  one (slide.read: block ids), it's the layer order. "Top to bottom" sets it from where things are.
// ═══════════════════════════════════════════════

// The blocks in the order they're read
export function readingOrder(slide) {
  const blocks = slide.blocks || [];
  if (!slide.read?.length) return blocks.slice();
  const by = new Map(blocks.map(b => [b.id, b]));
  const out = slide.read.map(id => by.get(id)).filter(Boolean);
  for (const b of blocks) if (!out.includes(b)) out.push(b);       // anything added since goes last
  return out;
}
// Where things are on the slide: rows from the top, and left to right in each row.
// heights: optional Map(id → height) when the slide is drawn (otherwise a row is 60 px deep)
export function visualOrder(slide, heights = null) {
  const items = (slide.blocks || []).filter(b => !b.hide).map(b => {
    const x = b.box?.x ?? 0, y = b.box?.y ?? 0, h = heights?.get(b.id) || 60;
    return { b, x, y, mid: y + h / 2, h };
  }).sort((a, c) => a.y - c.y || a.x - c.x);
  const rows = [];
  for (const it of items) {
    const row = rows.at(-1);
    // the same row: it starts before the middle of the row's first thing
    if (row && it.y < row[0].y + Math.min(row[0].h, 160) * 0.5) row.push(it); else rows.push([it]);
  }
  return [...rows.flatMap(r => r.sort((a, c) => a.x - c.x).map(i => i.b)), ...(slide.blocks || []).filter(b => b.hide)];
}
// Does a freeform slide read in a different order from how it looks (and nobody set it)?
export function readsOddly(slide, heights = null) {
  if (!slide.free || slide.read?.length) return false;
  const shown = (slide.blocks || []).filter(b => !b.hide && b.type !== 'connector');
  if (shown.length < 2) return false;
  const want = visualOrder({ ...slide, blocks: shown }, heights).map(b => b.id), have = shown.map(b => b.id);
  return want.some((id, i) => id !== have[i]);
}

// ═══════════════════════════════════════════════
//  ClassMap Slides: arranging blocks (Slides 12). Pure helpers used by the Layers panel, the
//  right-click menu and the keyboard.
//    block.name  a name you give it in Layers (else one is made from what it is)
//    block.hide  hidden: shown faintly while editing, left out of Present, the strip and every export
//    block.lock  locked: it can't be moved, turned or resized on the slide (its words can still change)
//    block.group blocks with the same group move together on a freeform slide
//  The order of slide.blocks is the order front-to-back: the last block is in front.
// ═══════════════════════════════════════════════
const uid = () => crypto.randomUUID();

export function fixArrange(b) {
  if (typeof b.name === 'string' && b.name.trim()) b.name = b.name.trim().slice(0, 60); else delete b.name;
  if (b.hide === true) b.hide = true; else delete b.hide;
  if (b.lock === true) b.lock = true; else delete b.lock;
  if (typeof b.group === 'string' && /^[\w-]{1,40}$/.test(b.group)) b.group = b.group; else delete b.group;
}
// After loading: a group of one isn't a group
export function tidyGroups(slide) {
  const n = new Map();
  for (const b of slide.blocks) if (b.group) n.set(b.group, (n.get(b.group) || 0) + 1);
  for (const b of slide.blocks) if (b.group && n.get(b.group) < 2) delete b.group;
}

export const members = (slide, b) => (b?.group ? slide.blocks.filter(x => x.group === b.group) : b ? [b] : []);
// Group numbers in the order the groups first appear (Group 1, Group 2…)
export function groupNumbers(slide) {
  const m = new Map();
  for (const b of slide.blocks) if (b.group && !m.has(b.group)) m.set(b.group, m.size + 1);
  return m;
}

// ── Front and back. A group moves as one: it stays together in the list. ──
// how: 'front' | 'forward' | 'backward' | 'back'
export function reorder(slide, ids, how) {
  const pick = new Set(ids);
  const moving = slide.blocks.filter(b => pick.has(b.id));
  if (!moving.length) return false;
  const rest = slide.blocks.filter(b => !pick.has(b.id));
  const firstAt = slide.blocks.indexOf(moving[0]);
  let at = rest.filter(b => slide.blocks.indexOf(b) < firstAt).length;   // where the moving run sits among the rest
  if (how === 'front') at = rest.length;
  else if (how === 'back') at = 0;
  else if (how === 'forward') at = Math.min(rest.length, at + stepOver(rest, at, 1));
  else if (how === 'backward') at = Math.max(0, at - stepOver(rest, at - 1, -1));
  const next = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
  const same = next.every((b, i) => b === slide.blocks[i]);
  slide.blocks = next;
  return !same;
}
// Step over a whole group at once
function stepOver(rest, i, dir) {
  const b = rest[i];
  if (!b) return 1;
  if (!b.group) return 1;
  let n = 0;
  for (let j = i; rest[j]?.group === b.group; j += dir) n++;
  return n;
}
// Move one block (or group) to a place in the front-to-back list (Layers drag): before `beforeId`
// in the slide's order, or to the very front when beforeId is null
export function moveTo(slide, ids, beforeId) {
  const pick = new Set(ids);
  const moving = slide.blocks.filter(b => pick.has(b.id));
  const rest = slide.blocks.filter(b => !pick.has(b.id));
  let at = beforeId ? rest.findIndex(b => b.id === beforeId) : rest.length;
  if (at < 0) at = rest.length;
  slide.blocks = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
}

// ── Groups ──
export function group(slide, ids) {
  const pick = slide.blocks.filter(b => ids.includes(b.id));
  if (pick.length < 2) return null;
  const g = 'g' + uid().slice(0, 8);
  // groups inside groups become one group
  const old = new Set(pick.map(b => b.group).filter(Boolean));
  for (const b of slide.blocks) if (pick.includes(b) || (b.group && old.has(b.group))) b.group = g;
  // keep them together, where the front-most one was
  const all = slide.blocks.filter(b => b.group === g);
  const top = slide.blocks.indexOf(all.at(-1));
  const before = slide.blocks.slice(top + 1).find(b => b.group !== g)?.id || null;
  moveTo(slide, all.map(b => b.id), before);
  return g;
}
export function ungroup(slide, g) {
  let n = 0;
  for (const b of slide.blocks) if (b.group === g) { delete b.group; n++; }
  return n;
}

// ── Align and spread out (freeform). heights: id → height in slide pixels ──
export function align(blocks, how, heights, area) {
  const box = b => ({ ...b.box, h: heights.get(b.id) || 0 });
  const bs = blocks.filter(b => b.box && !b.lock);
  if (!bs.length) return false;
  // one thing (or a group): to the slide; several: to each other
  const ref = area || (() => {
    const r = bs.map(box);
    const x = Math.min(...r.map(q => q.x)), y = Math.min(...r.map(q => q.y));
    return { x, y, w: Math.max(...r.map(q => q.x + q.w)) - x, h: Math.max(...r.map(q => q.y + q.h)) - y };
  })();
  for (const b of bs) {
    const q = box(b);
    if (how === 'left') b.box.x = Math.round(ref.x);
    if (how === 'center') b.box.x = Math.round(ref.x + (ref.w - q.w) / 2);
    if (how === 'right') b.box.x = Math.round(ref.x + ref.w - q.w);
    if (how === 'top') b.box.y = Math.round(ref.y);
    if (how === 'middle') b.box.y = Math.round(ref.y + (ref.h - q.h) / 2);
    if (how === 'bottom') b.box.y = Math.round(ref.y + ref.h - q.h);
  }
  return true;
}
// A group aligned to the slide moves as one block
export function alignGroup(blocks, how, heights, area) {
  const r = blocks.map(b => ({ b, ...b.box, h: heights.get(b.id) || 0 }));
  const x = Math.min(...r.map(q => q.x)), y = Math.min(...r.map(q => q.y));
  const w = Math.max(...r.map(q => q.x + q.w)) - x, h = Math.max(...r.map(q => q.y + q.h)) - y;
  let dx = 0, dy = 0;
  if (how === 'left') dx = area.x - x;
  if (how === 'center') dx = area.x + (area.w - w) / 2 - x;
  if (how === 'right') dx = area.x + area.w - w - x;
  if (how === 'top') dy = area.y - y;
  if (how === 'middle') dy = area.y + (area.h - h) / 2 - y;
  if (how === 'bottom') dy = area.y + area.h - h - y;
  for (const b of blocks) { b.box.x = Math.round(b.box.x + dx); b.box.y = Math.round(b.box.y + dy); }
}
// Equal gaps between three or more, left to right ('h') or top to bottom ('v')
export function distribute(blocks, dir, heights) {
  const bs = blocks.filter(b => b.box && !b.lock);
  if (bs.length < 3) return false;
  const pos = b => (dir === 'h' ? b.box.x : b.box.y), size = b => (dir === 'h' ? b.box.w : heights.get(b.id) || 0);
  bs.sort((a, b) => pos(a) - pos(b));
  const first = bs[0], last = bs.at(-1);
  const span = pos(last) + size(last) - pos(first);
  const gap = (span - bs.reduce((s, b) => s + size(b), 0)) / (bs.length - 1);
  let at = pos(first);
  for (const b of bs) { if (dir === 'h') b.box.x = Math.round(at); else b.box.y = Math.round(at); at += size(b) + gap; }
  return true;
}

// ── Copy and paste blocks (on this device; pictures stay where they are) ──
export function cloneBlocks(list, { shift = 24 } = {}) {
  const groups = new Map(), ids = new Map(list.map(b => [b.id, uid()]));
  return list.map(b => {
    // a connector comes along only with both of the things it joins
    if (b.type === 'connector' && !(ids.has(b.from) && ids.has(b.to))) return null;
    const c = JSON.parse(JSON.stringify(b));
    c.id = ids.get(b.id);
    delete c.lock;
    if (c.type === 'connector') { c.from = ids.get(b.from); c.to = ids.get(b.to); }
    if (c.group) { if (!groups.has(c.group)) groups.set(c.group, 'g' + uid().slice(0, 8)); c.group = groups.get(c.group); }
    if (c.box) c.box = { ...c.box, x: c.box.x + shift, y: c.box.y + shift };
    return c;
  }).filter(Boolean);
}

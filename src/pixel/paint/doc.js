// ═══════════════════════════════════════════════
//  ClassMap Pixel · Paint mode — the document.
//  A Paint picture is a Pixel document of kind 'paint': a size, an optional background colour,
//  and a layer tree (paint layers and groups, bottom → top, like Pixel's). A paint layer keeps
//  its pixels as 64 × 64 tiles, only where something has been drawn, so a big mostly-empty
//  canvas costs little. Tile pixels are RGBA, 8 bits, premultiplied by alpha.
//
//  Saving: tiles go into the project JSON as base64 of their deflated bytes ('z:'), or of the
//  raw bytes ('r:') when they changed since the last compress. Reading keeps them compressed
//  until the Paint editor opens the picture (inflateAll), so the gallery can copy, back up and
//  send a Paint picture without unpacking it.
// ═══════════════════════════════════════════════
import { uid } from '../core/sprite.js';

export const TILE = 64;
export const TILE_BYTES = TILE * TILE * 4;
export const PAINT_FORMAT = 1;

// The largest side a Paint picture may have on this device
export function maxSide() {
  const mem = navigator.deviceMemory;          // Chrome and Edge only; Safari and Firefox say nothing
  return mem >= 8 ? 8192 : 4096;
}

export const tileKey = (tx, ty) => tx + ',' + ty;
export const keyXY = k => k.split(',').map(Number);

export const newPaintLayer = (name = 'Layer') => ({ id: uid(), kind: 'paint', name, visible: true, locked: false, opacity: 1, blend: 'normal', tiles: new Map() });
export const newGroup = (name = 'Group') => ({ id: uid(), kind: 'group', name, visible: true, locked: false, opacity: 1, blend: 'normal', expanded: true, children: [] });

export function createPaint({ name = 'Untitled', width = 1920, height = 1080, background = '#ffffff' } = {}) {
  const max = maxSide();
  width = Math.max(16, Math.min(max, Math.round(width)));
  height = Math.max(16, Math.min(max, Math.round(height)));
  const now = Date.now();
  return {
    kind: 'paint', id: uid(), name, width, height,
    background: background || null,            // null = transparent
    layers: [newPaintLayer('Layer 1')],
    thumb: '', createdAt: now, updatedAt: now,
  };
}

// ── the layer tree (same shape as Pixel's: bottom → top, groups hold children) ──
export const isGroup = n => n.kind === 'group';
export function walk(nodes, fn, depth = 0, parent = null) {
  for (const n of nodes) { fn(n, depth, parent); if (isGroup(n)) walk(n.children, fn, depth + 1, n); }
}
export function find(doc, id) {
  let hit = null;
  const go = (list, parent) => {
    for (let i = 0; i < list.length && !hit; i++) {
      if (list[i].id === id) hit = { node: list[i], list, index: i, parent };
      else if (isGroup(list[i])) go(list[i].children, list[i]);
    }
  };
  go(doc.layers, null);
  return hit;
}
export function paintLayers(doc) {
  const out = []; walk(doc.layers, n => { if (!isGroup(n)) out.push(n); }); return out;
}
// Rows for the layers panel, top of the stack first
export function rows(doc) {
  const out = [];
  const go = (list, depth) => {
    for (let i = list.length - 1; i >= 0; i--) {
      out.push({ node: list[i], depth });
      if (isGroup(list[i]) && list[i].expanded !== false) go(list[i].children, depth + 1);
    }
  };
  go(doc.layers, 0);
  return out;
}
// Is this layer showing (it and every group above it visible)?
export function shown(doc, id) {
  const path = [];
  const go = (list, trail) => {
    for (const n of list) {
      if (n.id === id) { path.push(...trail, n); return true; }
      if (isGroup(n) && go(n.children, [...trail, n])) return true;
    }
    return false;
  };
  go(doc.layers, []);
  return path.length > 0 && path.every(n => n.visible);
}

// ── tiles ──
export const tileEmpty = t => { for (let i = 3; i < t.length; i += 4) if (t[i]) return false; return true; };
export function layerBytes(layer) { return layer.tiles ? layer.tiles.size * TILE_BYTES : 0; }
export function docBytes(doc) { let b = 0; walk(doc.layers, n => { b += layerBytes(n); }); return b; }

// ── saving ──
const b64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = str => { const s = atob(str), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

// Every tile is either pixels (a Uint8Array, when open in the editor) or { z } (its saved text).
// The editor keeps a tile's saved text in layer.z (a Map) until the tile changes.
export async function compressDirty(doc) {
  const jobs = [];
  walk(doc.layers, n => {
    if (isGroup(n)) return;
    n.z ||= new Map();
    for (const [k, t] of n.tiles) {
      if (!(t instanceof Uint8Array) || n.z.has(k)) continue;
      jobs.push(pipe(t, new CompressionStream('deflate')).then(z => { if (n.tiles.get(k) === t) n.z.set(k, 'z:' + b64(z)); }));
    }
  });
  await Promise.all(jobs);
}
export function markTile(layer, key) { layer.z?.delete(key); }

function tileText(layer, k, t) {
  if (!(t instanceof Uint8Array)) return t.z;                // still packed from the file
  return layer.z?.get(k) || 'r:' + b64(t);
}

export function paintToJSON(doc) {
  const node = n => {
    const base = { id: n.id, kind: n.kind, name: n.name, visible: n.visible, locked: !!n.locked, opacity: n.opacity, blend: n.blend };
    if (isGroup(n)) return { ...base, expanded: n.expanded !== false, children: n.children.map(node) };
    return { ...base, ...(n.alphaLock ? { alphaLock: true } : {}), tiles: [...n.tiles].map(([k, t]) => { const [x, y] = keyXY(k); return [x, y, tileText(n, k, t)]; }) };
  };
  return {
    kind: 'paint', v: PAINT_FORMAT, id: doc.id, name: doc.name, width: doc.width, height: doc.height,
    background: doc.background, thumb: doc.thumb || '', layers: doc.layers.map(node),
    createdAt: doc.createdAt, updatedAt: doc.updatedAt,
  };
}

export function paintFromJSON(o) {
  if (!o || o.kind !== 'paint' || !o.width || !o.height || !Array.isArray(o.layers)) throw new Error('This file is not a ClassMap Paint picture.');
  const node = n => {
    const base = { id: n.id || uid(), kind: n.kind === 'group' ? 'group' : 'paint', name: n.name || 'Layer', visible: n.visible !== false, locked: !!n.locked,
      opacity: Number.isFinite(n.opacity) ? Math.max(0, Math.min(1, n.opacity)) : 1, blend: n.blend || 'normal' };
    if (base.kind === 'group') return { ...base, expanded: n.expanded !== false, children: (n.children || []).map(node) };
    const tiles = new Map();
    for (const [x, y, z] of n.tiles || []) if (Number.isInteger(x) && Number.isInteger(y) && typeof z === 'string') tiles.set(tileKey(x, y), { z });
    return { ...base, ...(n.alphaLock ? { alphaLock: true } : {}), tiles };
  };
  return {
    kind: 'paint', id: o.id || uid(), name: o.name || 'Untitled', width: o.width, height: o.height,
    background: o.background === undefined ? '#ffffff' : o.background, thumb: o.thumb || '',
    layers: o.layers.map(node), createdAt: o.createdAt || Date.now(), updatedAt: o.updatedAt || Date.now(),
  };
}

// Unpack every tile (when the editor opens the picture)
export async function inflateAll(doc) {
  const jobs = [];
  walk(doc.layers, n => {
    if (isGroup(n)) return;
    n.z ||= new Map();
    for (const [k, t] of n.tiles) {
      if (t instanceof Uint8Array) continue;
      const kind = t.z.slice(0, 2), data = unb64(t.z.slice(2));
      if (kind === 'r:') { n.tiles.set(k, data.length === TILE_BYTES ? data : new Uint8Array(TILE_BYTES)); continue; }
      jobs.push(pipe(data, new DecompressionStream('deflate')).then(px => {
        n.tiles.set(k, px.length === TILE_BYTES ? px : new Uint8Array(TILE_BYTES));
        n.z.set(k, t.z);
      }).catch(() => n.tiles.delete(k)));
    }
  });
  await Promise.all(jobs);
}

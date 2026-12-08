// ═══════════════════════════════════════════════
//  SYNC PLAN: what happens when this device and Google Drive both have lists
//  Plain functions (no page, no Drive), so they can be tested on their own.
//
//  The rule: a sync only adds and updates. Nothing on either side disappears unless it was
//  deleted on purpose (on a device, or by a choice made here).
//   • A list only one side changed since this device last synced: that side's copy.
//   • A list both sides changed (or any list that differs on a device's first sync): ask.
//   • Two different lists with the same name (each device made its own "Period 3"): ask.
//  Answers: Merge (everyone and every chart from both), Keep both (same-name lists only),
//  Keep this device's, Keep Drive's.
// ═══════════════════════════════════════════════
import { mergeData } from './merge.js';

const norm = s => String(s || '').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
// what a list "is", without the stamps that say when and where it changed
export function listSignature(c) {
  if (!c) return '';
  const { changedAt, changedOn, restoredAt, ...rest } = c;   // eslint-disable-line no-unused-vars
  return JSON.stringify(rest);
}

/**
 * @param local   this device's data   { classes, charts, deleted, updatedAt }
 * @param remote  Google Drive's data
 * @param since   when this device last synced (0 = never)
 * @param keptApart pairs of list ids someone chose to keep as two lists ("idA|idB")
 * @returns { base, conflicts: [{ key, kind: 'same' | 'name', local, remote }] }
 */
export function planSync(local, remote, since = 0, keptApart = []) {
  const L = local || {}, R = remote || {};
  const base = mergeData(L, R);   // everything from both sides; deletions on purpose are kept
  const lById = new Map((L.classes || []).map(c => [c.id, c]));
  const rById = new Map((R.classes || []).map(c => [c.id, c]));
  const alive = new Set(base.classes.map(c => c.id));
  const conflicts = [];

  // the same list on both sides, changed differently
  base.classes = base.classes.map(c => {
    const l = lById.get(c.id), r = rById.get(c.id);
    if (!l || !r || listSignature(l) === listSignature(r)) return c;
    const lChanged = !since || (l.changedAt || 0) > since;
    const rChanged = !since || (r.changedAt || 0) > since;
    if (lChanged && rChanged) { conflicts.push({ key: c.id, kind: 'same', local: l, remote: r }); return c; }
    return lChanged ? l : r;
  });

  // two lists with the same name
  const apart = new Set(keptApart);
  const byName = new Map();
  for (const c of base.classes) {
    if (!alive.has(c.id)) continue;
    const k = norm(c.name);
    if (!k) continue;
    if (!byName.has(k)) byName.set(k, []);
    byName.get(k).push(c);
  }
  for (const group of byName.values()) {
    if (group.length < 2) continue;
    const mine = group.find(c => lById.has(c.id) && !rById.has(c.id));
    const theirs = group.find(c => rById.has(c.id) && !lById.has(c.id));
    if (!mine || !theirs) continue;                 // both already on both sides: they're known lists
    if (apart.has(mine.id + '|' + theirs.id) || apart.has(theirs.id + '|' + mine.id)) continue;
    conflicts.push({ key: mine.id + '|' + theirs.id, kind: 'name', local: mine, remote: theirs });
  }
  return { base, conflicts };
}

// ── putting two copies of a list together ──
// people are matched by name; the other copy's ids are moved over to this copy's in its charts
function mergeTwo(keep, other) {
  const out = structuredClone(keep);
  const idMap = new Map();
  const byName = new Map(out.students.map(s => [norm(s.name), s]));
  const ids = new Set(out.students.map(s => s.id));
  for (const s of other.students || []) {
    const same = byName.get(norm(s.name));
    if (same) { if (same.id !== s.id) idMap.set(s.id, same.id); continue; }
    const add = structuredClone(s);
    if (ids.has(add.id)) { const nid = add.id + '_m'; idMap.set(add.id, nid); add.id = nid; }
    out.students.push(add); ids.add(add.id); byName.set(norm(add.name), add);
  }
  const seen = new Set((out.hardRules || []).map(r => JSON.stringify(r)));
  for (const r of other.hardRules || []) { const k = JSON.stringify(r); if (!seen.has(k)) { (out.hardRules ||= []).push(structuredClone(r)); seen.add(k); } }
  const gids = new Set((out.genderGroups || []).map(g => g.id));
  for (const g of other.genderGroups || []) if (!gids.has(g.id)) (out.genderGroups ||= []).push(structuredClone(g));
  return { list: out, idMap };
}
// a chart's people are found by id anywhere in it (seats, pins, notes): swap the moved ids
function moveIds(value, idMap) {
  if (!idMap.size) return value;
  if (typeof value === 'string') return idMap.get(value) ?? value;
  if (Array.isArray(value)) return value.map(v => moveIds(v, idMap));
  if (value && typeof value === 'object') {
    const o = {};
    for (const [k, v] of Object.entries(value)) o[idMap.get(k) ?? k] = moveIds(v, idMap);
    return o;
  }
  return value;
}

/**
 * Apply the answers. choices: { [conflict.key]: 'merge' | 'both' | 'local' | 'remote' }
 * @returns { data, keptApart: [new "idA|idB" pairs] }
 */
export function resolveSync(plan, choices, { now = Date.now(), device = '', localLabel = 'this device', remoteLabel = 'Google Drive' } = {}) {
  const data = structuredClone(plan.base);
  const keptApart = [];
  const idx = id => data.classes.findIndex(c => c.id === id);
  const stamp = c => ({ ...c, changedAt: now, changedOn: device });
  const tombstone = id => { data.deleted = [...(data.deleted || []).filter(d => d.id !== id), { id, at: now }]; };
  const dropList = id => {
    const i = idx(id); if (i >= 0) data.classes.splice(i, 1);
    data.charts.filter(ch => ch.classId === id).forEach(ch => tombstone(ch.id));
    data.charts = data.charts.filter(ch => ch.classId !== id);
    tombstone(id);
  };
  for (const c of plan.conflicts) {
    const choice = choices[c.key] || 'merge';
    if (c.kind === 'same') {
      const i = idx(c.key); if (i < 0) continue;
      if (choice === 'local') data.classes[i] = stamp(c.local);
      else if (choice === 'remote') data.classes[i] = stamp(c.remote);
      else {
        const newer = (c.local.changedAt || 0) >= (c.remote.changedAt || 0) ? c.local : c.remote;
        const older = newer === c.local ? c.remote : c.local;
        const { list, idMap } = mergeTwo(newer, older);
        data.classes[i] = stamp(list);
        data.charts = data.charts.map(ch => (ch.classId === list.id && idMap.size ? { ...ch, data: moveIds(ch.data, idMap), savedAt: now } : ch));
      }
      continue;
    }
    // two lists with the same name
    if (choice === 'local') dropList(c.remote.id);
    else if (choice === 'remote') dropList(c.local.id);
    else if (choice === 'both') {
      const i = idx(c.remote.id);
      if (i >= 0) data.classes[i] = stamp({ ...data.classes[i], name: `${String(c.remote.name).trim()} (${remoteLabel})` });
      keptApart.push(c.local.id + '|' + c.remote.id);
    } else {
      // merge: one list, this device's id; Drive's charts move over to it
      const { list, idMap } = mergeTwo(c.local, c.remote);
      const i = idx(c.local.id); if (i >= 0) data.classes[i] = stamp(list);
      data.charts = data.charts.map(ch => (ch.classId === c.remote.id ? { ...ch, classId: c.local.id, data: moveIds(ch.data, idMap), savedAt: now } : ch));
      const j = idx(c.remote.id); if (j >= 0) data.classes.splice(j, 1);
      tombstone(c.remote.id);
    }
  }
  data.updatedAt = now;
  return { data, keptApart };
}

// ── what Compare shows ──
export function compareLists(a, b, chartsHere = [], chartsThere = []) {
  const names = c => new Map((c?.students || []).map(s => [norm(s.name), s.name]));
  const A = names(a), B = names(b);
  const rules = c => new Set((c?.hardRules || []).map(r => JSON.stringify(r)));
  const ra = rules(a), rb = rules(b);
  const chartsOf = (c, list) => list.filter(ch => ch.classId === c?.id).map(ch => ({ id: ch.id, name: ch.name, date: ch.date }));
  return {
    onlyA: [...A].filter(([k]) => !B.has(k)).map(([, n]) => n),
    onlyB: [...B].filter(([k]) => !A.has(k)).map(([, n]) => n),
    both: [...A].filter(([k]) => B.has(k)).length,
    rulesOnlyA: [...ra].filter(r => !rb.has(r)).length,
    rulesOnlyB: [...rb].filter(r => !ra.has(r)).length,
    chartsA: chartsOf(a, chartsHere), chartsB: chartsOf(b, chartsThere),
    peopleA: A.size, peopleB: B.size,
  };
}

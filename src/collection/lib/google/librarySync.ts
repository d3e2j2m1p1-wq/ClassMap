// ═══════════════════════════════════════════════
//  ClassMap Library ⇄ Google Drive: one sync file in your own Drive holds your collection and
//  the class library. Each record keeps the newer of the two copies (by its updatedAt); a record
//  deleted on one device leaves a note with the time, so the other devices delete it too.
//  Your own files (manga chapters, videos, audiobook files): only their list syncs, with where
//  each one is in Google Drive, if it is (lib/files/cloud.ts); the files don't go in this file.
//  Not synced: titles in the secret folder (and their progress and files), AI keys and cache.
//  The device copy stays the main copy, so Library works offline.
// ═══════════════════════════════════════════════
import { db } from "@/db/localDb";
import * as G from "../../../library/gdrive.js";
import * as LIB from "../../../library/store.js";
import * as N from "../../../library/filenotes.js";
import { KINDS, filesForSync, readRemote, applyFiles } from "@/lib/files/cloud";

const APP = "classmap-library";
// the collection's tables that sync, and each one's key
const TABLES: Record<string, string> = {
  titles: "id", episodeProgress: "key", episodeRatings: "key", mangaProgress: "key",
  audiobooks: "workId", audiobookProgress: "workId", audiobookBookmarks: "workId",
  cardComments: "animeId", titleTracking: "animeId"
};
const CLASS_TABLES: Record<string, string> = { books: "id", loans: "id", logs: "id", listen: "bookId", marks: "id" };
const GONE_KEY = "cm-col-gone";
const KEEP_GONE = 180 * 864e5;                 // notes of deletions older than this are dropped
const BIG_COVER = 400_000;                     // pictures bigger than this stay on the device

type Rec = Record<string, any>;
type Gone = Record<string, Record<string, number>>;
const stamp = (r: Rec | undefined) => Number(r?.updatedAt ?? r?.at ?? r?.addedAt ?? 0) || 0;

function readGone(): Gone { try { return JSON.parse(localStorage.getItem(GONE_KEY) || "{}") || {}; } catch { return {}; } }
function writeGone(g: Gone) { try { localStorage.setItem(GONE_KEY, JSON.stringify(g)); } catch { /* full */ } }
function prune(g: Gone): Gone {
  const cut = Date.now() - KEEP_GONE, out: Gone = {};
  for (const [t, m] of Object.entries(g || {})) for (const [k, at] of Object.entries(m || {})) if (at > cut) (out[t] ||= {})[k] = at;
  return out;
}
function joinGone(a: Gone, b: Gone): Gone {
  const out: Gone = JSON.parse(JSON.stringify(a || {}));
  for (const [t, m] of Object.entries(b || {})) for (const [k, at] of Object.entries(m || {})) if (!out[t]?.[k] || out[t][k] < at) (out[t] ||= {})[k] = at;
  return prune(out);
}

// ── noticing changes ──
let applying = false, hooked = false;
const listeners = new Set<() => void>();
const fire = () => { if (!applying) listeners.forEach((f) => f()); };
export function onLocalChange(f: () => void) {
  listeners.add(f);
  if (!hooked) {
    hooked = true;
    for (const t of Object.keys(TABLES)) {
      const table = db.table(t);
      table.hook("creating", () => { queueMicrotask(fire); });
      table.hook("updating", () => { queueMicrotask(fire); });
      table.hook("deleting", (key: unknown) => {
        if (applying) return;
        const g = readGone(); (g[t] ||= {})[String(key)] = Date.now(); writeGone(g);
        queueMicrotask(fire);
      });
    }
    addEventListener("cm-library-change", fire);
  }
  return () => { listeners.delete(f); };
}

// One table: what to keep, what to change here, and whether Drive's copy is behind
function mergeTable(local: Rec[], remote: Rec[], key: string, goneHere: Record<string, number>, goneThere: Record<string, number>, skip: Set<string>) {
  const out = new Map<string, Rec>();
  for (const r of local) out.set(String(r[key]), r);
  const put: Rec[] = [], drop: string[] = [];
  const remoteBy = new Map<string, Rec>();
  for (const r of remote || []) {
    const k = String(r?.[key] ?? "");
    if (!k || skip.has(k)) continue;
    remoteBy.set(k, r);
    if ((goneHere[k] ?? 0) >= stamp(r)) continue;                      // deleted here after that change
    const l = out.get(k);
    if (!l || stamp(r) > stamp(l)) {
      const keepCover = l?.coverDataUrl && !r.coverDataUrl ? { coverDataUrl: l.coverDataUrl } : {};
      const next = { ...r, ...keepCover };
      out.set(k, next); put.push(next);
    }
  }
  for (const [k, at] of Object.entries(goneThere || {})) {
    const l = out.get(k);
    if (l && at >= stamp(l)) { out.delete(k); drop.push(k); }
  }
  let behind = false;
  for (const [k, l] of out) { if (skip.has(k)) continue; const r = remoteBy.get(k); if (!r || stamp(l) > stamp(r)) { behind = true; break; } }
  return { records: [...out.values()].filter((r) => !skip.has(String(r[key]))), put, drop, behind };
}

// What goes up: no secret titles, no huge pictures
function forUpload(table: string, r: Rec): Rec {
  if (table === "titles" && typeof r.coverDataUrl === "string" && r.coverDataUrl.length > BIG_COVER) return { ...r, coverDataUrl: null };
  if (table === "titles") { const { pendingSync, ...rest } = r; return rest; }
  return r;
}

export interface SyncResult { fileId: string; modifiedTime: string; pulled: number; pushed: boolean }

// One full sync: read Drive's copy, merge both ways, change this device, write Drive's copy if behind
export async function syncOnce(fileId: string | null): Promise<SyncResult> {
  let meta = fileId ? await G.fileMeta(fileId) : null;
  if (!meta) meta = await G.findSyncFile();
  let remote: Rec | null = meta ? await G.readJSON(meta.id) : null;
  if (remote && remote.app !== APP) remote = null;

  const secret = new Set((await db.secretTitles.toArray()).map((r) => r.animeId));
  const skipFor = (t: string) => (t === "titles" ? secret : new Set<string>());
  const goneHere = readGone(), goneThere: Gone = remote?.collectionGone || {};
  const upCollection: Record<string, Rec[]> = {};
  let pulled = 0, behind = !remote;

  // the collection
  const plans: Record<string, ReturnType<typeof mergeTable>> = {};
  for (const [t, key] of Object.entries(TABLES)) {
    let local = await db.table(t).toArray();
    if (t !== "titles") local = local.filter((r: Rec) => !secret.has(String(r.animeId ?? "")));
    const plan = mergeTable(local, remote?.collection?.[t] || [], key, goneHere[t] || {}, goneThere[t] || {}, skipFor(t));
    if (t !== "titles") plan.put = plan.put.filter((r) => !secret.has(String(r.animeId ?? "")));
    plans[t] = plan;
    upCollection[t] = plan.records.filter((r) => t === "titles" || !secret.has(String(r.animeId ?? ""))).map((r) => forUpload(t, r));
    pulled += plan.put.length + plan.drop.length;
    behind ||= plan.behind;
  }
  for (const t of Object.keys(goneHere)) for (const [k, at] of Object.entries(goneHere[t] || {})) if (!goneThere[t]?.[k] || goneThere[t][k] < at) behind = true;

  // the class library
  const libHere = await LIB.libraryObject();
  let libThere: Rec | null = null;
  try { libThere = remote?.classroom ? LIB.readLibraryObject(remote.classroom) : null; } catch { libThere = null; }
  const cGoneHere: Gone = LIB.gone(), cGoneThere: Gone = remote?.classroomGone || {};
  const cPlans: Record<string, ReturnType<typeof mergeTable>> = {};
  for (const [t, key] of Object.entries(CLASS_TABLES)) {
    const plan = mergeTable((libHere as Rec)[t] || [], libThere?.[t] || [], key, cGoneHere[t] || {}, cGoneThere[t] || {}, new Set());
    cPlans[t] = plan;
    pulled += plan.put.length + plan.drop.length;
    behind ||= plan.behind;
  }
  for (const t of Object.keys(cGoneHere)) for (const [k, at] of Object.entries(cGoneHere[t] || {})) if (!cGoneThere[t]?.[k] || cGoneThere[t][k] < at) behind = true;
  const coverBy = new Map<string, Rec>();
  for (const c of [...((libHere as Rec).covers || []), ...(libThere?.covers || [])]) if (c?.hash && !coverBy.has(c.hash)) coverBy.set(c.hash, c);
  const usedCovers = new Set(cPlans.books.records.map((b) => b.cover).filter(Boolean));
  const covers = [...coverBy.values()].filter((c) => usedCovers.has(c.hash));
  if (covers.length !== ((libThere?.covers as Rec[] | undefined)?.filter((c) => usedCovers.has(c.hash)).length ?? 0)) behind = true;

  // your own files: the list, not the files
  const fHere = await filesForSync(secret);
  const fGoneHere: Gone = N.filesGone(), fGoneThere: Gone = remote?.filesGone || {};
  const fPlans = {} as Record<(typeof KINDS)[number], ReturnType<typeof mergeTable>>;
  const ownerOf = (r: Rec) => String(r.titleId ?? r.bookId ?? "");
  for (const k of KINDS) {
    const there = readRemote(k, remote?.files?.[k]).filter((r) => !secret.has(ownerOf(r)));
    const plan = mergeTable(fHere[k], there, "id", fGoneHere[k] || {}, fGoneThere[k] || {}, new Set());
    fPlans[k] = plan;
    pulled += plan.put.length + plan.drop.length;
    behind ||= plan.behind;
  }
  for (const k of Object.keys(fGoneHere)) for (const [id, at] of Object.entries(fGoneHere[k] || {})) if (!fGoneThere[k]?.[id] || fGoneThere[k][id] < at) behind = true;
  const keepThere = (Array.isArray(remote?.keep) ? remote!.keep : []).filter((r: Rec) => r && typeof r.id === "string").map((r: Rec) => ({ id: String(r.id).slice(0, 120), kind: String(r.kind || "").slice(0, 10), on: !!r.on, updatedAt: +r.updatedAt || 0 }));
  const keepPlan = mergeTable(N.keepList(), keepThere, "id", {}, {}, new Set());
  behind ||= keepPlan.behind;

  // change this device (without counting it as a new change)
  applying = true;
  try {
    const tables = Object.keys(TABLES).map((t) => db.table(t));
    await db.transaction("rw", tables, async () => {
      for (const [t, plan] of Object.entries(plans)) {
        if (plan.put.length) await db.table(t).bulkPut(plan.put.map((r) => (t === "titles" ? { ...r, pendingSync: 0 } : r)));
        if (plan.drop.length) await db.table(t).bulkDelete(plan.drop);
      }
    });
    const c = cPlans;
    if (c.books.put.length || c.loans.put.length || c.logs.put.length || c.listen.put.length || c.marks.put.length) {
      await LIB.restore({ books: c.books.put, covers: covers.filter((cv) => c.books.put.some((b) => b.cover === cv.hash)), loans: c.loans.put, logs: c.logs.put, listen: c.listen.put, marks: c.marks.put });
    }
    for (const t of ["books", "loans", "logs", "marks"]) await LIB.dropSynced(t, cPlans[t].drop);
    for (const k of KINDS) await applyFiles(k, fPlans[k].put, fPlans[k].drop);
    if (keepPlan.put.length) N.putKeep(keepPlan.put);
    // the Class shelf and file lists, if they're open, show what came in
    if ([...Object.values(cPlans), ...Object.values(fPlans), keepPlan].some((p) => p.put.length || p.drop.length)) dispatchEvent(new CustomEvent("cm-library-synced"));
  } finally {
    // let the change events from this run pass before listening again
    await new Promise((r) => setTimeout(r, 0));
    applying = false;
  }
  const allGone = joinGone(goneHere, goneThere), allClassGone = joinGone(cGoneHere, cGoneThere);
  const allFilesGone = joinGone(fGoneHere, fGoneThere);
  writeGone(allGone); LIB.setGone(allClassGone); N.setFilesGone(allFilesGone);

  let out = { id: meta?.id || "", modifiedTime: meta?.modifiedTime || "" };
  if (behind) {
    const file = {
      app: APP, v: 1, savedAt: Date.now(),
      collection: upCollection, collectionGone: allGone,
      classroom: { ...(libHere as Rec), books: cPlans.books.records, loans: cPlans.loans.records, logs: cPlans.logs.records, listen: cPlans.listen.records, marks: cPlans.marks.records, covers },
      classroomGone: allClassGone,
      files: Object.fromEntries(KINDS.map((k) => [k, fPlans[k].records])), filesGone: allFilesGone,
      keep: keepPlan.records
    };
    out = await G.writeJSON(meta?.id || null, file);
  }
  return { fileId: out.id, modifiedTime: out.modifiedTime, pulled, pushed: behind };
}

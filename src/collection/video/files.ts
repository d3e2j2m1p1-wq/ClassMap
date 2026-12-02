// ═══════════════════════════════════════════════
//  ClassMap Library: videos you own for an anime, series or movie — files kept on this device
//  (from the computer or Google Drive), or links to a video you can stream (your own server, say).
//  Kept in their own database, like manga chapters. The list syncs (links work everywhere); a
//  file on another device has no video here ("here" is false) until it is got from Google Drive.
// ═══════════════════════════════════════════════
import { fileGone, filesChanged } from "../../library/filenotes.js";
import type { DriveCopy } from "@/manga/files";

export interface VideoRec {
  id: string; titleId: string; name: string; addedAt: number; updatedAt?: number;
  kind: "file" | "link";
  blob?: Blob; size?: number; type?: string;   // a file
  url?: string;                                // a link
  episode: number | null; season: number | null;
  drive?: DriveCopy;                           // where the file is in Google Drive
}
export type VideoMeta = Omit<VideoRec, "blob">;
export type VideoInfo = VideoMeta & { here: boolean };
const info = ({ blob, ...v }: VideoRec): VideoInfo => ({ ...v, here: v.kind === "link" || !!blob });

const DB = "library:videos";
let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  return (dbp ||= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("videos", { keyPath: "id" }).createIndex("title", "titleId");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
}
const done = (tx: IDBTransaction) => new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onabort = tx.onerror = () => rej(tx.error); });
const req = <T,>(q: IDBRequest<T>) => new Promise<T>((res, rej) => { q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
const newId = () => "v" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const isVideo = (f: File) => /^video\//.test(f.type) || /\.(mp4|m4v|webm|mkv|mov|ogv)$/i.test(f.name);
export const isVideoLink = (s: string) => /^https?:\/\/\S+$/i.test(s.trim());
// "Show S02E05.mkv" → season 2, episode 5; "Episode 7" or "07.mp4" → episode 7
export function episodeOf(name: string): { season: number | null; episode: number | null } {
  const base = name.replace(/\.[a-z0-9]{2,4}$/i, "");
  const se = base.match(/s(\d{1,2})\s*[ ._-]?\s*e(\d{1,4})/i);
  if (se) return { season: +se[1], episode: +se[2] };
  const ep = base.match(/(?:ep(?:isode)?|e|第)\s*[ ._-]?\s*(\d{1,4})/i) || base.match(/(?:^|[ ._\-\[(])(\d{1,4})(?:v\d)?(?:[ ._\-\])]|$)(?!.*\d)/);
  return { season: null, episode: ep ? +ep[1] : null };
}
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

export async function listVideos(titleId: string): Promise<VideoInfo[]> {
  const db = await open();
  const all = await req(db.transaction("videos").objectStore("videos").index("title").getAll(titleId)) as VideoRec[];
  return all.map(info).sort((a, b) => (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 1e9) - (b.episode ?? 1e9) || natural(a.name, b.name));
}
export async function getVideo(id: string): Promise<VideoRec | null> {
  const db = await open();
  return (await req(db.transaction("videos").objectStore("videos").get(id))) as VideoRec || null;
}
// files → how many were kept (anything that isn't a video is left out)
export async function addVideoFiles(titleId: string, files: File[]): Promise<number> {
  const list = files.filter(isVideo);
  if (!list.length) return 0;
  const db = await open();
  const tx = db.transaction("videos", "readwrite");
  for (const f of list) {
    const driveId = (f as File & { driveId?: string }).driveId;
    tx.objectStore("videos").put({ id: newId(), titleId, name: f.name, kind: "file", blob: f, size: f.size, type: f.type || "video/mp4", addedAt: Date.now(), updatedAt: Date.now(), ...episodeOf(f.name), ...(driveId ? { drive: { ids: [driveId], ours: false } } : {}) } satisfies VideoRec);
  }
  await done(tx);
  filesChanged();
  return list.length;
}
export async function addVideoLink(titleId: string, url: string, name = ""): Promise<boolean> {
  if (!isVideoLink(url)) return false;
  const u = url.trim(), label = name || decodeURIComponent(u.split(/[?#]/)[0].split("/").pop() || "") || u;
  const db = await open();
  const tx = db.transaction("videos", "readwrite");
  tx.objectStore("videos").put({ id: newId(), titleId, name: label, kind: "link", url: u, addedAt: Date.now(), updatedAt: Date.now(), ...episodeOf(label) } satisfies VideoRec);
  await done(tx);
  filesChanged();
  return true;
}
export async function deleteVideo(id: string, quiet = false) {
  const rec = quiet ? null : await getVideo(id);
  const db = await open();
  const tx = db.transaction("videos", "readwrite");
  tx.objectStore("videos").delete(id);
  await done(tx);
  if (rec) fileGone("video", rec);     // other devices delete it too
}
export async function deleteAllVideos(titleId: string): Promise<number> {
  const list = await listVideos(titleId);
  for (const v of list) await deleteVideo(v.id);
  return list.reduce((n, v) => n + (v.size || 0), 0);
}
// Something the video player can play: a link as it is, a file as a blob: address
// (null for a file that is on another device)
export async function videoURL(id: string): Promise<string | null> {
  const v = await getVideo(id);
  if (!v) return null;
  return v.kind === "link" ? v.url! : v.blob ? URL.createObjectURL(v.blob) : null;
}

// ── for the sync and Google Drive (lib/files/cloud.ts) ──
async function putRec(rec: VideoRec, quiet: boolean) {
  const db = await open();
  const tx = db.transaction("videos", "readwrite");
  tx.objectStore("videos").put(rec);
  await done(tx);
  if (!quiet) filesChanged();
}
export async function allVideoMeta(): Promise<VideoInfo[]> {
  const db = await open();
  return ((await req(db.transaction("videos").objectStore("videos").getAll())) as VideoRec[]).map(info);
}
export async function putVideoMeta(meta: VideoMeta) {
  const old = await getVideo(meta.id);
  await putRec({ ...meta, ...(old?.blob ? { blob: old.blob } : {}) }, true);
}
export async function setVideoDrive(id: string, drive: DriveCopy) {
  const old = await getVideo(id);
  if (old) await putRec({ ...old, drive, updatedAt: Date.now() }, false);
}
export async function videoUpload(id: string) {
  const v = await getVideo(id);
  return v?.kind === "file" && v.blob ? { blob: v.blob, name: v.name, type: v.type || v.blob.type || "video/mp4", zip: false } : null;
}
export async function fillVideo(id: string, blobs: Blob[]) {
  const v = await getVideo(id);
  if (v && blobs[0]) await putRec({ ...v, blob: blobs[0] }, true);
}

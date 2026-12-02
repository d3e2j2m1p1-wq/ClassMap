// ═══════════════════════════════════════════════
//  My collection: manga chapters from your own files (in place of Vetro's online reader).
//  A chapter is one CBZ (or ZIP) file, one PDF, or a folder of pictures. The files are kept in
//  this browser (IndexedDB "collection:manga-files"). The list of chapters syncs (without the
//  files); a chapter on another device has no files here ("here" is false) until it is got from
//  Google Drive — where it is when it came from Drive, or when "Keep in Google Drive" is on.
// ═══════════════════════════════════════════════
import { fileGone, filesChanged } from "../../library/filenotes.js";

export type ChapterKind = "cbz" | "pdf" | "images";
// where the chapter is in Google Drive: its file(s); zip: the pictures went up as one ZIP;
// ours: Library made the copy (so it goes in Drive's bin when the chapter is deleted)
export interface DriveCopy { ids: string[]; zip?: boolean; ours: boolean }
export interface ChapterFile { id: string; titleId: string; name: string; kind: ChapterKind; size: number; files: Blob[]; names: string[]; addedAt: number; updatedAt?: number; drive?: DriveCopy }
export type ChapterMeta = Omit<ChapterFile, "files">;
export type ChapterInfo = ChapterMeta & { here: boolean };

const DB = "collection:manga-files";
let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const os = req.result.createObjectStore("chapters", { keyPath: "id" });
      os.createIndex("title", "titleId");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}
const done = (tx: IDBTransaction) => new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onabort = tx.onerror = () => rej(tx.error); });
const get = <T,>(req: IDBRequest<T>) => new Promise<T>((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

// "Chapter 2" before "Chapter 10"
export const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
export const isPicture = (f: File) => /^image\/(jpeg|png|webp|gif|avif)$/.test(f.type) || /\.(jpe?g|png|webp|gif|avif)$/i.test(f.name);
export const kindOf = (f: File): ChapterKind | null =>
  /\.(cbz|zip)$/i.test(f.name) || /zip/.test(f.type) ? "cbz" : /\.pdf$/i.test(f.name) || f.type === "application/pdf" ? "pdf" : null;
export const chapterLabel = (name: string) => name.split("/").pop()!.replace(/\.(cbz|zip|pdf)$/i, "").replace(/[_]+/g, " ").trim() || name;
const newId = () => "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const info = ({ files, ...meta }: ChapterFile): ChapterInfo => ({ ...meta, here: (files?.length || 0) > 0 });
const driveOf = (fs: File[]): DriveCopy | undefined => {
  const ids = fs.map((f) => (f as File & { driveId?: string }).driveId || "");
  return fs.length && ids.every(Boolean) ? { ids, ours: false } : undefined;
};

export async function listChapters(titleId: string): Promise<ChapterInfo[]> {
  const db = await open();
  const all = await get(db.transaction("chapters").objectStore("chapters").index("title").getAll(titleId)) as ChapterFile[];
  return all.map(info).sort((a, b) => natural(a.name, b.name));
}
export async function getChapter(id: string): Promise<ChapterFile | null> {
  const db = await open();
  return ((await get(db.transaction("chapters").objectStore("chapters").get(id))) as ChapterFile) || null;
}
async function put(rec: ChapterFile, quiet = false) {
  const db = await open();
  const tx = db.transaction("chapters", "readwrite");
  tx.objectStore("chapters").put(rec);
  await done(tx);
  if (!quiet) filesChanged();
}
// CBZ / ZIP / PDF files: one chapter each. → how many were added
export async function addFiles(titleId: string, files: File[]): Promise<number> {
  let n = 0;
  for (const f of files) {
    const kind = kindOf(f);
    if (!kind) continue;
    await put({ id: newId(), titleId, name: f.name, kind, size: f.size, files: [f], names: [f.name], addedAt: Date.now(), updatedAt: Date.now(), drive: driveOf([f]) });
    n++;
  }
  return n;
}
// A folder of pictures: one chapter per subfolder, or the whole folder as one chapter
export async function addFolder(titleId: string, files: File[]): Promise<number> {
  const pics = files.filter(isPicture);
  const groups = new Map<string, File[]>();
  for (const f of pics) {
    const parts = (f.webkitRelativePath || f.name).split("/");
    const key = parts.length > 2 ? parts.slice(0, -1).join("/") : parts.length === 2 ? parts[0] : "Pictures";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(f);
  }
  let n = 0;
  for (const [key, list] of groups) {
    list.sort((a, b) => natural(a.name, b.name));
    await put({ id: newId(), titleId, name: key.split("/").pop() || key, kind: "images", size: list.reduce((s, f) => s + f.size, 0), files: list, names: list.map((f) => f.name), addedAt: Date.now(), updatedAt: Date.now(), drive: driveOf(list) });
    n++;
  }
  // CBZ/PDF files inside the folder count too
  n += await addFiles(titleId, files.filter((f) => kindOf(f)));
  return n;
}
export async function deleteChapter(id: string, quiet = false) {
  const rec = quiet ? null : await getChapter(id);
  const db = await open();
  const tx = db.transaction("chapters", "readwrite");
  tx.objectStore("chapters").delete(id);
  await done(tx);
  if (rec) fileGone("manga", rec);     // other devices delete it too
}

// ── for the sync and Google Drive (lib/files/cloud.ts) ──
export async function allChapterMeta(): Promise<ChapterInfo[]> {
  const db = await open();
  return ((await get(db.transaction("chapters").objectStore("chapters").getAll())) as ChapterFile[]).map(info);
}
// a chapter's details from another device: the files here (if any) stay
export async function putChapterMeta(meta: ChapterMeta) {
  const old = await getChapter(meta.id);
  await put({ ...meta, files: old?.files || [] } as ChapterFile, true);
}
export async function setChapterDrive(id: string, drive: DriveCopy) {
  const old = await getChapter(id);
  if (old) await put({ ...old, drive, updatedAt: Date.now() });
}
// The chapter as one file for Drive: a CBZ or PDF as it is; pictures packed into one ZIP
export async function chapterUpload(id: string): Promise<{ blob: Blob; name: string; type: string; zip: boolean } | null> {
  const c = await getChapter(id);
  if (!c?.files.length) return null;
  if (c.kind !== "images") return { blob: c.files[0], name: c.name, type: c.kind === "pdf" ? "application/pdf" : "application/zip", zip: false };
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  c.files.forEach((f, i) => zip.file(String(i).padStart(4, "0") + "_" + (c.names[i] || `${i}.jpg`).split("/").pop(), f));
  return { blob: await zip.generateAsync({ type: "blob", compression: "STORE" }), name: c.name + ".cbz", type: "application/zip", zip: true };
}
// The files, got from Drive, go back with the chapter (pictures out of their ZIP again)
export async function fillChapter(id: string, blobs: Blob[]) {
  const c = await getChapter(id);
  if (!c) return;
  let files = blobs;
  if (c.kind === "images" && c.drive?.zip && blobs[0]) {
    const JSZip = (await import("jszip")).default;
    const z = await JSZip.loadAsync(blobs[0]);
    const entries = Object.values(z.files).filter((e) => !e.dir).sort((a, b) => natural(a.name, b.name));
    files = await Promise.all(entries.map(async (e) => new Blob([await e.async("arraybuffer")], { type: /\.png$/i.test(e.name) ? "image/png" : /\.webp$/i.test(e.name) ? "image/webp" : /\.gif$/i.test(e.name) ? "image/gif" : "image/jpeg" })));
  }
  await put({ ...c, files }, true);
}
export async function deleteAllChapters(titleId: string): Promise<number> {
  const list = await listChapters(titleId);
  for (const c of list) await deleteChapter(c.id);
  return list.reduce((s, c) => s + c.size, 0);
}

// ── Pages ──
// A chapter's pages, each made into a picture only when it's shown
export interface Pages { count: number; page(i: number): Promise<string>; close(): void }
export async function openPages(ch: ChapterFile): Promise<Pages> {
  const urls = new Map<number, string>();
  const close = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); };
  const keep = (i: number, blob: Blob) => { const u = URL.createObjectURL(blob); urls.set(i, u); return u; };
  if (ch.kind === "images") {
    return { count: ch.files.length, page: async (i) => urls.get(i) ?? keep(i, ch.files[i]), close };
  }
  if (ch.kind === "cbz") {
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(ch.files[0]);
    const entries = Object.values(zip.files).filter((e) => !e.dir && /\.(jpe?g|png|webp|gif|avif)$/i.test(e.name) && !/(^|\/)(__MACOSX|\.)/.test(e.name)).sort((a, b) => natural(a.name, b.name));
    const type = (n: string) => (/\.png$/i.test(n) ? "image/png" : /\.webp$/i.test(n) ? "image/webp" : /\.gif$/i.test(n) ? "image/gif" : /\.avif$/i.test(n) ? "image/avif" : "image/jpeg");
    return { count: entries.length, page: async (i) => urls.get(i) ?? keep(i, new Blob([await entries[i].async("arraybuffer")], { type: type(entries[i].name) })), close };
  }
  // PDF
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const worker = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
  lib.GlobalWorkerOptions.workerSrc = worker;
  const task = lib.getDocument({ data: new Uint8Array(await ch.files[0].arrayBuffer()) });
  const pdf = await task.promise;
  return {
    count: pdf.numPages,
    page: async (i) => {
      if (urls.has(i)) return urls.get(i)!;
      const p = await pdf.getPage(i + 1);
      const base = p.getViewport({ scale: 1 });
      const scale = Math.min(2.5, 1600 / base.height);
      const vp = p.getViewport({ scale });
      const c = document.createElement("canvas");
      c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      await p.render({ canvasContext: c.getContext("2d")!, viewport: vp, canvas: c }).promise;
      const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), "image/jpeg", 0.9));
      return keep(i, blob);
    },
    close: () => { close(); void Promise.resolve().then(() => task.destroy()).catch(() => {}); },
  };
}

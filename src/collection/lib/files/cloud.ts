// ═══════════════════════════════════════════════
//  ClassMap Library: your own files, following you through your own Google Drive.
//    • The list of files syncs (manga chapters, videos and links, Class shelf audiobook files),
//      without the files. A file on another device shows here as "on another device".
//    • A file that came from Google Drive is still there: any device can get it with one tap.
//    • "Keep in Google Drive" (per title or book): Library copies that title's files into a
//      "ClassMap Library files" folder in your Drive at the next sync, so other devices can get
//      them. Deleting a file puts Library's copy in Drive's bin; files you picked stay put.
//  Same drive.file permission as the sync: Library only sees its own files and the ones you pick.
// ═══════════════════════════════════════════════
import * as G from "../../../library/gdrive.js";
import * as N from "../../../library/filenotes.js";
import * as LIB from "../../../library/store.js";
import { allChapterMeta, putChapterMeta, deleteChapter, setChapterDrive, chapterUpload, fillChapter, type DriveCopy } from "@/manga/files";
import { allVideoMeta, putVideoMeta, deleteVideo, setVideoDrive, videoUpload, fillVideo } from "@/video/files";

export type CloudKind = "manga" | "video" | "audio";
type Rec = Record<string, any>;
interface Upload { blob: Blob; name: string; type: string; zip: boolean }
interface Adapter {
  all(): Promise<Rec[]>;                    // every item, with here
  put(meta: Rec): Promise<void>;            // details from another device (files here stay)
  drop(id: string): Promise<void>;          // deleted on another device
  setDrive(id: string, d: DriveCopy): Promise<void>;
  upload(id: string): Promise<Upload | null>;
  fill(id: string, blobs: Blob[]): Promise<void>;
  owner(r: Rec): string;                    // the title or book it belongs to
  canHave(r: Rec): boolean;                 // a file (not a link) that could be in Drive
}
const A: Record<CloudKind, Adapter> = {
  manga: { all: allChapterMeta, put: (m) => putChapterMeta(m as never), drop: (id) => deleteChapter(id, true), setDrive: setChapterDrive, upload: chapterUpload, fill: fillChapter, owner: (r) => r.titleId, canHave: () => true },
  video: { all: allVideoMeta, put: (m) => putVideoMeta(m as never), drop: (id) => deleteVideo(id, true), setDrive: setVideoDrive, upload: videoUpload, fill: fillVideo, owner: (r) => r.titleId, canHave: (r) => r.kind === "file" },
  audio: { all: LIB.allTrackMeta, put: LIB.putTrackMeta, drop: LIB.dropTrack, setDrive: LIB.setTrackDrive, upload: LIB.trackUpload, fill: LIB.fillTrack, owner: (r) => r.bookId, canHave: () => true },
};
export const KINDS: CloudKind[] = ["manga", "video", "audio"];

// ── for the sync (lib/google/librarySync.ts) ──
const strip = ({ here, files, blob, ...meta }: Rec) => meta;
// details only, no files; nothing from titles in the secret folder
export async function filesForSync(secret: Set<string>): Promise<Record<CloudKind, Rec[]>> {
  const out = {} as Record<CloudKind, Rec[]>;
  for (const k of KINDS) out[k] = (await A[k].all()).filter((r) => !secret.has(String(A[k].owner(r)))).map(strip);
  return out;
}
// checked details from Drive's copy (only what the stores expect)
export function readRemote(kind: CloudKind, list: unknown): Rec[] {
  if (!Array.isArray(list)) return [];
  const str = (v: unknown, n = 300) => String(v ?? "").slice(0, n);
  const num = (v: unknown) => (Number.isFinite(+(v as number)) ? +(v as number) : 0);
  const drive = (d: Rec | undefined): DriveCopy | undefined =>
    d && Array.isArray(d.ids) && d.ids.length && d.ids.every((x: unknown) => typeof x === "string" && /^[\w-]{1,200}$/.test(x)) ? { ids: d.ids.slice(0, 2000), zip: !!d.zip, ours: !!d.ours } : undefined;
  return list.slice(0, 50000).flatMap((r: Rec) => {
    if (!r || typeof r.id !== "string" || !r.id) return [];
    const base = { id: str(r.id, 80), name: str(r.name), updatedAt: num(r.updatedAt ?? r.addedAt), addedAt: num(r.addedAt), ...(drive(r.drive) ? { drive: drive(r.drive) } : {}) };
    if (kind === "manga") {
      const k = ["cbz", "pdf", "images"].includes(r.kind) ? r.kind : "cbz";
      return [{ ...base, titleId: str(r.titleId, 120), kind: k, size: num(r.size), names: Array.isArray(r.names) ? r.names.slice(0, 5000).map((n: unknown) => str(n)) : [] }];
    }
    if (kind === "video") {
      const isLink = r.kind === "link" && /^https?:\/\//i.test(String(r.url || ""));
      return [{ ...base, titleId: str(r.titleId, 120), kind: isLink ? "link" : "file", ...(isLink ? { url: str(r.url, 2000) } : { size: num(r.size), type: str(r.type, 100) }), episode: r.episode == null ? null : num(r.episode), season: r.season == null ? null : num(r.season) }];
    }
    return [{ ...base, bookId: str(r.bookId, 40), index: num(r.index), size: num(r.size), type: str(r.type, 100), duration: num(r.duration) }];
  });
}
export async function applyFiles(kind: CloudKind, put: Rec[], drop: string[]) {
  for (const r of put) await A[kind].put(r);
  for (const id of drop) await A[kind].drop(id);
}

// ── Keep in Google Drive ──
// Copies of this device's files for titles and books with "Keep in Google Drive" on.
// onEach(n, total) as each one goes up → how many went up
export async function uploadPending(onEach: (n: number, total: number) => void = () => {}): Promise<number> {
  const todo: { kind: CloudKind; id: string }[] = [];
  for (const k of KINDS) for (const r of await A[k].all()) if (r.here && !r.drive && A[k].canHave(r) && N.keepOn(A[k].owner(r))) todo.push({ kind: k, id: r.id });
  let n = 0;
  for (const t of todo) {
    onEach(n + 1, todo.length);
    const up = await A[t.kind].upload(t.id);
    if (!up) continue;
    const id = await G.uploadFile(up.blob, up.name, up.type);
    await A[t.kind].setDrive(t.id, { ids: [id], ours: true, ...(up.zip ? { zip: true } : {}) });
    n++;
  }
  return n;
}
// Library's copies of deleted files go in Drive's bin
export async function emptyTrash() {
  const ids = N.trashQueue();
  for (const id of ids) await G.trashFile(id);
  if (ids.length) N.setTrashQueue(N.trashQueue().filter((x: string) => !ids.includes(x)));
}

// ── Get from Google Drive ──
// items: { kind, id } of files not on this device. Starts from a tap (Google may ask to sign in).
// onEach(n, total) → how many came
export async function getFromDrive(items: { kind: CloudKind; id: string }[], onEach: (n: number, total: number) => void = () => {}): Promise<number> {
  await G.ensureToken();
  let n = 0;
  const lists = new Map<CloudKind, Rec[]>();
  for (const it of items) {
    if (!lists.has(it.kind)) lists.set(it.kind, await A[it.kind].all());
    const rec = lists.get(it.kind)!.find((r) => r.id === it.id);
    if (!rec?.drive || rec.here) continue;
    onEach(n + 1, items.length);
    const blobs: Blob[] = [];
    for (const id of rec.drive.ids) blobs.push(await G.downloadFile(id));
    await A[it.kind].fill(rec.id, blobs);
    n++;
  }
  if (n) dispatchEvent(new CustomEvent("cm-library-synced"));
  return n;
}
export const keepOn = (ownerId: string): boolean => N.keepOn(ownerId);
export const setKeep = (kind: CloudKind, ownerId: string, on: boolean) => N.setKeep(kind, ownerId, on);
export const syncOn = (): boolean => N.syncOn();

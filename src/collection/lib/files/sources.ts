// ═══════════════════════════════════════════════
//  ClassMap Library: your own files for a title, from wherever they are — this computer (files
//  or a whole folder), Google Drive, or a link — and where they go:
//    manga  → chapters (CBZ, ZIP, PDF, or pictures)          manga/files.ts
//    anime, series, movies → videos (files, or a link to stream) video/files.ts
//    books  → the audiobook of a book on the Class shelf      src/library (addAudioFiles)
//  Everything picked stays on this device; nothing is uploaded.
// ═══════════════════════════════════════════════
import type { MediaType } from "@/types/media";
import * as G from "../../../library/gdrive.js";
import { addFiles, addFolder, isPicture, kindOf } from "@/manga/files";
import { addVideoFiles, addVideoLink, isVideo } from "@/video/files";

export type FileKind = "manga" | "video" | "audio";
export const kindFor = (t: MediaType | "BOOK"): FileKind => (t === "MANGA" ? "manga" : t === "BOOK" ? "audio" : "video");

const isAudio = (f: File) => /^audio\//.test(f.type) || /\.(mp3|m4a|m4b|aac|ogg|oga|opus|wav|flac)$/i.test(f.name);
export const KINDS: Record<FileKind, { accept: string; mimes: string[]; what: string; fits: (f: File) => boolean; links: boolean }> = {
  manga: {
    accept: ".cbz,.zip,.pdf,application/pdf,application/zip,image/*",
    mimes: ["application/pdf", "application/zip", "application/x-zip-compressed", "application/x-cbz", "application/vnd.comicbook+zip", "application/octet-stream", "image/jpeg", "image/png", "image/webp", "image/gif"],
    what: "Chapters you own: CBZ, ZIP or PDF files, or pictures (a folder of pictures is one chapter).",
    fits: (f) => !!kindOf(f) || isPicture(f), links: false
  },
  video: {
    accept: "video/*,.mp4,.m4v,.webm,.mkv,.mov",
    mimes: ["video/mp4", "video/webm", "video/x-matroska", "video/quicktime", "video/x-m4v", "application/octet-stream"],
    what: "Episodes or the movie, as video files you own, or a link to stream it.",
    fits: isVideo, links: true
  },
  audio: {
    accept: "audio/*,.m4b,.mp3,.m4a,.ogg,.wav,.flac",
    mimes: ["audio/mpeg", "audio/mp4", "audio/x-m4b", "audio/x-m4a", "audio/aac", "audio/ogg", "audio/wav", "audio/flac", "application/octet-stream"],
    what: "Its audiobook, as audio files you own (one per chapter is fine).",
    fits: isAudio, links: false
  }
};

export const canFolder = () => "webkitdirectory" in document.createElement("input") && !/iPad|iPhone|iPod/.test(navigator.userAgent);
export const driveReady = () => G.pickerReady();

export function fromComputer(kind: FileKind, folder = false): Promise<File[]> {
  return new Promise((resolve) => {
    const i = document.createElement("input");
    i.type = "file"; i.multiple = true; i.hidden = true;
    if (folder) i.setAttribute("webkitdirectory", "");
    else i.accept = KINDS[kind].accept;
    i.addEventListener("change", () => { resolve([...(i.files || [])].filter(KINDS[kind].fits)); i.remove(); });
    i.addEventListener("cancel", () => { resolve([]); i.remove(); });
    document.body.append(i);
    i.click();
  });
}
export async function fromDrive(kind: FileKind, onEach?: (n: number, total: number) => void): Promise<File[]> {
  const files = await G.pickFiles({ title: kind === "manga" ? "Pick chapters from Google Drive" : kind === "video" ? "Pick videos from Google Drive" : "Pick audio files from Google Drive", mimeTypes: KINDS[kind].mimes, onEach });
  return files.filter(KINDS[kind].fits);
}

export interface Picked { files: File[]; folder: boolean; links: string[] }
export const nothing = (p: Picked) => !p.files.length && !p.links.length;

// Put the picked files with a collection title → a short summary ("3 chapters", "1 video and 1 link")
export async function attachToTitle(titleId: string, mediaType: MediaType, p: Picked): Promise<string> {
  const kind = kindFor(mediaType);
  const parts: string[] = [];
  if (kind === "manga" && p.files.length) {
    const pics = p.files.filter(isPicture), docs = p.files.filter((f) => !isPicture(f));
    let n = docs.length ? await addFiles(titleId, docs) : 0;
    if (pics.length) n += await addFolder(titleId, pics);
    if (n) parts.push(`${n} chapter${n === 1 ? "" : "s"}`);
  }
  if (kind === "video") {
    const n = p.files.length ? await addVideoFiles(titleId, p.files) : 0;
    if (n) parts.push(`${n} video${n === 1 ? "" : "s"}`);
    let l = 0;
    for (const url of p.links) if (await addVideoLink(titleId, url)) l++;
    if (l) parts.push(`${l} link${l === 1 ? "" : "s"}`);
  }
  return parts.join(" and ");
}
export const mb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);

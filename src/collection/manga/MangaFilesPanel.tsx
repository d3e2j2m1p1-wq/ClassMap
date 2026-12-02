// ═══════════════════════════════════════════════
//  My collection: a manga's chapters from your own files (CBZ, PDF or a folder of pictures),
//  with read marks, and links to official places to read or buy it. Shown on a manga's page in
//  place of Vetro's online reader.
// ═══════════════════════════════════════════════
import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpen, Check, FolderOpen, FileUp, Trash2, ExternalLink } from "lucide-react";
import { db } from "@/db/localDb";
import { setMangaChapterReadExplicit } from "@/db/mangaRepository";
import type { TitleItem } from "@/types/media";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { listChapters, addFiles, addFolder, deleteChapter, chapterLabel, type ChapterInfo } from "./files";

export const fileChapterKey = (id: string) => `file:${id}`;
const mb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);

function pick(folder: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const i = document.createElement("input");
    i.type = "file"; i.multiple = true; i.hidden = true;
    if (folder) i.setAttribute("webkitdirectory", "");
    else i.accept = ".cbz,.zip,.pdf,application/pdf,application/zip";
    i.addEventListener("change", () => { resolve([...(i.files || [])]); i.remove(); });
    i.addEventListener("cancel", () => { resolve([]); i.remove(); });
    document.body.append(i);
    i.click();
  });
}
const canFolder = () => "webkitdirectory" in document.createElement("input") && !/iPad|iPhone|iPod/.test(navigator.userAgent);

export function MangaFilesPanel({ item }: { item: TitleItem }) {
  const { notify } = useMiniNotification();
  const [chapters, setChapters] = useState<ChapterInfo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const reload = useCallback(() => { listChapters(item.id).then(setChapters); }, [item.id]);
  useEffect(reload, [reload]);
  const progress = useLiveQuery(() => db.mangaProgress.where("animeId").equals(item.id).toArray(), [item.id], []) ?? [];
  const byKey = useMemo(() => new Map(progress.map((p) => [p.chapterKey, p])), [progress]);
  const resume = useMemo(() => (chapters || []).find((c) => !byKey.get(fileChapterKey(c.id))?.isRead), [chapters, byKey]);
  const q = encodeURIComponent(item.titleEn || item.title);

  const add = async (folder: boolean) => {
    const files = await pick(folder);
    if (!files.length) return;
    setBusy(true);
    try {
      const n = folder ? await addFolder(item.id, files) : await addFiles(item.id, files);
      notify({ title: n ? `Added ${n} chapter${n === 1 ? "" : "s"}` : "No chapters found", subtitle: n ? "Kept on this device only." : "Choose CBZ, ZIP or PDF files, or a folder of pictures." });
    } catch {
      notify({ title: "The files couldn't be saved", subtitle: "The device may be out of space." });
    }
    setBusy(false);
    reload();
  };

  return (
    <section className="space-y-3" data-testid="manga-files">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">Read from your files</h2>
          <p className="text-xs text-[var(--text-secondary)]">CBZ, PDF or a folder of pictures, one chapter each. They stay on this device.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy} onClick={() => void add(false)} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold hover:text-vetro-orange">
            <FileUp className="h-3.5 w-3.5" /> Add files
          </button>
          {canFolder() && (
            <button type="button" disabled={busy} onClick={() => void add(true)} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold hover:text-vetro-orange">
              <FolderOpen className="h-3.5 w-3.5" /> Add a folder
            </button>
          )}
        </div>
      </div>

      {resume && (
        <Link href={`/manga/${item.id}/read/${resume.id}`} className="inline-flex items-center gap-2 rounded-full bg-vetro-orange px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95">
          <BookOpen className="h-4 w-4" /><span>Read {chapterLabel(resume.name)}</span>
        </Link>
      )}

      {chapters && chapters.length > 0 && (
        <div className="overflow-hidden rounded-ios-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--divider-inset)] max-h-[460px] overflow-y-auto">
          {chapters.map((c) => {
            const p = byKey.get(fileChapterKey(c.id));
            const read = Boolean(p?.isRead);
            return (
              <div key={c.id} className="flex items-center gap-3 px-4 py-2.5" data-chapter={c.name}>
                <button type="button" aria-label={read ? "Mark unread" : "Mark read"} aria-pressed={read}
                  onClick={() => void setMangaChapterReadExplicit(item.id, fileChapterKey(c.id), !read, p?.pageCount || 0)}
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${read ? "bg-vetro-green border-vetro-green text-white" : "border-[var(--border-subtle)]"}`}>
                  {read && <Check className="h-3.5 w-3.5" />}
                </button>
                <Link href={`/manga/${item.id}/read/${c.id}`} className="min-w-0 flex-1">
                  <span className={`block truncate text-sm font-semibold ${read ? "text-[var(--text-secondary)]" : ""}`}>{chapterLabel(c.name)}</span>
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    {c.kind === "images" ? `${c.names.length} pictures` : c.kind.toUpperCase()} · {mb(c.size)}
                    {p && !read && p.pageCount ? ` · page ${p.pageIndex + 1} of ${p.pageCount}` : ""}
                  </span>
                </Link>
                <button type="button" aria-label={`Delete ${chapterLabel(c.name)}`} onClick={async () => { await deleteChapter(c.id); reload(); }}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-red-400">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {chapters && chapters.length === 0 && (
        <div className="rounded-ios-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 text-xs text-[var(--text-secondary)]">
          No chapters yet. Add the files you own, or read it on an official site:
        </div>
      )}
      <div className="flex flex-wrap gap-2 text-xs">
        {[["MANGA Plus", `https://mangaplus.shueisha.co.jp/search_result?keyword=${q}`], ["VIZ", `https://www.viz.com/search?search=${q}`], ["BOOK☆WALKER", `https://global.bookwalker.jp/search/?word=${q}`]].map(([label, href]) => (
          <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-1.5 font-semibold hover:text-vetro-orange">
            {label} <ExternalLink className="h-3 w-3" />
          </a>
        ))}
      </div>
    </section>
  );
}

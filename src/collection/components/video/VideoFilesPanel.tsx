// ═══════════════════════════════════════════════
//  ClassMap Library: an anime's, series' or movie's own videos — files from this computer or
//  Google Drive, or links to stream — on its page. Tap one to play it in the video player.
//  Episodes found in the file names ("S01E05", "Episode 7") also play from the episode list.
// ═══════════════════════════════════════════════
import React, { useCallback, useEffect, useState } from "react";
import { FileUp, FolderOpen, Link2, Loader2, Play, Trash2, Cloud, CloudDownload } from "lucide-react";
import type { TitleItem } from "@/types/media";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { fromComputer, fromDrive, attachToTitle, canFolder, driveReady, mb } from "@/lib/files/sources";
import { listVideos, deleteVideo, isVideoLink, type VideoInfo } from "@/video/files";
import { CloudBar, getOne, useSyncedReload } from "@/components/files/CloudBar";

export function VideoFilesPanel({ item, onPlay }: { item: TitleItem; onPlay: (v: VideoInfo) => void }) {
  const { notify } = useMiniNotification();
  const [videos, setVideos] = useState<VideoInfo[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState("");
  const [getting, setGetting] = useState<string | null>(null);
  const reload = useCallback(() => { listVideos(item.id).then(setVideos); }, [item.id]);
  useEffect(reload, [reload]);
  useSyncedReload(reload);
  // a video on another device: from Drive, then play it
  const tap = async (v: VideoInfo) => {
    if (v.here) return onPlay(v);
    if (!v.drive) { notify({ title: "This video is on another device", subtitle: "Turn on Keep in Google Drive there, and it can come here.", expanded: true }); return; }
    setGetting(v.id);
    const ok = await getOne("video", v.id, notify);
    setGetting(null);
    reload();
    if (ok) onPlay({ ...v, here: true });
  };

  const add = async (from: "files" | "folder" | "drive" | "link") => {
    let files: File[] = [];
    const links: string[] = [];
    if (from === "link") {
      if (!isVideoLink(link)) { notify({ title: "That isn't a web address", subtitle: "It should start with https://" }); return; }
      links.push(link.trim());
    }
    setBusy(true);
    try { if (from !== "link") files = from === "drive" ? await fromDrive("video") : await fromComputer("video", from === "folder"); }
    catch (e) { if (!/popup_closed|access_denied/.test(e instanceof Error ? e.message : "")) notify({ title: "Couldn't open Google Drive", subtitle: "Try again, or pick the files from this computer." }); }
    if (files.length || links.length) {
      try {
        const kept = await attachToTitle(item.id, item.mediaType, { files, folder: from === "folder", links });
        notify({ title: kept ? `Added ${kept}` : "No videos found", subtitle: kept ? (links.length ? "The video plays from where it is, on any of your devices." : from === "drive" ? "Your other devices can get them from Google Drive too." : "Kept on this device.") : "Choose video files (MP4, WebM, MKV…)." });
        if (from === "link") { setLink(""); setLinkOpen(false); }
      } catch { notify({ title: "The files couldn't be saved", subtitle: "The device may be out of space." }); }
    }
    setBusy(false);
    reload();
  };
  const btn = "inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold hover:text-vetro-orange disabled:opacity-60";
  const label = (v: VideoInfo) => (v.episode != null ? `${v.season != null ? `S${v.season} · ` : ""}Episode ${v.episode}` : v.name.replace(/\.[a-z0-9]{2,4}$/i, ""));

  return (
    <section className="space-y-3" data-testid="video-files">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">Watch from your files</h2>
          <p className="text-xs text-[var(--text-secondary)]">Video files you own, or a link to stream.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {busy && <Loader2 className="h-4 w-4 animate-spin text-[var(--text-secondary)]" aria-label="Adding" />}
          <button type="button" disabled={busy} onClick={() => void add("files")} className={btn}><FileUp className="h-3.5 w-3.5" /> Add videos</button>
          {canFolder() && <button type="button" disabled={busy} onClick={() => void add("folder")} className={btn}><FolderOpen className="h-3.5 w-3.5" /> Add a folder</button>}
          {driveReady() && <button type="button" disabled={busy} onClick={() => void add("drive")} className={btn}>From Google Drive</button>}
          <button type="button" disabled={busy} aria-expanded={linkOpen} onClick={() => setLinkOpen((o) => !o)} className={btn}><Link2 className="h-3.5 w-3.5" /> A link</button>
        </div>
      </div>
      {linkOpen && (
        <div className="flex gap-2">
          <input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add("link"); } }}
            placeholder="https://… a video you can stream" aria-label="Video link" autoFocus
            className="min-w-0 flex-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] px-3 py-1.5 text-sm" />
          <button type="button" className={btn} onClick={() => void add("link")}>Add</button>
        </div>
      )}
      {videos && <CloudBar kind="video" ownerId={item.id} items={videos} what={["video", "videos"]} onDone={reload} />}
      {videos && videos.length > 0 && (
        <div className="overflow-hidden rounded-ios-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] divide-y divide-[var(--divider-inset)] max-h-[420px] overflow-y-auto">
          {videos.map((v) => (
            <div key={v.id} className="flex items-center gap-3 px-4 py-2.5" data-video={v.name}>
              {v.here
                ? <button type="button" onClick={() => onPlay(v)} aria-label={`Play ${label(v)}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-vetro-orange text-white"><Play className="ml-0.5 h-3.5 w-3.5 fill-current" /></button>
                : <button type="button" onClick={() => void tap(v)} disabled={getting === v.id} aria-label={v.drive ? `Get ${label(v)} from Google Drive` : `${label(v)} is on another device`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    {getting === v.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : v.drive ? <CloudDownload className="h-3.5 w-3.5" /> : <Cloud className="h-3.5 w-3.5" />}
                  </button>}
              <button type="button" onClick={() => void tap(v)} className="min-w-0 flex-1 text-left">
                <span className={`block truncate text-sm font-semibold ${v.here ? "" : "text-[var(--text-secondary)]"}`}>{label(v)}</span>
                <span className="block truncate text-[11px] text-[var(--text-secondary)]">{v.kind === "link" ? v.url : !v.here ? (getting === v.id ? "Getting it from Google Drive…" : v.drive ? `In Google Drive · ${mb(v.size || 0)} · tap to get it` : "On another device") : `${v.name} · ${mb(v.size || 0)}${v.drive ? " · in Google Drive" : ""}`}</span>
              </button>
              <button type="button" aria-label={`Delete ${v.name}`} onClick={async () => { await deleteVideo(v.id); reload(); }} className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-red-400"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

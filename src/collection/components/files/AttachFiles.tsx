// ═══════════════════════════════════════════════
//  ClassMap Library: "Your files" in an add pop-up. Files picked here (from this computer, a
//  folder, Google Drive, or a link) wait in the pop-up and are kept with the title when it's added.
// ═══════════════════════════════════════════════
import React, { useState } from "react";
import { FileUp, FolderOpen, Link2, X } from "lucide-react";
import { KINDS, fromComputer, fromDrive, canFolder, driveReady, mb, type FileKind, type Picked } from "@/lib/files/sources";
import { isVideoLink } from "@/video/files";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { TwinOrbit } from "@/components/ui/twin-orbit";

const DRIVE = (
  <svg viewBox="0 0 87.3 78" width="15" height="14" aria-hidden="true"><path fill="#0066da" d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3L27.5 53H0c0 1.55.4 3.1 1.2 4.5z"/><path fill="#00ac47" d="M43.65 25 29.9 1.2c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44A9.06 9.06 0 0 0 0 53h27.5z"/><path fill="#ea4335" d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.5z"/><path fill="#00832d" d="M43.65 25 57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z"/><path fill="#2684fc" d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"/><path fill="#ffba00" d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z"/></svg>
);

export const emptyPicked = (): Picked => ({ files: [], folder: false, links: [] });

export function AttachFiles({ kind, value, onChange, extra }: { kind: FileKind; value: Picked; onChange: (p: Picked) => void; extra?: React.ReactNode }) {
  const { notify } = useMiniNotification();
  const [busy, setBusy] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState("");
  const k = KINDS[kind];
  const addFiles = (files: File[], folder = false) => {
    if (!files.length) return;
    onChange({ ...value, files: [...value.files, ...files], folder: value.folder || folder });
  };
  const drive = async () => {
    setBusy("drive");
    try { addFiles(await fromDrive(kind, (n, t) => setBusy(`Downloading ${n} of ${t}…`))); }
    catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (!/popup_closed|access_denied/.test(msg)) notify({ title: "Couldn't open Google Drive", subtitle: "Try again, or pick the files from this computer.", tone: "error", expanded: true });
    }
    setBusy(null);
  };
  const addLink = () => {
    if (!isVideoLink(link)) { notify({ title: "That isn't a web address", subtitle: "It should start with https://", tone: "error" }); return; }
    onChange({ ...value, links: [...value.links, link.trim()] });
    setLink(""); setLinkOpen(false);
  };
  const btn = "inline-flex items-center gap-1.5 rounded-full bg-[var(--cm-round-bg)] border border-[var(--cm-round-border)] px-3 py-1.5 text-xs font-bold hover:text-vetro-orange disabled:opacity-60";
  const size = value.files.reduce((n, f) => n + f.size, 0);
  return (
    <section className="space-y-2" data-testid="attach-files" aria-label="Your files">
      <div>
        <h4 className="text-xs font-black uppercase tracking-wider text-[var(--text-secondary)]">Your files <span className="font-semibold normal-case tracking-normal">(optional)</span></h4>
        <p className="text-xs text-[var(--text-secondary)]">{k.what} They stay on this device.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} disabled={!!busy} onClick={async () => addFiles(await fromComputer(kind))}><FileUp className="h-3.5 w-3.5" />This computer</button>
        {canFolder() && <button type="button" className={btn} disabled={!!busy} onClick={async () => addFiles(await fromComputer(kind, true), true)}><FolderOpen className="h-3.5 w-3.5" />A folder</button>}
        {driveReady() && <button type="button" className={btn} disabled={!!busy} onClick={() => void drive()}>{busy && busy !== "link" ? <TwinOrbit size="sm" /> : DRIVE}Google Drive</button>}
        {k.links && <button type="button" className={btn} disabled={!!busy} aria-expanded={linkOpen} onClick={() => setLinkOpen((o) => !o)}><Link2 className="h-3.5 w-3.5" />A link</button>}
        {extra}
      </div>
      {busy && busy !== "drive" && <p className="text-xs font-semibold text-[var(--text-secondary)]" aria-live="polite">{busy}</p>}
      {linkOpen && (
        <div className="flex gap-2">
          <input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLink(); } }}
            placeholder="https://… a video you can stream" aria-label="Video link" autoFocus
            className="min-w-0 flex-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)] px-3 py-1.5 text-sm" />
          <button type="button" className={btn} onClick={addLink}>Add</button>
        </div>
      )}
      {(value.files.length > 0 || value.links.length > 0) && (
        <ul className="max-h-36 space-y-1 overflow-y-auto rounded-2xl bg-[var(--cm-chip-bg)] p-2 text-xs" aria-label="Picked files">
          {value.files.map((f, i) => (
            <li key={i + f.name} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-semibold">{(f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name}</span>
              <span className="text-[var(--text-secondary)]">{mb(f.size)}</span>
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => onChange({ ...value, files: value.files.filter((_, j) => j !== i) })} className="rounded-full p-0.5 hover:text-red-400"><X className="h-3.5 w-3.5" /></button>
            </li>
          ))}
          {value.links.map((l, i) => (
            <li key={"l" + i} className="flex items-center gap-2">
              <Link2 className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 flex-1 truncate font-semibold">{l}</span>
              <button type="button" aria-label={`Remove ${l}`} onClick={() => onChange({ ...value, links: value.links.filter((_, j) => j !== i) })} className="rounded-full p-0.5 hover:text-red-400"><X className="h-3.5 w-3.5" /></button>
            </li>
          ))}
          {value.files.length > 1 && <li className="pt-1 text-[var(--text-secondary)]">{value.files.length} files · {mb(size)}</li>}
        </ul>
      )}
    </section>
  );
}

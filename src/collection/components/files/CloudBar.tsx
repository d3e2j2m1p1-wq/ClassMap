// ═══════════════════════════════════════════════
//  ClassMap Library: under a title's own files — "Keep in Google Drive" (so your other devices
//  can get them), and getting the ones that are on another device (lib/files/cloud.ts).
// ═══════════════════════════════════════════════
import React, { useEffect, useState } from "react";
import { Cloud, CloudDownload } from "lucide-react";
import { useVetroAuth } from "@/components/providers/AuthProvider";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { getFromDrive, keepOn, setKeep, type CloudKind } from "@/lib/files/cloud";
import { mb } from "@/lib/files/sources";
import { TwinOrbit } from "@/components/ui/twin-orbit";

interface Item { id: string; here: boolean; drive?: { ids: string[] }; size?: number; kind?: string }

// the list again when the sync brings changes (or files come from Drive)
export function useSyncedReload(reload: () => void) {
  useEffect(() => {
    addEventListener("cm-library-synced", reload);
    return () => removeEventListener("cm-library-synced", reload);
  }, [reload]);
}

// one file from Drive, from a tap on it → true if it came
export async function getOne(kind: CloudKind, id: string, notify: ReturnType<typeof useMiniNotification>["notify"]) {
  try { return (await getFromDrive([{ kind, id }])) > 0; }
  catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (!/popup_closed|access_denied/.test(msg)) notify({ title: "Couldn't get it from Google Drive", subtitle: "Check the connection and try again.", tone: "error" });
    return false;
  }
}

export function CloudBar({ kind, ownerId, items, what, onDone }: { kind: CloudKind; ownerId: string; items: Item[]; what: [string, string]; onDone: () => void }) {
  const { user, isConfigured, syncNow } = useVetroAuth();
  const { notify } = useMiniNotification();
  const [keep, setKeepState] = useState(() => keepOn(ownerId));
  const [getting, setGetting] = useState<string | null>(null);
  useEffect(() => {
    const f = () => setKeepState(keepOn(ownerId));
    f();
    addEventListener("cm-library-synced", f);
    return () => removeEventListener("cm-library-synced", f);
  }, [ownerId]);

  const files = items.filter((i) => i.kind !== "link");
  const away = files.filter((i) => !i.here);
  const inDrive = away.filter((i) => i.drive);
  const elsewhere = away.length - inDrive.length;
  const n = (k: number) => `${k} ${k === 1 ? what[0] : what[1]}`;

  const toggle = async () => {
    const on = !keep;
    setKeep(kind, ownerId, on);
    setKeepState(on);
    if (on) { notify({ title: "Keeping a copy in Google Drive", subtitle: `This device's ${what[1]} go up at the next sync.`, tone: "info" }); await syncNow(true); }
  };
  const getAll = async () => {
    setGetting(`0 of ${inDrive.length}`);
    try {
      const got = await getFromDrive(inDrive.map((i) => ({ kind, id: i.id })), (a, b) => setGetting(`${a} of ${b}`));
      notify({ title: `Got ${n(got)} from Google Drive`, subtitle: "They're on this device now.", tone: "success" });
    } catch (e) {
      if (!/popup_closed|access_denied/.test(e instanceof Error ? e.message : "")) notify({ title: "Couldn't get them from Google Drive", subtitle: "Check the connection and try again.", tone: "error" });
    }
    setGetting(null);
    onDone();
  };

  if (!isConfigured || (!user && !away.length)) return null;
  return (
    <div className="space-y-2" data-testid="cloud-bar">
      {away.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-ios-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
          <Cloud className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
          <span className="min-w-0 flex-1 text-[var(--text-secondary)]" data-testid="cloud-away">
            {inDrive.length > 0 && `${n(inDrive.length)} in Google Drive (${mb(inDrive.reduce((s, i) => s + (i.size || 0), 0))}).`}
            {inDrive.length > 0 && elsewhere > 0 && " "}
            {elsewhere > 0 && `${n(elsewhere)} on another device. To get ${elsewhere === 1 ? "it" : "them"} here, turn on Keep in Google Drive on that device.`}
          </span>
          {inDrive.length > 0 && (
            <button type="button" onClick={() => void getAll()} disabled={!!getting}
              className="inline-flex items-center gap-1.5 rounded-full bg-vetro-orange px-3 py-1.5 font-semibold text-white disabled:opacity-70">
              {getting ? <TwinOrbit size="sm" /> : <CloudDownload className="h-3.5 w-3.5" />}
              {getting ? `Getting ${getting}…` : `Get ${inDrive.length === 1 ? "it" : `all ${inDrive.length}`}`}
            </button>
          )}
        </div>
      )}
      {user && (
        <label className="flex cursor-pointer items-center gap-3 text-xs">
          <input type="checkbox" role="switch" checked={keep} onChange={() => void toggle()} className="h-4 w-4 accent-[rgb(var(--cm-accent))]" />
          <span>
            <b className="font-semibold">Keep in Google Drive</b>
            <span className="block text-[var(--text-secondary)]">A copy of this device's {what[1]} goes in your Drive, so your other devices can get them. Uses your Drive's space.</span>
          </span>
        </label>
      )}
    </div>
  );
}

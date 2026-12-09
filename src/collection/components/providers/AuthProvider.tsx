// ═══════════════════════════════════════════════
//  ClassMap Library · Google Drive sync (in place of Vetro's email sign-in).
//  Turning it on asks Google for one narrow permission (drive.file) and keeps one file, "ClassMap
//  Library.json", in your own Drive (lib/google/librarySync.ts). The token lives in memory for
//  about an hour; after that, or after a reload, one tap on "Reconnect" brings it back.
//  Changes go up a few seconds after you make them; other devices' changes come down when you
//  turn sync on, come back to the tab, or tap Sync.
// ═══════════════════════════════════════════════
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import * as G from "../../../library/gdrive.js";
import { connectReturn } from "../../../site/gtoken.js";
import { onAccount } from "../../../site/account.js";
import { setDrive } from "../../../site/drivestatus.js";
import { syncOnce, onLocalChange } from "@/lib/google/librarySync";
import { uploadPending, emptyTrash } from "@/lib/files/cloud";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";

export type AuthMode = "guest" | "authenticated";
// paused: sync is on, but Google needs a tap to carry on (after a reload or an hour)
export type SyncState = "idle" | "syncing" | "synced" | "paused" | "error";

interface SyncUser { email: string }
interface AuthContextValue {
  authMode: AuthMode;
  user: SyncUser | null;
  isConfigured: boolean;
  syncState: SyncState;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  pendingCount: number;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: (silent?: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const KEY = "cm-lib-sync";
interface Saved { email?: string; fileId?: string; lastSyncedAt?: string }
const read = (): Saved => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; } };
const write = (s: Saved) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { notify } = useMiniNotification();
  const [saved, setSaved] = useState<Saved>(read);
  const [syncState, setSyncState] = useState<SyncState>(() => (read().email ? "paused" : "idle"));
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const timer = useRef<number>(0);
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const configured = G.syncReady();

  const update = (s: Saved) => { write(s); savedRef.current = s; setSaved(s); };

  const run = useCallback(async (silent = true): Promise<void> => {
    const s = savedRef.current;
    if (!s.email) return;
    if (!G.hasToken() && !(await G.silentToken())) { setSyncState("paused"); return; }
    if (running.current) { again.current = true; return running.current; }
    setSyncState("syncing");
    running.current = (async () => {
      try {
        let r = await syncOnce(s.fileId || null);
        // "Keep in Google Drive": copies of this device's files go up, then their places are saved
        await emptyTrash();
        const up = await uploadPending();
        if (up) {
          r = await syncOnce(r.fileId || s.fileId || null);
          notify({ title: `Copied ${up} ${up === 1 ? "file" : "files"} to Google Drive`, subtitle: "Your other devices can get them now.", tone: "success" });
          dispatchEvent(new CustomEvent("cm-library-synced"));
        }
        const next = { ...savedRef.current, fileId: r.fileId || savedRef.current.fileId, lastSyncedAt: new Date().toISOString() };
        update(next);
        setPending(0);
        setLastSyncError(null);
        setSyncState("synced");
        if (!silent || r.pulled) notify({ title: r.pulled ? "Synced with Google Drive" : "Saved to Google Drive", subtitle: r.pulled ? `${r.pulled} ${r.pulled === 1 ? "change" : "changes"} from your other devices` : undefined, tone: "success" });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg === "expired") { setSyncState("paused"); }
        else { setSyncState("error"); setLastSyncError(msg); if (!silent) notify({ title: "Couldn't reach Google Drive", subtitle: "Your changes are safe on this device. Try again later.", tone: "error", expanded: true }); }
      } finally {
        running.current = null;
      }
      if (again.current) { again.current = false; await run(true); }
    })();
    return running.current;
  }, [notify]);

  // after a change here: up to Drive a few seconds later (several quick changes → one upload)
  useEffect(() => onLocalChange(() => {
    if (!savedRef.current.email) return;
    setPending((n) => n + 1);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void run(true), 4000);
  }), [run]);
  // Sign out in the header (ClassMap's one sign-in) turns off Drive sync here too; so does
  // signing in there with another account
  useEffect(() => onAccount((a) => {
    const s = savedRef.current;
    if (!s.email || (a && a.email === s.email)) return;
    update({});
    setSyncState("idle");
    setPending(0);
  }), []);
  // coming back to the tab: pick up other devices' changes
  useEffect(() => {
    const vis = () => { if (document.visibilityState === "visible" && savedRef.current.email) void run(true); };
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, [run]);

  // Turn sync on, or reconnect (must come from a tap: Google shows its own window)
  const signIn = useCallback(async () => {
    try {
      await G.signIn(savedRef.current.email || "");
      const email = await G.email();
      const s = savedRef.current;
      update(s.email && s.email !== email ? { email } : { ...s, email });   // a different account: start fresh
      setSyncState("syncing");
      await run(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!/popup_closed|access_denied/.test(msg)) notify({ title: "Google sign-in didn't work", subtitle: "Please try again.", tone: "error", expanded: true });
      if (savedRef.current.email) setSyncState("paused");
    }
  }, [run, notify]);

  const signOut = useCallback(async () => {
    G.signOut();
    update({});
    setSyncState("idle");
    setPending(0);
    notify({ title: "Google Drive sync is off", subtitle: "Everything stays on this device, and the copy in your Drive stays there.", tone: "info", expanded: true });
  }, [notify]);

  const syncNow = useCallback(async (silent = false) => {
    if (!G.hasToken() && !(await G.silentToken())) return signIn();
    return run(silent);
  }, [run, signIn]);

  // Opening Library: back from Google's sign-in page (started here)? finish turning sync on.
  // Otherwise, with the lasting connection, sync starts by itself (no button after a refresh).
  useEffect(() => {
    if (!configured) return;
    const back = connectReturn();
    if (back.app === "library" && back.result === "connected") { void signIn(); return; }
    if (back.app === "library" && back.result === "failed") notify({ title: "Google sign-in didn't work", subtitle: "Please try again.", tone: "error", expanded: true });
    if (savedRef.current.email && !G.hasToken()) {
      setConnecting(true);
      void G.silentToken().then((ok) => { setConnecting(false); if (ok) void run(true); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the Google Drive pill in the header (src/site/gpill.js)
  const [connecting, setConnecting] = useState(false);
  useEffect(() => {
    if (!configured) return;
    const state = !saved.email ? "" : syncState === "paused" ? (connecting ? "connecting" : "reconnect") : syncState === "syncing" ? "syncing" : syncState === "error" ? "error" : "synced";
    setDrive({ on: !!saved.email, email: saved.email || "", state, last: saved.lastSyncedAt ? Date.parse(saved.lastSyncedAt) : 0, what: "library",
      connect: () => void signIn(), syncNow: () => void syncNow(false) });
  }, [configured, saved, syncState, connecting, signIn, syncNow]);

  return (
    <AuthContext.Provider value={{
      authMode: saved.email ? "authenticated" : "guest",
      user: saved.email ? { email: saved.email } : null,
      isConfigured: configured,
      syncState, lastSyncedAt: saved.lastSyncedAt || null, lastSyncError,
      pendingCount: pending, signIn, signOut, syncNow
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useVetroAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useVetroAuth must be used inside AuthProvider");
  return ctx;
}

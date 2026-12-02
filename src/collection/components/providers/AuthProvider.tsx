
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState
} from "react";
import type { User } from "@supabase/supabase-js";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db/localDb";
import { getSupabaseClient, isSupabaseConfigured, authReturnUrl, finishSignInFromUrl } from "@/lib/supabase/client";
import { runTwoWaySync } from "@/lib/supabase/syncEngine";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";

export type AuthMode = "loading" | "guest" | "authenticated";
export type SyncState = "idle" | "syncing" | "synced" | "error";

interface AuthContextValue {
  authMode: AuthMode;
  user: User | null;
  isConfigured: boolean;
  syncState: SyncState;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  pendingCount: number;
  continueAsGuest: () => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<{ needsVerification: boolean }>;
  sendPasswordReset: (email: string) => Promise<void>;
  signInWithOAuth: (provider: "google" | "github") => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: (silent?: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const GUEST_STORAGE_KEY = "vetro_guest_mode";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { notify } = useMiniNotification();
  const [authMode, setAuthMode] = useState<AuthMode>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [syncState, setSyncState] = useState<SyncState>("idle");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const syncInFlight = useRef(false);
  const lastSessionUserId = useRef<string | null>(null);

  const pendingCount =
    useLiveQuery(async () => {
      const [t, ep, er, mp] = await Promise.all([
        db.titles.where("pendingSync").equals(1).count(),
        db.episodeProgress.where("pendingSync").equals(1).count(),
        db.episodeRatings.where("pendingSync").equals(1).count(),
        db.mangaProgress.where("pendingSync").equals(1).count()
      ]);
      return t + ep + er + mp;
    }, [], 0) ?? 0;

  const syncNow = useCallback(
    async (silent = false) => {
      const supabase = getSupabaseClient();
      if (!supabase || !user || syncInFlight.current) return;

      syncInFlight.current = true;
      setSyncState("syncing");
      setLastSyncError(null);

      if (!silent) {
        notify({
          title: "Syncing…",
          tag: "Cloud",
          tone: "sync",
          durationMs: 0
        });
      }

      try {
        const result = await runTwoWaySync(user.id);
        setLastSyncedAt(result.syncedAt);
        setSyncState("synced");
        if (!silent) {
          notify({
            title: "Synced",
            tag: "Cloud",
            subtitle: `Pushed ${result.pushedTitles} · Pulled ${result.pulledTitles}`,
            tone: "success",
            expanded: result.pushedTitles > 0 || result.pulledTitles > 0
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Sync failed";
        setLastSyncError(message);
        setSyncState("error");
        notify({
          title: "Sync Error",
          subtitle: message,
          tone: "error",
          expanded: true
        });
      } finally {
        syncInFlight.current = false;
      }
    },
    [notify, user]
  );

  // Hydrate initial session & subscribe to Supabase auth changes (without re-syncing on token refresh — v3.6.0 fix)
  useEffect(() => {
    db.syncMeta.get("supabase_last_synced_at").then((row) => {
      if (row?.value) setLastSyncedAt(row.value);
    });

    const supabase = getSupabaseClient();
    if (!supabase) {
      localStorage.setItem(GUEST_STORAGE_KEY, "true");
      setAuthMode("guest");
      return;
    }

    let mounted = true;
    // back from Google, GitHub or an email link
    void finishSignInFromUrl().then((r) => {
      if (r?.error) notify({ title: "Sign-in didn't finish", subtitle: r.error, tone: "error", expanded: true });
    });
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      if (data.session?.user) {
        lastSessionUserId.current = data.session.user.id;
        setUser(data.session.user);
        setAuthMode("authenticated");
      } else {
        setAuthMode("guest");
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);

      if (nextUser) {
        const isNewSignIn = lastSessionUserId.current !== nextUser.id;
        lastSessionUserId.current = nextUser.id;
        setAuthMode("authenticated");
        // Only trigger automatic sync on real sign-in, not silent TOKEN_REFRESHED
        if (event === "SIGNED_IN" && isNewSignIn) {
          setTimeout(() => {
            void runTwoWaySync(nextUser.id)
              .then((res) => {
                setLastSyncedAt(res.syncedAt);
                setSyncState("synced");
              })
              .catch(() => {});
          }, 300);
        }
      } else {
        lastSessionUserId.current = null;
        setAuthMode("guest");
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Realtime subscription on `public.anime` when signed in
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;

    const channel = supabase
      .channel(`vetro-anime-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "anime",
          filter: `user_id=eq.${user.id}`
        },
        () => {
          void syncNow(true);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, syncNow]);

  const continueAsGuest = useCallback(() => {
    localStorage.setItem(GUEST_STORAGE_KEY, "true");
    setAuthMode("guest");
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase keys are missing in .env.local.");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase keys are missing in .env.local.");
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: authReturnUrl()
      }
    });
    if (error) throw error;
    return { needsVerification: !data.session };
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase keys are missing in .env.local.");
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: authReturnUrl()
    });
    if (error) throw error;
  }, []);

  const signInWithOAuth = useCallback(async (provider: "google" | "github") => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase keys are missing in .env.local.");
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: authReturnUrl()
      }
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setAuthMode("guest");
    setSyncState("idle");
    notify({ title: "Signed out (Guest Mode active)", tone: "info" });
  }, [notify]);

  return (
    <AuthContext.Provider
      value={{
        authMode,
        user,
        isConfigured: isSupabaseConfigured,
        syncState,
        lastSyncedAt,
        lastSyncError,
        pendingCount,
        continueAsGuest,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        signInWithOAuth,
        signOut,
        syncNow
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useVetroAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useVetroAuth must be used inside AuthProvider");
  return ctx;
}

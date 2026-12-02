// My collection's optional sign-in and sync (Supabase). It's on only when the site is built with a
// Supabase project's address and public (anon) key: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY,
// kept in .env.production (deploy-collection-v3.ps1 -SupabaseUrl … -SupabaseAnonKey … writes it).
// Without them, My collection works on this device only, with no sign-in shown.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function config(): { url: string; key: string } {
  // tests (the dev server only) can point it at a pretend Supabase
  if (import.meta.env.DEV) {
    try {
      const t = JSON.parse(localStorage.getItem("cm-test-supabase") || "null");
      if (t?.url && t?.key) return { url: t.url, key: t.key };
    } catch { /* no test settings */ }
  }
  return {
    url: (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? "",
    key: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? "",
  };
}
const { url: supabaseUrl, key: supabaseAnonKey } = config();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

/** Where sign-in links and Google/GitHub send people back to: My collection itself. */
export const authReturnUrl = () => `${window.location.origin}/library/collection/`;

let browserClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!browserClient) {
    browserClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        flowType: "pkce",          // comes back as ?code=…, which leaves the #/… pages alone
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false, // AuthProvider finishes it (finishSignInFromUrl)
        storageKey: "cm-collection-auth",
      },
    });
  }
  return browserClient;
}

/** Back from Google, GitHub or an email link: trade the ?code for a session, then tidy the address. */
export async function finishSignInFromUrl(): Promise<{ error?: string } | null> {
  const q = new URLSearchParams(window.location.search);
  const code = q.get("code");
  const failed = q.get("error_description") || q.get("error");
  if (!code && !failed) return null;
  const tidy = () => history.replaceState(null, "", `${window.location.pathname}#/settings`);
  if (failed) { tidy(); return { error: failed }; }
  const supabase = getSupabaseClient();
  if (!supabase) { tidy(); return null; }
  const { error } = await supabase.auth.exchangeCodeForSession(code!);
  tidy();
  return error ? { error: error.message } : {};
}

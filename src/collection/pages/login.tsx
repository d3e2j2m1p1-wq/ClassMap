
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Mail, Lock, Eye, EyeOff, Sparkles, AlertTriangle } from "lucide-react";
import { MotionTokens } from "@/theme/motion";
import { useVetroTheme } from "@/components/providers/ThemeProvider";
import { useVetroAuth } from "@/components/providers/AuthProvider";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";

type EmailView = "buttons" | "signin" | "signup" | "reset";

export default function LoginPage() {
  const router = useRouter();
  const { resolvedTheme } = useVetroTheme();
  const {
    isConfigured,
    continueAsGuest,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    signInWithOAuth
  } = useVetroAuth();
  const { notify } = useMiniNotification();

  const [view, setView] = useState<EmailView>("buttons");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isDark = resolvedTheme === "dark";

  const handleGuest = () => {
    continueAsGuest();
    notify({ title: "On this device only", subtitle: "Your collection stays in this browser.", expanded: true });
    router.push("/");
  };

  const handleOAuth = async (provider: "google" | "github") => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await signInWithOAuth(provider);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "OAuth sign-in failed.");
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      if (view === "signin") {
        await signInWithEmail(email.trim(), password);
        notify({ title: "Welcome back!", tone: "success" });
        router.push("/");
      } else if (view === "signup") {
        const res = await signUpWithEmail(email.trim(), password);
        if (res.needsVerification) {
          notify({
            title: "Check your email",
            subtitle: "Confirm your link to complete sign-up.",
            expanded: true,
            tone: "info"
          });
          setView("signin");
        } else {
          notify({ title: "Account created!", tone: "success" });
          router.push("/");
        }
      } else if (view === "reset") {
        await sendPasswordReset(email.trim());
        notify({
          title: "Reset email sent",
          subtitle: "Check your inbox for the recovery link.",
          expanded: true,
          tone: "success"
        });
        setView("signin");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-dvh flex flex-col items-center justify-center p-5 text-[var(--text-primary)]">
      <div className="w-full max-w-[420px] space-y-6">
        {/* ClassMap's wren and wordmark */}
        <div className="flex flex-col items-center text-center">
          <motion.img src="/art/wren.webp" alt="" width={804} height={728} className="h-20 w-auto select-none drop-shadow-xl"
            animate={{ y: [0, -4, 0], rotate: passwordFocused && !showPassword ? -8 : 0 }} transition={{ y: { duration: 3.4, repeat: Infinity, ease: "easeInOut" }, rotate: { duration: 0.3 } }} />
          <h1 className="mt-2 flex items-baseline gap-2 text-4xl font-black tracking-tight sm:text-5xl">
            ClassMap <em className="font-hand text-4xl font-bold not-italic text-vetro-orange sm:text-5xl" style={{ transform: "rotate(-4deg)", display: "inline-block" }}>My collection</em>
          </h1>
          <p className="mt-2.5 text-sm font-semibold text-[var(--text-secondary)]">
            Anime, movies, series and manga, in step across your devices.
          </p>
        </div>

        {/* Auth Card */}
        <div className="cm-frame rounded-[30px] p-6 space-y-4 !bg-[var(--glass-regular-bg)] !border !border-[var(--glass-outer-stroke)] !backdrop-blur-2xl">
          {!isConfigured && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-vetro-orange/15 px-3.5 py-2.5 text-xs font-semibold leading-relaxed">
              <AlertTriangle className="h-4 w-4 shrink-0 text-vetro-orange mt-0.5" />
              <div>Signing in isn't set up on this site. Your collection is kept on this device.</div>
            </div>
          )}

          <p className="text-[11px] leading-relaxed opacity-70" data-testid="login-privacy">
            Signing in is optional. If you do, your email and your collection (titles, progress and
            ratings) are kept in My collection's Supabase database so your devices stay in step.
            Titles in the secret folder stay on this device. Manga files and videos are never uploaded.{" "}
            <a href="/privacy/#collection" className="underline">Privacy</a>
          </p>

          {errorMsg && (
            <div className="rounded-ios-sm bg-vetro-deepRed/20 border border-vetro-deepRed/40 px-3.5 py-2.5 text-xs text-red-200 dark:text-red-200 text-red-900">
              {errorMsg}
            </div>
          )}

          <AnimatePresence mode="wait">
            {view === "buttons" ? (
              <motion.div
                key="buttons"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={MotionTokens.standard}
                className="space-y-2.5"
              >
                <motion.button
                  type="button"
                  disabled={!isConfigured || busy}
                  whileTap={{ scale: 0.97 }}
                  transition={MotionTokens.press}
                  onClick={() => void handleOAuth("google")}
                  className="flex w-full items-center justify-center gap-2.5 rounded-full bg-white text-[#1A1A1A] py-3 text-sm font-semibold shadow-sm disabled:opacity-45"
                >
                  <span>Continue with Google</span>
                </motion.button>

                <motion.button
                  type="button"
                  disabled={!isConfigured || busy}
                  whileTap={{ scale: 0.97 }}
                  transition={MotionTokens.press}
                  onClick={() => void handleOAuth("github")}
                  className="flex w-full items-center justify-center gap-2.5 rounded-full bg-[#1C1C1E] text-white border border-white/15 py-3 text-sm font-semibold shadow-sm disabled:opacity-45"
                >
                  <span>Continue with GitHub</span>
                </motion.button>

                <motion.button
                  type="button"
                  disabled={!isConfigured || busy}
                  whileTap={{ scale: 0.97 }}
                  transition={MotionTokens.press}
                  onClick={() => setView("signin")}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-vetro-orange text-white py-3 text-sm font-semibold shadow-sm disabled:opacity-45"
                >
                  <Mail className="h-4 w-4" />
                  <span>Sign in with Email</span>
                </motion.button>

                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={handleGuest}
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-vetro-orange hover:underline"
                  >
                    <Sparkles className="h-4 w-4" />
                    Keep using it on this device only
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.form
                key={view}
                onSubmit={handleEmailSubmit}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={MotionTokens.standard}
                className="space-y-3"
              >
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setView("buttons");
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  All sign-in options
                </button>

                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full rounded-full bg-black/5 dark:bg-white/10 pl-10 pr-4 py-3 text-sm outline-none focus:ring-2 focus:ring-vetro-orange"
                  />
                </div>

                {view !== "reset" && (
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={password}
                      onFocus={() => setPasswordFocused(true)}
                      onBlur={() => setPasswordFocused(false)}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      className="w-full rounded-full bg-black/5 dark:bg-white/10 pl-10 pr-11 py-3 text-sm outline-none focus:ring-2 focus:ring-vetro-orange"
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                )}

                <motion.button
                  type="submit"
                  disabled={busy}
                  whileTap={{ scale: 0.97 }}
                  transition={MotionTokens.press}
                  className="w-full rounded-full bg-vetro-orange py-3 text-sm font-semibold text-white shadow-sm disabled:opacity-50"
                >
                  {busy
                    ? "Please wait…"
                    : view === "signin"
                    ? "Sign In"
                    : view === "signup"
                    ? "Create Account"
                    : "Send Reset Link"}
                </motion.button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  {view === "signin" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setView("reset")}
                        className="text-[var(--text-secondary)] hover:text-vetro-orange"
                      >
                        Forgot password?
                      </button>
                      <button
                        type="button"
                        onClick={() => setView("signup")}
                        className="font-semibold text-vetro-orange"
                      >
                        Create account
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setView("signin")}
                      className="font-semibold text-vetro-orange"
                    >
                      Already have an account? Sign in
                    </button>
                  )}
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

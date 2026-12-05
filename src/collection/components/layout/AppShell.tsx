// ═══════════════════════════════════════════════
//  ClassMap Library's frame: one big glass frame, a pill menu sitting on its top edge, a column of
//  round icon buttons on its left edge, and ClassMap's wordmark, Google Drive sync and the light /
//  dark lens inside. On phones: no frame; the wordmark on top and a floating dock at the bottom.
// ═══════════════════════════════════════════════
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Library, Search, School, Calendar, Settings, BarChart3, Lock, Home, RefreshCw } from "lucide-react";
import { GestureThresholds, MotionTokens } from "@/theme/motion";
import { useVetroAuth } from "@/components/providers/AuthProvider";
import { addThemeSwitch, removeThemeSwitch } from "../../../ui/themeSwitch.js";
import { mountAppBar } from "../../../site/appbar.js";
import "../../../site/appbar.css";
import { cn } from "@/lib/cn";
import { pageOn } from "@/features";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

// the pill menu on top of the frame
const SECTIONS: NavItem[] = [
  { href: "/", label: "Collection", icon: Library },
  { href: "/books", label: "Class shelf", icon: School },
  { href: "/search", label: "Search", icon: Search },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/stats", label: "Statistics", icon: BarChart3 }
];
// the round buttons on its left edge
const SHORTCUTS: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search", label: "Search", icon: Search },
  { href: "/secret", label: "Secret Vault", icon: Lock },
  { href: "/settings", label: "Settings", icon: Settings }
];
// phones
const DOCK: NavItem[] = [
  { href: "/", label: "Collection", icon: Library },
  { href: "/books", label: "Class shelf", icon: School },
  { href: "/search", label: "Search", icon: Search },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/stats", label: "Statistics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings }
];

// ClassMap's light / dark switch (the lens over the little school scene)
function ThemeLens() {
  const ref = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { const el = ref.current!; addThemeSwitch(el); return () => removeThemeSwitch(el); }, []);
  return <button ref={ref} type="button" className="theme-switch cm-lens" title="Light / dark — tap, or drag the lens" aria-label="Dark mode" />;
}

// ClassMap's shared app bar: the apps, the language switch and the account (src/site/appbar.js)
function AppBar() {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => { mountAppBar(ref.current, { app: "library" }); }, []);
  return <div ref={ref} className="cm-bar-light" />;
}

const G_LOGO = (
  <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.5c-.5-1.4-.8-2.9-.8-4.5s.3-3.1.8-4.5l-7.9-6.2C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.7l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>
);
// Google Drive sync: off → "Sync with Google"; on → its state; paused → "Reconnect"
export function SyncButton({ compact = false }: { compact?: boolean }) {
  const { isConfigured, authMode, user, syncState, syncNow, signIn } = useVetroAuth();
  if (!isConfigured) return null;
  const on = authMode === "authenticated" && user;
  const label = !on ? "Sync with Google Drive" : syncState === "syncing" ? "Syncing…" : syncState === "paused" ? "Reconnect Google Drive" : syncState === "error" ? "Sync didn't work · try again" : "Saved to Google Drive";
  const dot = !on ? null : syncState === "paused" || syncState === "error" ? "bg-amber-400" : syncState === "synced" ? "bg-vetro-green" : null;
  return (
    <button type="button" onClick={() => void (on ? syncNow(false) : signIn())} aria-label={label + (on ? ` (${user!.email})` : "")} title={on ? `${label} · ${user!.email}` : label}
      className={cn("cm-sync cm-round relative gap-2 font-bold", compact ? "h-9 w-9 !px-0" : "h-9 px-3 text-xs")}>
      {syncState === "syncing" ? <RefreshCw className="h-4 w-4 animate-spin" /> : G_LOGO}
      {!compact && <span className="hidden sm:inline">{!on ? "Sync" : syncState === "paused" ? "Reconnect" : syncState === "syncing" ? "Syncing…" : syncState === "error" ? "Try again" : "Synced"}</span>}
      {dot && <i className={cn("absolute right-1 top-1 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--bg-surface)]", dot)} />}
    </button>
  );
}

const isActive = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" || pathname.startsWith("/title") : pathname.startsWith(href);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [dockVisible, setDockVisible] = useState(true);
  const lastScrollY = useRef(0);
  const downAccum = useRef(0);

  const isFullScreenRoute = pathname.includes("/read/");

  useEffect(() => {
    if (isFullScreenRoute) return;
    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastScrollY.current;
      lastScrollY.current = y;
      if (y <= 16) { downAccum.current = 0; setDockVisible(true); return; }
      if (delta > 0) {
        downAccum.current += delta;
        if (downAccum.current >= GestureThresholds.dockHideScrollDownPx) setDockVisible(false);
      } else if (delta < -GestureThresholds.dockRevealScrollUpPx) {
        downAccum.current = 0;
        setDockVisible(true);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isFullScreenRoute]);

  if (isFullScreenRoute) return <>{children}</>;

  return (
    <div className="relative min-h-dvh">
      <div className="cm-ambient" aria-hidden="true" />

      <div className="relative z-10 mx-auto w-full max-w-[1320px] px-3 pt-3 pb-dock-safe md:px-8 md:pl-6 md:pt-14 md:pb-12">
        <div className="md:flex md:items-start">
          {/* the round buttons on the frame's left edge */}
          <nav aria-label="Shortcuts" className="hidden md:flex sticky top-[22vh] z-30 -mr-7 mt-40 shrink-0 flex-col items-center gap-2 rounded-full cm-pill p-2">
            {SHORTCUTS.filter((s) => pageOn(s.href)).map((s) => {
              const Icon = s.icon;
              const active = s.href !== "/search" && isActive(pathname, s.href) && !(s.href === "/" && pathname !== "/");
              return (
                <Link key={s.label} href={s.href} aria-label={s.label} title={s.label}
                  className={cn("flex h-11 w-11 items-center justify-center rounded-full transition-colors",
                    active ? "bg-cm-cream text-cm-ink" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10")}>
                  <Icon className="h-[18px] w-[18px]" />
                </Link>
              );
            })}
          </nav>

          {/* the frame */}
          <div className="cm-frame relative min-w-0 flex-1 md:rounded-[40px] md:px-8 md:pb-8 md:pt-10 md:pl-12">
            {/* the pill menu on its top edge */}
            <nav aria-label="Sections" className="hidden md:flex absolute -top-7 left-1/2 z-30 -translate-x-1/2 items-center gap-1 rounded-full cm-pill p-1.5">
              {SECTIONS.filter((s) => pageOn(s.href)).map((s) => {
                const active = isActive(pathname, s.href);
                return (
                  <Link key={s.href} href={s.href} aria-current={active ? "page" : undefined}
                    className={cn("relative rounded-full px-5 py-2.5 text-sm font-bold transition-colors",
                      active ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]")}>
                    {active && <motion.span layoutId="cm-section-pill" transition={MotionTokens.barReveal} className="absolute inset-0 rounded-full bg-[var(--cm-chip-bg)] border border-[var(--glass-outer-stroke)]" />}
                    <span className="relative z-10">{s.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* ClassMap's wordmark, sync and the light / dark lens */}
            <header className="mb-5 flex items-center gap-3 md:mb-7" aria-label="ClassMap Library">
              <a className="cm-brand" href="/" aria-label="ClassMap home">
                <img src="/art/wren.webp" width="804" height="728" alt="" />
                <b>ClassMap</b><em>Library</em>
              </a>
              <div className="ml-auto flex items-center gap-2">
                <AppBar />
                <SyncButton />
                <ThemeLens />
              </div>
            </header>

            <main className="min-w-0">{children}</main>
          </div>
        </div>
      </div>

      {/* phones: the floating dock */}
      <motion.nav aria-label="Primary navigation" initial={false} animate={{ y: dockVisible ? 0 : 104, opacity: dockVisible ? 1 : 0 }}
        transition={MotionTokens.barReveal} className="md:hidden fixed bottom-4 inset-x-0 z-40 flex justify-center pointer-events-none"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
        <div className="pointer-events-auto cm-pill flex h-[60px] items-center gap-0.5 rounded-full px-[6px]">
          {DOCK.filter((d) => pageOn(d.href)).map((d) => {
            const active = isActive(pathname, d.href);
            const Icon = d.icon;
            return (
              <Link key={d.href} href={d.href} aria-label={d.label}
                className={cn("relative flex h-[46px] w-[48px] items-center justify-center rounded-full",
                  active ? "text-cm-ink" : "text-[var(--text-secondary)]")}>
                {active && <motion.span layoutId="cm-dock-active" transition={MotionTokens.barReveal} className="absolute inset-0.5 rounded-full bg-cm-cream" />}
                <Icon className="relative z-10 h-[20px] w-[20px]" />
              </Link>
            );
          })}
        </div>
      </motion.nav>
    </div>
  );
}

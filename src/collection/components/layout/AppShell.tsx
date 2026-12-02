// ═══════════════════════════════════════════════
//  My collection's frame, in ClassMap's look: one big glass frame, a pill menu sitting on its top
//  edge, a column of round icon buttons on its left edge, and ClassMap's wordmark inside.
//  On phones: no frame; the wordmark on top and a floating dock at the bottom.
// ═══════════════════════════════════════════════
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Library, Search, Headphones, Calendar, Settings, Sun, Moon, BarChart3, Lock, Home, UserRound, RefreshCw, Cloud } from "lucide-react";
import { GestureThresholds, MotionTokens } from "@/theme/motion";
import { useVetroTheme } from "@/components/providers/ThemeProvider";
import { useVetroAuth } from "@/components/providers/AuthProvider";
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
  { href: "/search", label: "Search", icon: Search },
  { href: "/books", label: "Books", icon: Headphones },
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
  { href: "/search", label: "Search", icon: Search },
  { href: "/books", label: "Books", icon: Headphones },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/stats", label: "Statistics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings }
];

const isActive = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" || pathname.startsWith("/title") : pathname.startsWith(href);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme, setMode } = useVetroTheme();
  const { authMode, user, syncState, syncNow } = useVetroAuth();
  const [dockVisible, setDockVisible] = useState(true);
  const lastScrollY = useRef(0);
  const downAccum = useRef(0);

  const isFullScreenRoute = pathname.startsWith("/login") || pathname.includes("/read/");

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

  const dark = resolvedTheme === "dark";
  const signedIn = authMode === "authenticated" && user;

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
            <button type="button" onClick={() => setMode(dark ? "light" : "dark")} aria-label={dark ? "Light mode" : "Dark mode"} title={dark ? "Light mode" : "Dark mode"}
              className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10">
              {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            {signedIn ? (
              <button type="button" onClick={() => void syncNow()} aria-label={`Sync now (${user!.email ?? "signed in"})`} title={user!.email ?? "Signed in"}
                className="mt-1 flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-cm-teal to-cm-coral text-sm font-black text-white">
                {syncState === "syncing" ? <RefreshCw className="h-4 w-4 animate-spin" /> : (user!.email || "?").slice(0, 1).toUpperCase()}
              </button>
            ) : pageOn("/login") ? (
              <Link href="/login" aria-label="Sign in" title="Sign in"
                className="mt-1 flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-cm-teal to-cm-coral text-white">
                <UserRound className="h-[18px] w-[18px]" />
              </Link>
            ) : null}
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

            {/* ClassMap's wordmark, and Classroom | My collection */}
            <header className="mb-5 flex items-center gap-3 md:mb-7" role="navigation" aria-label="ClassMap Library">
              <a className="cm-brand" href="/" aria-label="ClassMap home">
                <img src="/art/wren.webp" width="804" height="728" alt="" />
                <b>ClassMap</b><em>My collection</em>
              </a>
              <div className="ml-auto flex items-center gap-2">
                {signedIn && (
                  <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                    <Cloud className="h-3.5 w-3.5 text-vetro-green" /> {syncState === "syncing" ? "Syncing…" : "Synced"}
                  </span>
                )}
                <div className="cm-bar-switch">
                  <a href="/library/">Classroom</a>
                  <a href="/library/collection/" aria-current="page">My collection</a>
                </div>
                <button type="button" onClick={() => setMode(dark ? "light" : "dark")} aria-label="Toggle theme" className="cm-round h-9 w-9 md:hidden">
                  {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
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

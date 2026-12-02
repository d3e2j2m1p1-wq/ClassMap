
import React, { createContext, useContext, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { syncThemeSwitches } from "../../../ui/themeSwitch.js";

export type ThemeMode = "system" | "light" | "dark";

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: "light" | "dark";
  setMode: (mode: ThemeMode) => void;
  reducedMotion: boolean;
  setReducedMotion: (val: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

// One light / dark setting for all of ClassMap ("classmap_theme", which the lens switch in the
// header changes too). "system" is Library's own extra choice, kept in "vetro_theme_mode".
const THEME_STORAGE_KEY = "vetro_theme_mode";
const CLASSMAP_THEME_KEY = "classmap_theme";
const MOTION_STORAGE_KEY = "vetro_reduced_motion";

function readMode(): ThemeMode {
  try {
    const own = localStorage.getItem(THEME_STORAGE_KEY);
    if (own === "system") return "system";
    const site = localStorage.getItem(CLASSMAP_THEME_KEY);
    if (site === "dark" || site === "light") return site;
    if (own === "dark" || own === "light") return own;      // from before Library followed ClassMap's setting
  } catch { /* private mode */ }
  return "light";                                              // ClassMap's default
}
const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;
function paintTheme(next: "light" | "dark") {
  document.documentElement.classList.toggle("dark", next === "dark");
  document.body.classList.toggle("light", next === "light");
  syncThemeSwitches();
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(readMode);
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">(() => {
    const m = readMode();
    return m === "system" ? (systemDark() ? "dark" : "light") : m;
  });
  const [reducedMotion, setReducedMotionState] = useState(false);

  useEffect(() => {
    const savedMotion = localStorage.getItem(MOTION_STORAGE_KEY);
    if (savedMotion === "true") {
      setReducedMotionState(true);
    } else if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setReducedMotionState(true);
    }
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const next: "light" | "dark" = mode === "system" ? (mediaQuery.matches ? "dark" : "light") : mode;
      setResolvedTheme(next);
      paintTheme(next);
    };
    applyTheme();
    mediaQuery.addEventListener("change", applyTheme);
    return () => mediaQuery.removeEventListener("change", applyTheme);
  }, [mode]);

  // the lens switch changes body.light itself: follow it
  useEffect(() => {
    const obs = new MutationObserver(() => {
      const light = document.body.classList.contains("light");
      const next = light ? "light" : "dark";
      document.documentElement.classList.toggle("dark", !light);
      setResolvedTheme((cur) => {
        if (cur !== next) {
          setModeState(next);
          try { localStorage.removeItem(THEME_STORAGE_KEY); } catch { /* */ }
        }
        return next;
      });
    });
    obs.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    try {
      if (next === "system") localStorage.setItem(THEME_STORAGE_KEY, next);
      else { localStorage.removeItem(THEME_STORAGE_KEY); localStorage.setItem(CLASSMAP_THEME_KEY, next); }
    } catch { /* private mode */ }
  };

  const setReducedMotion = (val: boolean) => {
    setReducedMotionState(val);
    localStorage.setItem(MOTION_STORAGE_KEY, String(val));
  };

  return (
    <ThemeContext.Provider
      value={{ mode, resolvedTheme, setMode, reducedMotion, setReducedMotion }}
    >
      <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
        {children}
      </MotionConfig>
    </ThemeContext.Provider>
  );
}

export function useVetroTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useVetroTheme must be used inside ThemeProvider");
  return ctx;
}

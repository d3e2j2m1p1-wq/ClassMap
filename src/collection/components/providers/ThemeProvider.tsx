
import React, { createContext, useContext, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";

export type ThemeMode = "system" | "light" | "dark";

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: "light" | "dark";
  setMode: (mode: ThemeMode) => void;
  reducedMotion: boolean;
  setReducedMotion: (val: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const THEME_STORAGE_KEY = "vetro_theme_mode";
const MOTION_STORAGE_KEY = "vetro_reduced_motion";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("dark");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("dark");
  const [reducedMotion, setReducedMotionState] = useState(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
    if (savedTheme === "light" || savedTheme === "dark" || savedTheme === "system") {
      setModeState(savedTheme);
    }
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
      const next: "light" | "dark" =
        mode === "system" ? (mediaQuery.matches ? "dark" : "light") : mode;
      setResolvedTheme(next);
      document.documentElement.classList.toggle("dark", next === "dark");
    };

    applyTheme();
    mediaQuery.addEventListener("change", applyTheme);
    return () => mediaQuery.removeEventListener("change", applyTheme);
  }, [mode]);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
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

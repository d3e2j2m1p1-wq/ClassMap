// ═══════════════════════════════════════════════
//  ClassMap Library (classmap.dev/library): your collection (anime, manga, movies, series, from
//  Vetro) and the class library (the Class shelf, src/library) in one app. Vetro's pages and
//  components run on a small hash router (shims/router.tsx) instead of Next.js. Lookups go
//  through ClassMap's worker (/api/vetro/…). Everything stays in this browser (IndexedDB) unless
//  you turn on Google Drive sync, which keeps a copy in your own Drive.
// ═══════════════════════════════════════════════
import "@fontsource/nunito/latin-400.css";
import "@fontsource/nunito/latin-600.css";
import "@fontsource/nunito/latin-700.css";
import "@fontsource/nunito/latin-800.css";
import "@fontsource/nunito/latin-900.css";
import "@fontsource/caveat/latin-700.css";
import "./globals.css";
import "../styles/theme-switch.css";
import React from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { NotificationProvider } from "@/components/ui/MiniNotificationPill";
import { PwaProvider } from "@/components/providers/PwaProvider";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { AudiobookPlayerProvider } from "@/components/audio/AudiobookPlayerProvider";
import { AppShell } from "@/components/layout/AppShell";
import { Routes, go, type Route } from "./shims/router";
import HomePage from "./pages/home";
import SearchPage from "./pages/search";
import TitleDetailsPage from "./pages/title-id";
import CalendarPage from "./pages/calendar";
import StatsPage from "./pages/stats";
import SettingsPage from "./pages/settings";
import { MangaReader } from "./manga/MangaReader";
import SecretPage from "./pages/secret";
import ClassShelfPage from "./pages/class";
import { getLang } from "../library/i18n.js";
import { startSpanish } from "./translate.js";
import { bootDone } from "../site/orbit.js";

const routes: Route[] = [
  { path: "/", component: HomePage },
  { path: "/search", component: SearchPage },
  { path: "/title/:id", component: TitleDetailsPage },
  { path: "/calendar", component: CalendarPage },
  { path: "/stats", component: StatsPage },
  { path: "/settings", component: SettingsPage },
  { path: "/manga/:id/read/:chapter", component: MangaReader },
  { path: "/secret", component: SecretPage },
  { path: "/books", component: ClassShelfPage },
  { path: "/books/:id", component: ClassShelfPage },
];

function App() {
  return (
    <ThemeProvider>
      <NotificationProvider>
        <PwaProvider>
          <AuthProvider>
            <AudiobookPlayerProvider>
              
              <AppShell>
                <Routes routes={routes} fallback={HomePage} />
              </AppShell>
            </AudiobookPlayerProvider>
          </AuthProvider>
        </PwaProvider>
      </NotificationProvider>
    </ThemeProvider>
  );
}

// ClassMap pages mark light mode on <body>; the inline script in library/index.html chose it
document.body.classList.toggle("light", !document.documentElement.classList.contains("dark"));
document.documentElement.classList.remove("pre-light");

// Library opens on the Books shelf, or on your Collection if that's where you were last
// (library/index.html sends a bare /library/ to the shelf unless you were last in the Collection)
window.addEventListener("hashchange", () => {
  const p = location.hash.replace(/^#/, "").split("?")[0];
  try { if (p === "/" || p === "" || p === "/books") localStorage.setItem("cm-lib-last", p === "/books" ? "/books" : "/"); } catch { /* */ }
});
// a Send & receive link opened while Library is already open
window.addEventListener("hashchange", () => {
  const m = location.hash.match(/^#receive=([\w-]+)/);
  if (m) go(`/books?receive=${m[1]}`, true);
  const b = location.hash.match(/^#book=([\w-]+)/);           // a book from Recent in the app bar
  if (b) go(`/books?book=${b[1]}`, true);
});

// Spanish: the Collection pages are translated on screen (the Books shelf has its own Spanish)
if (getLang() === "es") { document.documentElement.lang = "es"; startSpanish(); }

createRoot(document.getElementById("vetro-root")!).render(<App />);
// once React has drawn the first screen, take down the loader
requestAnimationFrame(() => requestAnimationFrame(bootDone));

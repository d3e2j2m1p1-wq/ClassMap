// ═══════════════════════════════════════════════
//  ClassMap Library · My collection — Vetro (anime, manga, movies and series) inside ClassMap.
//  Vetro's own pages and components, on a small hash router (shims/router.tsx) instead of
//  Next.js. Lookups go through ClassMap's worker (/api/vetro/…). Your collection stays in this
//  browser (IndexedDB) unless you sign in to sync it.
// ═══════════════════════════════════════════════
import "@fontsource/nunito/latin-400.css";
import "@fontsource/nunito/latin-600.css";
import "@fontsource/nunito/latin-700.css";
import "@fontsource/nunito/latin-800.css";
import "@fontsource/nunito/latin-900.css";
import "@fontsource/caveat/latin-700.css";
import "./globals.css";
import React from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { NotificationProvider } from "@/components/ui/MiniNotificationPill";
import { PwaProvider } from "@/components/providers/PwaProvider";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { AudiobookPlayerProvider } from "@/components/audio/AudiobookPlayerProvider";
import { AppShell } from "@/components/layout/AppShell";
import { Routes, type Route } from "./shims/router";
import HomePage from "./pages/home";
import SearchPage from "./pages/search";
import TitleDetailsPage from "./pages/title-id";
import CalendarPage from "./pages/calendar";
import StatsPage from "./pages/stats";
import SettingsPage from "./pages/settings";
import { MangaReader } from "./manga/MangaReader";
import SecretPage from "./pages/secret";
import LoginPage from "./pages/login";

const routes: Route[] = [
  { path: "/", component: HomePage },
  { path: "/search", component: SearchPage },
  { path: "/title/:id", component: TitleDetailsPage },
  { path: "/calendar", component: CalendarPage },
  { path: "/stats", component: StatsPage },
  { path: "/settings", component: SettingsPage },
  { path: "/manga/:id/read/:chapter", component: MangaReader },
  { path: "/secret", component: SecretPage },
  { path: "/login", component: LoginPage },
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

createRoot(document.getElementById("vetro-root")!).render(<App />);


import { deleteAllChapters } from "@/manga/files";
import { pageOn } from "@/features";
import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Palette,
  Sparkles,
  Heart,
  Cloud,
  LogIn,
  LogOut,
  RefreshCw,
  Download,
  Upload,
  Trash2,
  Smartphone,
  Lock,
  BrainCircuit,
  Bell,
  HardDrive
} from "lucide-react";
import { useVetroTheme, type ThemeMode } from "@/components/providers/ThemeProvider";
import { useVetroAuth } from "@/components/providers/AuthProvider";
import { usePwa } from "@/components/providers/PwaProvider";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { InsetGroupedRow, InsetGroupedSection } from "@/components/ui/InsetGroupedList";
import { SpringPopupDialog } from "@/components/ui/SpringModal";
import { AiConnectSheet } from "@/components/settings/AiConnectSheet";
import { AI_PROVIDER_META, loadAiConfig } from "@/lib/ai/aiConnect";
import {
  isQuietRemindersEnabled,
  setQuietRemindersEnabled,
  showBrowserNotification
} from "@/lib/notifications/quietReminders";
import {
  clearLocalDatabase,
  exportLocalBackupJson,
  importLocalBackupJson
} from "@/db/titleRepository";

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" }
];

const FAV_STRIP_PREF_KEY = "vetro_show_favorites_strip";

export default function SettingsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { mode, setMode, reducedMotion, setReducedMotion } = useVetroTheme();
  const {
    authMode,
    user,
    isConfigured,
    syncState,
    lastSyncedAt,
    pendingCount,
    syncNow,
    signOut
  } = useVetroAuth();
  const {
    isStandalone,
    canPromptInstall,
    isIosSafari,
    notificationPermission,
    promptInstall,
    requestNotificationPermission,
    clearOfflineCoverCache
  } = usePwa();
  const { notify } = useMiniNotification();

  const [confirmClear, setConfirmClear] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [showFavStrip, setShowFavStrip] = useState(true);
  const [quietReminders, setQuietReminders] = useState(false);
  const [aiSheetOpen, setAiSheetOpen] = useState(false);
  const [aiLabel, setAiLabel] = useState("Not connected");

  useEffect(() => {
    const saved = localStorage.getItem(FAV_STRIP_PREF_KEY);
    if (saved === "false") setShowFavStrip(false);
    setQuietReminders(isQuietRemindersEnabled());
    const ai = loadAiConfig();
    setAiLabel(ai ? AI_PROVIDER_META[ai.provider].label : "Not connected");
  }, [aiSheetOpen]);

  const toggleFavStrip = () => {
    const next = !showFavStrip;
    setShowFavStrip(next);
    localStorage.setItem(FAV_STRIP_PREF_KEY, String(next));
    notify({
      title: next ? "Favorites strip enabled" : "Favorites strip hidden",
      tone: "info"
    });
  };

  const toggleQuietReminders = async () => {
    const next = !quietReminders;
    if (next && notificationPermission === "default") {
      await requestNotificationPermission();
    }
    setQuietReminders(next);
    setQuietRemindersEnabled(next);
    notify({
      title: next ? "Quiet reminders enabled" : "Quiet reminders off",
      subtitle: next
        ? "Gentle check for titles paused 3+ weeks (10:00–21:00)."
        : undefined,
      tone: "info",
      expanded: next
    });
  };

  const handleTestNotification = async () => {
    let perm = notificationPermission;
    if (perm === "default") {
      perm = await requestNotificationPermission();
    }
    if (perm === "granted") {
      const ok = await showBrowserNotification({
        title: "My collection",
        body: "Notifications are active! You'll see release & quiet reminders here.",
        url: "/calendar"
      });
      if (ok) {
        notify({ title: "Browser notification sent", tone: "success" });
        return;
      }
    }
    notify({
      title: "In-App Notification Preview",
      subtitle:
        perm === "denied"
          ? "Browser notifications are blocked in site settings; showing it here instead."
          : "Enable browser notifications on HTTPS/localhost to receive OS alerts.",
      expanded: true
    });
  };

  const handleInstallClick = async () => {
    if (isStandalone) {
      notify({ title: "Already running as installed PWA", tone: "success" });
      return;
    }
    if (canPromptInstall) {
      const outcome = await promptInstall();
      if (outcome === "accepted") {
        notify({ title: "Installing My collection…", tone: "success" });
      }
      return;
    }
    if (isIosSafari) {
      setIosGuideOpen(true);
      return;
    }
    notify({
      title: "Install from browser menu",
      subtitle: "Click the install icon in Chrome/Edge's address bar or browser menu.",
      expanded: true
    });
  };

  const handleExport = async () => {
    const json = await exportLocalBackupJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vetro-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify({ title: "Backup exported", tone: "success" });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await importLocalBackupJson(text);
      notify({
        title: `Imported ${count} titles`,
        subtitle: "Saved on this device.",
        tone: "success",
        expanded: true
      });
    } catch (err) {
      notify({
        title: "Import failed",
        subtitle: err instanceof Error ? err.message : "Invalid JSON file",
        tone: "error",
        expanded: true
      });
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="flex items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Settings</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Appearance, PWA offline cache, notifications and backups.
          </p>
        </div>
      </header>

      {pageOn("/login") && <InsetGroupedSection
        title="Account & Cloud Sync"
        footer={
          isConfigured
            ? "Optional. Signing in keeps your collection in step across your devices (and the Vetro app, if you use it). Without it, everything stays on this device."
            : "Your collection is kept on this device."
        }
      >
        {authMode === "authenticated" && user ? (
          <>
            <InsetGroupedRow
              icon={<Cloud className="h-4 w-4" />}
              iconBg="bg-vetro-green"
              label={user.email ?? "Signed In"}
              subtitle={
                lastSyncedAt
                  ? `Last synced ${new Date(lastSyncedAt).toLocaleString()}`
                  : "Not synced yet"
              }
              value={pendingCount > 0 ? `${pendingCount} pending` : "Up to date"}
            />
            <InsetGroupedRow
              icon={
                <RefreshCw
                  className={`h-4 w-4 ${syncState === "syncing" ? "animate-spin" : ""}`}
                />
              }
              iconBg="bg-vetro-orange"
              label="Sync Now"
              subtitle="Push pending changes & tombstones, pull updates from Supabase"
              showChevron
              onClick={() => void syncNow()}
            />
            <InsetGroupedRow
              icon={<LogOut className="h-4 w-4" />}
              iconBg="bg-vetro-deepRed"
              label="Sign Out"
              subtitle="Switches back to local Guest Mode without deleting local data"
              showChevron
              onClick={() => void signOut()}
            />
          </>
        ) : (
          <InsetGroupedRow
            icon={<LogIn className="h-4 w-4" />}
            iconBg="bg-vetro-orange"
            label="Sign In / Create Account"
            subtitle={
              isConfigured
                ? "Sync your collection across Android and Web via Supabase"
                : "Guest Mode active · Configure Supabase in .env.local to sync"
            }
            value={`${pendingCount} local`}
            showChevron
            onClick={() => router.push("/login")}
          />
        )}
      </InsetGroupedSection>}

      <InsetGroupedSection title="Appearance & Layout">
        <InsetGroupedRow
          icon={<Palette className="h-4 w-4" />}
          iconBg="bg-vetro-orange"
          label="Theme"
          subtitle="Applies across glass surfaces, cards, and share previews"
          trailing={
            <div className="flex rounded-full bg-black/5 dark:bg-white/10 p-0.5 text-xs font-medium">
              {THEME_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setMode(opt.value)}
                  className={
                    mode === opt.value
                      ? "rounded-full bg-vetro-orange px-2.5 py-1 text-white shadow-sm"
                      : "px-2.5 py-1 text-[var(--text-secondary)]"
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          }
        />

        <InsetGroupedRow
          icon={<Sparkles className="h-4 w-4" />}
          iconBg="bg-vetro-gray"
          label="Reduced Motion"
          subtitle="Minimizes spring bounce and transitions"
          trailing={
            <button
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              onClick={() => {
                const next = !reducedMotion;
                setReducedMotion(next);
                notify({
                  title: next ? "Reduced motion enabled" : "Spring motion restored",
                  tone: "info"
                });
              }}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                reducedMotion ? "bg-vetro-green" : "bg-black/15 dark:bg-white/20"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  reducedMotion ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          }
        />
      </InsetGroupedSection>

      {(pageOn("/ai") || pageOn("/secret")) && <InsetGroupedSection title="Intelligence & Privacy">
        {pageOn("/ai") && <InsetGroupedRow
          icon={<BrainCircuit className="h-4 w-4" />}
          iconBg="bg-vetro-orange"
          label="AI Connect (BYOK)"
          subtitle="Connect OpenRouter, Gemini, OpenAI, or Anthropic for Stats insights"
          value={aiLabel}
          showChevron
          onClick={() => setAiSheetOpen(true)}
        />}
        {pageOn("/secret") && <InsetGroupedRow
          icon={<Lock className="h-4 w-4" />}
          iconBg="bg-[#1C1C1E]"
          label="Secret Folder"
          subtitle="Biometric Passkey / PIN protected vault hidden from feed & stats"
          showChevron
          onClick={() => router.push("/secret")}
        />}
      </InsetGroupedSection>}

      <InsetGroupedSection
        title="PWA, Notifications & Offline Cache"
        footer="Install My collection on your phone's home screen or your computer to open it in its own window, with covers kept for offline."
      >
        <InsetGroupedRow
          icon={<Smartphone className="h-4 w-4" />}
          iconBg="bg-vetro-green"
          label="Install My collection"
          subtitle={
            isStandalone
              ? "Running in standalone PWA mode"
              : canPromptInstall
              ? "Ready to install on this device"
              : isIosSafari
              ? "Tap for iOS Safari Home Screen steps"
              : "Install via browser address bar"
          }
          value={isStandalone ? "Installed" : "Install"}
          showChevron={!isStandalone}
          onClick={() => void handleInstallClick()}
        />

        <InsetGroupedRow
          icon={<Bell className="h-4 w-4" />}
          iconBg="bg-vetro-orange"
          label="Quiet Reminders"
          subtitle="Nudge about titles paused 3+ weeks (10:00–21:00, respects Mute & Secret)"
          trailing={
            <button
              type="button"
              role="switch"
              aria-checked={quietReminders}
              onClick={() => void toggleQuietReminders()}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                quietReminders ? "bg-vetro-green" : "bg-black/15 dark:bg-white/20"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  quietReminders ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          }
        />

        <InsetGroupedRow
          icon={<Bell className="h-4 w-4" />}
          iconBg="bg-vetro-gray"
          label="Send Test Notification"
          subtitle={`Browser permission: ${notificationPermission}`}
          showChevron
          onClick={() => void handleTestNotification()}
        />

        <InsetGroupedRow
          icon={<HardDrive className="h-4 w-4" />}
          iconBg="bg-vetro-gray"
          label="Clear Offline Cover Cache"
          subtitle="Frees cached artwork without touching your IndexedDB collection"
          showChevron
          onClick={async () => {
            await clearOfflineCoverCache();
            notify({ title: "Offline cover cache cleared", tone: "info" });
          }}
        />
      </InsetGroupedSection>

      <InsetGroupedSection title="Local Storage & Backup">
        <InsetGroupedRow
          icon={<Download className="h-4 w-4" />}
          iconBg="bg-vetro-gray"
          label="Export JSON Backup"
          subtitle="Download your IndexedDB collection and progress"
          showChevron
          onClick={() => void handleExport()}
        />
        <InsetGroupedRow
          icon={<Upload className="h-4 w-4" />}
          iconBg="bg-vetro-gray"
          label="Import JSON Backup"
          subtitle="Merge titles from a My collection (or Vetro Web) JSON export"
          showChevron
          onClick={() => fileInputRef.current?.click()}
        />
        <InsetGroupedRow
          icon={<Trash2 className="h-4 w-4" />}
          iconBg="bg-vetro-deepRed"
          label="Clear Local Browser Database"
          subtitle="Deletes IndexedDB data on this device only"
          showChevron
          onClick={() => setConfirmClear(true)}
        />
      </InsetGroupedSection>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={(e) => void handleImportFile(e)}
      />

      <AiConnectSheet open={aiSheetOpen} onClose={() => setAiSheetOpen(false)} />

      <SpringPopupDialog
        open={iosGuideOpen}
        onClose={() => setIosGuideOpen(false)}
        title="Install on iPhone / iPad"
        description="In Safari, tap the Share button at the bottom of the screen, then tap 'Add to Home Screen'. My collection will open full-screen with its own icon, and can send notifications."
        actions={
          <button
            type="button"
            onClick={() => setIosGuideOpen(false)}
            className="w-full rounded-ios-sm bg-vetro-orange py-2.5 text-sm font-semibold text-white"
          >
            Got it
          </button>
        }
      />

      <SpringPopupDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear local database?"
        description="This removes all titles and progress stored in this browser's IndexedDB. Cloud data in Supabase is untouched."
        actions={
          <>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="flex-1 rounded-ios-sm bg-black/5 dark:bg-white/10 py-2.5 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await clearLocalDatabase();
                await deleteAllChapters(); // manga chapters from your files live in their own store
                setConfirmClear(false);
                notify({ title: "Local database cleared", tone: "info" });
              }}
              className="flex-1 rounded-ios-sm bg-vetro-deepRed py-2.5 text-sm font-semibold text-white"
            >
              Clear
            </button>
          </>
        }
      />
    </div>
  );
}

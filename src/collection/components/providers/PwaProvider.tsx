
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WifiOff, RefreshCw } from "lucide-react";
import { MotionTokens } from "@/theme/motion";
import {
  findQuietReminderCandidate,
  isQuietRemindersEnabled,
  markReminderSent,
  showBrowserNotification
} from "@/lib/notifications/quietReminders";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaContextValue {
  isOnline: boolean;
  isStandalone: boolean;
  canPromptInstall: boolean;
  isIosSafari: boolean;
  updateAvailable: boolean;
  notificationPermission: NotificationPermission | "unsupported";
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
  applyServiceWorkerUpdate: () => void;
  requestNotificationPermission: () => Promise<NotificationPermission | "unsupported">;
  clearOfflineCoverCache: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue | null>(null);

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const { notify } = useMiniNotification();
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);

  const [isOnline, setIsOnline] = useState(true);
  const [isStandalone, setIsStandalone] = useState(false);
  const [canPromptInstall, setCanPromptInstall] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | "unsupported"
  >("unsupported");

  useEffect(() => {
    setIsOnline(navigator.onLine);
    setIsStandalone(
      window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
    );

    const ua = navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua);
    const isSafari = /safari/.test(ua) && !/crios|fxios|edgios/.test(ua);
    setIsIosSafari(isIos && isSafari);

    if ("Notification" in window) {
      setNotificationPermission(Notification.permission);
    }

    const onOnline = () => {
      setIsOnline(true);
      notify({ title: "Back online", tone: "success" });
    };
    const onOffline = () => setIsOnline(false);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredPromptRef.current = e as BeforeInstallPromptEvent;
      setCanPromptInstall(true);
    };

    const onAppInstalled = () => {
      deferredPromptRef.current = null;
      setCanPromptInstall(false);
      setIsStandalone(true);
      notify({ title: "My collection installed!", tone: "success" });
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    // Register & monitor Service Worker updates
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          if (reg.waiting) {
            waitingWorkerRef.current = reg.waiting;
            setUpdateAvailable(true);
          }
          reg.addEventListener("updatefound", () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (
                installing.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                waitingWorkerRef.current = installing;
                setUpdateAvailable(true);
              }
            });
          });
        })
        .catch(() => {
          // Ignore on non-HTTPS LAN dev URLs
        });
    }

    // Check Quiet Reminders once after hydration (if enabled by user)
    if (isQuietRemindersEnabled()) {
      setTimeout(async () => {
        const cand = await findQuietReminderCandidate(false);
        if (!cand) return;
        markReminderSent(cand.title.id);
        const sentNative = await showBrowserNotification({
          title: `Pick up ${cand.title.title}?`,
          body: `You paused ${cand.daysPaused} days ago after ${cand.watchedCount} ${
            cand.title.mediaType === "MANGA" ? "chapters" : "episodes"
          }.`,
          url: `/title/${cand.title.id}`
        });
        if (!sentNative) {
          notify({
            title: `Continue ${cand.title.title}?`,
            tag: "Quiet Reminder",
            subtitle: `Paused ${cand.daysPaused}d ago at ${cand.watchedCount} units.`,
            expanded: true
          });
        }
      }, 2500);
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, [notify]);

  const promptInstall = useCallback(async () => {
    const prompt = deferredPromptRef.current;
    if (!prompt) return "unavailable" as const;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") {
      deferredPromptRef.current = null;
      setCanPromptInstall(false);
    }
    return outcome;
  }, []);

  const applyServiceWorkerUpdate = useCallback(() => {
    const sw = waitingWorkerRef.current;
    if (sw) {
      sw.postMessage({ type: "SKIP_WAITING" });
      navigator.serviceWorker.addEventListener(
        "controllerchange",
        () => window.location.reload(),
        { once: true }
      );
    } else {
      window.location.reload();
    }
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    if (!("Notification" in window)) return "unsupported" as const;
    const perm = await Notification.requestPermission();
    setNotificationPermission(perm);
    return perm;
  }, []);

  const clearOfflineCoverCache = useCallback(async () => {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith("vetro-covers-"))
          .map((k) => caches.delete(k))
      );
    }
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "CLEAR_COVER_CACHE" });
    }
  }, []);

  return (
    <PwaContext.Provider
      value={{
        isOnline,
        isStandalone,
        canPromptInstall,
        isIosSafari,
        updateAvailable,
        notificationPermission,
        promptInstall,
        applyServiceWorkerUpdate,
        requestNotificationPermission,
        clearOfflineCoverCache
      }}
    >
      {/* Subtle Top Connectivity / SW Update Banner */}
      <AnimatePresence>
        {!isOnline && (
          <motion.div
            initial={{ y: -48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -48, opacity: 0 }}
            transition={MotionTokens.barReveal}
            className="fixed top-3 left-1/2 -translate-x-1/2 z-50 glass-regular rounded-full px-3.5 py-1.5 flex items-center gap-2 text-xs font-semibold shadow-glass-dock"
          >
            <WifiOff className="h-3.5 w-3.5 text-vetro-orange" />
            <span>Offline · Local library active</span>
          </motion.div>
        )}

        {isOnline && updateAvailable && (
          <motion.button
            type="button"
            onClick={applyServiceWorkerUpdate}
            initial={{ y: -48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -48, opacity: 0 }}
            transition={MotionTokens.barReveal}
            className="fixed top-3 left-1/2 -translate-x-1/2 z-50 rounded-full bg-vetro-orange px-4 py-1.5 flex items-center gap-2 text-xs font-semibold text-white shadow-glass-dock"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Update available — tap to reload</span>
          </motion.button>
        )}
      </AnimatePresence>

      {children}
    </PwaContext.Provider>
  );
}

export function usePwa() {
  const ctx = useContext(PwaContext);
  if (!ctx) throw new Error("usePwa must be used inside PwaProvider");
  return ctx;
}

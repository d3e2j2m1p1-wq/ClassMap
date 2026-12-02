
import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, AlertCircle, RefreshCw, Sparkles, X } from "lucide-react";
import { MotionTokens } from "@/theme/motion";
import { cn } from "@/lib/cn";

export type MiniNotifTone = "info" | "success" | "sync" | "error";

export interface MiniNotifPayload {
  title: string;
  tag?: string;
  subtitle?: string;
  tone?: MiniNotifTone;
  expanded?: boolean;
  durationMs?: number;
}

interface NotificationContextValue {
  notify: (payload: MiniNotifPayload) => void;
  dismiss: () => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [current, setCurrent] = useState<(MiniNotifPayload & { id: number }) | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setCurrent(null);
  }, []);

  const notify = useCallback((payload: MiniNotifPayload) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const id = Date.now();
    setCurrent({ ...payload, id });

    const duration = payload.durationMs ?? (payload.expanded ? 4200 : 2600);
    if (duration > 0) {
      timerRef.current = setTimeout(() => {
        setCurrent((prev) => (prev?.id === id ? null : prev));
      }, duration);
    }
  }, []);

  return (
    <NotificationContext.Provider value={{ notify, dismiss }}>
      {children}

      <div className="pointer-events-none fixed inset-x-0 bottom-[86px] md:bottom-8 z-50 flex justify-center px-4">
        <AnimatePresence mode="wait">
          {current && (
            <motion.div
              key={current.id}
              layout
              initial={{ opacity: 0, y: 24, scale: 0.86 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.9 }}
              transition={MotionTokens.menuPop}
              className={cn(
                "pointer-events-auto glass-regular text-[var(--text-primary)] overflow-hidden",
                current.expanded
                  ? "w-full max-w-sm rounded-[22px] px-4 py-3.5"
                  : "rounded-full px-4 py-2.5"
              )}
            >
              <div className="flex items-center gap-2.5">
                <ToneIcon tone={current.tone ?? "info"} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold leading-tight">
                      {current.title}
                    </span>
                    {current.tag && (
                      <span className="shrink-0 rounded-full bg-vetro-orange/15 px-2 py-0.5 text-[11px] font-semibold text-vetro-orange">
                        {current.tag}
                      </span>
                    )}
                  </div>
                  {current.expanded && current.subtitle && (
                    <p className="mt-1 text-xs text-[var(--text-secondary)] leading-snug">
                      {current.subtitle}
                    </p>
                  )}
                </div>
                {current.expanded && (
                  <button
                    type="button"
                    onClick={dismiss}
                    aria-label="Dismiss notification"
                    className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </NotificationContext.Provider>
  );
}

function ToneIcon({ tone }: { tone: MiniNotifTone }) {
  if (tone === "success") {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-vetro-green/20 text-vetro-green">
        <Check className="h-3.5 w-3.5 stroke-[2.6]" />
      </span>
    );
  }
  if (tone === "error") {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-vetro-deepRed/20 text-vetro-deepRed">
        <AlertCircle className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (tone === "sync") {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-vetro-orange/20 text-vetro-orange">
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
      </span>
    );
  }
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-vetro-orange/20 text-vetro-orange">
      <Sparkles className="h-3.5 w-3.5" />
    </span>
  );
}

export function useMiniNotification() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useMiniNotification must be used inside NotificationProvider");
  return ctx;
}

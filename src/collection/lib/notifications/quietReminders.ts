import { db } from "@/db/localDb";
import { effectiveWatchStatus, type TitleItem } from "@/types/media";

/**
 * Vetro v3.5.9 / v3.6.0 Quiet Reminders Engine:
 * Gently nudges about an unfinished title paused for >= 21 days after >= 2 watched
 * episodes/chapters when there is still remaining content.
 *
 * Guardrails (exact parity with Android):
 * - Skips Completed, Dropped, Muted, and Secret Folder titles.
 * - Quiet hours: only fires between 10:00 and 21:00 local time.
 * - Global cooldown: at most once every 3 days.
 * - Per-title cooldown: never about the same title within 45 days (max 2 per pause).
 */

const ENABLED_KEY = "vetro_quiet_reminders_enabled";
const STATE_KEY = "vetro_quiet_reminders_state_v1";

const THREE_WEEKS_MS = 21 * 86400_000;
const GLOBAL_COOLDOWN_MS = 3 * 86400_000;
const TITLE_COOLDOWN_MS = 45 * 86400_000;

interface ReminderHistoryState {
  lastGlobalSentAt: number;
  byTitle: Record<string, { lastSentAt: number; count: number }>;
}

export interface QuietReminderCandidate {
  title: TitleItem;
  watchedCount: number;
  totalUnits: number;
  daysPaused: number;
}

export function isQuietRemindersEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(ENABLED_KEY) === "true";
}

export function setQuietRemindersEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(ENABLED_KEY, String(enabled));
}

function loadState(): ReminderHistoryState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) return JSON.parse(raw) as ReminderHistoryState;
  } catch {
    // ignore
  }
  return { lastGlobalSentAt: 0, byTitle: {} };
}

function saveState(state: ReminderHistoryState): void {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export async function findQuietReminderCandidate(
  forceIgnoreWindow = false
): Promise<QuietReminderCandidate | null> {
  const now = Date.now();
  const hour = new Date(now).getHours();
  if (!forceIgnoreWindow && (hour < 10 || hour >= 21)) {
    return null;
  }

  const history = loadState();
  if (!forceIgnoreWindow && now - history.lastGlobalSentAt < GLOBAL_COOLDOWN_MS) {
    return null;
  }

  const [titles, trackingRows, secretRows, epRows, mangaRows] = await Promise.all([
    db.titles.filter((t) => t.deletedAt === null).toArray(),
    db.titleTracking.toArray(),
    db.secretTitles.toArray(),
    db.episodeProgress.toArray(),
    db.mangaProgress.toArray()
  ]);

  const mutedSet = new Set(trackingRows.filter((r) => r.muted).map((r) => r.animeId));
  const secretSet = new Set(secretRows.map((r) => r.animeId));

  // Aggregate watched count & latest activity timestamp per title
  const activity = new Map<string, { count: number; lastAt: number }>();
  for (const ep of epRows) {
    if (ep.positionMs <= 0) continue;
    const cur = activity.get(ep.animeId) ?? { count: 0, lastAt: 0 };
    cur.count += 1;
    cur.lastAt = Math.max(cur.lastAt, ep.updatedAt);
    activity.set(ep.animeId, cur);
  }
  for (const ch of mangaRows) {
    if (!ch.isRead && ch.pageIndex <= 0) continue;
    const cur = activity.get(ch.animeId) ?? { count: 0, lastAt: 0 };
    cur.count += 1;
    cur.lastAt = Math.max(cur.lastAt, ch.updatedAt);
    activity.set(ch.animeId, cur);
  }

  let best: QuietReminderCandidate | null = null;

  for (const t of titles) {
    if (mutedSet.has(t.id) || secretSet.has(t.id)) continue;
    const status = effectiveWatchStatus(t);
    if (status === "COMPLETED" || status === "DROPPED") continue;

    const act = activity.get(t.id);
    if (!act || act.count < 2) continue;

    // Must still have remaining released units to continue
    if (t.episodes > 0 && act.count >= t.episodes) continue;

    const pausedMs = now - act.lastAt;
    if (!forceIgnoreWindow && pausedMs < THREE_WEEKS_MS) continue;

    const prev = history.byTitle[t.id];
    if (!forceIgnoreWindow && prev) {
      if (prev.count >= 2) continue;
      if (now - prev.lastSentAt < TITLE_COOLDOWN_MS) continue;
    }

    const daysPaused = Math.max(1, Math.floor(pausedMs / 86400_000));
    if (!best || daysPaused > best.daysPaused) {
      best = {
        title: t,
        watchedCount: act.count,
        totalUnits: t.episodes,
        daysPaused
      };
    }
  }

  return best;
}

export function markReminderSent(animeId: string): void {
  const now = Date.now();
  const state = loadState();
  const prev = state.byTitle[animeId] ?? { lastSentAt: 0, count: 0 };
  state.lastGlobalSentAt = now;
  state.byTitle[animeId] = {
    lastSentAt: now,
    count: prev.count + 1
  };
  saveState(state);
}

export async function showBrowserNotification(params: {
  title: string;
  body: string;
  url?: string;
}): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(params.title, {
        body: params.body,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        silent: true,
        data: { url: params.url ?? "/" }
      });
      return true;
    }
    new Notification(params.title, {
      body: params.body,
      icon: "/icons/icon-192.png",
      silent: true
    });
    return true;
  } catch {
    return false;
  }
}

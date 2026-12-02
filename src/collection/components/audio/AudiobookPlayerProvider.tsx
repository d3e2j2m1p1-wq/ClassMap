
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState
} from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Moon,
  Bookmark,
  ListMusic,
  X,
  Gauge,
  Headphones
} from "lucide-react";
import { db } from "@/db/localDb";
import { addAudiobookBookmark } from "@/db/audiobookRepository";
import { computeResumePositionMs } from "@/lib/audio/smartRewind";
import {
  formatAudioDuration,
  parseBookNarration,
  type AudiobookChapter,
  type AudiobookWorkRecord
} from "@/types/media";
import { MotionTokens } from "@/theme/motion";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { LiveAudioWaveform } from "@/components/audio/LiveAudioWaveform";

export type SleepTimerMode =
  | { type: "off" }
  | { type: "countdown"; endsAtMs: number; minutes: number }
  | { type: "end_of_chapter" };

interface PlayerContextValue {
  activeBook: AudiobookWorkRecord | null;
  chapters: AudiobookChapter[];
  chapterIdx: number;
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
  speed: number;
  sleepTimer: SleepTimerMode;
  expanded: boolean;
  analyser: AnalyserNode | null;
  playBook: (book: AudiobookWorkRecord, startChapterIdx?: number, startOffsetMs?: number) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  seekToMs: (ms: number) => void;
  skipByMs: (deltaMs: number) => void;
  selectChapter: (idx: number, autoPlay?: boolean) => Promise<void>;
  setSpeed: (speed: number) => void;
  setSleepTimer: (mode: SleepTimerMode) => void;
  setExpanded: (open: boolean) => void;
  closePlayer: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

const SPEED_STOPS = [0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.25, 1.35, 1.5, 1.75, 2.0, 2.25, 2.5];

export function AudiobookPlayerProvider({ children }: { children: React.ReactNode }) {
  const { notify } = useMiniNotification();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const lastPausedAtRef = useRef<number | null>(null);
  const lastSavedAtRef = useRef<number>(0);

  const [activeBook, setActiveBook] = useState<AudiobookWorkRecord | null>(null);
  const [chapters, setChapters] = useState<AudiobookChapter[]>([]);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [speed, setSpeedState] = useState(1.0);
  const [sleepTimer, setSleepTimerState] = useState<SleepTimerMode>({ type: "off" });
  const [expanded, setExpanded] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [activeSubPanel, setActiveSubPanel] = useState<"none" | "speed" | "sleep" | "chapters">("none");

  const ensureAudioElement = useCallback(() => {
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = "auto";
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  const ensureAnalyser = useCallback((el: HTMLAudioElement, isLocalBlob: boolean) => {
    if (!isLocalBlob) {
      // Avoid CORS tainting playback on arbitrary remote servers
      return;
    }
    try {
      if (!audioCtxRef.current) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtxRef.current = new Ctx();
      }
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume();
      }
      if (!sourceNodeRef.current) {
        sourceNodeRef.current = audioCtxRef.current.createMediaElementSource(el);
        const node = audioCtxRef.current.createAnalyser();
        node.fftSize = 1024;
        sourceNodeRef.current.connect(node);
        node.connect(audioCtxRef.current.destination);
        analyserRef.current = node;
        setAnalyser(node);
      }
    } catch {
      // Never block playback if Web Audio init fails
    }
  }, []);

  const persistProgress = useCallback(
    async (
      book: AudiobookWorkRecord,
      chList: AudiobookChapter[],
      chIdx: number,
      offsetMs: number,
      playbackSpeed: number,
      finished = false,
      pausedAt: number | null = null
    ) => {
      const narration = parseBookNarration(book);
      let priorMs = 0;
      let totalMs = 0;
      chList.forEach((c, idx) => {
        totalMs += c.durationMs;
        if (idx < chIdx) priorMs += c.durationMs;
      });
      await db.audiobookProgress.put({
        workId: book.workId,
        narrationId: narration.narrationId,
        chapterIdx: chIdx,
        chapterOffsetMs: Math.max(0, Math.round(offsetMs)),
        globalMs: Math.round(priorMs + offsetMs),
        totalMs,
        speed: playbackSpeed,
        finished,
        lastPausedAtMs: pausedAt,
        updatedAt: Date.now(),
        pendingSync: 1
      });
    },
    []
  );

  const loadChapterSource = useCallback(
    async (
      book: AudiobookWorkRecord,
      chList: AudiobookChapter[],
      idx: number,
      offsetMs: number,
      playbackSpeed: number,
      autoPlay: boolean
    ) => {
      const ch = chList[idx];
      if (!ch) return;
      const el = ensureAudioElement();

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }

      let srcUrl = ch.streamUrl ?? "";
      let isLocalBlob = false;
      if (ch.localFileId) {
        const rec = await db.audiobookFiles.get(ch.localFileId);
        if (!rec) {
          notify({
            title: "Audio file missing",
            subtitle: "Re-import this local audiobook folder to play.",
            tone: "error",
            expanded: true
          });
          return;
        }
        srcUrl = URL.createObjectURL(rec.blob);
        objectUrlRef.current = srcUrl;
        isLocalBlob = true;
      }

      if (!srcUrl) {
        notify({
          title: "No playable audio attached",
          subtitle: "Import local MP3/M4B files or connect a server to listen.",
          tone: "info",
          expanded: true
        });
        return;
      }

      el.src = srcUrl;
      el.playbackRate = playbackSpeed;
      ensureAnalyser(el, isLocalBlob);

      setChapterIdx(idx);
      setPositionMs(offsetMs);
      setDurationMs(ch.durationMs);

      const seekOnReady = () => {
        if (offsetMs > 0 && Number.isFinite(el.duration)) {
          el.currentTime = Math.min(offsetMs / 1000, Math.max(0, el.duration - 0.5));
        }
        if (Number.isFinite(el.duration) && el.duration > 0) {
          setDurationMs(Math.round(el.duration * 1000));
        }
        el.removeEventListener("loadedmetadata", seekOnReady);
      };
      el.addEventListener("loadedmetadata", seekOnReady);

      if (autoPlay) {
        try {
          await el.play();
          setIsPlaying(true);
        } catch {
          setIsPlaying(false);
        }
      }

      // MediaSession integration for phone lock screens & desktop media keys
      if ("mediaSession" in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `${book.title} — ${ch.title}`,
          artist: book.authors.join(", "),
          album: book.seriesTitle ?? "ClassMap Library"
        });
      }
    },
    [ensureAnalyser, ensureAudioElement, notify]
  );

  const playBook = useCallback(
    async (
      book: AudiobookWorkRecord,
      startChapterIdx?: number,
      startOffsetMs?: number
    ) => {
      const narration = parseBookNarration(book);
      if (narration.chapters.length === 0) {
        notify({
          title: "No audio chapters yet",
          subtitle: "Attach local audio files or connect a streaming source.",
          tone: "info",
          expanded: true
        });
        return;
      }

      const saved = await db.audiobookProgress.get(book.workId);
      const targetIdx =
        startChapterIdx !== undefined
          ? Math.max(0, Math.min(narration.chapters.length - 1, startChapterIdx))
          : saved?.chapterIdx ?? 0;

      let targetOffset =
        startOffsetMs !== undefined ? startOffsetMs : saved?.chapterOffsetMs ?? 0;

      // Apply Vetro Smart Rewind if resuming after a pause >= 30s
      if (startOffsetMs === undefined && saved?.lastPausedAtMs) {
        const pausedMs = Date.now() - saved.lastPausedAtMs;
        const res = computeResumePositionMs(targetOffset, pausedMs);
        targetOffset = res.positionMs;
        if (res.rewoundMs >= 5000) {
          notify({
            title: `Smart rewind −${Math.round(res.rewoundMs / 1000)}s`,
            tone: "info"
          });
        }
      }

      const nextSpeed = saved?.speed ?? speed;
      setActiveBook(book);
      setChapters(narration.chapters);
      setSpeedState(nextSpeed);

      await loadChapterSource(
        book,
        narration.chapters,
        targetIdx,
        targetOffset,
        nextSpeed,
        true
      );
    },
    [loadChapterSource, notify, speed]
  );

  const togglePlayPause = useCallback(async () => {
    const el = audioRef.current;
    if (!el || !activeBook) return;

    if (el.paused) {
      if (audioCtxRef.current?.state === "suspended") {
        await audioCtxRef.current.resume();
      }
      if (lastPausedAtRef.current) {
        const pausedMs = Date.now() - lastPausedAtRef.current;
        const res = computeResumePositionMs(el.currentTime * 1000, pausedMs);
        if (res.rewoundMs >= 5000) {
          el.currentTime = res.positionMs / 1000;
          setPositionMs(res.positionMs);
          notify({
            title: `Smart rewind −${Math.round(res.rewoundMs / 1000)}s`,
            tone: "info"
          });
        }
        lastPausedAtRef.current = null;
      }
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      el.pause();
      setIsPlaying(false);
      lastPausedAtRef.current = Date.now();
      await persistProgress(
        activeBook,
        chapters,
        chapterIdx,
        el.currentTime * 1000,
        speed,
        false,
        lastPausedAtRef.current
      );
    }
  }, [activeBook, chapterIdx, chapters, notify, persistProgress, speed]);

  const seekToMs = useCallback((ms: number) => {
    const el = audioRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(durationMs || ms, ms));
    el.currentTime = clamped / 1000;
    setPositionMs(clamped);
  }, [durationMs]);

  const skipByMs = useCallback(
    (deltaMs: number) => {
      const el = audioRef.current;
      if (!el) return;
      seekToMs(el.currentTime * 1000 + deltaMs);
    },
    [seekToMs]
  );

  const selectChapter = useCallback(
    async (idx: number, autoPlay = true) => {
      if (!activeBook || idx < 0 || idx >= chapters.length) return;
      await loadChapterSource(activeBook, chapters, idx, 0, speed, autoPlay);
    },
    [activeBook, chapters, loadChapterSource, speed]
  );

  const setSpeed = useCallback((nextSpeed: number) => {
    const clamped = Math.max(0.5, Math.min(2.5, Number(nextSpeed.toFixed(2))));
    setSpeedState(clamped);
    if (audioRef.current) {
      audioRef.current.playbackRate = clamped;
    }
  }, []);

  const setSleepTimer = useCallback(
    (mode: SleepTimerMode) => {
      setSleepTimerState(mode);
      if (mode.type === "off") {
        notify({ title: "Sleep timer off", tone: "info" });
      } else if (mode.type === "end_of_chapter") {
        notify({ title: "Stopping at end of chapter", tone: "info" });
      } else {
        notify({ title: `Sleep timer: ${mode.minutes} min`, tone: "info" });
      }
    },
    [notify]
  );

  const closePlayer = useCallback(() => {
    const el = audioRef.current;
    if (el && activeBook) {
      el.pause();
      void persistProgress(
        activeBook,
        chapters,
        chapterIdx,
        el.currentTime * 1000,
        speed,
        false,
        Date.now()
      );
    }
    setIsPlaying(false);
    setExpanded(false);
    setActiveBook(null);
  }, [activeBook, chapterIdx, chapters, persistProgress, speed]);

  // Bind HTMLAudioElement timeupdate, ended & sleep timer check
  useEffect(() => {
    const el = ensureAudioElement();

    const onTimeUpdate = () => {
      const pos = Math.round(el.currentTime * 1000);
      setPositionMs(pos);
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDurationMs(Math.round(el.duration * 1000));
      }

      const now = Date.now();
      if (
        sleepTimer.type === "countdown" &&
        now >= sleepTimer.endsAtMs &&
        !el.paused
      ) {
        el.pause();
        setIsPlaying(false);
        setSleepTimerState({ type: "off" });
        notify({ title: "Sleep timer ended", tone: "info" });
      }

      if (activeBook && now - lastSavedAtRef.current >= 4000) {
        lastSavedAtRef.current = now;
        void persistProgress(activeBook, chapters, chapterIdx, pos, speed, false, null);
      }
    };

    const onEnded = () => {
      if (!activeBook) return;
      if (sleepTimer.type === "end_of_chapter") {
        setIsPlaying(false);
        setSleepTimerState({ type: "off" });
        notify({ title: "Paused at end of chapter", tone: "info" });
        return;
      }
      if (chapterIdx + 1 < chapters.length) {
        void loadChapterSource(activeBook, chapters, chapterIdx + 1, 0, speed, true);
      } else {
        setIsPlaying(false);
        void persistProgress(activeBook, chapters, chapterIdx, durationMs, speed, true, null);
        notify({
          title: "Audiobook Finished!",
          subtitle: activeBook.title,
          tone: "success",
          expanded: true
        });
      }
    };

    el.addEventListener("timeupdate", onTimeUpdate);
    el.addEventListener("ended", onEnded);
    return () => {
      el.removeEventListener("timeupdate", onTimeUpdate);
      el.removeEventListener("ended", onEnded);
    };
  }, [
    activeBook,
    chapterIdx,
    chapters,
    durationMs,
    ensureAudioElement,
    loadChapterSource,
    notify,
    persistProgress,
    sleepTimer,
    speed
  ]);

  const handleCapsuleDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.y > 55 || info.velocity.y > 420) {
      closePlayer();
    }
  };

  const handleAddBookmark = async () => {
    if (!activeBook) return;
    let priorMs = 0;
    for (let i = 0; i < chapterIdx; i++) priorMs += chapters[i]?.durationMs ?? 0;
    await addAudiobookBookmark(activeBook.workId, {
      chapterIdx,
      chapterOffsetMs: positionMs,
      globalMs: priorMs + positionMs,
      note: `${chapters[chapterIdx]?.title ?? `Chapter ${chapterIdx + 1}`} · ${formatAudioDuration(positionMs)}`
    });
    notify({ title: "Bookmark saved", tone: "success" });
  };

  const currentChapter = chapters[chapterIdx];

  return (
    <PlayerContext.Provider
      value={{
        activeBook,
        chapters,
        chapterIdx,
        isPlaying,
        positionMs,
        durationMs,
        speed,
        sleepTimer,
        expanded,
        analyser,
        playBook,
        togglePlayPause,
        seekToMs,
        skipByMs,
        selectChapter,
        setSpeed,
        setSleepTimer,
        setExpanded,
        closePlayer
      }}
    >
      {children}

      {/* Persistent Mini Audio Capsule (Vetro v3.4.8 — flick down to dismiss, live 7-bar wave) */}
      <AnimatePresence>
        {activeBook && !expanded && (
          <motion.div
            initial={{ y: 80, opacity: 0, scale: 0.92 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 90, opacity: 0, scale: 0.9 }}
            transition={MotionTokens.sheetPresent}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.7 }}
            onDragEnd={handleCapsuleDragEnd}
            className="fixed bottom-[86px] md:bottom-6 left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-6 z-40"
          >
            <div className="glass-regular flex items-center gap-3 rounded-full pl-2 pr-2.5 py-1.5 shadow-glass-dock">
              {/* Cover + Expand Tap Target */}
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="flex items-center gap-2.5 text-left min-w-0"
              >
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-[#5c2507] to-[#161618] flex items-center justify-center">
                  {activeBook.coverUrl ? (
                    <img
                      src={activeBook.coverUrl}
                      alt={activeBook.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Headphones className="h-4 w-4 text-vetro-orange" />
                  )}
                </div>

                <LiveAudioWaveform analyser={analyser} isPlaying={isPlaying} />

                <div className="hidden sm:block max-w-[140px] pr-1">
                  <div className="truncate text-xs font-bold leading-tight">
                    {activeBook.title}
                  </div>
                  <div className="truncate text-[10px] text-[var(--text-secondary)]">
                    {currentChapter?.title ?? "Playing"}
                  </div>
                </div>
              </button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.88 }}
                transition={MotionTokens.press}
                onClick={() => void togglePlayPause()}
                aria-label={isPlaying ? "Pause audiobook" : "Play audiobook"}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-vetro-orange text-white shadow-sm"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current ml-0.5" />
                )}
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expanded Full Audiobook Player Sheet */}
      <AnimatePresence>
        {activeBook && expanded && (
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-5">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={MotionTokens.scrimFade}
              onClick={() => setExpanded(false)}
              className="fixed inset-0 bg-black/55 backdrop-blur-sm"
            />

            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0, transition: MotionTokens.sheetPresent }}
              exit={{ y: "100%", transition: MotionTokens.sheetDismissForced }}
              className="relative z-10 w-full max-w-md max-h-[92dvh] overflow-y-auto glass-thick rounded-t-[30px] sm:rounded-[30px] p-6 space-y-5 shadow-ios-popover"
            >
              {/* Top Bar */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-vetro-orange">
                  Now Listening
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    className="rounded-full bg-black/5 dark:bg-white/10 px-3 py-1 text-xs font-semibold"
                  >
                    Minimize
                  </button>
                  <button
                    type="button"
                    onClick={closePlayer}
                    aria-label="Stop and close player"
                    className="rounded-full bg-black/5 dark:bg-white/10 p-1.5 text-[var(--text-secondary)] hover:text-red-500"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Cover Artwork + Live Waveform */}
              <div className="flex flex-col items-center text-center space-y-3">
                <div className="relative h-44 w-44 overflow-hidden rounded-[22px] bg-gradient-to-br from-[#5E2406] via-[#2A1308] to-[#111114] shadow-ios-popover flex flex-col items-center justify-center p-4 text-white">
                  {activeBook.coverUrl ? (
                    <img
                      src={activeBook.coverUrl}
                      alt={activeBook.title}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  ) : (
                    <>
                      <Headphones className="h-9 w-9 text-vetro-orange mb-2" />
                      <div className="text-sm font-bold line-clamp-3">
                        {activeBook.title}
                      </div>
                    </>
                  )}
                </div>

                <div className="space-y-0.5 max-w-full">
                  <h3 className="text-lg font-bold leading-snug line-clamp-1">
                    {activeBook.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {activeBook.authors.join(", ")} · {currentChapter?.title ?? ""}
                  </p>
                </div>

                <LiveAudioWaveform analyser={analyser} isPlaying={isPlaying} className="h-7" />
              </div>

              {/* Scrubber */}
              <div className="space-y-1.5">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, durationMs)}
                  value={Math.min(positionMs, durationMs || positionMs)}
                  onChange={(e) => seekToMs(Number(e.target.value))}
                  className="w-full accent-[#E85002]"
                />
                <div className="flex justify-between font-mono text-[11px] text-[var(--text-secondary)]">
                  <span>{formatAudioDuration(positionMs)}</span>
                  <span>−{formatAudioDuration(Math.max(0, durationMs - positionMs))}</span>
                </div>
              </div>

              {/* Transport Controls */}
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  disabled={chapterIdx <= 0}
                  onClick={() => void selectChapter(chapterIdx - 1)}
                  aria-label="Previous chapter"
                  className="p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
                >
                  <SkipBack className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => skipByMs(-15_000)}
                  aria-label="Rewind 15 seconds"
                  className="flex flex-col items-center p-2 text-[var(--text-primary)] hover:text-vetro-orange"
                >
                  <RotateCcw className="h-5 w-5" />
                  <span className="text-[10px] font-bold">15s</span>
                </button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  transition={MotionTokens.press}
                  onClick={() => void togglePlayPause()}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-vetro-orange text-white shadow-glass-dock"
                >
                  {isPlaying ? (
                    <Pause className="h-7 w-7 fill-current" />
                  ) : (
                    <Play className="h-7 w-7 fill-current ml-1" />
                  )}
                </motion.button>

                <button
                  type="button"
                  onClick={() => skipByMs(30_000)}
                  aria-label="Forward 30 seconds"
                  className="flex flex-col items-center p-2 text-[var(--text-primary)] hover:text-vetro-orange"
                >
                  <RotateCw className="h-5 w-5" />
                  <span className="text-[10px] font-bold">30s</span>
                </button>

                <button
                  type="button"
                  disabled={chapterIdx >= chapters.length - 1}
                  onClick={() => void selectChapter(chapterIdx + 1)}
                  aria-label="Next chapter"
                  className="p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
                >
                  <SkipForward className="h-5 w-5" />
                </button>
              </div>

              {/* Utility Bar: Speed Ruler, Sleep Timer, Bookmark, Chapters */}
              <div className="grid grid-cols-4 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setActiveSubPanel((p) => (p === "speed" ? "none" : "speed"))
                  }
                  className={`flex flex-col items-center gap-1 rounded-ios-sm py-2 text-[11px] font-semibold ${
                    activeSubPanel === "speed"
                      ? "bg-vetro-orange text-white"
                      : "bg-black/5 dark:bg-white/10"
                  }`}
                >
                  <Gauge className="h-4 w-4" />
                  <span>{speed.toFixed(2).replace(/\.00$/, "")}x</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setActiveSubPanel((p) => (p === "sleep" ? "none" : "sleep"))
                  }
                  className={`flex flex-col items-center gap-1 rounded-ios-sm py-2 text-[11px] font-semibold ${
                    activeSubPanel === "sleep" || sleepTimer.type !== "off"
                      ? "bg-vetro-orange text-white"
                      : "bg-black/5 dark:bg-white/10"
                  }`}
                >
                  <Moon className="h-4 w-4" />
                  <span>
                    {sleepTimer.type === "off"
                      ? "Sleep"
                      : sleepTimer.type === "end_of_chapter"
                      ? "Ch. End"
                      : `${sleepTimer.minutes}m`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleAddBookmark()}
                  className="flex flex-col items-center gap-1 rounded-ios-sm bg-black/5 dark:bg-white/10 py-2 text-[11px] font-semibold hover:text-vetro-orange"
                >
                  <Bookmark className="h-4 w-4" />
                  <span>Bookmark</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setActiveSubPanel((p) => (p === "chapters" ? "none" : "chapters"))
                  }
                  className={`flex flex-col items-center gap-1 rounded-ios-sm py-2 text-[11px] font-semibold ${
                    activeSubPanel === "chapters"
                      ? "bg-vetro-orange text-white"
                      : "bg-black/5 dark:bg-white/10"
                  }`}
                >
                  <ListMusic className="h-4 w-4" />
                  <span>{chapters.length} Ch.</span>
                </button>
              </div>

              {/* Speed Ruler Sub-panel */}
              {activeSubPanel === "speed" && (
                <div className="rounded-ios-md bg-black/5 dark:bg-white/5 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-secondary)]">
                      Playback Speed Ruler
                    </span>
                    <span className="font-mono font-bold text-vetro-orange">
                      {speed.toFixed(2)}×
                    </span>
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {SPEED_STOPS.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setSpeed(st)}
                        className={`shrink-0 flex flex-col items-center rounded-ios-xs px-2.5 py-1.5 text-xs font-semibold ${
                          Math.abs(speed - st) < 0.03
                            ? "bg-vetro-orange text-white"
                            : "bg-black/5 dark:bg-white/10 text-[var(--text-secondary)]"
                        }`}
                      >
                        <span className="h-2.5 w-[2px] rounded-full bg-current opacity-60 mb-1" />
                        {st}×
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Sleep Timer Sub-panel */}
              {activeSubPanel === "sleep" && (
                <div className="rounded-ios-md bg-black/5 dark:bg-white/5 p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-[var(--text-secondary)]">
                    Sleep Timer
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSleepTimer({ type: "off" })}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        sleepTimer.type === "off"
                          ? "bg-vetro-orange text-white"
                          : "bg-black/5 dark:bg-white/10"
                      }`}
                    >
                      Off
                    </button>
                    {[5, 15, 30, 45, 60].map((min) => (
                      <button
                        key={min}
                        type="button"
                        onClick={() =>
                          setSleepTimer({
                            type: "countdown",
                            minutes: min,
                            endsAtMs: Date.now() + min * 60_000
                          })
                        }
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          sleepTimer.type === "countdown" && sleepTimer.minutes === min
                            ? "bg-vetro-orange text-white"
                            : "bg-black/5 dark:bg-white/10"
                        }`}
                      >
                        {min} min
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setSleepTimer({ type: "end_of_chapter" })}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        sleepTimer.type === "end_of_chapter"
                          ? "bg-vetro-orange text-white"
                          : "bg-black/5 dark:bg-white/10"
                      }`}
                    >
                      End of Chapter
                    </button>
                  </div>
                </div>
              )}

              {/* Chapter Queue Sub-panel */}
              {activeSubPanel === "chapters" && (
                <div className="rounded-ios-md bg-black/5 dark:bg-white/5 max-h-44 overflow-y-auto divide-y divide-[var(--divider-inset)]">
                  {chapters.map((ch) => {
                    const current = ch.index === chapterIdx;
                    return (
                      <button
                        key={ch.index}
                        type="button"
                        onClick={() => void selectChapter(ch.index, true)}
                        className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs ${
                          current
                            ? "bg-vetro-orange/15 font-bold text-vetro-orange"
                            : "hover:bg-black/5 dark:hover:bg-white/5"
                        }`}
                      >
                        <span className="truncate">{ch.title}</span>
                        <span className="shrink-0 font-mono text-[11px] opacity-75">
                          {formatAudioDuration(ch.durationMs)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </PlayerContext.Provider>
  );
}

export function useAudiobookPlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error("useAudiobookPlayer must be used inside AudiobookPlayerProvider");
  }
  return ctx;
}

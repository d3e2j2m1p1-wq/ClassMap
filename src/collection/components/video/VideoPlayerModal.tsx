
import React, { useCallback, useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { AnimatePresence, motion } from "framer-motion";
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Subtitles,
  Gauge,
  Sliders,
  X,
  FastForward,
  AlertTriangle,
  RefreshCw,
  Upload,
  Link2,
  Sparkles,
  Expand
} from "lucide-react";
import { db } from "@/db/localDb";
import { episodeKey, setEpisodeWatched } from "@/db/trackingRepository";
import { normalizeToWebVtt } from "@/lib/video/srtToVtt";
import {
  formatAudioDuration,
  type SkipSegment,
  type TitleItem
} from "@/types/media";
import { MotionTokens } from "@/theme/motion";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";

// Public, CORS-friendly Mux/Apple HLS demo stream so the player, quality selector,
// subtitles & skip-intro pill can be tested immediately with zero setup.
const DEMO_HLS_URL = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";
const DEMO_SKIP_SEGMENTS: SkipSegment[] = [
  { kind: "OPENING", label: "Skip Intro", startSec: 5, endSec: 25, source: "Demo" },
  { kind: "ENDING", label: "Skip Ending", startSec: 580, endSec: 630, source: "Demo" }
];

const SPEED_STOPS = [0.5, 0.75, 1.0, 1.15, 1.25, 1.5, 1.75, 2.0, 2.5];

interface VideoPlayerModalProps {
  open: boolean;
  item: TitleItem;
  season: number;
  episode: number;
  episodeTitle?: string;
  totalEpisodes?: number | null;
  isFinishedAiring?: boolean;
  /** a video of your own to start with (a saved file's blob: address, or a saved link) */
  startUrl?: string | null;
  onClose: () => void;
}

export function VideoPlayerModal({
  open,
  item,
  season,
  episode,
  episodeTitle,
  totalEpisodes,
  isFinishedAiring,
  startUrl,
  onClose
}: VideoPlayerModalProps) {
  const { notify } = useMiniNotification();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const localVideoUrlRef = useRef<string | null>(null);
  const subtitleUrlRef = useRef<string | null>(null);
  const subInputRef = useRef<HTMLInputElement | null>(null);
  const localVideoInputRef = useRef<HTMLInputElement | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedRef = useRef<number>(0);

  // Source selection state
  const [sourceUrl, setSourceUrl] = useState<string>("");
  const [urlInput, setUrlInput] = useState<string>("");
  const [isDemoSource, setIsDemoSource] = useState(false);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [fillScreen, setFillScreen] = useState(false); // Preserved across source switches (Vetro v3.4.8)
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [stalled, setStalled] = useState(false);
  const [buffering, setBuffering] = useState(false);

  // Tracks & Sheets
  const [levels, setLevels] = useState<Array<{ index: number; label: string }>>([]);
  const [activeLevel, setActiveLevel] = useState<number>(-1); // -1 = Auto
  const [audioTracks, setAudioTracks] = useState<Array<{ index: number; label: string }>>([]);
  const [activeAudioTrack, setActiveAudioTrack] = useState<number>(0);
  const [subtitleTrackUrl, setSubtitleTrackUrl] = useState<string | null>(null);
  const [subtitleLabel, setSubtitleLabel] = useState<string>("Off");
  const [skipSegments, setSkipSegments] = useState<SkipSegment[]>([]);
  const [activeSheet, setActiveSheet] = useState<"none" | "source" | "quality" | "speed">("none");

  const bumpControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setControlsVisible(false);
      }
    }, 3200);
  }, []);

  // Load saved custom stream URL (per title) + AniSkip/IntroDB segments when opened
  useEffect(() => {
    if (!open) return;
    setActiveSheet("none");
    setStalled(false);

    const savedUrl = localStorage.getItem(`vetro_stream_${item.id}`) ?? "";
    setUrlInput(savedUrl);
    if (startUrl) {
      setSourceUrl(startUrl);
      setIsDemoSource(false);
    } else if (savedUrl) {
      setSourceUrl(savedUrl);
      setIsDemoSource(false);
    } else {
      setSourceUrl("");
      setIsDemoSource(false);
      setActiveSheet("source");
    }

    // Fetch real AniSkip / IntroDB skip segments
    const qs = new URLSearchParams({
      season: String(season),
      episode: String(episode),
      isMovie: String(item.mediaType === "MOVIE")
    });
    if (item.malId) qs.set("malId", String(item.malId));
    if (item.imdbId) qs.set("imdbId", item.imdbId);

    fetch(`/api/vetro/skip-segments?${qs.toString()}`)
      .then((r) => r.json())
      .then((data: { segments?: SkipSegment[] }) => {
        setSkipSegments(data.segments ?? []);
      })
      .catch(() => setSkipSegments([]));
  }, [open, item.id, item.malId, item.imdbId, item.mediaType, season, episode, startUrl]);

  // Attach HLS or direct MP4/local stream to <video>
  const attachSource = useCallback(
    async (url: string) => {
      const video = videoRef.current;
      if (!video || !url) return;

      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }

      setLevels([]);
      setActiveLevel(-1);
      setAudioTracks([]);
      setStalled(false);
      setBuffering(true);

      const savedProg = await db.episodeProgress.get(
        episodeKey(item.id, season, episode)
      );
      const resumeSec =
        savedProg && savedProg.durationMs > 5000 && savedProg.positionMs < savedProg.durationMs * 0.92
          ? savedProg.positionMs / 1000
          : 0;

      const isHls = /\.m3u8(\?|$)/i.test(url);

      if (isHls && Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          maxBufferLength: 30
        });
        hlsRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          setLevels(
            hls.levels.map((l, idx) => ({
              index: idx,
              label: l.height ? `${l.height}p` : `${Math.round(l.bitrate / 1000)} kbps`
            }))
          );
          setAudioTracks(
            hls.audioTracks.map((t, idx) => ({
              index: idx,
              label: t.name || t.lang || `Audio ${idx + 1}`
            }))
          );
          if (resumeSec > 2) video.currentTime = resumeSec;
          video.playbackRate = speed;
          void video.play().catch(() => {});
        });

        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
          setAudioTracks(
            hls.audioTracks.map((t, idx) => ({
              index: idx,
              label: t.name || t.lang || `Audio ${idx + 1}`
            }))
          );
        });

        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              setStalled(true);
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hls.recoverMediaError();
            } else {
              setStalled(true);
            }
          }
        });
      } else {
        video.src = url;
        const onMeta = () => {
          if (resumeSec > 2 && Number.isFinite(video.duration)) {
            video.currentTime = Math.min(resumeSec, Math.max(0, video.duration - 2));
          }
          video.playbackRate = speed;
          void video.play().catch(() => {});
          video.removeEventListener("loadedmetadata", onMeta);
        };
        video.addEventListener("loadedmetadata", onMeta);
      }
    },
    [episode, item.id, season, speed]
  );

  useEffect(() => {
    if (!open || !sourceUrl) return;
    void attachSource(sourceUrl);
    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [open, sourceUrl, attachSource]);

  // Auto-retry when network returns while stalled (Vetro v3.4.8)
  useEffect(() => {
    if (!open || !stalled || !sourceUrl) return;
    const onOnline = () => {
      notify({ title: "Connection restored — retrying…", tone: "sync" });
      void attachSource(sourceUrl);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [open, stalled, sourceUrl, attachSource, notify]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (localVideoUrlRef.current) URL.revokeObjectURL(localVideoUrlRef.current);
      if (subtitleUrlRef.current) URL.revokeObjectURL(subtitleUrlRef.current);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }
      const v = videoRef.current;
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === " " && v) {
        e.preventDefault();
        if (v.paused) void v.play();
        else v.pause();
      } else if (e.key === "ArrowRight" && v) {
        v.currentTime = Math.min(v.duration || v.currentTime + 10, v.currentTime + 10);
      } else if (e.key === "ArrowLeft" && v) {
        v.currentTime = Math.max(0, v.currentTime - 10);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const effectiveSkipSegments =
    skipSegments.length > 0 ? skipSegments : isDemoSource ? DEMO_SKIP_SEGMENTS : [];

  const activeSkipSegment = effectiveSkipSegments.find(
    (s) => currentTime >= s.startSec && currentTime < s.endSec - 0.5
  );

  const handleLoadUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = urlInput.trim();
    if (!clean) return;
    localStorage.setItem(`vetro_stream_${item.id}`, clean);
    setIsDemoSource(false);
    setSourceUrl(clean);
    setActiveSheet("none");
  };

  const handleLoadDemo = () => {
    setIsDemoSource(true);
    setSourceUrl(DEMO_HLS_URL);
    setActiveSheet("none");
    notify({
      title: "Loaded Adaptive HLS Test Stream",
      subtitle: "Includes multi-quality levels & demo Skip Intro marker at 0:05.",
      tone: "info",
      expanded: true
    });
  };

  const handleLocalVideoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localVideoUrlRef.current) URL.revokeObjectURL(localVideoUrlRef.current);
    const url = URL.createObjectURL(file);
    localVideoUrlRef.current = url;
    setIsDemoSource(false);
    setSourceUrl(url);
    setActiveSheet("none");
    e.target.value = "";
  };

  const handleSubtitleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const raw = await file.text();
    const vtt = normalizeToWebVtt(raw);
    if (subtitleUrlRef.current) URL.revokeObjectURL(subtitleUrlRef.current);
    const blobUrl = URL.createObjectURL(new Blob([vtt], { type: "text/vtt" }));
    subtitleUrlRef.current = blobUrl;
    setSubtitleTrackUrl(blobUrl);
    setSubtitleLabel(file.name);
    notify({ title: "Subtitles loaded", subtitle: file.name, tone: "success" });
    e.target.value = "";
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void containerRef.current?.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      void document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  if (!open) return null;

  return (
    <div
      ref={containerRef}
      onMouseMove={bumpControls}
      className="fixed inset-0 z-50 bg-black text-white flex flex-col justify-center items-center select-none"
    >
      {/* Video Surface */}
      <video
        ref={videoRef}
        playsInline
        crossOrigin="anonymous"
        muted={muted}
        onClick={() => {
          if (activeSheet !== "none") {
            setActiveSheet("none");
            return;
          }
          setControlsVisible((v) => !v);
        }}
        onPlay={() => {
          setIsPlaying(true);
          setBuffering(false);
          setStalled(false);
          if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
          bumpControls();
        }}
        onPause={() => {
          setIsPlaying(false);
          setControlsVisible(true);
        }}
        onWaiting={() => {
          setBuffering(true);
          if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
          // 12-second playback stall watchdog (Vetro v3.4.8)
          stallTimerRef.current = setTimeout(() => {
            if (navigator.onLine) setStalled(true);
          }, 12000);
        }}
        onPlaying={() => {
          setBuffering(false);
          setStalled(false);
          if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrentTime(v.currentTime);
          if (Number.isFinite(v.duration) && v.duration > 0) {
            setDuration(v.duration);
          }

          const now = Date.now();
          if (v.duration > 5 && now - lastSavedRef.current >= 4000) {
            lastSavedRef.current = now;
            const posMs = Math.round(v.currentTime * 1000);
            const durMs = Math.round(v.duration * 1000);
            void db.episodeProgress.put({
              key: episodeKey(item.id, season, episode),
              animeId: item.id,
              season,
              episode,
              positionMs: posMs,
              durationMs: durMs,
              updatedAt: now,
              pendingSync: 1
            });
            if (v.currentTime / v.duration >= 0.85) {
              void setEpisodeWatched({
                animeId: item.id,
                season,
                episode,
                watched: true,
                totalEpisodes,
                isFinishedAiring
              });
            }
          }
        }}
        onError={() => {
          setBuffering(false);
          setStalled(true);
        }}
        className={`h-full w-full ${fillScreen ? "object-cover" : "object-contain"}`}
      >
        {subtitleTrackUrl && (
          <track
            kind="subtitles"
            src={subtitleTrackUrl}
            label={subtitleLabel}
            default
          />
        )}
      </video>

      {/* Buffering Spinner */}
      {buffering && !stalled && sourceUrl && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-full bg-black/55 p-4 backdrop-blur-md">
            <RefreshCw className="h-7 w-7 animate-spin text-vetro-orange" />
          </div>
        </div>
      )}

      {/* Rounded "Source is no longer responding" Watchdog Card (Vetro v3.4.6/v3.4.8) */}
      <AnimatePresence>
        {stalled && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={MotionTokens.dialogPop}
            className="absolute z-30 max-w-sm mx-4 rounded-[26px] bg-[#1C1C1E]/95 border border-white/15 p-6 text-center space-y-4 shadow-ios-popover backdrop-blur-xl"
          >
            <AlertTriangle className="h-8 w-8 text-vetro-orange mx-auto" />
            <div className="space-y-1">
              <h3 className="text-base font-bold">Source is no longer responding</h3>
              <p className="text-xs text-white/70">
                The stream timed out or failed to decode. Retry the current stream or
                switch to another source.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setActiveSheet("source")}
                className="flex-1 rounded-full bg-white/10 py-2.5 text-xs font-semibold"
              >
                Change Source
              </button>
              <button
                type="button"
                onClick={() => {
                  setStalled(false);
                  if (sourceUrl) void attachSource(sourceUrl);
                }}
                className="flex-1 rounded-full bg-vetro-orange py-2.5 text-xs font-semibold text-white"
              >
                Retry
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Skip Intro / Ending Pill (AniSkip + IntroDB) */}
      <AnimatePresence>
        {activeSkipSegment && !stalled && (
          <motion.button
            type="button"
            initial={{ opacity: 0, x: 24, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 24, scale: 0.9 }}
            transition={MotionTokens.menuPop}
            onClick={() => {
              if (videoRef.current) {
                videoRef.current.currentTime = activeSkipSegment.endSec;
              }
            }}
            className="absolute right-5 bottom-28 z-30 inline-flex items-center gap-2 rounded-full bg-vetro-orange px-4 py-2.5 text-xs font-bold text-white shadow-glass-dock hover:opacity-95"
          >
            <FastForward className="h-4 w-4" />
            <span>{activeSkipSegment.label}</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Top Controls Overlay */}
      <AnimatePresence>
        {controlsVisible && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={MotionTokens.barReveal}
            className="absolute top-0 inset-x-0 z-20 bg-gradient-to-b from-black/80 via-black/35 to-transparent px-4 pt-4 pb-8 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">{item.title}</div>
              <div className="text-xs text-white/75 truncate">
                {item.mediaType === "MOVIE"
                  ? "Movie"
                  : `Season ${season} · Episode ${episode}${
                      episodeTitle ? ` — ${episodeTitle}` : ""
                    }`}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSheet("source")}
                className="rounded-full bg-white/15 backdrop-blur-md px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
              >
                Source
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close video player"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 backdrop-blur-md hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Controls Overlay */}
      <AnimatePresence>
        {controlsVisible && sourceUrl && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18 }}
            transition={MotionTokens.barReveal}
            className="absolute bottom-0 inset-x-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 sm:px-6 pb-5 pt-10 space-y-3"
          >
            {/* Scrubber */}
            <div className="space-y-1">
              <input
                type="range"
                min={0}
                max={Math.max(1, duration)}
                step={0.5}
                value={Math.min(currentTime, duration || currentTime)}
                onChange={(e) => {
                  const sec = Number(e.target.value);
                  if (videoRef.current) videoRef.current.currentTime = sec;
                  setCurrentTime(sec);
                }}
                className="w-full accent-[#E85002]"
              />
              <div className="flex justify-between font-mono text-[11px] text-white/75">
                <span>{formatAudioDuration(currentTime * 1000)}</span>
                <span>{formatAudioDuration(duration * 1000)}</span>
              </div>
            </div>

            {/* Transport + Tool Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (videoRef.current) {
                      videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
                    }
                  }}
                  aria-label="Rewind 10s"
                  className="p-2 hover:text-vetro-orange"
                >
                  <RotateCcw className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const v = videoRef.current;
                    if (!v) return;
                    if (v.paused) void v.play();
                    else v.pause();
                  }}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-vetro-orange text-white shadow-sm"
                >
                  {isPlaying ? (
                    <Pause className="h-5 w-5 fill-current" />
                  ) : (
                    <Play className="h-5 w-5 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (videoRef.current) {
                      videoRef.current.currentTime = Math.min(
                        duration || videoRef.current.currentTime + 10,
                        videoRef.current.currentTime + 10
                      );
                    }
                  }}
                  aria-label="Forward 10s"
                  className="p-2 hover:text-vetro-orange"
                >
                  <RotateCw className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? "Unmute" : "Mute"}
                  className="p-2 hover:text-vetro-orange"
                >
                  {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveSheet("speed")}
                  className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
                >
                  <Gauge className="h-3.5 w-3.5" />
                  {speed}×
                </button>

                <button
                  type="button"
                  onClick={() => subInputRef.current?.click()}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${
                    subtitleTrackUrl
                      ? "bg-vetro-orange text-white"
                      : "bg-white/15 hover:bg-white/25"
                  }`}
                >
                  <Subtitles className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Subs</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSheet("quality")}
                  className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Quality &amp; Audio</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFillScreen((f) => !f)}
                  title="Toggle Fill-to-Screen"
                  className={`flex h-8 w-8 items-center justify-center rounded-full ${
                    fillScreen ? "bg-vetro-orange text-white" : "bg-white/15 hover:bg-white/25"
                  }`}
                >
                  <Expand className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label="Toggle fullscreen"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden File Inputs for Subtitles (.vtt/.srt) & Local Video */}
      <input
        ref={subInputRef}
        type="file"
        accept=".vtt,.srt,text/vtt,application/x-subrip"
        className="hidden"
        onChange={(e) => void handleSubtitleUpload(e)}
      />
      <input
        ref={localVideoInputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mkv,.m4v"
        className="hidden"
        onChange={handleLocalVideoFile}
      />

      {/* Bottom Sheets Inside Player: Source Picker / Quality & Audio / Speed Ruler */}
      <AnimatePresence>
        {activeSheet !== "none" && (
          <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center p-4 bg-black/55 backdrop-blur-sm">
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              transition={MotionTokens.sheetPresent}
              className="w-full max-w-md rounded-[26px] bg-[#1C1C1E]/95 border border-white/15 p-5 space-y-4 shadow-ios-popover"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold">
                  {activeSheet === "source"
                    ? "Video Source"
                    : activeSheet === "quality"
                    ? "Quality & Audio"
                    : "Playback Speed"}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    if (!sourceUrl && activeSheet === "source") {
                      onClose();
                    } else {
                      setActiveSheet("none");
                    }
                  }}
                  className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-vetro-orange"
                >
                  Done
                </button>
              </div>

              {activeSheet === "source" && (
                <div className="space-y-3.5">
                  <form onSubmit={handleLoadUrl} className="space-y-2.5">
                    <label className="block text-xs text-white/70">
                      Paste an HLS (.m3u8) or MP4 stream URL (e.g. Jellyfin, Plex, or direct stream)
                    </label>
                    <div className="relative">
                      <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50" />
                      <input
                        type="url"
                        required
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="https://example.com/stream/master.m3u8"
                        className="w-full rounded-ios-sm bg-white/10 pl-10 pr-3.5 py-2.5 text-xs text-white outline-none focus:ring-2 focus:ring-vetro-orange"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-full bg-vetro-orange py-2.5 text-xs font-semibold text-white"
                    >
                      Play Stream URL
                    </button>
                  </form>

                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => localVideoInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white/10 py-2.5 text-xs font-semibold hover:bg-white/20"
                    >
                      <Upload className="h-3.5 w-3.5 text-vetro-orange" />
                      Local Video File
                    </button>

                    <button
                      type="button"
                      onClick={handleLoadDemo}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-vetro-orange/20 py-2.5 text-xs font-semibold text-vetro-orangeBright hover:bg-vetro-orange/30"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Demo HLS Stream
                    </button>
                  </div>
                </div>
              )}

              {activeSheet === "quality" && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-white/55">
                      Video Quality
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (hlsRef.current) hlsRef.current.currentLevel = -1;
                          setActiveLevel(-1);
                        }}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                          activeLevel === -1
                            ? "bg-vetro-orange text-white"
                            : "bg-white/10 text-white/80"
                        }`}
                      >
                        Auto
                      </button>
                      {levels.map((lvl) => (
                        <button
                          key={lvl.index}
                          type="button"
                          onClick={() => {
                            if (hlsRef.current) hlsRef.current.currentLevel = lvl.index;
                            setActiveLevel(lvl.index);
                          }}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                            activeLevel === lvl.index
                              ? "bg-vetro-orange text-white"
                              : "bg-white/10 text-white/80"
                          }`}
                        >
                          {lvl.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Audio sheet opens even with 1 track or none (Vetro v3.4.8) */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-white/55">
                      Audio Track
                    </div>
                    {audioTracks.length === 0 ? (
                      <div className="rounded-ios-sm bg-white/5 px-3 py-2 text-xs text-white/70">
                        Default stream audio (1 track)
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {audioTracks.map((tr) => (
                          <button
                            key={tr.index}
                            type="button"
                            onClick={() => {
                              if (hlsRef.current) hlsRef.current.audioTrack = tr.index;
                              setActiveAudioTrack(tr.index);
                            }}
                            className={`flex w-full items-center justify-between rounded-ios-sm px-3 py-2 text-xs font-semibold ${
                              activeAudioTrack === tr.index
                                ? "bg-vetro-orange/20 text-vetro-orangeBright"
                                : "bg-white/5 text-white/80"
                            }`}
                          >
                            <span>{tr.label}</span>
                            {activeAudioTrack === tr.index && (
                              <span className="h-2 w-2 rounded-full bg-vetro-orange" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeSheet === "speed" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-white/70">
                    <span>Speed Ruler</span>
                    <span className="font-mono font-bold text-vetro-orange">{speed}×</span>
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {SPEED_STOPS.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setSpeed(st);
                          if (videoRef.current) videoRef.current.playbackRate = st;
                        }}
                        className={`shrink-0 flex flex-col items-center rounded-ios-xs px-2.5 py-2 text-xs font-semibold ${
                          speed === st
                            ? "bg-vetro-orange text-white"
                            : "bg-white/10 text-white/75"
                        }`}
                      >
                        <span className="h-2.5 w-[2px] rounded-full bg-current opacity-60 mb-1" />
                        {st}×
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

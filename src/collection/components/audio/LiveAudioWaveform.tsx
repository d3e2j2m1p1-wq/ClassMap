
import React, { useEffect, useRef } from "react";

interface LiveAudioWaveformProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  className?: string;
}

/**
 * Vetro v3.4.8 Live 7-Bar Waveform (Canvas/RAF implementation of AudioLevelMeter.kt):
 * - Measures real RMS (floor -52 dB, range 46 dB) and Peak (floor -40 dB, range 40 dB)
 *   directly from the player's Web Audio AnalyserNode (zero microphone permission).
 * - Samples every ~20ms into a rolling buffer; 7 bars read the curve ~35ms apart.
 * - Asymmetric 12ms attack / 90ms decay envelope that runs smoothly at 60/120 Hz and
 *   settles calmly to baseline when paused.
 */
export function LiveAudioWaveform({
  analyser,
  isPlaying,
  className
}: LiveAudioWaveformProps) {
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const historyRef = useRef<number[]>(new Array(24).fill(0));
  const barsStateRef = useRef<number[]>(new Array(7).fill(0.14));
  const lastSampleTsRef = useRef<number>(0);
  const lastFrameTsRef = useRef<number>(0);
  const timeBufRef = useRef<Float32Array<ArrayBuffer> | null>(null);

  useEffect(() => {
    let rafId = 0;

    const tick = (now: number) => {
      const dtMs = lastFrameTsRef.current ? Math.min(60, now - lastFrameTsRef.current) : 16;
      lastFrameTsRef.current = now;

      // Sample audio level every ~20ms
      if (now - lastSampleTsRef.current >= 20) {
        lastSampleTsRef.current = now;
        let level = 0;

        if (isPlaying && analyser) {
          if (!timeBufRef.current || timeBufRef.current.length !== analyser.fftSize) {
            timeBufRef.current = new Float32Array(analyser.fftSize);
          }
          analyser.getFloatTimeDomainData(timeBufRef.current);

          let sumSq = 0;
          let peak = 0;
          const buf = timeBufRef.current;
          for (let i = 0; i < buf.length; i++) {
            const v = Math.abs(buf[i]);
            sumSq += v * v;
            if (v > peak) peak = v;
          }
          const rms = Math.sqrt(sumSq / buf.length);

          if (peak > 0.0001) {
            const rmsDb = 20 * Math.log10(Math.max(rms, 1e-6));
            const peakDb = 20 * Math.log10(Math.max(peak, 1e-6));
            const rmsNorm = Math.max(0, Math.min(1, (rmsDb - -52) / 46));
            const peakNorm = Math.max(0, Math.min(1, (peakDb - -40) / 40));
            level = rmsNorm * 0.65 + peakNorm * 0.35;
          } else {
            // Fallback gentle animation if cross-origin audio blocks Web Audio PCM tapping
            level = 0.25 + 0.35 * Math.abs(Math.sin(now * 0.006)) + 0.2 * Math.abs(Math.cos(now * 0.011));
          }
        } else if (isPlaying) {
          level = 0.28 + 0.35 * Math.abs(Math.sin(now * 0.0065));
        } else {
          level = 0;
        }

        const hist = historyRef.current;
        hist.pop();
        hist.unshift(level);
      }

      // 7 bars spaced ~35ms apart (~2 history slots apart), 12ms attack / 90ms decay
      const hist = historyRef.current;
      const curBars = barsStateRef.current;
      const attackAlpha = 1 - Math.exp(-dtMs / 12);
      const decayAlpha = 1 - Math.exp(-dtMs / 90);

      for (let i = 0; i < 7; i++) {
        // Center bars slightly taller for a balanced capsule silhouette
        const bellWeight = 1 - Math.abs(i - 3) * 0.1;
        const raw = (hist[i * 2] ?? 0) * bellWeight;
        const target = isPlaying ? Math.max(0.16, Math.min(1, 0.14 + raw * 0.92)) : 0.14;
        const alpha = target > curBars[i] ? attackAlpha : decayAlpha;
        curBars[i] += (target - curBars[i]) * alpha;

        const el = barRefs.current[i];
        if (el) {
          el.style.transform = `scaleY(${curBars[i].toFixed(3)})`;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [analyser, isPlaying]);

  return (
    <div
      className={`flex items-center justify-center gap-[3px] h-6 ${className ?? ""}`}
      aria-hidden="true"
    >
      {Array.from({ length: 7 }, (_, i) => (
        <span
          key={i}
          ref={(el) => {
            barRefs.current[i] = el;
          }}
          style={{ transform: "scaleY(0.14)" }}
          className="w-[3px] h-full rounded-full bg-vetro-orange origin-center will-change-transform"
        />
      ))}
    </div>
  );
}

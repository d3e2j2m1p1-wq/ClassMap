/**
 * Exact TypeScript port of Vetro's SmartRewind.kt:
 * Predictable step-based rewind after pauses so you pick up right where your memory left off.
 * Never rewinds past the start of the current chapter.
 */
export const SMART_REWIND_MIN_PAUSE_MS = 30_000;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const STEPS: Array<[number, number]> = [
  [2 * MINUTE, 5_000],
  [10 * MINUTE, 10_000],
  [HOUR, 15_000],
  [6 * HOUR, 20_000],
  [Number.POSITIVE_INFINITY, 30_000]
];

export function smartRewindMs(pausedMs: number): number {
  if (!Number.isFinite(pausedMs) || pausedMs < SMART_REWIND_MIN_PAUSE_MS) {
    return 0;
  }
  for (const [limit, rewind] of STEPS) {
    if (pausedMs < limit) return rewind;
  }
  return 30_000;
}

export function computeResumePositionMs(
  positionMs: number,
  pausedMs: number
): { positionMs: number; rewoundMs: number } {
  const rewoundMs = smartRewindMs(pausedMs);
  const next = Math.max(0, positionMs - rewoundMs);
  return { positionMs: next, rewoundMs: positionMs - next };
}

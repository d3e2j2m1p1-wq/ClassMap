import type { Transition } from "framer-motion";

export function iosSpring(
  stiffness: number,
  dampingRatio: number,
  mass = 1
): Transition {
  const damping = 2 * dampingRatio * Math.sqrt(stiffness * mass);
  return { type: "spring", stiffness, damping, mass };
}

export function settleTimeSeconds(
  stiffness: number,
  dampingRatio: number,
  mass = 1
): number {
  const wn = Math.sqrt(stiffness / mass);
  return 4.6 / (dampingRatio * wn);
}

export function rubberBand(x: number, viewportSize: number, c = 0.55): number {
  if (x === 0 || viewportSize <= 0) return 0;
  const sign = Math.sign(x);
  const absX = Math.abs(x);
  return sign * ((absX * viewportSize * c) / (viewportSize + c * absX));
}

export const MotionTokens = {
  standard: iosSpring(130.5, 0.825),
  seasonExpansion: iosSpring(180, 0.9),
  modalSlow: iosSpring(93.5, 0.86),
  heroCard: iosSpring(157.9, 0.7),
  press: iosSpring(987, 0.6),
  menuPop: iosSpring(503.6, 0.72),
  sheetPresent: iosSpring(380, 0.86),
  sheetDismissForced: iosSpring(700, 1.0),
  overscrollReturn: iosSpring(400, 1.0),
  barReveal: iosSpring(500, 0.9),
  dialogPop: iosSpring(500, 0.75),
  scrimFade: { duration: 0.25, ease: "easeOut" } satisfies Transition,
  dialogExit: { duration: 0.15, ease: "easeIn" } satisfies Transition
} as const;

export const GestureThresholds = {
  sheetDismissDistancePx: 150,
  sheetDismissVelocityPx: 800,
  dockHideScrollDownPx: 60,
  dockRevealScrollUpPx: 2
} as const;

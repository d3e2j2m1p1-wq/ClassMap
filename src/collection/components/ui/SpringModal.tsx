
import React, { useEffect } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { GestureThresholds, MotionTokens } from "@/theme/motion";
import { cn } from "@/lib/cn";

interface PopupDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}

export function SpringPopupDialog({
  open,
  onClose,
  title,
  description,
  children,
  actions
}: PopupDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-5">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={MotionTokens.scrimFade}
            onClick={onClose}
            className="fixed inset-0 bg-black/45"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 1.15 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9, transition: MotionTokens.dialogExit }}
            transition={MotionTokens.dialogPop}
            className="relative z-10 w-full max-w-[340px] sm:max-w-[400px] surface-tier2 rounded-ios-md p-5 shadow-ios-popover"
          >
            <h3 className="text-[17px] font-semibold tracking-tight">{title}</h3>
            {description && (
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                {description}
              </p>
            )}
            {children && <div className="mt-4">{children}</div>}
            {actions && <div className="mt-5 flex gap-2.5">{actions}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

export function SpringBottomSheet({
  open,
  onClose,
  title,
  children,
  className
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const shouldDismiss =
      info.offset.y > GestureThresholds.sheetDismissDistancePx ||
      info.velocity.y > GestureThresholds.sheetDismissVelocityPx;
    if (shouldDismiss) onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={MotionTokens.scrimFade}
            onClick={onClose}
            className="fixed inset-0 bg-black/40"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.08, bottom: 0.6 }}
            onDragEnd={handleDragEnd}
            initial={{ y: "100%" }}
            animate={{ y: 0, transition: MotionTokens.sheetPresent }}
            exit={{ y: "100%", transition: MotionTokens.sheetDismissForced }}
            className={cn(
              "relative z-10 w-full max-w-lg max-h-[88dvh] overflow-y-auto glass-thick rounded-t-[26px] sm:rounded-[26px] px-5 pt-3 pb-7 shadow-ios-popover",
              className
            )}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/20 dark:bg-white/25" />
            {title && (
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[17px] font-semibold tracking-tight">{title}</h3>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full bg-black/5 dark:bg-white/10 px-3 py-1 text-xs font-semibold text-vetro-orange hover:opacity-85"
                >
                  Done
                </button>
              </div>
            )}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

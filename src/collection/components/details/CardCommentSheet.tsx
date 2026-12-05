
import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { SpringBottomSheet } from "@/components/ui/SpringModal";
import { MotionTokens } from "@/theme/motion";

const MAX_LEN = 52;

interface CardCommentSheetProps {
  open: boolean;
  initialText: string;
  onSave: (text: string) => Promise<void>;
  onClose: () => void;
}

export function CardCommentSheet({
  open,
  initialText,
  onSave,
  onClose
}: CardCommentSheetProps) {
  const [draft, setDraft] = useState(initialText);
  const [saving, setSaving] = useState(false);

  // Vetro v3.6.5: abandoned comment draft never comes back
  useEffect(() => {
    if (open) setDraft(initialText);
  }, [open, initialText]);

  const len = draft.length;
  const remaining = MAX_LEN - len;
  const overflow = len > MAX_LEN ? draft.slice(MAX_LEN) : "";
  const progress = Math.min(1, len / MAX_LEN);
  const radius = 14;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || remaining < 0) return;
    setSaving(true);
    try {
      await onSave(draft.trim().slice(0, MAX_LEN));
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SpringBottomSheet open={open} onClose={onClose} title="Card comment">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Up to 52 characters (spaces &amp; punctuation included). Appears on this title
          page and as a thought bubble on your &ldquo;Now Watching&rdquo; share card.
        </p>

        <div className="space-y-2">
          <div className="relative">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="e.g. Episode 10 broke me…"
              className={`w-full rounded-ios-md bg-black/5 dark:bg-white/10 pl-4 pr-14 py-3 text-sm outline-none focus:ring-2 ${
                remaining < 0
                  ? "ring-2 ring-vetro-deepRed focus:ring-vetro-deepRed"
                  : "focus:ring-vetro-orange"
              }`}
            />

            {/* Letter Limit Ring + Counter */}
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center justify-center">
              <svg width="34" height="34" className="-rotate-90">
                <circle
                  cx="17"
                  cy="17"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  className="text-black/10 dark:text-white/15"
                />
                <circle
                  cx="17"
                  cy="17"
                  r={radius}
                  fill="none"
                  stroke={
                    remaining < 0
                      ? "#C10801"
                      : remaining <= 8
                      ? "#F16001"
                      : "#E85002"
                  }
                  strokeWidth="2.5"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                />
              </svg>
              <span
                className={`absolute text-[10px] font-bold ${
                  remaining < 0 ? "text-vetro-deepRed" : "text-[var(--text-secondary)]"
                }`}
              >
                {remaining}
              </span>
            </div>
          </div>

          {/* Overflowing letters spill out underneath (Vetro Letter Limit signature) */}
          {overflow && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={MotionTokens.menuPop}
              className="rounded-ios-xs bg-vetro-deepRed/15 px-3 py-1.5 text-xs text-red-400"
            >
              Over limit by {overflow.length}:{" "}
              <span className="font-mono line-through">{overflow}</span>
            </motion.div>
          )}
        </div>

        <div className="flex gap-2.5">
          {initialText && (
            <button
              type="button"
              onClick={async () => {
                setSaving(true);
                await onSave("");
                setSaving(false);
                onClose();
              }}
              className="rounded-full bg-black/5 dark:bg-white/10 px-4 py-2.5 text-xs font-semibold text-red-500"
            >
              Clear
            </button>
          )}
          <button
            type="submit"
            disabled={saving || remaining < 0}
            className="flex-1 rounded-full bg-vetro-orange py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-45"
          >
            {saving ? "Saving…" : "Save Comment"}
          </button>
        </div>
      </form>
    </SpringBottomSheet>
  );
}

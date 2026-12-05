
import React from "react";
import { RotateCcw } from "lucide-react";
import { SpringBottomSheet } from "@/components/ui/SpringModal";
import {
  DEFAULT_LIBRARY_FILTER,
  WATCH_STATUSES,
  WATCH_STATUS_META,
  type LibraryFilterState,
  type LibrarySortBy,
  type WatchStatus
} from "@/types/media";

const SORT_OPTIONS: Array<{ value: LibrarySortBy; label: string }> = [
  { value: "DATE_DESC", label: "Newest added" },
  { value: "RATING_DESC", label: "Highest rated" },
  { value: "TITLE_ASC", label: "Title (A–Z)" },
  { value: "EPISODES_DESC", label: "Most episodes or chapters" },
  { value: "DATE_ASC", label: "Oldest added" }
];

interface FilterSortSheetProps {
  open: boolean;
  filter: LibraryFilterState;
  availableTags: string[];
  onChange: (next: LibraryFilterState) => void;
  onClose: () => void;
}

export function FilterSortSheet({
  open,
  filter,
  availableTags,
  onChange,
  onClose
}: FilterSortSheetProps) {
  const toggleStatus = (status: WatchStatus) => {
    const exists = filter.statuses.includes(status);
    const nextStatuses = exists
      ? filter.statuses.filter((s) => s !== status)
      : [...filter.statuses, status];
    onChange({ ...filter, statuses: nextStatuses });
  };

  const toggleTag = (tag: string) => {
    const exists = filter.tags.includes(tag);
    const nextTags = exists
      ? filter.tags.filter((t) => t !== tag)
      : [...filter.tags, tag];
    onChange({ ...filter, tags: nextTags });
  };

  return (
    <SpringBottomSheet open={open} onClose={onClose} title="Sort and filter">
      <div className="space-y-5">
        {/* Sort Order */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
            Sort order
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange({ ...filter, sortBy: opt.value })}
                className={
                  filter.sortBy === opt.value
                    ? "rounded-full bg-vetro-orange px-3 py-1.5 text-xs font-semibold text-white"
                    : "rounded-full bg-black/5 dark:bg-white/10 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Watch Statuses */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
            Status
          </div>
          <div className="flex flex-wrap gap-1.5">
            {WATCH_STATUSES.map((st) => {
              const selected = filter.statuses.includes(st);
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => toggleStatus(st)}
                  className={
                    selected
                      ? "rounded-full bg-vetro-orange px-3 py-1.5 text-xs font-semibold text-white"
                      : "rounded-full bg-black/5 dark:bg-white/10 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
                  }
                >
                  {WATCH_STATUS_META[st].label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Rating & Year Ranges */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              Min Rating ({filter.minRating.toFixed(1)})
            </label>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={filter.minRating}
              onChange={(e) =>
                onChange({ ...filter, minRating: Number(e.target.value) })
              }
              className="w-full accent-[#E85002]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
              From year
            </label>
            <input
              type="number"
              min={1950}
              max={2030}
              placeholder="Any"
              value={filter.minYear ?? ""}
              onChange={(e) =>
                onChange({
                  ...filter,
                  minYear: e.target.value ? Number(e.target.value) : null
                })
              }
              className="w-full rounded-ios-xs bg-black/5 dark:bg-white/10 px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-vetro-orange"
            />
          </div>
        </div>

        {/* Genre Tags */}
        {availableTags.length > 0 && (
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
              Genres and tags
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {availableTags.map((tag) => {
                const selected = filter.tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={
                      selected
                        ? "rounded-full bg-vetro-orange px-3 py-1 text-xs font-semibold text-white"
                        : "rounded-full bg-black/5 dark:bg-white/10 px-3 py-1 text-xs font-medium text-[var(--text-secondary)]"
                    }
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_LIBRARY_FILTER)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-vetro-orange"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset all
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-vetro-orange px-5 py-2 text-xs font-semibold text-white"
          >
            Apply
          </button>
        </div>
      </div>
    </SpringBottomSheet>
  );
}


import React from "react";
import { Heart } from "lucide-react";
import type { TitleItem } from "@/types/media";
import { TitleCard } from "@/components/collection/TitleCard";

interface FavoritesStripProps {
  items: TitleItem[];
  onToggleFavorite: (item: TitleItem) => void;
  onEdit: (item: TitleItem) => void;
  onCopyTitle: (item: TitleItem) => void;
  onDelete: (item: TitleItem) => void;
  onMoveToSecret?: (item: TitleItem) => void;
}

/**
 * Vetro Favorites Strip (v3.4.4 / v3.4.5 default):
 * Horizontal strip of full-cover artwork cards shown above the regular collection.
 * Automatically hidden when the current filter produces zero favorites.
 */
export function FavoritesStrip({
  items,
  onToggleFavorite,
  onEdit,
  onCopyTitle,
  onDelete,
  onMoveToSecret
}: FavoritesStripProps) {
  if (items.length === 0) return null;

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Heart className="h-4 w-4 fill-vetro-orange text-vetro-orange" />
          <h2 className="text-sm font-bold tracking-tight">Favorites</h2>
          <span className="rounded-full bg-vetro-orange/15 px-2 py-0.5 text-[11px] font-semibold text-vetro-orange">
            {items.length}
          </span>
        </div>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar -mx-1 px-1">
        {items.map((item, idx) => (
          <TitleCard
            key={item.id}
            item={item}
            rankIndex={idx}
            compact
            onToggleFavorite={onToggleFavorite}
            onEdit={onEdit}
            onCopyTitle={onCopyTitle}
            onDelete={onDelete}
            onMoveToSecret={onMoveToSecret}
          />
        ))}
      </div>
    </section>
  );
}

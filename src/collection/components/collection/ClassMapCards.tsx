// ═══════════════════════════════════════════════
//  My collection's home, in ClassMap's look: notched cards fanned out ("Keep going"),
//  rows with round buttons, and the big feature card on the right.
// ═══════════════════════════════════════════════
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Heart, MoreHorizontal, Play, SkipBack, SkipForward, Shuffle, Lock, Pencil, Copy, Trash2, Star } from "lucide-react";
import { MEDIA_TYPE_LABELS, WATCH_STATUS_META, effectiveWatchStatus, type TitleItem } from "@/types/media";
import { cn } from "@/lib/cn";

// ── helpers ──
export const coverOf = (item: TitleItem) => item.coverDataUrl || (item.imagePath?.startsWith("http") ? item.imagePath : null);
const PALETTES = [["#0E8A9E", "#0A5F6E"], ["#F25F6B", "#B23A45"], ["#1C8C5E", "#11603F"], ["#6E4FC0", "#4B3389"], ["#B86E0C", "#7F4B06"], ["#0B7D90", "#0E434D"]];
const paletteFor = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return PALETTES[Math.abs(h) % PALETTES.length]; };
const unit = (item: TitleItem) => (item.mediaType === "MANGA" ? "ch" : "ep");

/** how far along a title is: done units, of how many */
export function progressOf(item: TitleItem, done: number) {
  const total = item.mediaType === "MOVIE" ? 1 : Math.max(item.episodes || 0, 0);
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const text = item.mediaType === "MOVIE"
    ? (done ? "Watched" : "Not watched yet")
    : total ? `${done} of ${total} ${unit(item)}` : done ? `${done} ${unit(item)}` : "Not started";
  return { done, total, pct, text };
}
export const subtitleOf = (item: TitleItem) =>
  [MEDIA_TYPE_LABELS[item.mediaType], item.releaseYear, item.tags[0]].filter(Boolean).join(" · ");

/** a cover, or ClassMap's drawn stand-in */
export function Cover({ item, className = "", big = false }: { item: TitleItem; className?: string; big?: boolean }) {
  const src = coverOf(item);
  const [broken, setBroken] = useState(false);
  const [a, b] = paletteFor(item.title);
  if (src && !broken) return <img src={src} alt="" loading="lazy" draggable={false} onError={() => setBroken(true)} className={cn("h-full w-full object-cover", className)} />;
  return (
    <div className={cn("flex h-full w-full items-center justify-center", className)} style={{ background: `linear-gradient(150deg, ${a}, ${b})` }}>
      <span className={cn("font-black text-white/85 tracking-tight", big ? "text-7xl" : "text-lg")}>{item.title.replace(/^(the|a|an)\s+/i, "").slice(0, big ? 2 : 1).toUpperCase()}</span>
    </div>
  );
}

// ── the ⋯ menu on a row or card ──
export interface TitleActions {
  onToggleFavorite: (item: TitleItem) => void;
  onEdit: (item: TitleItem) => void;
  onCopyTitle: (item: TitleItem) => void;
  onDelete: (item: TitleItem) => void;
  onMoveToSecret: (item: TitleItem) => void;
}
function MoreMenu({ item, actions, className = "" }: { item: TitleItem; actions: TitleActions; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("pointerdown", away); addEventListener("keydown", esc);
    return () => { removeEventListener("pointerdown", away); removeEventListener("keydown", esc); };
  }, [open]);
  const item_ = (icon: React.ReactNode, label: string, run: () => void, danger = false) => (
    <button type="button" role="menuitem" onClick={() => { setOpen(false); run(); }}
      className={cn("flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold hover:bg-[var(--row-highlight)]", danger && "text-[#F25F6B]")}>
      {icon}<span>{label}</span>
    </button>
  );
  return (
    <div ref={ref} className={cn("relative", className)}>
      <button type="button" aria-label={`Actions for ${item.title}`} aria-haspopup="menu" aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }} className="cm-round h-10 w-10">
        <MoreHorizontal className="h-4 w-4" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, scale: 0.92, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.14 }} className="glass-thick absolute right-0 top-12 z-50 w-48 origin-top-right rounded-2xl p-1.5 text-[var(--text-primary)]"
            onClick={(e) => e.stopPropagation()}>
            {item_(<Heart className={cn("h-4 w-4", item.isFavorite && "fill-current text-[#F25F6B]")} />, item.isFavorite ? "Unfavorite" : "Favorite", () => actions.onToggleFavorite(item))}
            {item_(<Pencil className="h-4 w-4" />, "Edit title", () => actions.onEdit(item))}
            {item_(<Copy className="h-4 w-4" />, "Copy title", () => actions.onCopyTitle(item))}
            {item_(<Lock className="h-4 w-4" />, "Secret folder", () => actions.onMoveToSecret(item))}
            {item_(<Trash2 className="h-4 w-4" />, "Delete", () => actions.onDelete(item), true)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function HeartButton({ item, onToggle, className = "", light = false }: { item: TitleItem; onToggle: (i: TitleItem) => void; className?: string; light?: boolean }) {
  return (
    <button type="button" aria-label={item.isFavorite ? `Unfavorite ${item.title}` : `Favorite ${item.title}`} aria-pressed={item.isFavorite}
      onClick={(e) => { e.stopPropagation(); onToggle(item); }}
      className={cn(light ? "cm-round !bg-white/15 !border-white/30 !text-white backdrop-blur-md" : "cm-round", className)}>
      <Heart className={cn("h-4 w-4", item.isFavorite && "fill-[#F25F6B] text-[#F25F6B]")} />
    </button>
  );
}

// ── "Keep going": notched cards, fanned out ──
export function FanCards({ items, progress, onToggleFavorite }: { items: TitleItem[]; progress: Map<string, number>; onToggleFavorite: (i: TitleItem) => void }) {
  const router = useRouter();
  if (!items.length) return null;
  const tilt = [0, -2, 6, 0];
  const lift = [0, 4, 10, 2];
  return (
    <section aria-label="Keep going" className="space-y-3">
      <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--text-secondary)]">Keep going</h2>
      <div className="cm-fan flex gap-3 overflow-x-auto pb-3 pt-2 no-scrollbar md:overflow-visible md:gap-0 md:pl-1">
        {items.map((item, i) => {
          const status = WATCH_STATUS_META[effectiveWatchStatus(item)];
          const p = progressOf(item, progress.get(item.id) || 0);
          return (
            <motion.article key={item.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
              onClick={() => router.push(`/title/${item.id}`)} data-testid="fan-card"
              className={cn("cm-notch relative h-[250px] w-[188px] shrink-0 cursor-pointer overflow-hidden rounded-[26px] shadow-[0_18px_40px_-18px_rgba(0,0,0,0.7)] ring-1 ring-white/10",
                i > 0 && "md:-ml-2.5", i === 3 && "hidden xl:block")}
              style={{ transform: `translateY(${lift[i] ?? 0}px) rotate(${tilt[i] ?? 0}deg)`, zIndex: 4 - i }}>
              <Cover item={item} />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
              <span className="cm-chip absolute left-3 top-3">{status.label}</span>
              <HeartButton item={item} onToggle={onToggleFavorite} light className="absolute right-2.5 top-2.5 h-9 w-9" />
              <div className="absolute inset-x-3.5 bottom-3.5 text-white">
                <h3 className="line-clamp-2 pr-11 text-[15px] font-black uppercase leading-tight tracking-tight">{item.title}</h3>
                <p className="mt-0.5 truncate pr-11 text-[11px] font-semibold text-white/70">{subtitleOf(item)}</p>
                <p className="mt-1.5 text-[10px] font-bold text-white/60">{p.text}</p>
                <Link href={`/title/${item.id}`} aria-label={`Open ${item.title}`} onClick={(e) => e.stopPropagation()}
                  className="cm-cream absolute bottom-0 right-0 h-10 w-10"><Play className="ml-0.5 h-4 w-4 fill-current" /></Link>
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}

// ── one row of the list ──
export function TitleRow({ item, done, selected, onSelect, actions }: { item: TitleItem; done: number; selected: boolean; onSelect: (i: TitleItem) => void; actions: TitleActions }) {
  const p = progressOf(item, done);
  return (
    <li data-row={item.id} aria-current={selected ? "true" : undefined}
      onClick={(e) => { if (!(e.target as HTMLElement).closest("a,button,[role=menu]")) onSelect(item); }}
      className={cn("group flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors sm:gap-4",
        selected ? "bg-[var(--row-highlight)]" : "hover:bg-[var(--row-highlight)]")}>
      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full ring-1 ring-[var(--glass-outer-stroke)]">
        <Cover item={item} />
      </div>
      <div className="min-w-0 flex-1">
        <Link href={`/title/${item.id}`} className="block truncate text-[15px] font-extrabold hover:underline">{item.title}</Link>
        <p className="truncate text-xs font-semibold text-[var(--text-secondary)]">{subtitleOf(item)}</p>
      </div>
      <div className="hidden w-28 shrink-0 sm:block">
        <p className="text-right text-xs font-bold tabular-nums text-[var(--text-secondary)]">{p.text}</p>
        {p.total > 1 && <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[var(--cm-chip-bg)]"><div className="h-full rounded-full bg-vetro-orange" style={{ width: `${p.pct}%` }} /></div>}
      </div>
      {item.rating > 0 && <span className="hidden w-12 shrink-0 items-center justify-end gap-1 text-xs font-bold md:flex"><Star className="h-3 w-3 fill-cm-amber text-cm-amber" />{item.rating.toFixed(1)}</span>}
      <HeartButton item={item} onToggle={actions.onToggleFavorite} className="h-10 w-10 shrink-0" />
      <MoreMenu item={item} actions={actions} className="shrink-0" />
    </li>
  );
}

// ── the big card on the right ──
export function FeatureCard({ item, done, onPrev, onNext, onShuffle, actions }: {
  item: TitleItem; done: number; onPrev: () => void; onNext: () => void; onShuffle: () => void; actions: TitleActions;
}) {
  const p = progressOf(item, done);
  const status = WATCH_STATUS_META[effectiveWatchStatus(item)];
  const src = coverOf(item);
  // the same cover, blurred, behind the whole page
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--cm-ambient", src ? `url("${src.replace(/"/g, "%22")}")` : "none");
  }, [src]);
  useEffect(() => () => { document.documentElement.style.setProperty("--cm-ambient", "none"); }, []);

  return (
    <AnimatePresence mode="wait">
      <motion.article key={item.id} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.22 }}
        data-testid="feature-card" aria-label={`${item.title}, picked`}
        className="cm-notch-lg relative h-[440px] overflow-hidden rounded-[34px] text-white shadow-[0_30px_70px_-30px_rgba(0,0,0,0.8)] ring-1 ring-white/10 lg:h-[640px]">
        <Cover item={item} big />
        <div className="absolute inset-0 bg-gradient-to-t from-[#031418]/95 via-[#031418]/25 to-transparent" />
        <div className="absolute right-4 top-4 flex gap-2">
          <HeartButton item={item} onToggle={actions.onToggleFavorite} light className="h-11 w-11" />
          <Link href={`/title/${item.id}`} aria-label={`Details for ${item.title}`} className="cm-round !bg-white/15 !border-white/30 !text-white h-11 w-11 backdrop-blur-md">
            <MoreHorizontal className="h-4 w-4" />
          </Link>
        </div>
        <div className="absolute inset-x-5 bottom-5 space-y-3">
          <span className="cm-chip">{status.label}</span>
          <div>
            <h2 className="text-[clamp(1.6rem,3vw,2.3rem)] font-black uppercase leading-[1.02] tracking-tight line-clamp-2" data-testid="feature-title">
              <Link href={`/title/${item.id}`} className="hover:underline decoration-2 underline-offset-4">{item.title}</Link>
            </h2>
            <div className="mt-1 flex items-center justify-between gap-3 text-sm font-semibold text-white/70">
              <span className="truncate">{subtitleOf(item)}</span>
              {item.rating > 0 && <span className="inline-flex shrink-0 items-center gap-1"><Star className="h-3.5 w-3.5 fill-cm-amber text-cm-amber" />{item.rating.toFixed(1)}</span>}
            </div>
          </div>
          <div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuenow={p.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress">
              <div className="h-full rounded-full bg-cm-cream" style={{ width: `${Math.max(p.pct, p.done ? 3 : 0)}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] font-bold text-white/65 tabular-nums"><span>{p.text}</span><span>{p.total > 1 ? `${p.pct}%` : ""}</span></div>
          </div>
          <div className="flex items-center justify-between px-1 pt-1">
            <button type="button" onClick={onShuffle} aria-label="Pick one at random" className="flex h-10 w-10 items-center justify-center rounded-full text-white/80 hover:bg-white/10"><Shuffle className="h-[18px] w-[18px]" /></button>
            <button type="button" onClick={onPrev} aria-label="Previous title" className="flex h-10 w-10 items-center justify-center rounded-full text-white/80 hover:bg-white/10"><SkipBack className="h-[18px] w-[18px] fill-current" /></button>
            <Link href={`/title/${item.id}`} aria-label={`Open ${item.title}`} className="cm-cream h-16 w-16"><Play className="ml-1 h-6 w-6 fill-current" /></Link>
            <button type="button" onClick={onNext} aria-label="Next title" className="flex h-10 w-10 items-center justify-center rounded-full text-white/80 hover:bg-white/10"><SkipForward className="h-[18px] w-[18px] fill-current" /></button>
            <button type="button" onClick={() => actions.onMoveToSecret(item)} aria-label={`Move ${item.title} to the secret folder`} className="flex h-10 w-10 items-center justify-center rounded-full text-white/80 hover:bg-white/10"><Lock className="h-[18px] w-[18px]" /></button>
          </div>
        </div>
      </motion.article>
    </AnimatePresence>
  );
}

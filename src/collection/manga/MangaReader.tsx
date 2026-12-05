// ═══════════════════════════════════════════════
//  My collection: reading a chapter from your own files, full screen.
//  Two ways to read:
//   · one long strip (webtoons, Tapas): the pictures sit edge to edge with no gaps, and you just
//     scroll. The bars hide while you scroll down and come back when you scroll up or tap.
//     At the bottom: on to the next chapter.
//   · pages (classic manga): tap the sides or use the arrow keys, right to left or left to right.
//  Which one is picked from the pictures themselves: very tall pictures, or pictures all the same
//  width with different heights (how Tapas and Webtoon slice an episode), are a strip. Changing it
//  by hand is remembered for that title. Your place is kept to the spot, and the chapter is marked
//  read when you reach its end.
// ═══════════════════════════════════════════════
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Rows3, BookOpen, Loader2, ArrowLeftRight } from "lucide-react";
import { getFromDrive } from "@/lib/files/cloud";
import { hasToken } from "../../library/gdrive.js";
import { db } from "@/db/localDb";
import { saveMangaChapterProgress } from "@/db/mangaRepository";
import { getChapter, listChapters, openPages, chapterLabel, type ChapterInfo, type Pages } from "./files";
import { fileChapterKey } from "./MangaFilesPanel";

type Mode = "page" | "scroll";
const pref = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const setPref = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const modeKey = (titleId: string) => `cm-manga-mode:${titleId}`;

// a picture's size, without showing it
function sizeOf(url: string): Promise<{ w: number; h: number }> {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
    img.onerror = () => res({ w: 1, h: 1.45 });
    img.src = url;
  });
}

/** Does this chapter read as one long strip? (exported for the tests) */
export function looksLikeStrip(sizes: { w: number; h: number }[]): boolean {
  if (!sizes.length) return false;
  if (sizes.some((s) => s.h / s.w >= 1.8)) return true;                     // very tall pictures
  if (sizes.length < 2) return false;
  const w0 = sizes[0].w;
  const sameWidth = sizes.every((s) => Math.abs(s.w - w0) / w0 < 0.02);
  const hs = sizes.slice(0, -1).map((s) => s.h);                            // the last slice is often shorter
  const spread = hs.length > 1 ? (Math.max(...hs) - Math.min(...hs)) / Math.max(...hs) : 0;
  if (sameWidth && spread > 0.12) return true;                              // slices of one strip
  if (sameWidth && sizes.some((s) => s.w / s.h > 1.15) && sizes.some((s) => s.h / s.w > 1.15)) return true;
  return false;
}

export function MangaReader() {
  const { id: titleId, chapter: chapterId } = useParams<{ id: string; chapter: string }>();
  const router = useRouter();
  // the open pages belong to one chapter; while the next one opens, nothing is shown or saved
  const [doc, setDoc] = useState<{ for: string; pages: Pages; ratios: number[]; start: { at: number; frac: number } } | null>(null);
  const pages = doc && doc.for === chapterId ? doc.pages : null;
  const [info, setInfo] = useState<{ name: string; prev: ChapterInfo | null; next: ChapterInfo | null } | null>(null);
  const [error, setError] = useState("");
  const [at, setAt] = useState(0);
  const [src, setSrc] = useState("");
  const [mode, setMode] = useState<Mode>("page");
  const [rtl, setRtl] = useState(pref("cm-manga-rtl") !== "0");
  const [bars, setBars] = useState(true);

  // open the chapter, and work out how it reads
  useEffect(() => {
    let alive = true, opened: Pages | null = null;
    setError(""); setSrc(""); setInfo(null); setBars(true);
    (async () => {
      let ch = await getChapter(chapterId);
      if (!ch || ch.titleId !== titleId) { setError("This chapter isn't on this device."); return; }
      // on another device: straight from Google Drive when Drive is connected; else say where it is
      if (!ch.files.length && ch.drive && hasToken()) {
        try { await getFromDrive([{ kind: "manga", id: ch.id }]); ch = (await getChapter(chapterId)) || ch; } catch { /* said below */ }
      }
      if (!ch.files.length) { setError(ch.drive ? "This chapter is in Google Drive. Go back and tap it to get it." : "This chapter is on another device. Turn on Keep in Google Drive there to read it here."); return; }
      const list = await listChapters(titleId);
      const i = list.findIndex((c) => c.id === chapterId);
      const saved = await db.mangaProgress.get(`${titleId}:${fileChapterKey(chapterId)}`);
      try { opened = await openPages(ch); } catch { setError("This file couldn't be opened."); return; }
      if (!alive) { opened.close(); return; }
      // the chapter's name and its neighbours show straight away
      setInfo({ name: chapterLabel(ch.name), prev: list[i - 1] || null, next: list[i + 1] || null });
      // How it reads comes from the first pages' shapes (a PDF: its first page, they're all alike).
      // A strip then needs every page's shape, so the space is right before each picture loads;
      // pages don't.
      const sizeOfPage = async (n: number) => sizeOf(await opened!.page(n));
      const measureAll = async (ns: number[]) => {
        const out: { w: number; h: number }[] = [];
        for (let k = 0; k < ns.length; k += 6) {
          out.push(...(await Promise.all(ns.slice(k, k + 6).map(sizeOfPage))));
          if (!alive) return null;
        }
        return out;
      };
      const firstN = ch.kind === "pdf" ? [0] : Array.from({ length: Math.min(12, opened.count) }, (_, k) => k);
      const first = await measureAll(firstN);
      if (!first) return;
      const chosen = pref(modeKey(titleId)) as Mode | null;
      const m: Mode = chosen === "page" || chosen === "scroll" ? chosen : looksLikeStrip(first) ? "scroll" : "page";
      let sizes = first;
      if (m === "scroll" && ch.kind !== "pdf" && opened.count > first.length) {
        const rest = await measureAll(Array.from({ length: opened.count - first.length }, (_, k) => k + first.length));
        if (!rest) return;
        sizes = [...first, ...rest];
      }
      const ratios = Array.from({ length: opened.count }, (_, k) => { const s = sizes[ch.kind === "pdf" ? 0 : k] || sizes[0]; return s.h / s.w; });
      const resume = saved && !saved.isRead ? { at: Math.min(saved.pageIndex, opened.count - 1), frac: saved.scrollOffsetFraction ?? 0 } : { at: 0, frac: 0 };
      setMode(m);
      setAt(resume.at);
      setDoc({ for: chapterId, pages: opened, ratios, start: resume });
    })();
    return () => { alive = false; opened?.close(); };
  }, [titleId, chapterId]);

  const save = useCallback((pageIndex: number, frac: number | null) => {
    if (!pages) return;
    void saveMangaChapterProgress({ animeId: titleId, chapterKey: fileChapterKey(chapterId), pageIndex, pageCount: pages.count, scrollOffsetFraction: frac });
  }, [pages, titleId, chapterId]);

  // pages: the page on screen, and remembering it
  useEffect(() => {
    if (!pages || !pages.count || mode !== "page") return;
    pages.page(at).then(setSrc);
    save(at, null);
  }, [pages, at, mode, save]);

  const step = useCallback((d: number) => {
    if (!pages) return;
    setAt((a) => Math.max(0, Math.min(pages.count - 1, a + d)));
  }, [pages]);
  const goChapter = (c: ChapterInfo | null) => c && router.replace(`/manga/${titleId}/read/${c.id}`);
  const back = () => router.push(`/title/${titleId}`);
  const switchMode = () => {
    const m: Mode = mode === "page" ? "scroll" : "page";
    setMode(m); setPref(modeKey(titleId), m); setBars(true);
    if (doc) setDoc({ ...doc, start: { at, frac: 0 } });
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") back();
      if (mode !== "page") return;
      if (e.key === "ArrowRight") { e.preventDefault(); step(rtl ? -1 : 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); step(rtl ? 1 : -1); }
      if (e.key === " " || e.key === "PageDown") { e.preventDefault(); step(1); }
      if (e.key === "PageUp") { e.preventDefault(); step(-1); }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  const last = pages ? at >= pages.count - 1 : false;
  const shown = mode === "page" || bars;
  const bar = "flex items-center gap-2 rounded-full bg-black/60 px-2 py-1 text-white backdrop-blur";
  const btn = "flex h-9 min-w-9 items-center justify-center rounded-full px-2 hover:bg-white/15 disabled:opacity-30";
  const fade = `transition-all duration-300 ${shown ? "opacity-100 translate-y-0" : "pointer-events-none opacity-0"}`;

  return (
    <div className="fixed inset-0 z-[70] bg-black text-white" data-testid="manga-reader" data-mode={mode}>
      <div className={`absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 p-2 ${fade} ${shown ? "" : "-translate-y-4"}`} data-testid="reader-top">
        <div className={bar}>
          <button type="button" className={btn} onClick={back} aria-label="Back to the title"><ArrowLeft className="h-4 w-4" /></button>
          <span className="max-w-[40vw] truncate text-sm font-semibold" data-testid="reader-title">{info?.name || ""}</span>
        </div>
        <div className={bar}>
          {pages && <span className="px-2 text-xs font-semibold tabular-nums" data-testid="reader-page">{at + 1} / {pages.count}</span>}
          <button type="button" className={btn} aria-label={mode === "page" ? "Scroll down the pages" : "One page at a time"} aria-pressed={mode === "scroll"} onClick={switchMode}>
            {mode === "page" ? <Rows3 className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
          </button>
          {mode === "page" && (
            <button type="button" className={btn} aria-label={rtl ? "Reading right to left" : "Reading left to right"} aria-pressed={rtl}
              onClick={() => { setRtl(!rtl); setPref("cm-manga-rtl", rtl ? "0" : "1"); }}>
              <ArrowLeftRight className="h-4 w-4" /><span className="ml-1 text-[10px] font-bold">{rtl ? "RTL" : "LTR"}</span>
            </button>
          )}
        </div>
      </div>

      {error && <div className="flex h-full items-center justify-center p-6 text-center text-sm">{error}</div>}
      {!error && !pages && <div className="flex h-full items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-cm-aqua" /></div>}

      {pages && mode === "page" && (
        <div className="flex h-full w-full items-center justify-center">
          {src && <img src={src} alt={`Page ${at + 1}`} className="h-full w-full object-contain select-none" draggable={false} data-testid="reader-img" />}
          {/* tap the sides to turn the page */}
          <button type="button" aria-label={rtl ? "Next page" : "Previous page"} className="absolute inset-y-0 left-0 w-1/3" onClick={() => step(rtl ? 1 : -1)} />
          <button type="button" aria-label={rtl ? "Previous page" : "Next page"} className="absolute inset-y-0 right-0 w-1/3" onClick={() => step(rtl ? -1 : 1)} />
        </div>
      )}

      {pages && doc && mode === "scroll" && (
        <Strip key={chapterId} pages={pages} ratios={doc.ratios} start={doc.start}
          onPlace={(i, frac) => { setAt(i); save(i, frac); }}
          onEnd={() => { setAt(pages.count - 1); save(pages.count - 1, 1); setBars(true); }}
          onBars={setBars}
          end={
            <div className="mx-auto flex max-w-[940px] flex-col items-center gap-3 px-6 py-14 text-center" data-testid="reader-end">
              <p className="text-sm font-bold text-white/60">End of {info?.name}</p>
              {info?.next ? (
                <button type="button" onClick={() => goChapter(info.next)} className="cm-cream h-12 gap-2 px-6 text-sm font-extrabold">
                  Next chapter: {chapterLabel(info.next.name)} <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <p className="text-base font-extrabold">You're all caught up.</p>
              )}
              <button type="button" onClick={back} className="text-xs font-bold text-white/60 underline">Back to the title</button>
            </div>
          }
        />
      )}

      {mode === "page" && (
        <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-center gap-2 p-3">
          <div className={bar}>
            <button type="button" className={btn} disabled={!info?.prev} onClick={() => goChapter(info?.prev || null)} aria-label="Previous chapter"><ChevronLeft className="h-4 w-4" /></button>
            {last && info?.next ? (
              <button type="button" className="rounded-full bg-cm-cream px-4 py-1.5 text-xs font-extrabold text-cm-ink" onClick={() => goChapter(info.next)}>Next chapter</button>
            ) : last ? (
              <span className="px-3 text-xs font-semibold" data-testid="reader-last">The end of the chapter</span>
            ) : (
              <span className="px-3 text-xs text-white/70">Tap the sides or use the arrow keys</span>
            )}
            <button type="button" className={btn} disabled={!info?.next} onClick={() => goChapter(info?.next || null)} aria-label="Next chapter"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      )}
    </div>
  );
}

// One long strip: every picture edge to edge, sized before it loads (so nothing jumps), loaded
// as it comes near the screen.
function Strip({ pages, ratios, start, onPlace, onEnd, onBars, end }: {
  pages: Pages; ratios: number[]; start: { at: number; frac: number };
  onPlace: (i: number, frac: number) => void; onEnd: () => void; onBars: (v: boolean) => void; end: React.ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [srcs, setSrcs] = useState<Record<number, string>>({});
  const lastY = useRef(0);
  const placed = useRef(-1);
  const ended = useRef(false);
  const timer = useRef(0);

  // back to where you were. On a busy device the strip may not have its full height yet when it
  // opens, so the spot is set again as the strip grows, until it's reached, the reader scrolls
  // or two seconds pass.
  useLayoutEffect(() => {
    const r = root.current;
    if (!r) return;
    const target = () => {
      const el = r.querySelector<HTMLElement>(`[data-i="${start.at}"]`);
      return el ? el.offsetTop + start.frac * el.offsetHeight : 0;
    };
    const place = () => { r.scrollTop = target(); lastY.current = r.scrollTop; };
    // a chapter short enough to fit on the screen is read as soon as it's open (once it has a size)
    const checkShort = () => {
      if (ended.current || r.clientHeight === 0) return;
      if (r.scrollHeight <= r.clientHeight + 4) { ended.current = true; onEnd(); }
    };
    place();
    checkShort();
    if (Math.abs(r.scrollTop - target()) <= 2 && r.clientHeight > 0) return;
    let done = false;
    const stop = () => { if (done) return; done = true; ro.disconnect(); window.clearTimeout(t); r.removeEventListener("wheel", stop); r.removeEventListener("touchstart", stop); r.removeEventListener("keydown", stop); };
    const ro = new ResizeObserver(() => { place(); checkShort(); if (r.clientHeight > 0 && Math.abs(r.scrollTop - target()) <= 2) stop(); });
    ro.observe(r);
    if (r.firstElementChild) ro.observe(r.firstElementChild);
    const t = window.setTimeout(stop, 2000);
    r.addEventListener("wheel", stop, { passive: true });
    r.addEventListener("touchstart", stop, { passive: true });
    r.addEventListener("keydown", stop);
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // pictures load as they come near
  useEffect(() => {
    const r = root.current;
    if (!r) return;
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const i = Number((e.target as HTMLElement).dataset.i);
        pages.page(i).then((u) => setSrcs((s) => (s[i] ? s : { ...s, [i]: u })));
      }
    }, { root: r, rootMargin: "2500px 0px" });
    r.querySelectorAll("[data-i]").forEach((el) => seen.observe(el));
    return () => seen.disconnect();
  }, [pages]);

  const onScroll = () => {
    const r = root.current;
    if (!r) return;
    const y = r.scrollTop;
    // the bars: away while reading down, back when going up
    if (y > lastY.current + 8 && y > 60) onBars(false);
    else if (y < lastY.current - 8) onBars(true);
    lastY.current = y;
    // where you are, and the end
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const atEnd = y + r.clientHeight >= r.scrollHeight - 4;
      if (atEnd) { if (!ended.current) { ended.current = true; onEnd(); } return; }
      const line = y + 1;
      const els = Array.from(r.querySelectorAll<HTMLElement>("[data-i]"));
      const el = els.find((e) => e.offsetTop <= line && line < e.offsetTop + e.offsetHeight) || els[0];
      if (!el) return;
      const i = Number(el.dataset.i);
      const frac = Math.max(0, Math.min(1, (y - el.offsetTop) / el.offsetHeight));
      placed.current = i;
      onPlace(i, Math.round(frac * 1000) / 1000);
    }, 250);
  };

  return (
    <div ref={root} onScroll={onScroll} onClick={(e) => { if (!(e.target as HTMLElement).closest("button")) onBars(true); }}
      className="h-full overflow-y-auto overscroll-contain" data-testid="reader-scroll">
      <div className="mx-auto w-full max-w-[940px]">
        {ratios.map((ratio, i) => (
          // the space is held at the page's measured shape, before and after it loads: a picture that is
          // still decoding has no height, and letting the strip shrink for that moment would lose your place
          <div key={i} data-i={i} className="relative w-full" style={{ aspectRatio: `1 / ${ratio}` }}>
            {srcs[i]
              ? <img src={srcs[i]} alt={`Page ${i + 1}`} className="absolute inset-0 block h-full w-full select-none" draggable={false} />
              : <div className="absolute inset-0 flex items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-white/30" /></div>}
          </div>
        ))}
      </div>
      {end}
    </div>
  );
}

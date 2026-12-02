
import React from "react";
import Link from "next/link";
import { WifiOff, RefreshCw, Library } from "lucide-react";
import { GlassSurface } from "@/components/ui/GlassSurface";

export default function OfflinePage() {
  return (
    <div className="min-h-[70dvh] flex items-center justify-center p-4">
      <GlassSurface
        variant="tier2"
        radius="lg"
        className="max-w-md w-full p-7 text-center space-y-4"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-vetro-orange/15 text-vetro-orange">
          <WifiOff className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold tracking-tight">You&apos;re Offline</h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Online search and remote streams need a connection, but your saved
            Collection, Statistics, and local Audiobooks in IndexedDB remain
            available offline.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-vetro-orange px-5 py-2.5 text-xs font-semibold text-white"
          >
            <Library className="h-4 w-4" />
            Open Collection
          </Link>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 rounded-full bg-black/5 dark:bg-white/10 px-5 py-2.5 text-xs font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      </GlassSurface>
    </div>
  );
}

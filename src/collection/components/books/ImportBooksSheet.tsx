
import React, { useRef, useState } from "react";
import { FolderOpen, Server, Check, Music } from "lucide-react";
import { SpringBottomSheet } from "@/components/ui/SpringModal";
import {
  createRemoteAudiobook,
  importLocalAudioFiles
} from "@/db/audiobookRepository";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { TwinOrbit } from "@/components/ui/twin-orbit";

interface RemoteBookResult {
  remoteId: string;
  title: string;
  authors: string[];
  narrators: string[];
  description: string | null;
  year: number | null;
  coverUrl: string | null;
  chapters: Array<{
    index: number;
    title: string;
    durationMs: number;
    streamUrl: string;
  }>;
}

export function ImportBooksSheet({
  open,
  onClose
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { notify } = useMiniNotification();
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<"local" | "server">("local");
  const [bookTitle, setBookTitle] = useState("");
  const [bookAuthor, setBookAuthor] = useState("");
  const [bookNarrator, setBookNarrator] = useState("");
  const [busy, setBusy] = useState(false);

  // Server connector state
  const [serverType, setServerType] = useState<"audiobookshelf" | "subsonic">("audiobookshelf");
  const [baseUrl, setBaseUrl] = useState("");
  const [token, setToken] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remoteBooks, setRemoteBooks] = useState<RemoteBookResult[]>([]);
  const [addedRemoteIds, setAddedRemoteIds] = useState<Set<string>>(new Set());
  const [serverError, setServerError] = useState<string | null>(null);

  const handleLocalFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    try {
      const created = await importLocalAudioFiles({
        files: Array.from(fileList),
        title: bookTitle,
        author: bookAuthor,
        narrator: bookNarrator
      });
      notify({
        title: "Audiobook imported",
        subtitle: `${created.title} ready to play offline.`,
        tone: "success",
        expanded: true
      });
      setBookTitle("");
      setBookAuthor("");
      setBookNarrator("");
      onClose();
    } catch (err) {
      notify({
        title: "Import failed",
        subtitle: err instanceof Error ? err.message : "Could not import files",
        tone: "error",
        expanded: true
      });
    } finally {
      setBusy(false);
    }
  };

  const handleFetchServer = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setBusy(true);
    setRemoteBooks([]);

    try {
      const res = await fetch("/api/vetro/audiobooks/remote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: serverType,
          baseUrl,
          token,
          username,
          password
        })
      });
      const data = (await res.json()) as {
        books?: RemoteBookResult[];
        error?: string;
      };
      if (!res.ok || data.error) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setRemoteBooks(data.books ?? []);
      if ((data.books ?? []).length === 0) {
        setServerError("Connected, but no audiobooks were returned.");
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Connection failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddRemoteBook = async (b: RemoteBookResult) => {
    await createRemoteAudiobook({
      title: b.title,
      authors: b.authors,
      narrators: b.narrators,
      coverUrl: b.coverUrl,
      description: b.description,
      year: b.year,
      sourceKind: serverType,
      chapters: b.chapters.map((c) => ({
        index: c.index,
        title: c.title,
        durationMs: c.durationMs,
        streamUrl: c.streamUrl,
        localFileId: null
      }))
    });
    setAddedRemoteIds((prev) => new Set(prev).add(b.remoteId));
    notify({ title: `Added "${b.title}"`, tone: "success" });
  };

  return (
    <SpringBottomSheet open={open} onClose={onClose} title="Add audiobooks">
      <div className="space-y-4">
        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-1.5 rounded-full bg-black/5 dark:bg-white/10 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab("local")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 ${
              tab === "local" ? "bg-vetro-orange text-white" : "text-[var(--text-secondary)]"
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Local Folder / Files
          </button>
          <button
            type="button"
            onClick={() => setTab("server")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 ${
              tab === "server" ? "bg-vetro-orange text-white" : "text-[var(--text-secondary)]"
            }`}
          >
            <Server className="h-3.5 w-3.5" />
            ABS / Subsonic
          </button>
        </div>

        {tab === "local" ? (
          <div className="space-y-3">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Pick a folder of MP3/M4B/M4A/WAV chapters (ordered naturally so Part 2
              comes before Part 10). Files stay private in this browser&apos;s IndexedDB.
            </p>

            <input
              type="text"
              value={bookTitle}
              onChange={(e) => setBookTitle(e.target.value)}
              placeholder="Book title (optional; taken from the folder name)"
              className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3.5 py-2.5 text-xs outline-none focus:ring-2 focus:ring-vetro-orange"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={bookAuthor}
                onChange={(e) => setBookAuthor(e.target.value)}
                placeholder="Author (optional)"
                className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-vetro-orange"
              />
              <input
                type="text"
                value={bookNarrator}
                onChange={(e) => setBookNarrator(e.target.value)}
                placeholder="Narrator (optional)"
                className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-vetro-orange"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => folderInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-vetro-orange py-3 text-xs font-semibold text-white shadow-sm disabled:opacity-50"
              >
                {busy ? <TwinOrbit size="sm" /> : <FolderOpen className="h-4 w-4" />}
                Pick Folder
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => filesInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-black/5 dark:bg-white/10 py-3 text-xs font-semibold disabled:opacity-50"
              >
                <Music className="h-4 w-4 text-vetro-orange" />
                Pick Audio Files
              </button>
            </div>

            {/* Folder input (Chrome/Edge desktop & Android) */}
            <input
              ref={folderInputRef}
              type="file"
              multiple
              // @ts-expect-error webkitdirectory is standard in modern browsers
              webkitdirectory=""
              className="hidden"
              onChange={(e) => {
                void handleLocalFiles(e.target.files);
                e.target.value = "";
              }}
            />

            {/* Multi-file fallback for Safari/iOS */}
            <input
              ref={filesInputRef}
              type="file"
              multiple
              accept="audio/*,.m4b,.mp3,.m4a,.ogg,.wav,.flac"
              className="hidden"
              onChange={(e) => {
                void handleLocalFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setServerType("audiobookshelf")}
                className={`rounded-full px-3.5 py-1.5 ${
                  serverType === "audiobookshelf"
                    ? "bg-vetro-orange text-white"
                    : "bg-black/5 dark:bg-white/10 text-[var(--text-secondary)]"
                }`}
              >
                Audiobookshelf
              </button>
              <button
                type="button"
                onClick={() => setServerType("subsonic")}
                className={`rounded-full px-3.5 py-1.5 ${
                  serverType === "subsonic"
                    ? "bg-vetro-orange text-white"
                    : "bg-black/5 dark:bg-white/10 text-[var(--text-secondary)]"
                }`}
              >
                Subsonic / Navidrome
              </button>
            </div>

            <form onSubmit={handleFetchServer} className="space-y-2.5">
              <input
                type="url"
                required
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://abs.yourdomain.com"
                className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3.5 py-2.5 text-xs outline-none focus:ring-2 focus:ring-vetro-orange"
              />

              {serverType === "audiobookshelf" ? (
                <input
                  type="password"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="API token"
                  className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3.5 py-2.5 text-xs outline-none focus:ring-2 focus:ring-vetro-orange"
                />
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username"
                    className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-vetro-orange"
                  />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-vetro-orange"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full bg-vetro-orange py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Connecting…" : "Fetch Library"}
              </button>
            </form>

            {serverError && (
              <div className="rounded-ios-sm bg-vetro-deepRed/15 px-3 py-2 text-xs text-red-400">
                {serverError}
              </div>
            )}

            {remoteBooks.length > 0 && (
              <div className="max-h-52 overflow-y-auto divide-y divide-[var(--divider-inset)] rounded-ios-md bg-black/5 dark:bg-white/5">
                {remoteBooks.map((b) => {
                  const added = addedRemoteIds.has(b.remoteId);
                  return (
                    <div
                      key={b.remoteId}
                      className="flex items-center justify-between gap-2 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold">{b.title}</div>
                        <div className="truncate text-[11px] text-[var(--text-secondary)]">
                          {b.authors.join(", ")} · {b.chapters.length} ch.
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={added}
                        onClick={() => void handleAddRemoteBook(b)}
                        className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
                          added
                            ? "bg-vetro-green/20 text-vetro-green"
                            : "bg-vetro-orange text-white"
                        }`}
                      >
                        {added ? (
                          <span className="inline-flex items-center gap-1">
                            <Check className="h-3 w-3" /> Added
                          </span>
                        ) : (
                          "Add"
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </SpringBottomSheet>
  );
}

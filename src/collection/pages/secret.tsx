
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "framer-motion";
import {
  Lock,
  Unlock,
  Fingerprint,
  ShieldCheck,
  EyeOff,
  ArrowLeft,
  KeyRound
} from "lucide-react";
import { db } from "@/db/localDb";
import { setTitleSecret } from "@/db/secretFolderRepository";
import {
  hasRegisteredPasskey,
  hasVaultPin,
  isPlatformBiometricsAvailable,
  registerVaultPasskey,
  setVaultPin,
  verifyVaultPasskey,
  verifyVaultPin
} from "@/lib/security/vaultAuth";
import { MEDIA_TYPE_LABELS, RatingScale, type TitleItem } from "@/types/media";
import { MotionTokens } from "@/theme/motion";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";

export default function SecretFolderPage() {
  const { notify } = useMiniNotification();

  const [unlocked, setUnlocked] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [biometricsAvail, setBiometricsAvail] = useState(false);
  const [hasPasskey, setHasPasskey] = useState(false);
  const [pinDraft, setPinDraft] = useState("");
  const [confirmPinDraft, setConfirmPinDraft] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setHasPin(hasVaultPin());
    setHasPasskey(hasRegisteredPasskey());
    void isPlatformBiometricsAvailable().then(setBiometricsAvail);
  }, []);

  // Vetro v3.4.5 security rule: re-lock immediately when app/tab goes to background
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        setUnlocked(false);
        setPinDraft("");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Security guarantee: content is NOT even queried from IndexedDB until bolt is open!
  const secretTitles = useLiveQuery(
    async (): Promise<TitleItem[]> => {
      if (!unlocked) return [];
      const rows = await db.secretTitles.toArray();
      if (rows.length === 0) return [];
      const ids = rows.map((r) => r.animeId);
      const found = await db.titles.bulkGet(ids);
      return found.filter((t): t is TitleItem => Boolean(t && t.deletedAt === null));
    },
    [unlocked],
    []
  );

  const handleCreatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!/^\d{4,12}$/.test(pinDraft.trim())) {
      setErrorMsg("The PIN needs 4 to 12 digits.");
      return;
    }
    if (pinDraft !== confirmPinDraft) {
      setErrorMsg("PINs do not match.");
      return;
    }
    try {
      await setVaultPin(pinDraft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Couldn't set the PIN.");
      return;
    }
    setHasPin(true);
    setPinDraft("");
    setConfirmPinDraft("");
    setUnlocked(true);
    notify({ title: "Secret Vault unlocked", tone: "success" });
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const ok = await verifyVaultPin(pinDraft);
    if (ok) {
      setPinDraft("");
      setUnlocked(true);
    } else {
      setErrorMsg("Incorrect PIN.");
      setPinDraft("");
    }
  };

  const handleBiometricUnlock = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const ok = await verifyVaultPasskey();
      if (ok) {
        setUnlocked(true);
      } else {
        setErrorMsg("Biometric verification failed.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Biometrics cancelled.");
    } finally {
      setBusy(false);
    }
  };

  const handleEnrollBiometrics = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await registerVaultPasskey();
      setHasPasskey(true);
      notify({
        title: "Biometric Passkey Enabled",
        subtitle: "Use Face ID / Touch ID / Windows Hello next time.",
        tone: "success",
        expanded: true
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not register passkey.");
    } finally {
      setBusy(false);
    }
  };

  // Locked Bolt Screen (Orange-and-Mono Vault Theme)
  if (!unlocked) {
    return (
      <div className="mx-auto max-w-md py-10">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={MotionTokens.dialogPop}
          className="rounded-[28px] bg-[#121214] border border-vetro-orange/35 p-6 text-white shadow-ios-popover space-y-5"
        >
          <div className="flex flex-col items-center text-center space-y-2.5">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-vetro-orange/20 text-vetro-orange">
              <Lock className="h-8 w-8" />
            </div>
            <h1 className="text-xl font-black tracking-tight">Secret Folder</h1>
            <p className="text-xs text-white/65 leading-relaxed">
              Titles in the Secret Folder are hidden from your collection, favorites, statistics
              and reminders on this device. It's a lock, not encryption: anyone who can open this
              browser's storage could still find them.
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-ios-sm bg-vetro-deepRed/25 border border-vetro-deepRed/50 px-3.5 py-2 text-xs text-red-200 text-center">
              {errorMsg}
            </div>
          )}

          {!hasPin ? (
            <form onSubmit={handleCreatePin} className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-vetro-orange">
                Set Up Local Vault PIN
              </div>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value)}
                placeholder="Choose a PIN (4 to 12 digits)"
                className="w-full rounded-full bg-white/10 px-4 py-3 text-center text-sm tracking-widest outline-none focus:ring-2 focus:ring-vetro-orange"
              />
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={confirmPinDraft}
                onChange={(e) => setConfirmPinDraft(e.target.value)}
                placeholder="Confirm PIN"
                className="w-full rounded-full bg-white/10 px-4 py-3 text-center text-sm tracking-widest outline-none focus:ring-2 focus:ring-vetro-orange"
              />
              <button
                type="submit"
                className="w-full rounded-full bg-vetro-orange py-3 text-sm font-semibold text-white shadow-sm"
              >
                Create PIN &amp; Open Vault
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              {biometricsAvail && hasPasskey && (
                <motion.button
                  type="button"
                  disabled={busy}
                  whileTap={{ scale: 0.96 }}
                  transition={MotionTokens.press}
                  onClick={() => void handleBiometricUnlock()}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-vetro-orange py-3 text-sm font-semibold text-white shadow-sm disabled:opacity-50"
                >
                  <Fingerprint className="h-5 w-5" />
                  <span>Unlock with Biometrics</span>
                </motion.button>
              )}

              <form onSubmit={handleVerifyPin} className="space-y-2.5">
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    value={pinDraft}
                    onChange={(e) => setPinDraft(e.target.value)}
                    placeholder="Enter Vault PIN"
                    className="w-full rounded-full bg-white/10 pl-10 pr-4 py-3 text-center text-sm tracking-widest outline-none focus:ring-2 focus:ring-vetro-orange"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-full bg-white/15 py-2.5 text-xs font-semibold hover:bg-white/25"
                >
                  Unlock with PIN
                </button>
              </form>
            </div>
          )}

          <div className="text-center pt-1">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-white/55 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Collection
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  // Unlocked Secret Folder (Distinct Orange-and-Mono Palette)
  return (
    <div className="rounded-[28px] bg-[#0D0D0F] border border-vetro-orange/30 p-5 sm:p-6 text-white space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-vetro-orange/20 text-vetro-orange">
            <Unlock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              Secret Folder
            </h1>
            <p className="text-xs text-white/60">
              {secretTitles?.length ?? 0} hidden titles · Auto-locks when you leave the tab
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {biometricsAvail && !hasPasskey && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEnrollBiometrics()}
              className="inline-flex items-center gap-1.5 rounded-full bg-vetro-orange/20 px-3.5 py-2 text-xs font-semibold text-vetro-orangeBright hover:bg-vetro-orange/30"
            >
              <Fingerprint className="h-4 w-4" />
              Enable Biometrics
            </button>
          )}
          {hasPasskey && (
            <span className="inline-flex items-center gap-1 rounded-full bg-vetro-green/20 px-3 py-1.5 text-[11px] font-semibold text-vetro-green">
              <ShieldCheck className="h-3.5 w-3.5" />
              Passkey Ready
            </span>
          )}
          <button
            type="button"
            onClick={() => setUnlocked(false)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/20"
          >
            <Lock className="h-3.5 w-3.5" />
            Lock Now
          </button>
        </div>
      </header>

      {!secretTitles || secretTitles.length === 0 ? (
        <div className="rounded-[20px] bg-white/5 border border-white/10 p-8 text-center space-y-2.5">
          <EyeOff className="h-8 w-8 text-vetro-orange mx-auto" />
          <h2 className="text-base font-bold">Nothing hidden yet</h2>
          <p className="text-xs text-white/65 max-w-sm mx-auto leading-relaxed">
            Open any title&apos;s ⋯ menu on Collection Home (or tap the Lock icon on a
            Title Details page) to move it into the Secret Folder.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {secretTitles.map((item) => {
            const poster =
              item.coverDataUrl ||
              (item.imagePath?.startsWith("http") ? item.imagePath : null);
            return (
              <div
                key={item.id}
                className="group relative overflow-hidden rounded-ios-md bg-[#1C1C1E] border border-white/10"
              >
                <Link
                  href={`/title/${item.id}`}
                  className="block aspect-[3/4] relative overflow-hidden"
                >
                  {poster && (
                    <img
                      src={poster}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover grayscale-[35%] group-hover:grayscale-0 transition-all duration-300"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                  <div className="absolute top-2 left-2 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold">
                    {MEDIA_TYPE_LABELS[item.mediaType]}
                  </div>
                  {item.rating > 0 && (
                    <div className="absolute top-2 right-2 rounded-full bg-vetro-orange px-2 py-0.5 text-[10px] font-bold">
                      ★ {RatingScale.format(item.rating)}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-3">
                    <div className="text-sm font-bold line-clamp-2">{item.title}</div>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    await setTitleSecret(item.id, false);
                    notify({
                      title: "Returned to Collection",
                      subtitle: item.title,
                      tone: "info"
                    });
                  }}
                  className="w-full py-2 text-[11px] font-semibold text-vetro-orangeBright hover:bg-white/10 transition-colors border-t border-white/10"
                >
                  Return to Collection
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

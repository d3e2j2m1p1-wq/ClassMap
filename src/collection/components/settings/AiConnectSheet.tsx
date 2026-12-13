
import React, { useEffect, useState } from "react";
import { Eye, EyeOff, ExternalLink, CheckCircle2, Sparkles } from "lucide-react";
import { SpringBottomSheet } from "@/components/ui/SpringModal";
import {
  AI_PROVIDER_META,
  detectProviderFromKey,
  loadAiConfig,
  requestAiInsight,
  saveAiConfig
} from "@/lib/ai/aiConnect";
import type { AiProviderId } from "@/types/media";
import { useMiniNotification } from "@/components/ui/MiniNotificationPill";
import { TwinOrbit } from "@/components/ui/twin-orbit";

const PROVIDERS: AiProviderId[] = ["openrouter", "gemini", "openai", "anthropic"];

export function AiConnectSheet({
  open,
  onClose
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { notify } = useMiniNotification();
  const [provider, setProvider] = useState<AiProviderId>("openrouter");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(AI_PROVIDER_META.openrouter.defaultModel);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTestResult(null);
    const existing = loadAiConfig();
    if (existing) {
      setProvider(existing.provider);
      setApiKey(existing.apiKey);
      setModel(existing.model || AI_PROVIDER_META[existing.provider].defaultModel);
    }
  }, [open]);

  const handleKeyChange = (val: string) => {
    setApiKey(val);
    const detected = detectProviderFromKey(val);
    if (detected && detected !== provider) {
      setProvider(detected);
      setModel(AI_PROVIDER_META[detected].defaultModel);
    }
  };

  const handleTest = async () => {
    if (!apiKey.trim()) return;
    setTesting(true);
    setTestResult(null);
    try {
      const reply = await requestAiInsight({
        systemPrompt: "Reply with a short 3-word confirmation.",
        userPrompt: "Say hello in five words: AI Connect is ready.",
        config: { provider, apiKey: apiKey.trim(), model: model.trim() }
      });
      setTestResult(`Connected: "${reply}"`);
    } catch (err) {
      setTestResult(
        `Error: ${err instanceof Error ? err.message : "Could not reach provider"}`
      );
    } finally {
      setTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim()) {
      saveAiConfig(null);
      notify({ title: "AI key disconnected", tone: "info" });
    } else {
      saveAiConfig({
        provider,
        apiKey: apiKey.trim(),
        model: model.trim() || AI_PROVIDER_META[provider].defaultModel
      });
      notify({
        title: `AI Connect: ${AI_PROVIDER_META[provider].label}`,
        subtitle: "Enabled for Statistics AI commentary.",
        tone: "success",
        expanded: true
      });
    }
    onClose();
  };

  const meta = AI_PROVIDER_META[provider];

  return (
    <SpringBottomSheet open={open} onClose={onClose} title="AI comments (your own key)">
      <form onSubmit={handleSave} className="space-y-4">
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Connect your own API key to get short AI comments on flipped Statistics tiles. The key is
          kept in this browser. When a comment is asked for, the key and that tile's numbers go
          through ClassMap's server to the AI company you chose, and its rules apply; ClassMap keeps
          nothing. Your titles' names are not sent. Nothing is sent without a key.
        </p>

        {/* Provider Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {PROVIDERS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setProvider(p);
                setModel(AI_PROVIDER_META[p].defaultModel);
              }}
              className={`rounded-ios-sm py-2 text-xs font-semibold ${
                provider === p
                  ? "bg-vetro-orange text-white"
                  : "bg-black/5 dark:bg-white/10 text-[var(--text-secondary)]"
              }`}
            >
              {AI_PROVIDER_META[p].label}
            </button>
          ))}
        </div>

        {/* API Key Field with Eye Button + Get Key link (Vetro v3.4.5) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              API key
            </label>
            <a
              href={meta.getKeyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-vetro-orange hover:underline"
            >
              Get {meta.label} Key
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="relative">
            <input
              type={showKey ? "text" : "password"}
              value={apiKey}
              onChange={(e) => handleKeyChange(e.target.value)}
              placeholder={meta.keyHint}
              className="w-full rounded-full bg-black/5 dark:bg-white/10 pl-4 pr-11 py-2.5 text-xs font-mono outline-none focus:ring-2 focus:ring-vetro-orange"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? "Hide API key" : "Show API key"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-[var(--text-secondary)]"
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Model Override */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
            Model ID
          </label>
          <input
            type="text"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="w-full rounded-ios-sm bg-black/5 dark:bg-white/10 px-3.5 py-2 text-xs font-mono outline-none focus:ring-2 focus:ring-vetro-orange"
          />
        </div>

        {testResult && (
          <div
            className={`rounded-ios-sm px-3 py-2 text-xs ${
              testResult.startsWith("Error:")
                ? "bg-vetro-deepRed/15 text-red-400"
                : "bg-vetro-green/15 text-vetro-green"
            }`}
          >
            {testResult}
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            disabled={!apiKey.trim() || testing}
            onClick={() => void handleTest()}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black/5 dark:bg-white/10 px-4 py-2.5 text-xs font-semibold disabled:opacity-45"
          >
            {testing ? (
              <TwinOrbit size="sm" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 text-vetro-orange" />
            )}
            Test
          </button>

          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-vetro-orange py-2.5 text-sm font-semibold text-white shadow-sm"
          >
            <Sparkles className="h-4 w-4" />
            {apiKey.trim() ? "Save AI Key" : "Disconnect key"}
          </button>
        </div>
      </form>
    </SpringBottomSheet>
  );
}

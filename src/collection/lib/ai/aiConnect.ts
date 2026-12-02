import type { AiConnectConfig, AiProviderId } from "@/types/media";

const STORAGE_KEY = "vetro_ai_connect_v1";

export const AI_PROVIDER_META: Record<
  AiProviderId,
  {
    label: string;
    defaultModel: string;
    keyHint: string;
    getKeyUrl: string;
  }
> = {
  openrouter: {
    label: "OpenRouter",
    defaultModel: "openrouter/auto",
    keyHint: "sk-or-v1-...",
    getKeyUrl: "https://openrouter.ai/keys"
  },
  gemini: {
    label: "Google Gemini",
    defaultModel: "gemini-3.5-flash-lite",
    keyHint: "AIza...",
    getKeyUrl: "https://aistudio.google.com/apikey"
  },
  openai: {
    label: "OpenAI",
    defaultModel: "gpt-5-mini",
    keyHint: "sk-...",
    getKeyUrl: "https://platform.openai.com/api-keys"
  },
  anthropic: {
    label: "Anthropic",
    defaultModel: "claude-haiku-5-5",
    keyHint: "sk-ant-...",
    getKeyUrl: "https://console.anthropic.com/settings/keys"
  }
};

/** Prefix-based key detector mirroring Vetro's AiKeyDetector.kt */
export function detectProviderFromKey(key: string): AiProviderId | null {
  const k = key.trim();
  if (k.startsWith("sk-or-")) return "openrouter";
  if (k.startsWith("AIza")) return "gemini";
  if (k.startsWith("sk-ant-")) return "anthropic";
  if (k.startsWith("sk-")) return "openai";
  return null;
}

export function loadAiConfig(): AiConnectConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AiConnectConfig;
    if (!parsed.apiKey || !parsed.provider) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAiConfig(config: AiConnectConfig | null): void {
  if (typeof window === "undefined") return;
  if (!config || !config.apiKey.trim()) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export async function requestAiInsight(params: {
  systemPrompt: string;
  userPrompt: string;
  config?: AiConnectConfig | null;
}): Promise<string> {
  const cfg = params.config ?? loadAiConfig();
  if (!cfg || !cfg.apiKey.trim()) {
    throw new Error("No AI API key connected. Open Settings → AI Connect to add one.");
  }

  const res = await fetch("/api/vetro/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: cfg.provider,
      apiKey: cfg.apiKey,
      model: cfg.model || AI_PROVIDER_META[cfg.provider].defaultModel,
      systemPrompt: params.systemPrompt,
      userPrompt: params.userPrompt
    })
  });

  const data = (await res.json()) as { text?: string; error?: string };
  if (!res.ok || data.error || !data.text) {
    throw new Error(data.error || `AI request failed (HTTP ${res.status})`);
  }
  return data.text.trim();
}

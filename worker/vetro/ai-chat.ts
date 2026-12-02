// My collection: a short AI comment on your stats, with YOUR OWN key (OpenRouter, Gemini, OpenAI
// or Anthropic). Adapted from Vetro's /api/ai/chat. ClassMap's worker passes the request on and
// keeps nothing: not the key, not the words.
import { NextRequest, NextResponse } from "./next-server";

type Provider = "openrouter" | "gemini" | "openai" | "anthropic";
const PROVIDERS: Provider[] = ["openrouter", "gemini", "openai", "anthropic"];
const MODEL = /^[\w.:/~@-]{1,100}$/;
export const DEFAULT_MODELS: Record<Provider, string> = {
  openrouter: "openrouter/auto",
  gemini: "gemini-3.5-flash-lite",
  openai: "gpt-5-mini",
  anthropic: "claude-haiku-5-5",
};

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > 8000) return NextResponse.json({ error: "Too long." }, { status: 413 });
  let body: { provider?: Provider; apiKey?: string; model?: string; systemPrompt?: string; userPrompt?: string };
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Bad request." }, { status: 400 }); }

  const provider = body.provider as Provider;
  const apiKey = body.apiKey?.trim();
  const userPrompt = body.userPrompt?.trim();
  const systemPrompt = body.systemPrompt?.trim() || "You are a concise, insightful media tracking assistant.";
  const model = body.model?.trim() || DEFAULT_MODELS[provider];
  if (!PROVIDERS.includes(provider)) return NextResponse.json({ error: "Unknown AI provider." }, { status: 400 });
  if (!apiKey || !userPrompt) return NextResponse.json({ error: "Missing API key or prompt." }, { status: 400 });
  if (!MODEL.test(model)) return NextResponse.json({ error: "That model name doesn't look right." }, { status: 400 });

  const failed = (status: number, msg?: string) =>
    NextResponse.json({ error: msg || `The AI service answered ${status}.` }, { status: 502 });
  const signal = AbortSignal.timeout(20000);

  if (provider === "gemini") {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: { maxOutputTokens: 1024 },
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string }; candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }> };
    if (!res.ok) return failed(res.status, json.error?.message);
    const text = (json.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("").trim();
    return NextResponse.json({ text });
  }

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal,
      headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model, max_tokens: 300, system: systemPrompt, messages: [{ role: "user", content: userPrompt }] }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string }; content?: Array<{ type?: string; text?: string }> };
    if (!res.ok) return failed(res.status, json.error?.message);
    const text = (json.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("").trim();
    return NextResponse.json({ text });
  }

  // OpenRouter and OpenAI (chat completions)
  const openai = provider === "openai";
  const res = await fetch(openai ? "https://api.openai.com/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions", {
    method: "POST", signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...(openai ? {} : { "HTTP-Referer": "https://classmap.dev", "X-Title": "ClassMap Library" }),
    },
    body: JSON.stringify({
      model,
      // newer OpenAI models think first: leave room for that, and keep the thinking short
      ...(openai ? { max_completion_tokens: 1200, reasoning_effort: "low" } : { max_tokens: 400 }),
      messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string }; choices?: Array<{ message?: { content?: string } }> };
  if (!res.ok) return failed(res.status, json.error?.message);
  return NextResponse.json({ text: (json.choices?.[0]?.message?.content ?? "").trim() });
}

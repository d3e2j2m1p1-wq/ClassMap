// ═══════════════════════════════════════════════
//  ClassMap Slides: the optional AI helper's engines. Off until the teacher turns it on.
//  Two ways to run a small language model, both on this device:
//   • Chrome's built-in AI (the Prompt API, Gemini Nano). Chrome downloads and keeps that model
//     itself; the page only talks to it.
//   • ClassMap's helper model (Qwen3 1.7B, Apache 2.0, about 1 GB) run by WebLLM (Apache 2.0) on
//     the graphics chip (WebGPU). Downloaded once from classmap.dev/models — the only address
//     the helper ever contacts — and kept in this browser until the teacher deletes it.
//  Nothing the teacher writes leaves the device. Every answer is a JSON object in a fixed shape,
//  checked here, then turned into changes the teacher previews and accepts (aitasks.js).
// ═══════════════════════════════════════════════

const KEY = 'slides:ai';
export const MODEL_ID = 'Qwen3-1.7B-q4f16_1-MLC';
export const MODEL_MB = 1000;
const LIB = 'Qwen3-1.7B-q4f16_1_cs1k-webgpu.wasm';

// ── Settings: on/off and the standing instructions ──
export function aiSettings() {
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); return { on: !!s.on, instr: String(s.instr || '').slice(0, 1000) }; } catch { return { on: false, instr: '' }; }
}
export function saveAISettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...aiSettings(), ...s })); } catch { /* private mode: stays off next time */ }
  dispatchEvent(new CustomEvent('slides:ai'));
}
export const aiOn = () => aiSettings().on;

// The model's addresses: this site only (the Worker passes on pinned files; worker/models.js)
export function appConfig() {
  const base = location.origin + '/models/';
  return {
    model_list: [{
      model: base + 'qwen3-1.7b/resolve/main/', model_id: MODEL_ID, model_lib: base + 'lib/' + LIB,
      vram_required_MB: 2036.66, low_resource_required: true, required_features: ['shader-f16'], overrides: { context_window_size: 4096 },
    }],
    useIndexedDBCache: false,
  };
}
// Tests stand a fake WebLLM in here; normally the real one loads only when it's needed
const webllm = async () => window.__slidesWebLLM || import('@mlc-ai/web-llm');

// ── Which engine this browser has ──
// → { kind: 'chrome'|'webllm'|'none', state: 'ready'|'download'|'downloading'|'none', images: bool }
let found = null;
const LANGS = { expectedInputs: [{ type: 'text', languages: ['en', 'es'] }], expectedOutputs: [{ type: 'text', languages: ['en', 'es'] }] };
const IMAGE_IN = { expectedInputs: [{ type: 'text', languages: ['en', 'es'] }, { type: 'image' }], expectedOutputs: LANGS.expectedOutputs };
export async function detect(fresh = false) {
  if (found && !fresh) return found;
  found = await (async () => {
    const LM = self.LanguageModel;
    if (LM?.availability) {
      try {
        const a = await LM.availability(LANGS);
        if (a && a !== 'unavailable') {
          let images = false;
          try { images = (await LM.availability(IMAGE_IN)) !== 'unavailable'; } catch { /* text only */ }
          return { kind: 'chrome', state: a === 'available' ? 'ready' : a === 'downloading' ? 'downloading' : 'download', images };
        }
      } catch { /* try the next one */ }
    }
    if (await hasF16()) {
      let have = false;
      try { have = await (await webllm()).hasModelInCache(MODEL_ID, appConfig()); } catch { /* not yet */ }
      return { kind: 'webllm', state: have ? 'ready' : 'download', images: false };
    }
    return { kind: 'none', state: 'none', images: false };
  })();
  return found;
}
async function hasF16() {
  try {
    const ad = await navigator.gpu?.requestAdapter();
    return !!ad?.features?.has('shader-f16');
  } catch { return false; }
}

// ── Getting the model ready (downloads it the first time) ──
let engine = null, starting = null;
export async function prepare(onProgress = () => {}) {
  if (engine) return engine;
  if (starting) return starting;
  const d = await detect();
  starting = (async () => {
    if (d.kind === 'chrome') {
      const LM = self.LanguageModel;
      // a first session downloads Gemini Nano (Chrome keeps it); later ones start straight away
      const s = await LM.create({ ...(d.images ? IMAGE_IN : LANGS), monitor(m) { m.addEventListener('downloadprogress', e => onProgress(e.loaded ?? 0)); } });
      s.destroy?.();
      engine = { kind: 'chrome', images: d.images };
    } else if (d.kind === 'webllm') {
      const lib = await webllm();
      const e = await lib.CreateMLCEngine(MODEL_ID, { appConfig: appConfig(), initProgressCallback: r => onProgress(r.progress ?? 0, r.text) });
      engine = { kind: 'webllm', images: false, e };
    } else throw new Error('no engine');
    found = { ...d, state: 'ready' };
    onProgress(1);
    return engine;
  })();
  try { return await starting; } finally { starting = null; }
}
export const ready = () => !!engine;

// Delete the downloaded model from this browser (Chrome's own model is Chrome's to manage)
export async function deleteModel() {
  try { await engine?.e?.unload?.(); } catch { /* gone anyway */ }
  if (engine?.kind === 'webllm') engine = null;
  const lib = await webllm();
  await lib.deleteModelAllInfoInCache(MODEL_ID, appConfig());
  found = null;
  return detect(true);
}

// ── Asking: a task, its input, and the shape the answer must have ──
// system: what the helper is for; task: short name (also read by the test engine); schema: JSON Schema
const SYSTEM = 'You help a teacher make classroom slides. Answer only with JSON in the requested shape. Be accurate, clear and age-appropriate. Never invent quotes, statistics or sources. Keep the teacher\'s language unless asked to translate.';
export async function ask({ task, instructions, input, schema, image = null, check = null, temperature = 0.4 }) {
  const eng = await prepare();
  const standing = aiSettings().instr.trim();
  const system = SYSTEM + (standing ? `\nThe teacher's standing instructions (follow them unless the task says otherwise): ${standing}` : '');
  const prompt = `TASK: ${task}\n${instructions}\nAnswer with JSON only.\nINPUT:\n${JSON.stringify(input)}`;
  let last = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = eng.kind === 'chrome' ? await chromeAsk(system, prompt, schema, image, temperature) : await webllmAsk(eng.e, system, prompt, schema, temperature);
    try {
      const out = parseJSON(raw);
      if (!check || check(out)) return out;
      last = new Error('answer in the wrong shape');
    } catch (e) { last = e; }
  }
  throw last || new Error('no answer');
}
async function chromeAsk(system, prompt, schema, image, temperature) {
  const LM = self.LanguageModel;
  const opts = { ...(image ? IMAGE_IN : LANGS), initialPrompts: [{ role: 'system', content: system }] };
  try { const p = await LM.params?.(); if (p) Object.assign(opts, { temperature: Math.min(temperature, p.maxTemperature ?? 1), topK: p.defaultTopK ?? 3 }); } catch { /* defaults */ }
  const s = await LM.create(opts);
  try {
    const msg = image ? [{ role: 'user', content: [{ type: 'text', value: prompt }, { type: 'image', value: image }] }] : prompt;
    return await s.prompt(msg, { responseConstraint: schema });
  } finally { s.destroy?.(); }
}
async function webllmAsk(e, system, prompt, schema, temperature) {
  const r = await e.chat.completions.create({
    messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
    response_format: { type: 'json_object', schema: JSON.stringify(schema) },
    temperature, max_tokens: 1200, extra_body: { enable_thinking: false },
  });
  return r.choices?.[0]?.message?.content || '';
}
// The answer as JSON (a model sometimes wraps it in ``` or adds a word)
export function parseJSON(s) {
  s = String(s || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  try { return JSON.parse(s); } catch { /* look inside */ }
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) return JSON.parse(s.slice(a, b + 1));
  throw new Error('not JSON');
}

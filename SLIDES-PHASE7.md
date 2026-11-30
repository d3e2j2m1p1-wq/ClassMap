# ClassMap Slides — Phase 7: the AI helper (optional)

Off until a teacher turns it on (**Your decks → AI helper**, or the deck's **⋯ → AI helper…**).
Runs on the device only:

- **Chrome with built-in AI** → Chrome's own model (Gemini Nano). Reads pictures too.
- **Other browsers with WebGPU** (iPad Safari, Edge…) → ClassMap's helper model, Qwen3 1.7B
  (Apache 2.0) via WebLLM (Apache 2.0). About 1 GB, downloaded once from `classmap.dev/models`,
  kept until **Delete the helper model**.
- **Anything else** → the helper says it can't run; no AI buttons anywhere.

Everything it does is a proposal from a fixed set of edits (add slide, rewrite block, change layout,
set theme): previewed, ticked or unticked, applied, and **one Undo** takes it all back. Slides it
wrote show **"Check facts before you teach"** until the teacher taps **I checked it**.

## What's in it
| Feature | Where |
|---|---|
| Generate from a prompt | Starter wizard: "Let the AI helper write the outline" |
| Paste in text, condensed | Add slides from text → **Summarise (AI helper)** |
| Writing actions (improve, fix, translate EN↔ES, longer, shorter, simpler, more specific, reading level) | ✨ AI helper button |
| +++ to keep writing | type `+++` at the end of a line |
| New words for a slide (layout and theme kept) | ✨ menu |
| Say it in words ("make this a timeline", "split into two slides") | ✨ menu |
| Describe a style → theme | ✨ menu |
| Speaker notes, review questions, vocabulary cards, exit ticket, student version (a copy) | ✨ menu |
| Deck review (clarity, order, amount of text) | ✨ menu |
| Alt text, slides from a screenshot | ✨ menu (Chrome built-in AI only) |
| Standing instructions | AI helper settings |

## Files
New: `src/slides/ai.js` (engines), `src/slides/aitasks.js` (tasks → edits), `src/slides/aipanel.js`
(settings, preview, menu), `worker/models.js` (the `/models/` pass-through: a fixed list of files
from one pinned revision; anything else is 404), `tests/slides-ai.spec.js` (11 tests).
Changed: `editor.js`, `wizard.js`, `textimport.js`, `gallery.js`, `model.js`, `es.js`, `slides.css`,
`worker/index.js`, `public/sw.js` (skips `/models/`), `privacy/index.html` (new AI helper section,
old "on-device AI" line fixed, effective date Nov 29, 2026).
New package: `@mlc-ai/web-llm@0.2.84` (loaded only when the helper is used).

## Hand checks (after the deploy)
1. **The model files:** open `https://classmap.dev/models/qwen3-1.7b/resolve/main/mlc-chat-config.json`
   → you see JSON. `https://classmap.dev/models/anything-else` → "Not found".
2. **Chrome with built-in AI** (Chrome 148+ on a computer): Your decks → AI helper → turn it on.
   It should say "Uses the AI built into this browser". (If it offers **Set up**, Chrome still has to
   download its model: press it, or check `chrome://on-device-internals`.) Then in a deck: ✨ → Make it
   simpler → Apply → Undo. Add a picture → ✨ → Alt text for this picture.
3. **iPad (Safari):** AI helper → turn it on → **Download the helper** (use Wi-Fi; ~1 GB). Watch the
   percentage, then try ✨ → Speaker notes for this slide. Then **Delete the helper model** and check
   it offers Download again. An older iPad may say it can't run it — that's expected.
4. With the helper **off**, nothing about AI shows in the editor.

Note: the model passes through the Worker and Cloudflare caches it near teachers. If Cloudflare ever
asks about bandwidth, the same paths can be served from R2 instead — no app change needed.

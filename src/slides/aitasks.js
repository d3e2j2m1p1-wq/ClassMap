// ═══════════════════════════════════════════════
//  ClassMap Slides: what the AI helper can do. Each task asks the model (ai.js) for a JSON answer
//  in a fixed shape, then turns it into a proposal: a list of changes from a fixed set —
//    add-slide · rewrite (a block's text, a picture's alt text or a slide's notes) · layout · theme
//  The teacher previews every change and accepts the ones they want (aipanel.js); applying them
//  is one Undo step. The model never edits the deck itself and can't do anything outside this set.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { ask } from './ai.js';
import { uid, textBlock, slideTitle } from './model.js';
import { docFromLines } from './pptx.js';
import { inlineMd } from './textimport.js';
import { LAYOUTS, applyLayout } from './layouts.js';
import { THEMES, FONTS, buildTheme, contrast } from './themes.js';
import { backToGrid } from './freeform.js';
import { guessLang } from './reading.js';

export const OPS = ['add-slide', 'rewrite', 'layout', 'theme'];
const LANG_NAME = { en: 'English', es: 'Spanish' };
const str = (n = 400) => ({ type: 'string', maxLength: n });
const list = (items, max = 12) => ({ type: 'array', items, maxItems: max });
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
const strings = (n, max) => list(str(n), max);
const isStrList = (a, min = 1) => Array.isArray(a) && a.length >= min && a.every(s => typeof s === 'string');
const clean = s => String(s || '').replace(/^\s*([-*•▪◦]|\d+[.)])\s+/, '').replace(/\s+/g, ' ').trim();

// ── Text in, text out: a block's text as lines (Markdown for bold, italic and links) ──
const md = n => (n.content || []).map(x => {
  if (x.type !== 'text') return x.type === 'hard_break' ? ' ' : '';
  let s = x.text;
  for (const m of x.marks || []) {
    if (m.type === 'strong') s = `**${s}**`;
    else if (m.type === 'em') s = `*${s}*`;
    else if (m.type === 'link' && /^https?:/.test(m.attrs?.href || '')) s = `[${s}](${m.attrs.href})`;
  }
  return s;
}).join('');
export function docLines(doc) {
  const out = [];
  const walk = (nodes, depth, ordered) => (nodes || []).forEach(n => {
    if (n.type === 'heading') out.push({ kind: 'h' + Math.min(3, n.attrs?.level || 2), text: md(n), align: n.attrs?.align || null });
    else if (n.type === 'paragraph') { if (depth >= 0 || md(n).trim()) out.push({ kind: depth >= 0 ? 'li' : 'p', level: Math.max(0, depth), ordered, text: md(n), align: n.attrs?.align || null }); }
    else if (n.type === 'bullet_list' || n.type === 'ordered_list') (n.content || []).forEach(li => walk(li.content, depth + 1, n.type === 'ordered_list'));
    else if (n.content) walk(n.content, depth, ordered);
  });
  walk(doc?.content, -1, false);
  return out;
}
export const linesDoc = lines => docFromLines(lines.map(l => ({ kind: l.kind, level: l.level || 0, ordered: !!l.ordered, align: l.align || null, content: inlineMd(l.text) })));
// New wording on the old shape: line i keeps line i's kind; extra lines take the last body line's
function onShape(orig, texts) {
  const body = [...orig].reverse().find(l => !/^h/.test(l.kind)) || { kind: orig.length ? 'p' : 'h2', level: 0 };
  return texts.map(clean).filter(Boolean).map((s, i) => ({ ...(orig[i] || { kind: body.kind, level: body.level, ordered: body.ordered, align: body.align }), text: s }));
}
const plainLines = lines => lines.map(l => l.text);
export const textBlocks = s => s.blocks.filter(b => (b.type === 'text' || b.type === 'card') && b.doc && docLines(b.doc).length);
const deckLang = deck => guessLang(deck.slides.slice(0, 12).map(s => s.blocks.filter(b => b.doc).map(b => docLines(b.doc).map(l => l.text).join(' ')).join(' ')).join(' '), 'en');
const outlineOf = s => textBlocks(s).flatMap(b => plainLines(docLines(b.doc)));
const words = s => outlineOf(s).join(' ').split(/\s+/).filter(Boolean).length;
const written = c => ({ ...c, written: true });

// ── 3. Writing actions (and 5. regenerate, 4. +++) on one text block ──
export const WRITING = [
  ['improve', 'Improve the writing', 'Make the writing clearer and more engaging. Keep the meaning, the facts and the same number of lines.', true],
  ['fix', 'Fix spelling and grammar', 'Fix only spelling, grammar and punctuation. Change nothing else. Keep the same number of lines.', true],
  ['translate', 'Translate', 'Translate every line into {LANG}. Keep the same number of lines.', true],
  ['longer', 'Make it longer', 'Add a little more useful detail: one to three more lines, or fuller lines. Keep line 1 as the title.', false],
  ['shorter', 'Make it shorter', 'Make it shorter: fewer and shorter lines, the key ideas only. Keep line 1 as the title.', false],
  ['simpler', 'Make it simpler', 'Use simpler, everyday words and shorter sentences. Keep the same number of lines.', true],
  ['specific', 'Make it more specific', 'Replace vague words with specific, concrete ones and examples. Keep the same number of lines.', true],
  ['level', 'Change the reading level', 'Rewrite for students in grade {GRADE}: vocabulary and sentence length to match. Keep the same number of lines.', true],
];
export const GRADES = [['K-2', 'K–2'], ['3-5', '3–5'], ['6-8', '6–8'], ['9-12', '9–12']];
export async function rewriteBlock(deck, slide, b, action, { lang = 'es', grade = '3-5' } = {}) {
  const [, , how, keep] = WRITING.find(w => w[0] === action) || [];
  if (!how) throw new Error('unknown action');
  const lines = docLines(b.doc);
  const out = await ask({
    task: 'rewrite:' + action,
    instructions: how.replace('{LANG}', LANG_NAME[lang] || lang).replace('{GRADE}', grade) + ' Keep **bold** and *italic* markers. Answer {"lines": [...]} with one string per line, no bullets or numbers.',
    input: { deck: deck.title, lines: plainLines(lines) },
    schema: obj({ lines: strings(400, 24) }),
    check: o => isStrList(o.lines) && (!keep || Math.abs(o.lines.length - lines.length) <= 1),
    temperature: action === 'fix' || action === 'translate' ? 0.1 : 0.5,
  });
  const next = keep ? lines.map((l, i) => ({ ...l, text: clean(out.lines[i] ?? l.text) || l.text })) : onShape(lines, out.lines);
  return rewriteChange(slide, b, next);
}
const rewriteChange = (slide, b, lines) => written({ op: 'rewrite', field: 'doc', slide: slide.id, block: b.id, value: linesDoc(lines), before: b.doc });

export async function regenerate(deck, slide) {
  const changes = [];
  for (const b of textBlocks(slide)) {
    const lines = docLines(b.doc);
    const out = await ask({
      task: 'regenerate',
      instructions: 'Write fresh wording for this slide text: the same topic and ideas, said a new way. Keep the same number of lines; line 1 stays the title. Answer {"lines": [...]}.',
      input: { deck: deck.title, lines: plainLines(lines) },
      schema: obj({ lines: strings(400, 24) }),
      check: o => isStrList(o.lines), temperature: 0.8,
    });
    changes.push(rewriteChange(slide, b, lines.map((l, i) => ({ ...l, text: clean(out.lines[i] ?? l.text) || l.text }))));
  }
  return { title: t('New words for this slide'), changes };
}
export async function continueWriting(deck, slide, b) {
  const lines = docLines(b.doc);
  const out = await ask({
    task: 'continue',
    instructions: 'Continue this slide text with one to three more lines in the same style, language and level. Answer {"lines": [...]} with only the new lines.',
    input: { deck: deck.title, slide: slideTitle(slide), lines: plainLines(lines) },
    schema: obj({ lines: strings(300, 3) }), check: o => isStrList(o.lines), temperature: 0.7,
  });
  return { title: t('Keep writing'), changes: [rewriteChange(slide, b, onShape(lines, [...plainLines(lines), ...out.lines.slice(0, 3)]))] };
}
export async function writingProposal(deck, slide, blocks, action, opts) {
  const changes = [];
  for (const b of blocks) changes.push(await rewriteBlock(deck, slide, b, action, opts));
  const name = WRITING.find(w => w[0] === action)?.[1];
  return { title: action === 'translate' ? (opts?.lang === 'en' ? t('Translate into English') : t('Translate into Spanish')) : t(name), changes };
}

// ── 1. Generate from a prompt: the wizard's outline, filled in ──
export async function writeOutline({ topic, grade, kind, count, lang, extra = '' }) {
  const out = await ask({
    task: 'outline',
    instructions: `Write the outline of a ${kind} slide deck about the topic for students in grade ${grade}, in ${LANG_NAME[lang] || 'English'}. About ${count} slides. Slide 1 is the title slide (title and a short subtitle). Each other slide has a short title and two to five short points. Answer {"slides": [{"title": "...", "points": ["..."]}]}.`,
    input: { topic, ...(extra ? { notes: extra } : {}) },
    schema: obj({ slides: list(obj({ title: str(120), points: strings(200, 6) }), 16) }),
    check: o => Array.isArray(o.slides) && o.slides.length > 0 && o.slides.every(s => typeof s.title === 'string' && Array.isArray(s.points)),
    temperature: 0.6,
  });
  return out.slides.map(s => clean(s.title) + s.points.map(p => '\n  ' + clean(p)).filter(p => p.trim()).join('')).join('\n');
}

// ── 2. Paste in text, condensed: a real summary, a slide per main idea ──
export async function summarise(text, { lang } = {}) {
  const src = String(text).slice(0, 7000);
  const l = lang || guessLang(src, 'en');
  const out = await ask({
    task: 'summarise',
    instructions: `Summarise this text into presentation slides, in ${LANG_NAME[l] || 'English'}: one slide per main idea, a short title and two to five short points each, only facts that are in the text. Also give the deck a title. Answer {"title": "...", "slides": [{"title": "...", "points": ["..."]}]}.`,
    input: { text: src },
    schema: obj({ title: str(120), slides: list(obj({ title: str(120), points: strings(200, 6) }), 14) }),
    check: o => Array.isArray(o.slides) && o.slides.length > 0,
    temperature: 0.3,
  });
  const items = [];
  out.slides.forEach(s => { items.push({ kind: 'h2', text: clean(s.title) }); (s.points || []).map(clean).filter(Boolean).forEach(p => items.push({ kind: 'li', level: 0, text: p })); });
  return { title: clean(out.title), items };
}

// ── 6. Say it in words: "make this a timeline", "split into two slides" ──
const LAYOUT_IDS = LAYOUTS.map(l => l.id);
export async function sayIt(deck, slide, request) {
  const lines = textBlocks(slide).flatMap(b => plainLines(docLines(b.doc)));
  const out = await ask({
    task: 'change',
    instructions: 'The teacher asks for a change to this slide. Choose one: "layout" (give the layout id that fits best), "split" (split the text into two slides: give the lines of each, each starting with a title) or "none" (when the request is something else; say why in "reply"). Answer {"change": "...", "layout": "...", "first": [...], "second": [...], "reply": "..."}.',
    input: { request: String(request).slice(0, 300), layout: slide.layout || 'stack', lines, layouts: LAYOUTS.map(l => ({ id: l.id, name: l.name })) },
    schema: obj({ change: { type: 'string', enum: ['layout', 'split', 'none'] }, layout: { type: 'string', enum: LAYOUT_IDS }, first: strings(300, 12), second: strings(300, 12), reply: str(300) }, ['change']),
    check: o => ['layout', 'split', 'none'].includes(o.change),
    temperature: 0.2,
  });
  if (out.change === 'layout' && LAYOUT_IDS.includes(out.layout)) return { title: t('Layout: {}', t(LAYOUTS.find(l => l.id === out.layout).name)), changes: [{ op: 'layout', slide: slide.id, layout: out.layout }] };
  if (out.change === 'split' && isStrList(out.first) && isStrList(out.second)) {
    const tb = textBlocks(slide)[0];
    if (!tb) return { title: t('Nothing to split'), changes: [], reply: t('This slide has no text to split.') };
    const orig = docLines(tb.doc);
    const second = { id: uid(), notes: '', blocks: [textBlock(linesDoc(onShape(orig, out.second)))] };
    applyLayout(second, ['image-left', 'image-right', 'gallery', 'title'].includes(slide.layout) ? 'stack' : slide.layout || 'stack');
    return { title: t('Split into two slides'), changes: [rewriteChange(slide, tb, onShape(orig, out.first)), written({ op: 'add-slide', after: slide.id, slide: second })] };
  }
  return { title: t('No change'), changes: [], reply: String(out.reply || t('The helper could only change the layout or split the slide. Try “make this a timeline” or “split into two slides”.')) };
}

// ── 7. Describe a style → theme settings ──
const HEX = /^#[0-9a-f]{6}$/i;
export async function describeStyle(deck, request) {
  const out = await ask({
    task: 'style',
    instructions: 'Pick theme settings that match the style the teacher describes. Use an existing theme id when one fits well; otherwise "custom" with colours (#rrggbb) and fonts from the list. Text must be easy to read on the background. Answer {"theme": "...", "background": "#...", "text": "#...", "accent": "#...", "titleFont": "...", "bodyFont": "..."}.',
    input: { style: String(request).slice(0, 300), themes: THEMES.map(x => ({ id: x.id, name: x.name })), fonts: FONTS.map(f => f[0]) },
    schema: obj({ theme: { type: 'string', enum: [...THEMES.map(x => x.id), 'custom'] }, background: str(7), text: str(7), accent: str(7), titleFont: { type: 'string', enum: FONTS.map(f => f[0]) }, bodyFont: { type: 'string', enum: FONTS.map(f => f[0]) } }, ['theme']),
    check: o => o.theme === 'custom' ? HEX.test(o.background) && HEX.test(o.text) && HEX.test(o.accent) : THEMES.some(x => x.id === o.theme),
    temperature: 0.4,
  });
  if (out.theme !== 'custom') return { title: t('Theme: {}', t(THEMES.find(x => x.id === out.theme).name)), changes: [{ op: 'theme', theme: out.theme }] };
  const font = n => (FONTS.find(f => f[0] === n) || FONTS[0])[1];
  // text that doesn't read well on that background is moved clear by buildTheme
  const fg = contrast(out.text, out.background) >= 4.5 ? out.text : (contrast('#111111', out.background) > contrast('#FFFFFF', out.background) ? '#111111' : '#FFFFFF');
  const th = buildTheme({ name: String(request).slice(0, 40), bg: out.background, fg, h: fg, accent: out.accent, fontH: font(out.titleFont), fontB: font(out.bodyFont) });
  th.key = 'ai-' + uid();
  return { title: t('A theme from your description'), changes: [{ op: 'theme', theme: 'custom', custom: th }] };
}

// ── 8. Teaching extras ──
const slidesInput = (deck, which) => which.map(s => ({ n: deck.slides.indexOf(s) + 1, lines: outlineOf(s).slice(0, 14) }));
const notesFor = async (deck, chunk, lang) => (await ask({
  task: 'notes',
  instructions: `Write short speaker notes for each slide, in ${LANG_NAME[lang] || 'English'}: what the teacher can say, a question to ask the class, two to four sentences. Answer {"notes": [{"n": 1, "text": "..."}]} with one entry per slide, using the slide numbers given.`,
  input: { deck: deck.title, slides: slidesInput(deck, chunk) },
  schema: obj({ notes: list(obj({ n: { type: 'integer' }, text: str(800) }), 8) }),
  check: o => Array.isArray(o.notes) && o.notes.length > 0, temperature: 0.5,
})).notes;
export async function speakerNotes(deck, which, onStep = () => {}) {
  const lang = deckLang(deck), changes = [];
  for (let i = 0; i < which.length; i += 4) {
    onStep(i, which.length);
    const chunk = which.slice(i, i + 4);
    for (const n of await notesFor(deck, chunk, lang)) {
      const s = deck.slides[n.n - 1];
      if (!s || !chunk.includes(s) || !String(n.text || '').trim()) continue;
      const text = String(n.text).trim();
      changes.push(written({ op: 'rewrite', field: 'notes', slide: s.id, value: s.notes.trim() ? s.notes.trim() + '\n\n' + text : text, before: s.notes }));
    }
  }
  return { title: which.length > 1 ? t('Speaker notes for every slide') : t('Speaker notes for this slide'), changes };
}
const deckOutline = deck => deck.slides.map((s, i) => ({ n: i + 1, lines: outlineOf(s).slice(0, 10) })).filter(s => s.lines.length).slice(0, 30);
const titled = (title, lines, extra = []) => ({ id: uid(), notes: '', layout: 'stack', blocks: [textBlock(docFromLines([{ kind: 'h2', content: inlineMd(title) }, ...lines])), ...extra] });
export async function reviewQuestions(deck, after) {
  const lang = deckLang(deck);
  const out = await ask({
    task: 'questions',
    instructions: `Write five review questions about this deck for the class, in ${LANG_NAME[lang] || 'English'}, each with a short answer, using only what the slides say. Mix recall and thinking questions. Answer {"questions": [{"q": "...", "a": "..."}]}.`,
    input: { deck: deck.title, slides: deckOutline(deck) },
    schema: obj({ questions: list(obj({ q: str(300), a: str(300) }), 8) }),
    check: o => Array.isArray(o.questions) && o.questions.length > 0, temperature: 0.5,
  });
  const qs = out.questions.filter(x => clean(x.q));
  const s = titled(t('Review questions'), qs.map(x => ({ kind: 'li', level: 0, ordered: true, content: inlineMd(clean(x.q)) })));
  s.notes = t('Answers') + ':\n' + qs.map((x, i) => `${i + 1}. ${clean(x.a)}`).join('\n');
  return { title: t('Review questions'), changes: [written({ op: 'add-slide', after, slide: s })] };
}
export async function vocabCards(deck, after) {
  const lang = deckLang(deck);
  const out = await ask({
    task: 'vocab',
    instructions: `Pick the six to ten key vocabulary words in this deck and give each a short, student-friendly meaning, in ${LANG_NAME[lang] || 'English'}. Answer {"cards": [{"term": "...", "meaning": "..."}]}.`,
    input: { deck: deck.title, slides: deckOutline(deck) },
    schema: obj({ cards: list(obj({ term: str(80), meaning: str(300) }), 12) }),
    check: o => Array.isArray(o.cards) && o.cards.length > 0, temperature: 0.3,
  });
  const cards = out.cards.filter(c => clean(c.term)).map(c => ({ front: clean(c.term), back: clean(c.meaning) }));
  const s = titled(t('Vocabulary'), [], [{ id: uid(), type: 'flashcards', cards, size: 'l' }]);
  return { title: t('Vocabulary cards'), changes: [written({ op: 'add-slide', after, slide: s })] };
}
export async function exitTicket(deck, after) {
  const lang = deckLang(deck);
  const out = await ask({
    task: 'exit',
    instructions: `Write an exit ticket for the end of this lesson, in ${LANG_NAME[lang] || 'English'}: three short questions that show whether students understood the main ideas. Answer {"questions": ["...", "...", "..."]}.`,
    input: { deck: deck.title, slides: deckOutline(deck) },
    schema: obj({ questions: strings(240, 4) }),
    check: o => isStrList(o.questions), temperature: 0.5,
  });
  const s = titled(t('Exit ticket'), out.questions.map(clean).filter(Boolean).slice(0, 4).map(q => ({ kind: 'li', level: 0, ordered: true, content: inlineMd(q) })), [{ id: uid(), type: 'timer', seconds: 180, label: '', size: 's' }]);
  return { title: t('Exit ticket'), changes: [written({ op: 'add-slide', after, slide: s })] };
}
// A student version: simpler words, answers and notes out. Applied to a copy of the deck.
export async function studentVersion(deck, onStep = () => {}) {
  const changes = [];
  const slides = deck.slides.filter(s => textBlocks(s).length);
  for (let i = 0; i < slides.length; i++) {
    onStep(i, slides.length);
    const s = slides[i];
    for (const b of textBlocks(s)) {
      const lines = docLines(b.doc);
      const out = await ask({
        task: 'student',
        instructions: 'Rewrite this slide text for students to read on their own: plain words, short sentences, no answers to questions and nothing meant only for the teacher. Keep the same number of lines; line 1 stays the title. Answer {"lines": [...]}.',
        input: { deck: deck.title, lines: plainLines(lines) },
        schema: obj({ lines: strings(400, 24) }),
        check: o => isStrList(o.lines), temperature: 0.4,
      });
      changes.push(rewriteChange(s, b, lines.map((l, k) => ({ ...l, text: clean(out.lines[k] ?? l.text) || l.text }))));
    }
  }
  deck.slides.filter(s => s.notes.trim()).forEach(s => changes.push({ op: 'rewrite', field: 'notes', slide: s.id, value: '', before: s.notes }));
  return { title: t('Student version'), changes, copy: true };
}

// ── 9. Deck review: clarity, order, amount of text ──
export async function reviewDeck(deck) {
  const out = await ask({
    task: 'review',
    instructions: 'Review this classroom deck. Find up to six problems: "clarity" (a confusing or vague slide), "order" (a slide that would make more sense somewhere else; say where) or "text" (too much text for a slide). Use the slide numbers given. Answer {"findings": [{"slide": 2, "kind": "clarity", "note": "..."}]}, or an empty list if it looks good.',
    input: { deck: deck.title, slides: deck.slides.map((s, i) => ({ n: i + 1, words: words(s), lines: outlineOf(s).slice(0, 12) })).slice(0, 30) },
    schema: obj({ findings: list(obj({ slide: { type: 'integer' }, kind: { type: 'string', enum: ['clarity', 'order', 'text'] }, note: str(300) }), 8) }),
    check: o => Array.isArray(o.findings), temperature: 0.3,
  });
  const found = out.findings.filter(f => deck.slides[f.slide - 1] && ['clarity', 'order', 'text'].includes(f.kind) && String(f.note || '').trim())
    .map(f => ({ slide: deck.slides[f.slide - 1].id, n: f.slide, kind: f.kind, note: String(f.note).trim() }));
  // the word count is checked here too, so a crowded slide is never missed
  deck.slides.forEach((s, i) => {
    if (words(s) > 70 && !found.some(f => f.slide === s.id && f.kind === 'text')) found.push({ slide: s.id, n: i + 1, kind: 'text', note: t('{} words: a lot to read on one slide.', words(s)) });
  });
  return found.sort((a, b) => a.n - b.n);
}

// ── 10. Pictures (Chrome's built-in AI reads images) ──
export async function altText(deck, slide, b, blob) {
  const lang = deckLang(deck);
  const out = await ask({
    task: 'alt',
    instructions: `Write alt text for this picture on a classroom slide, in ${LANG_NAME[lang] || 'English'}: one sentence, under 20 words, what matters about it for the lesson. Don't start with "Image of". Answer {"alt": "..."}.`,
    input: { slide: slideTitle(slide), deck: deck.title }, image: blob,
    schema: obj({ alt: str(250) }), check: o => typeof o.alt === 'string' && o.alt.trim(), temperature: 0.2,
  });
  return { title: t('Alt text'), changes: [written({ op: 'rewrite', field: 'alt', slide: slide.id, block: b.id, value: clean(out.alt).slice(0, 250), before: b.alt || '' })] };
}
export async function readScreenshot(deck, after, blob) {
  const out = await ask({
    task: 'screenshot',
    instructions: 'Read the text in this screenshot (a slide, a worksheet or a web page) and turn it into slides: a short title and the points for each, keeping its wording. Answer {"slides": [{"title": "...", "points": ["..."]}]}.',
    input: {}, image: blob,
    schema: obj({ slides: list(obj({ title: str(120), points: strings(300, 8) }), 6) }),
    check: o => Array.isArray(o.slides) && o.slides.length > 0, temperature: 0.1,
  });
  const changes = out.slides.filter(s => clean(s.title) || s.points?.length).map(s => written({ op: 'add-slide', after, slide: titled(clean(s.title), (s.points || []).map(clean).filter(Boolean).map(p => ({ kind: 'li', level: 0, content: inlineMd(p) }))) }));
  return { title: t('Slides from a screenshot'), changes };
}

// ── Applying accepted changes to a deck (the editor makes this one Undo step) ──
export function applyChanges(deck, changes) {
  const byId = id => deck.slides.find(s => s.id === id);
  const lastAdded = new Map(), touched = [];
  for (const c of changes) {
    if (!OPS.includes(c.op)) continue;
    if (c.op === 'rewrite') {
      const s = byId(c.slide);
      if (!s) continue;
      if (c.field === 'notes') s.notes = String(c.value);
      else {
        const b = s.blocks.find(x => x.id === c.block);
        if (!b) continue;
        if (c.field === 'doc' && b.doc) b.doc = structuredClone(c.value);
        else if (c.field === 'alt' && b.type === 'image') b.alt = String(c.value);
        else continue;
      }
      if (c.written && c.value) s.ai = true;
      touched.push(s.id);
    } else if (c.op === 'add-slide') {
      const anchor = lastAdded.get(c.after) || c.after;
      let i = anchor ? deck.slides.findIndex(s => s.id === anchor) + 1 : deck.slides.length;
      if (i <= 0) i = deck.slides.length;
      const ns = structuredClone(c.slide);
      ns.id = uid();
      if (c.written) ns.ai = true;
      deck.slides.splice(i, 0, ns);
      lastAdded.set(c.after, ns.id);
      touched.push(ns.id);
    } else if (c.op === 'layout') {
      const s = byId(c.slide);
      if (!s || !LAYOUT_IDS.includes(c.layout)) continue;
      if (s.free) backToGrid(s);
      applyLayout(s, c.layout);
      touched.push(s.id);
    } else if (c.op === 'theme') {
      if (c.theme === 'custom' && c.custom) deck.customTheme = structuredClone(c.custom);
      else if (THEMES.some(x => x.id === c.theme)) delete deck.customTheme;
      else continue;
      deck.theme = c.theme;
    }
  }
  return touched;
}

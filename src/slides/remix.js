// ═══════════════════════════════════════════════
//  ClassMap Slides: Make a copy as… (slides, cards, a page, a handout, a student version, a social
//  size) and My templates. The original deck is never changed; the copy reflows into its new shape.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { $, el, esc, openDialog } from './ui.js';
import { FORMATS, uid, fixDeck, textBlock } from './model.js';
import { backToGrid } from './freeform.js';
import { docFromLines } from './pptx.js';

export const REMIX = [
  ['slides16', 'Slides 16:9', 'For a projector or a TV'],
  ['slides4', 'Slides 4:3', 'For an older projector or an interactive whiteboard'],
  ['cards', 'Cards', 'Scroll through on any screen'],
  ['page', 'Page', 'A document to print or share'],
  ['handout', 'Handout', 'Each slide with its notes and space to write'],
  ['student', 'Student version', 'Speaker notes out; answers in toggles and after “Answer:” hidden'],
  ['square', 'Square (social)', 'A square post'],
  ['story', 'Story (social)', 'A tall phone story'],
];

// Change a deck's shape: freeform slides scale to the new size, or go back into their layout
export function reshape(deck, format) {
  const from = FORMATS[deck.format] || FORMATS.slides16, to = FORMATS[format];
  if (!to) return deck;
  for (const s of deck.slides) {
    if (!s.free) continue;
    if (!to.fixed) { backToGrid(s); continue; }
    const sx = to.w / from.w, sy = to.h / from.h, k = Math.min(sx, sy);
    for (const b of s.blocks) if (b.box) b.box = { ...b.box, x: Math.round(b.box.x * sx), y: Math.round(b.box.y * sy), w: Math.max(40, Math.round(b.box.w * k)) };
    for (const b of s.blocks) if (b.fs) b.fs = Math.round(b.fs * k * 100) / 100;
  }
  deck.format = format;
  return deck;
}

const blank = () => ({ type: 'paragraph', content: [{ type: 'text', text: '_______________________________________' }] });
const emptyAnswer = () => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t('Write your answer here.') }] }] });
// "Answer: 42" → "Answer: ______"
function hideAnswers(node) {
  if (!node || typeof node !== 'object') return node;
  if (Array.isArray(node.content)) {
    const txt = node.content.map(n => n.text || '').join('');
    const m = txt.match(/^(\s*(answer|answers|respuesta|respuestas|solution|solución)\s*:)/i);
    if (m && (node.type === 'paragraph' || node.type === 'heading')) return { ...node, content: [{ type: 'text', text: m[1] + ' ________' }] };
    return { ...node, content: node.content.map(hideAnswers) };
  }
  return node;
}

export function remixDeck(deck, kind) {
  const d = fixDeck(structuredClone(deck));
  d.id = uid();
  d.createdAt = d.updatedAt = Date.now();
  delete d.template;
  const suffix = { handout: 'handout', student: 'student version' }[kind];
  d.title = (deck.title || t('Untitled deck')) + (suffix ? ` (${t(suffix)})` : ` (${t(REMIX.find(r => r[0] === kind)?.[1] || kind)})`);
  if (kind === 'handout') {
    reshape(d, 'page');
    for (const s of d.slides) {
      if (s.free) backToGrid(s);
      const lines = [];
      if (s.notes) lines.push({ kind: 'h3', content: [{ type: 'text', text: t('Notes') }] }, ...s.notes.split('\n').filter(Boolean).map(x => ({ kind: 'p', content: [{ type: 'text', text: x }] })));
      if (lines.length) s.blocks.push(textBlock(docFromLines(lines)));
      s.blocks.push({ id: uid(), type: 'card', tone: 'plain', doc: { type: 'doc', content: [{ type: 'heading', attrs: { level: 3, align: null }, content: [{ type: 'text', text: t('My notes') }] }, blank(), blank(), blank()] } });
      s.notes = '';
    }
    return d;
  }
  if (kind === 'student') {
    for (const s of d.slides) {
      s.notes = '';
      for (const b of s.blocks) {
        if (b.type === 'toggle') { b.doc = emptyAnswer(); b.open = false; }
        if (b.doc) b.doc = hideAnswers(b.doc);
        if (b.type === 'tabs') b.tabs.forEach(x => { x.doc = hideAnswers(x.doc); });
      }
    }
    return d;
  }
  return reshape(d, kind);
}

export async function remixDialog() {
  const body = el('div', { class: 'sl-remix' });
  body.innerHTML = `<p class="sl-hint-line">${esc(t('Makes a new deck. This one stays as it is.'))}</p>` + REMIX.map(([v, l, d]) => `<button type="button" class="sl-remix-i" data-r="${v}"><b>${esc(t(l))}</b><small>${esc(t(d))}</small></button>`).join('');
  let pick = null;
  body.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) { pick = b.dataset.r; $('.sl-dialog-x', body.closest('.sl-overlay')).click(); } });
  await openDialog({ title: t('Make a copy as…'), body, className: 'sl-new-dialog', actions: [{ label: t('Cancel'), value: null }] });
  return pick;
}

// A template is a deck kept aside (template: true); using one makes a fresh copy
export function fromTemplate(tpl) {
  const d = fixDeck(structuredClone(tpl));
  d.id = uid();
  d.createdAt = d.updatedAt = Date.now();
  delete d.template;
  d.folder = '';
  return d;
}
export function asTemplate(deck) {
  const d = fixDeck(structuredClone(deck));
  d.id = uid();
  d.template = true;
  d.createdAt = d.updatedAt = Date.now();
  return d;
}

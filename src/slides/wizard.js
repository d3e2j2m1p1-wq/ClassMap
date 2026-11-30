// ═══════════════════════════════════════════════
//  ClassMap Slides: the starter wizard. Pick a type, answer a few taps (or "Decide for me"),
//  check the outline, build. Everything happens on this device. No AI is needed; when the
//  optional AI helper is on, it can write the outline from the topic instead (the teacher checks it).
// ═══════════════════════════════════════════════
import { t, getLang } from './i18n.js';
import { $, $$, el, esc, openDialog, pickFile, toast } from './ui.js';
import { newDeck, uid, textBlock } from './model.js';
import { docFromLines } from './pptx.js';
import { applyLayout } from './layouts.js';
import { parseOutline } from './diagrams.js';
import { putAsset } from './store.js';
import { inlineMd } from './textimport.js';
import { TYPES, GROUPS, TONE_THEMES, DEFAULTS } from './wizard-data.js';
import { LIBRARY, LIBRARY_BASE } from './library.js';
import { helperUsable, run, CHECK_FACTS } from './aipanel.js';
import { writeOutline } from './aitasks.js';

const CHOICES = {
  grade: [['K-2', 'K–2'], ['3-5', '3–5'], ['6-8', '6–8'], ['9-12', '9–12'], ['adult', 'Adults']],
  length: [['short', 'Short'], ['medium', 'Medium'], ['long', 'Long']],
  text: [['little', 'A little'], ['some', 'Some'], ['lots', 'Lots']],
  tone: [['friendly', 'Friendly'], ['neutral', 'Calm'], ['fun', 'Fun'], ['serious', 'Serious'], ['dark', 'Dark']],
  lang: [['en', 'English'], ['es', 'Español']],
  pictures: [['library', 'ClassMap pictures'], ['photos', 'My photos'], ['none', 'None']],
  format: [['slides16', '16:9'], ['slides4', '4:3'], ['cards', 'Cards'], ['page', 'Page']],
};
const LABELS = { grade: 'Grade', length: 'Length', text: 'Text on each slide', tone: 'Look', lang: 'Language of the slides', pictures: 'Pictures', format: 'Size' };
const NO_TEXT_LAYOUTS = ['title', 'big', 'quote', 'section'];

// An outline (indented text) from a type and answers
export function outlineFor(type, a) {
  const L = x => x[a.lang || 'en'] ?? x.en;
  const specs = type.build(a, L);
  // "What The water cycle is" → "What the water cycle is" (only for a topic that starts with "the", "a"…)
  const mid = /^(the|a|an|our|my|el|la|los|las|un|una|nuestro|nuestra|mi)\s/i.test(a.topic) ? a.topic.charAt(0).toLowerCase() + a.topic.slice(1) : a.topic;
  const sub = s => String(s).replace(/\{T\}/g, (m, i) => (i > 0 ? mid : a.topic)).replace(/\{G\}/g, (CHOICES.grade.find(g => g[0] === a.grade) || [, a.grade])[1]);
  return { specs, text: specs.map(s => sub(s.title) + s.points.map(p => '\n  ' + sub(p)).join('')).join('\n'), sub, L };
}

// Fetch one ClassMap picture: the type's own first, then one whose words match the topic
async function libraryPicture(type, topic) {
  const words = String(topic).toLowerCase().split(/\W+/).filter(w => w.length > 2);
  const match = LIBRARY.filter(([, name, tags]) => words.some(w => (name + ' ' + tags).toLowerCase().includes(w))).map(x => x[0]);
  for (const f of [...match, ...(type.pics || [])]) {
    try { const r = await fetch(LIBRARY_BASE + f); if (r.ok && (r.headers.get('content-type') || '').startsWith('image/')) return { asset: await putAsset(await r.blob()), alt: LIBRARY.find(x => x[0] === f)?.[1] || '' }; } catch { /* next */ }
  }
  return null;
}

// Build the deck from the outline the teacher saw (and maybe edited)
export async function buildDeck(type, a, outlineText, photos = []) {
  const { specs, sub, L } = outlineFor(type, a);
  const nodes = parseOutline(outlineText);
  const deck = newDeck({ title: sub(specs[0]?.title || a.topic), format: a.format || 'slides16' });
  deck.theme = TONE_THEMES[a.tone || type.tone] || 'paper';
  if (a.grade === 'K-2' && (a.tone || type.tone) === 'friendly') deck.theme = 'sunny';
  const pic = a.pictures === 'library' ? await libraryPicture(type, a.topic) : null;
  const photoAssets = [];
  for (const f of photos) { try { photoAssets.push(await putAsset(f)); } catch { /* skip */ } }
  let nextPhoto = 0;
  deck.slides = nodes.map((n, i) => {
    const spec = specs[i] || {};
    const layout = spec.layout || 'stack';
    const plainPoints = NO_TEXT_LAYOUTS.includes(layout);
    const lines = [{ kind: i === 0 ? 'h1' : 'h2', content: inlineMd(n.text) }];
    const walk = (list, level) => list.forEach(c => { lines.push(plainPoints && level === 0 ? { kind: 'p', content: inlineMd(c.text) } : { kind: 'li', level, ordered: layout === 'agenda' || layout === 'steps', content: inlineMd(c.text) }); walk(c.children, level + 1); });
    walk(n.children, 0);
    const blocks = [textBlock(docFromLines(lines))];
    for (const x of spec.extra ? spec.extra(L) : []) blocks.push({ id: uid(), ...x, ...(x.type === 'toggle' ? { title: sub(x.title) } : {}) });
    const slide = { id: uid(), notes: '', blocks };
    let lay = layout;
    // a picture: ClassMap's on the title slide, or the teacher's photos where a slide has room for one
    let asset = null, alt = '';
    if (spec.pic && pic) { asset = pic.asset; alt = pic.alt; }
    if (photoAssets.length && (spec.photo != null || (a.pictures === 'photos' && (spec.pic || /^image-|gallery/.test(layout))))) { asset = photoAssets[(spec.photo ?? nextPhoto) % photoAssets.length]; nextPhoto++; alt = ''; }
    if (asset) {
      blocks.push({ id: uid(), type: 'image', asset, alt, size: 'l' });
      if (lay === 'title' || lay === 'stack') lay = 'image-right';
    }
    if (lay === 'gallery' && photoAssets.length > 1) for (let k = 1; k < Math.min(4, photoAssets.length); k++) blocks.push({ id: uid(), type: 'image', asset: photoAssets[(nextPhoto + k) % photoAssets.length], alt: '', size: 's' });
    applyLayout(slide, lay);
    return slide;
  });
  if (!deck.slides.length) deck.slides = [{ id: uid(), notes: '', blocks: [textBlock(docFromLines([{ kind: 'h1', content: inlineMd(a.topic) }]))] }];
  return deck;
}

// ── The dialog ──
// opts: { type, answers, step } to start part-way (ready-made links). Resolves to a deck or null.
export async function starterWizard(opts = {}) {
  let type = TYPES.find(x => x.id === opts.type) || null;
  const a = { ...DEFAULTS, lang: getLang() === 'es' ? 'es' : 'en', format: 'slides16', topic: '', ...(opts.answers || {}) };
  let photos = [], outline = '', step = type ? (opts.step || 'ask') : 'type';
  let result = null;
  // the AI helper (when it's on) can write the outline from the topic; the teacher still checks it
  const helper = await helperUsable();
  let useAI = !!helper, aiWrote = false;
  const body = el('div', { class: 'sl-wiz' });
  const draw = () => {
    if (step === 'type') {
      body.innerHTML = `<p class="sl-wiz-lead">${esc(t('What are you making?'))}</p>` + GROUPS.map(([g, gl]) => `<p class="sl-pick-label">${esc(t(gl))}</p>
        <div class="sl-wiz-types">${TYPES.filter(x => x.group === g).map(x => `<button type="button" class="sl-wiz-type" data-type="${x.id}"><span class="sl-wiz-emoji" aria-hidden="true">${x.emoji}</span><b>${esc(t(x.name))}</b><small>${esc(t(x.desc))}</small></button>`).join('')}</div>`).join('');
      return;
    }
    if (step === 'ask') {
      const showGrade = type.group !== 'everyone';
      const rows = ['length', 'text', 'tone', 'lang', 'pictures', 'format'];
      if (showGrade) rows.unshift('grade');
      body.innerHTML = `<p class="sl-wiz-lead"><span aria-hidden="true">${type.emoji}</span> ${esc(t(type.name))}</p>
        <label class="sl-field"><span>${esc(t(type.topicLabel || 'Topic'))}</span><input type="text" class="wz-topic" maxlength="120" autofocus placeholder="${esc(t('For example: {}', t(type.id === 'book' ? 'Charlotte’s Web' : type.id === 'science' ? 'Which paper towel soaks up the most water?' : 'The water cycle')))}"></label>
        ${(type.ask || []).map(q => `<label class="sl-field"><span>${esc(t(q.label))}</span>${q.rows > 1 ? `<textarea class="wz-q" data-q="${q.id}" rows="${q.rows}"></textarea>` : `<input type="text" class="wz-q" data-q="${q.id}">`}</label>`).join('')}
        ${rows.map(r => `<div class="sl-wiz-row"><span class="sl-wiz-label">${esc(t(LABELS[r]))}</span><div class="sl-seg sl-wiz-seg" role="radiogroup">${CHOICES[r].map(([v, l]) => `<button type="button" data-k="${r}" data-v="${v}" aria-pressed="${String((a[r] || (r === 'tone' ? type.tone : '')) === v)}">${esc(t(l))}</button>`).join('')}</div></div>`).join('')}
        <p class="sl-hint-line wz-photos">${photos.length ? esc(t('{} photos chosen', photos.length)) : ''}</p>
        ${helper ? `<label class="sl-check wz-ai"><input type="checkbox" ${useAI ? 'checked' : ''}> <span>${esc(t('Let the AI helper write the outline'))}</span></label>` : ''}`;
      $('.wz-ai input', body)?.addEventListener('change', e => { useAI = e.target.checked; });
      $('.wz-topic', body).value = a.topic;
      $$('.wz-q', body).forEach(q => { q.value = a[q.dataset.q] || ''; });
      return;
    }
    // the outline
    body.innerHTML = `<p class="sl-wiz-lead">${esc(t('Your outline. Change anything: each line on the left is a slide, the indented lines are its points.'))}</p>
      ${aiWrote ? `<p class="sl-ai-check" role="note">${esc(t('The AI helper wrote this outline.'))} ${esc(CHECK_FACTS())}</p>` : ''}
      <textarea class="wz-outline" rows="16" spellcheck="true"></textarea><p class="sl-hint-line wz-count"></p>`;
    const ta = $('.wz-outline', body);
    ta.value = outline;
    const count = () => { $('.wz-count', body).textContent = t('{} slides', parseOutline(ta.value).length); };
    ta.addEventListener('input', () => { outline = ta.value; count(); });
    ta.addEventListener('keydown', e => {
      if (e.key !== 'Tab') return;
      e.preventDefault();
      const s = ta.selectionStart, start = ta.value.lastIndexOf('\n', s - 1) + 1;
      if (e.shiftKey) { if (ta.value.startsWith('  ', start)) ta.setRangeText('', start, start + 2, 'end'); }
      else ta.setRangeText('  ', start, start, 'end');
      outline = ta.value; count();
    });
    count();
  };
  const read = () => {
    const tp = $('.wz-topic', body);
    if (tp) a.topic = tp.value.trim();
    $$('.wz-q', body).forEach(q => { a[q.dataset.q] = q.value; });
  };
  const toOutline = async () => {
    read();
    const typed = !!a.topic;
    if (!a.topic) a.topic = t(type.topicLabel ? type.name : 'Our topic');
    if (!a.tone) a.tone = type.tone;
    if (type.needsPhotos || a.pictures === 'photos') a.photoCount = photos.length;
    const plan = outlineFor(type, a);
    outline = plan.text; aiWrote = false;
    if (helper && useAI && typed) {
      const extra = (type.ask || []).map(q => a[q.id] ? `${q.label}: ${a[q.id]}` : '').filter(Boolean).join('\n');
      const grade = (CHOICES.grade.find(g => g[0] === a.grade) || [, 'any'])[1];
      const text = await run(t('Writing the outline…'), () => writeOutline({ topic: a.topic, grade, kind: type.name, count: plan.specs.length, lang: a.lang, extra }));
      if (text) { outline = text; aiWrote = true; }
    }
    step = 'outline'; draw(); syncButtons();
    setTimeout(() => $('.wz-outline', body)?.focus(), 0);
  };
  body.addEventListener('click', async e => {
    const tb = e.target.closest('[data-type]');
    if (tb) { type = TYPES.find(x => x.id === tb.dataset.type); step = 'ask'; draw(); syncButtons(); $('.wz-topic', body)?.focus(); return; }
    const c = e.target.closest('[data-k]');
    if (c) {
      read();
      a[c.dataset.k] = c.dataset.v;
      $$(`[data-k="${c.dataset.k}"]`, body).forEach(x => x.setAttribute('aria-pressed', String(x === c)));
      // choosing My photos asks for them right away (a tap is needed to open the picker)
      if (c.dataset.k === 'pictures' && c.dataset.v === 'photos') {
        const fs = await pickFile({ accept: 'image/*', multiple: true });
        if (fs.length) photos = fs;
        $('.wz-photos', body).textContent = photos.length ? t('{} photos chosen', photos.length) : '';
      }
    }
  });
  let ov = null;
  const syncButtons = () => {
    if (!ov) return;
    $('.wz-back', ov).hidden = step === 'type';
    $('.wz-decide', ov).hidden = step !== 'ask';
    $('.wz-next', ov).hidden = step === 'type';
    $('.wz-next', ov).textContent = step === 'outline' ? t('Build the deck') : t('Next');
  };
  draw();
  await openDialog({
    title: t('Starter wizard'), body, className: 'sl-wide-dialog sl-wiz-dialog',
    actions: [
      { label: t('Back'), className: 'wz-back', onClick: () => { read(); step = step === 'outline' ? 'ask' : 'type'; draw(); syncButtons(); return false; } },
      { label: t('Decide for me'), className: 'wz-decide', onClick: async () => { read(); Object.assign(a, { ...DEFAULTS, tone: type.tone, lang: a.lang, format: a.format, topic: a.topic, pictures: type.needsPhotos ? 'photos' : 'library' }); await toOutline(); return false; } },
      { label: t('Next'), kind: 'primary', className: 'wz-next', onClick: async () => {
        if (step === 'ask') {
          if (type.needsPhotos && !photos.length) { photos = await pickFile({ accept: 'image/*', multiple: true }); if (!photos.length) { toast(t('Choose some photos for your photo story.')); return false; } }
          await toOutline();
          return false;
        }
        if (step === 'outline') {
          if (!parseOutline(outline).length) return false;
          result = { type, a: { ...a }, outline, photos, ai: aiWrote };
          return undefined;
        }
        return false;
      } },
    ],
    onOpen: o => { ov = o; syncButtons(); },
  });
  if (!result) return null;
  const deck = await buildDeck(result.type, result.a, result.outline, result.photos);
  if (result.ai) deck.slides.forEach(s => { s.ai = true; });
  return deck;
}

// ═══════════════════════════════════════════════
//  ClassMap Slides: the AI helper's screens. Its settings (off by default), the "working…" box,
//  the preview of proposed changes (each one ticked or unticked before anything changes), the
//  helper's menu in the editor, and the deck review.
// ═══════════════════════════════════════════════
import { t, getLang } from './i18n.js';
import { $, $$, el, esc, openDialog, confirmBox, promptBox, palette, menu, toast, pickFile } from './ui.js';
import { aiSettings, saveAISettings, detect, prepare, deleteModel, MODEL_MB } from './ai.js';
import { WRITING, GRADES, docLines, textBlocks, writingProposal, regenerate, sayIt, describeStyle, speakerNotes, reviewQuestions, vocabCards, exitTicket, studentVersion, reviewDeck, altText, readScreenshot } from './aitasks.js';
import { thumb } from './render.js';
import { applyLayout, LAYOUTS } from './layouts.js';
import { THEMES } from './themes.js';
import { getAsset } from './store.js';
import { guessLang } from './reading.js';

export const SPARK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.5l-1.8-5L5 9.7l5.2-1.8zM18.5 15l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9zM5.5 15.5l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6z" fill="currentColor"/></svg>';
export const CHECK_FACTS = () => t('Check facts before you teach: the AI helper can get things wrong.');

// Is the helper on, and can this browser run it? (the editor shows its button only then)
export async function helperUsable() {
  if (!aiSettings().on) return null;
  const d = await detect();
  return d.kind === 'none' ? null : d;
}

// ── Settings ──
const engineLine = d => d.kind === 'chrome'
  ? (d.state === 'ready' ? t('Uses the AI built into this browser, on this device.') : t('Uses the AI built into this browser, on this device. The browser downloads its model the first time and keeps it.'))
  : d.kind === 'webllm'
    ? (d.state === 'ready' ? t('ClassMap’s helper model is on this device (about {} GB).', (MODEL_MB / 1000).toLocaleString(getLang())) : t('Downloads ClassMap’s helper model once (about {} GB) from classmap.dev, then works offline. Wi-Fi is best.', (MODEL_MB / 1000).toLocaleString(getLang())))
    : t('This browser can’t run the helper on this device. It needs a browser with built-in AI, like Chrome, or a graphics chip it can use (WebGPU), as in recent Chrome or Edge on a computer, or Safari on a recent iPad.');
export async function aiSettingsDialog() {
  const s = aiSettings();
  const body = el('div', { class: 'sl-dialog-col sl-ai-set' });
  body.innerHTML = `<button type="button" class="sl-ai-switch" role="switch" aria-checked="${s.on}"><span class="sl-ai-knob" aria-hidden="true"></span><b>${esc(t('Use the AI helper'))}</b></button>
    <p class="sl-hint-line">${esc(t('Optional. It writes and rewrites slide text, speaker notes, questions and themes when you ask. You see every change first, and Undo takes it back.'))}</p>
    <div class="sl-ai-more" ${s.on ? '' : 'hidden'}>
      <p class="sl-ai-engine" role="status">${esc(t('Checking this browser…'))}</p>
      <div class="sl-ai-progress" hidden><progress max="1" value="0"></progress><span></span></div>
      <div class="sl-ai-btns"><button type="button" class="sl-btn sl-btn-primary sl-ai-get" hidden></button><button type="button" class="sl-btn sl-btn-ghost sl-ai-del" hidden>${esc(t('Delete the helper model'))}</button></div>
      <label class="sl-field"><span>${esc(t('Standing instructions (used every time)'))}</span><textarea class="sl-ai-instr" rows="3" maxlength="1000" placeholder="${esc(t('For example: My class is 4th grade. Keep sentences short. Use American spelling.'))}"></textarea></label>
    </div>
    <p class="sl-ai-privacy">${esc(t('Everything runs on this device: nothing you write is sent anywhere. The only thing downloaded is the model itself.'))} <a href="/privacy/#ai-helper" target="_blank" rel="noopener">${esc(t('Privacy'))}</a></p>`;
  $('.sl-ai-instr', body).value = s.instr;
  const more = $('.sl-ai-more', body), sw = $('.sl-ai-switch', body), line = $('.sl-ai-engine', body);
  const get = $('.sl-ai-get', body), del = $('.sl-ai-del', body), prog = $('.sl-ai-progress', body);
  let busy = false;
  const paint = async (fresh = false) => {
    const d = await detect(fresh);
    line.textContent = engineLine(d);
    get.hidden = !(d.state === 'download' || d.state === 'downloading') || busy;
    get.textContent = d.kind === 'chrome' ? t('Set up') : t('Download the helper (about {} GB)', (MODEL_MB / 1000).toLocaleString(getLang()));
    del.hidden = !(d.kind === 'webllm' && d.state === 'ready') || busy;
    return d;
  };
  sw.addEventListener('click', async () => {
    const on = sw.getAttribute('aria-checked') !== 'true';
    sw.setAttribute('aria-checked', String(on));
    saveAISettings({ on });
    more.hidden = !on;
    if (on) paint();
  });
  get.addEventListener('click', async () => {
    busy = true; get.hidden = true; prog.hidden = false;
    const bar = $('progress', prog), pct = $('span', prog);
    try {
      await prepare((p, text) => { bar.value = p; pct.textContent = Math.round(p * 100) + '%'; if (text) bar.title = text; });
      toast(t('The AI helper is ready.'));
    } catch (e) {
      toast(/space|quota/i.test(String(e)) ? t('Not enough space on this device for the helper model.') : t('The download stopped. Check the connection and try again.'), 5000);
    }
    busy = false; prog.hidden = true;
    paint(true);
  });
  del.addEventListener('click', async () => {
    if (!await confirmBox(t('Delete the helper model?'), t('It frees about {} GB on this device. You can download it again any time.', (MODEL_MB / 1000).toLocaleString(getLang())), { ok: t('Delete'), danger: true })) return;
    try { await deleteModel(); toast(t('Helper model deleted from this device.')); } catch { toast(t('Couldn’t delete it. Try again.')); }
    paint(true);
  });
  if (s.on) paint();
  await openDialog({ title: t('AI helper'), body, className: 'sl-ai-dialog', actions: [{ label: t('Done'), kind: 'primary', onClick: () => { saveAISettings({ instr: $('.sl-ai-instr', body).value.trim() }); } }] });
  saveAISettings({ instr: $('.sl-ai-instr', body).value.trim() });
}

// ── "The helper is working…": Stop gives up waiting (the deck is never touched meanwhile) ──
export class Stopped extends Error {}
export async function busy(label, fn) {
  let ov = null, done = false;
  const dlg = openDialog({
    title: t('AI helper'), className: 'sl-ai-busy-dialog',
    body: `<p class="sl-ai-busy-line" role="status">${esc(label)}</p><div class="sl-ai-spin" aria-hidden="true"><span></span></div>`,
    actions: [{ label: t('Stop'), value: 'stop' }], onOpen: o => { ov = o; },
  }).then(() => { if (!done) throw new Stopped(); });
  const step = s => { const p = ov && $('.sl-ai-busy-line', ov); if (p) p.textContent = s; };
  try { return await Promise.race([fn(step), dlg]); }
  finally { done = true; if (ov?.isConnected) $('.sl-dialog-x', ov).click(); }
}
// Run a task: get the model ready first (opening the settings if it isn't downloaded), say what went wrong
export async function run(label, fn) {
  const d = await detect();
  if (d.kind === 'none') { toast(t('This browser can’t run the AI helper.')); return null; }
  if (d.state !== 'ready') { toast(t('Download the AI helper first.')); await aiSettingsDialog(); if ((await detect()).state !== 'ready') return null; }
  try {
    return await busy(label, async step => { await prepare(); return fn(step); });
  } catch (e) {
    if (!(e instanceof Stopped)) { console.warn('AI helper:', e); toast(t('The AI helper couldn’t do that this time. Try again, or ask a different way.'), 4500); }
    return null;
  }
}

// ── The preview: every change, ticked; Apply makes the ticked ones (one Undo step) ──
const plain = s => String(s || '').replace(/\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\([^)]*\)/g, (m, a, b, c) => a || b || c);
const linesHTML = doc => docLines(doc).map(l => `<span class="k-${l.kind}">${l.kind === 'li' ? '• ' : ''}${esc(plain(l.text))}</span>`).join('');
export async function previewChanges(deck, p) {
  const num = id => deck.slides.findIndex(s => s.id === id) + 1;
  const body = el('div', { class: 'sl-dialog-col sl-ai-preview' });
  const anyText = p.changes.some(c => c.written);
  body.innerHTML = `${p.reply ? `<p class="sl-ai-reply">${esc(p.reply)}</p>` : ''}
    ${p.changes.length ? `<p class="sl-hint-line">${esc(p.copy ? t('These changes go into a copy of the deck. This deck stays as it is.') : t('Untick anything you don’t want. Undo takes all of it back.'))}</p>` : ''}
    <ul class="sl-ai-changes"></ul>
    ${anyText ? `<p class="sl-ai-check" role="note">${esc(CHECK_FACTS())}</p>` : ''}`;
  const ul = $('.sl-ai-changes', body);
  p.changes.forEach((c, i) => {
    const li = el('li', { class: 'sl-ai-change' });
    let head = '', detail = '';
    const s = deck.slides.find(x => x.id === c.slide);
    if (c.op === 'rewrite' && c.field === 'doc') { head = t('Slide {}: text', num(c.slide)); detail = `<div class="sl-ai-ba"><div class="sl-ai-before"><small>${esc(t('Now'))}</small>${linesHTML(c.before)}</div><div class="sl-ai-after"><small>${esc(t('New'))}</small>${linesHTML(c.value)}</div></div>`; }
    if (c.op === 'rewrite' && c.field === 'notes') { head = t('Slide {}: speaker notes', num(c.slide)); detail = `<div class="sl-ai-ba"><div class="sl-ai-before"><small>${esc(t('Now'))}</small><span>${esc(c.before || t('(none)'))}</span></div><div class="sl-ai-after"><small>${esc(t('New'))}</small><span>${esc(c.value || t('(none)'))}</span></div></div>`; }
    if (c.op === 'rewrite' && c.field === 'alt') { head = t('Slide {}: alt text', num(c.slide)); detail = `<div class="sl-ai-ba"><div class="sl-ai-before"><small>${esc(t('Now'))}</small><span>${esc(c.before || t('(none)'))}</span></div><div class="sl-ai-after"><small>${esc(t('New'))}</small><span>${esc(c.value)}</span></div></div>`; }
    if (c.op === 'add-slide') head = c.after ? t('A new slide after slide {}', num(c.after)) : t('A new slide at the end');
    if (c.op === 'layout') head = t('Slide {}: layout “{}”', num(c.slide), t(LAYOUTS.find(l => l.id === c.layout)?.name || ''));
    if (c.op === 'theme') head = c.theme === 'custom' ? t('Theme: {}', c.custom?.name || t('Custom')) : t('Theme: {}', t(THEMES.find(x => x.id === c.theme)?.name || ''));
    li.innerHTML = `<label class="sl-ai-tick"><input type="checkbox" checked data-i="${i}"><b>${esc(head)}</b></label>${detail}<div class="sl-ai-pic"></div>`;
    // a picture of how it will look
    const pic = $('.sl-ai-pic', li);
    if (c.op === 'add-slide') pic.append(thumb(deck, c.slide, 240, 135));
    if (c.op === 'layout' && s) { const x = structuredClone(s); delete x.free; applyLayout(x, c.layout); pic.append(thumb(deck, x, 240, 135)); }
    if (c.op === 'theme') { const d2 = { ...deck, theme: c.theme, customTheme: c.custom }; pic.append(thumb(d2, deck.slides.find(x => x.id === p.slide) || deck.slides[0], 240, 135)); }
    ul.append(li);
  });
  let picked = null;
  await openDialog({
    title: p.title || t('AI helper'), body, className: 'sl-wide-dialog sl-ai-preview-dialog',
    actions: p.changes.length
      ? [{ label: t('Discard'), value: null }, { label: p.copy ? t('Make the copy') : t('Apply'), kind: 'primary', className: 'sl-ai-apply', onClick: () => { picked = $$('input[data-i]', body).filter(x => x.checked).map(x => p.changes[+x.dataset.i]); if (!picked.length) return false; } }]
      : [{ label: t('OK'), kind: 'primary', value: null }],
  });
  return picked;
}

// ── The helper's menu in the editor ──
// ctx: { deck, slide, block (selected), after (id to add slides after), apply(changes, p), applyCopy(changes, p), goTo(id), anchor }
export async function aiMenu(ctx) {
  const d = await detect();
  const { deck, slide, block } = ctx;
  const texts = block && block.doc ? [block] : textBlocks(slide);
  const lang = guessLang(texts.map(b => docLines(b.doc).map(l => l.text).join(' ')).join(' '), getLang());
  const W = t('Writing'), S = t('This slide'), X = t('Teaching extras'), D = t('The deck'), P = t('Pictures'), H = t('AI helper');
  const items = [
    ...WRITING.filter(w => w[0] !== 'translate').map(([v, l]) => ({ label: t(l) + (v === 'level' ? '…' : ''), value: 'w:' + v, group: W, hidden: !texts.length })),
    { label: lang === 'es' ? t('Translate into English') : t('Translate into Spanish'), value: 'w:translate', group: W, keys: 'translate spanish english español inglés traducir', hidden: !texts.length },
    { label: t('New words for this slide'), value: 'regen', group: S, keys: 'regenerate rewrite', hidden: !textBlocks(slide).length },
    { label: t('Say what to change…'), value: 'say', group: S, keys: 'timeline split layout two slides' },
    { label: t('Speaker notes for this slide'), value: 'notes1', group: X },
    { label: t('Speaker notes for every slide'), value: 'notes', group: X },
    { label: t('Review questions'), value: 'questions', group: X, keys: 'quiz' },
    { label: t('Vocabulary cards'), value: 'vocab', group: X, keys: 'flashcards words' },
    { label: t('Exit ticket'), value: 'exit', group: X },
    { label: t('Student version (a copy)'), value: 'student', group: X },
    { label: t('Describe a style…'), value: 'style', group: D, keys: 'theme colours colors fonts look' },
    { label: t('Review the deck'), value: 'review', group: D, keys: 'clarity order check' },
    { label: t('Alt text for this picture'), value: 'alt', group: P, hidden: !(d.images && block?.type === 'image') },
    { label: t('Slides from a screenshot…'), value: 'shot', group: P, keys: 'image read text photo', hidden: !d.images },
    { label: t('AI helper settings…'), value: 'settings', group: H },
  ];
  const v = await palette(ctx.anchor, items, { placeholder: t('Ask the AI helper') });
  if (!v) return;
  await doAction(ctx, v, { texts, lang });
}
export async function doAction(ctx, v, { texts, lang } = {}) {
  const { deck, slide } = ctx;
  texts ||= textBlocks(slide);
  let p = null;
  if (v === 'settings') { await aiSettingsDialog(); return; }
  if (v.startsWith('w:')) {
    const action = v.slice(2);
    let grade = '3-5';
    if (action === 'level') { grade = await menu(ctx.anchor, GRADES.map(([g, l]) => ({ label: t('Grade {}', l), value: g }))); if (!grade) return; }
    const to = lang === 'es' ? 'en' : 'es';
    p = await run(t('Rewriting…'), () => writingProposal(deck, slide, texts, action, { lang: to, grade }));
  }
  if (v === 'regen') p = await run(t('Writing new words…'), () => regenerate(deck, slide));
  if (v === 'say') {
    const req = await promptBox(t('Say what to change'), '', { label: t('For example: make this a timeline, or split into two slides'), ok: t('Go') });
    if (!req) return;
    p = await run(t('Working on it…'), () => sayIt(deck, slide, req));
  }
  if (v === 'style') {
    const req = await promptBox(t('Describe a style'), '', { label: t('For example: calm ocean colours with a friendly font'), ok: t('Go') });
    if (!req) return;
    p = await run(t('Choosing colours and fonts…'), () => describeStyle(deck, req));
    if (p) p.slide = slide.id;
  }
  const n = deck.slides.length;
  if (v === 'notes1') p = await run(t('Writing speaker notes…'), () => speakerNotes(deck, [slide]));
  if (v === 'notes') p = await run(t('Writing speaker notes…'), step => speakerNotes(deck, deck.slides, (i) => step(t('Writing speaker notes: slide {} of {}…', i + 1, n))));
  if (v === 'questions') p = await run(t('Writing review questions…'), () => reviewQuestions(deck, ctx.after));
  if (v === 'vocab') p = await run(t('Picking the key words…'), () => vocabCards(deck, ctx.after));
  if (v === 'exit') p = await run(t('Writing an exit ticket…'), () => exitTicket(deck, ctx.after));
  if (v === 'student') p = await run(t('Writing the student version…'), step => studentVersion(deck, (i, all) => step(t('Writing the student version: slide {} of {}…', i + 1, all))));
  if (v === 'alt' && ctx.block?.type === 'image') {
    const a = await getAsset(ctx.block.asset).catch(() => null);
    if (!a) { toast(t('Couldn’t read that picture.')); return; }
    p = await run(t('Looking at the picture…'), () => altText(deck, slide, ctx.block, a.blob));
  }
  if (v === 'shot') {
    const [f] = await pickFile({ accept: 'image/*' });
    if (!f) return;
    p = await run(t('Reading the screenshot…'), () => readScreenshot(deck, ctx.after, f));
  }
  if (v === 'review') {
    const found = await run(t('Reading the deck…'), () => reviewDeck(deck));
    if (!found) return;
    const r = await reviewDialog(deck, found);
    if (r?.go) ctx.goTo(r.go);
    if (r?.fix) { ctx.goTo(r.fix.slide); const s = deck.slides.find(x => x.id === r.fix.slide); if (s) await doAction({ ...ctx, slide: s, block: null, after: s.id }, 'w:' + r.fix.action); }
    return;
  }
  if (!p) return;
  const picked = await previewChanges(deck, p);
  if (!picked?.length) return;
  if (p.copy) ctx.applyCopy(picked, p); else ctx.apply(picked, p);
}

// ── Deck review: what the helper noticed, with a fix where there is one ──
const KIND = { clarity: 'Clarity', order: 'Order', text: 'Too much text' };
async function reviewDialog(deck, found) {
  const body = el('div', { class: 'sl-dialog-col sl-ai-review' });
  body.innerHTML = found.length
    ? `<ul class="sl-ai-findings">${found.map((f, i) => `<li><b>${esc(t('Slide {}', f.n))} · ${esc(t(KIND[f.kind]))}</b><span>${esc(f.note)}</span>
        <span class="sl-ai-fbtns"><button type="button" class="sl-btn sl-btn-ghost" data-go="${i}">${esc(t('Go to slide'))}</button>${f.kind !== 'order' ? `<button type="button" class="sl-btn sl-btn-ghost" data-fix="${i}">${esc(f.kind === 'text' ? t('Make it shorter') : t('Improve the writing'))}</button>` : ''}</span></li>`).join('')}</ul>
       <p class="sl-hint-line">${esc(t('Suggestions only: nothing has changed.'))}</p>`
    : `<p>${esc(t('The helper didn’t find problems. Still read it through before you teach.'))}</p>`;
  let out = null;
  body.addEventListener('click', e => {
    const g = e.target.closest('[data-go]'), f = e.target.closest('[data-fix]');
    if (g) out = { go: found[+g.dataset.go].slide };
    if (f) { const x = found[+f.dataset.fix]; out = { fix: { slide: x.slide, action: x.kind === 'text' ? 'shorter' : 'improve' } }; }
    if (g || f) $('.sl-dialog-x', body.closest('.sl-overlay')).click();
  });
  await openDialog({ title: t('Deck review'), body, className: 'sl-wide-dialog', actions: [{ label: t('Close'), kind: 'primary', value: null }] });
  return out;
}

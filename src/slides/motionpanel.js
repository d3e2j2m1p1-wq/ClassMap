// ═══════════════════════════════════════════════
//  ClassMap Slides: the Animate panel (beside the slide, like Comments).
//    How the slide comes in: transition, speed, a sound, "use on every slide"; moving on by itself;
//    a music loop. What moves on the slide: entrance, emphasis and exit effects in order, each
//    on a click, with the one before or after it; text one paragraph at a time; a sound with any of them.
//    Preview plays it all here, the way it will look when presenting.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { el, esc, $, $$ } from './ui.js';
import { docText, FORMATS, fmtOf } from './model.js';
import { renderSlide, fitText } from './render.js';
import { ENTRANCES, EMPHASES, EXITS, TRANSITIONS, SPEEDS, STARTS, ADVANCE, EFFECTS, motionRuntime } from './motion.js';
import { pickSound, soundTitle, playSound, playMusic, stopAllSounds } from './sounds.js';

const uid = () => Math.random().toString(36).slice(2, 12);
const KIND = { in: 'Entrance', em: 'Emphasis', out: 'Exit' };
const NAMES = { sticky: 'Sticky note', connector: 'Connector', image: 'Picture', video: 'Video', table: 'Table', chart: 'Chart', diagram: 'Diagram', drawing: 'Drawing', icon: 'Icon', embed: 'Embed', button: 'Button',
  sources: 'Sources', toggle: 'Toggle', tabs: 'Tabs', card: 'Card', shape: 'Shape', timer: 'Timer', picker: 'Name picker', seating: 'Seating chart', tally: 'Tally',
  gameboard: 'Game board', flashcards: 'Flashcards', text: 'Text' };
const TEXTY = new Set(['text', 'card', 'toggle', 'shape']);
const opts = (list, v) => list.map(([k, l]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t(l))}</option>`).join('');
const SND = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9a4 4 0 0 1 0 6"/></svg>';
const UP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
const DOWN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const DEL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>';

// A short name for a block: the first words of text, or what it is
const SHAPE_NAMES = { rect: 'Rectangle', roundRect: 'Rounded rectangle', ellipse: 'Circle', triangle: 'Triangle', diamond: 'Diamond', pentagon: 'Pentagon', hexagon: 'Hexagon', octagon: 'Octagon', parallelogram: 'Parallelogram', trapezoid: 'Trapezoid', star5: 'Star', star4: 'Four-point star', star6: 'Six-point star', burst: 'Burst', heart: 'Heart', plus: 'Plus', ring: 'Ring', frame: 'Frame', speech: 'Speech bubble', thought: 'Thought bubble', cloud: 'Cloud', banner: 'Banner', tag: 'Tag', rightArrow: 'Arrow', leftArrow: 'Arrow left', upArrow: 'Arrow up', downArrow: 'Arrow down', doubleArrow: 'Two-way arrow', chevron: 'Chevron', line: 'Line' };
export function blockLabel(b) {
  if (b.name) return b.name;   // Slides 12: a name given in Layers
  if (b.type === 'shape' && !b.doc?.content?.some(n => n.content?.length)) return t(SHAPE_NAMES[b.shape] || 'Shape');
  const doc = b.doc || (b.type === 'toggle' ? null : null);   // (sticky notes too: their words name them)
  let words = doc ? docText(doc).split('\n')[0] : b.type === 'toggle' ? b.title : b.type === 'button' ? b.label : '';
  words = (words || '').trim();
  const what = t(NAMES[b.type] || 'Block');
  if (b.type === 'image' && b.alt) words = b.alt;
  return words ? (words.length > 34 ? words.slice(0, 33) + '…' : words) : what;
}
const fxName = a => t((EFFECTS[a.kind].find(([k]) => k === a.fx) || ['', a.fx])[1]);

export function paintMotion(box, slide, { selectedId = '' } = {}) {
  const tr = slide.transition || { kind: 'none', speed: 'normal' };
  const anims = slide.anims || [];
  const blocks = slide.blocks;
  const addFor = blocks.some(b => b.id === box.dataset.pick) ? box.dataset.pick : blocks.some(b => b.id === selectedId) ? selectedId : blocks[0]?.id || '';
  box.dataset.pick = addFor;
  const m = slide.music;
  box.innerHTML = `
    <div class="sl-mo-head"><h3>${esc(t('Animate'))}</h3><button type="button" class="sl-btn sl-btn-primary sl-mo-preview" data-a="preview">${PLAY}<span>${esc(t('Preview'))}</span></button></div>
    <section class="sl-mo-sec">
      <h4>${esc(t('How this slide comes in'))}</h4>
      <label class="sl-field"><span>${esc(t('Transition'))}</span><select data-f="tr-kind">${opts(TRANSITIONS, tr.kind)}</select></label>
      <div class="sl-mo-row">
        <label class="sl-field sl-mo-small"><span>${esc(t('Speed'))}</span><select data-f="tr-speed" ${tr.kind === 'none' ? 'disabled' : ''}>${opts(SPEEDS, tr.speed)}</select></label>
        <button type="button" class="sl-mo-snd" data-a="tr-sound" aria-label="${esc(t('Transition sound: {}', tr.sound ? soundTitle(tr.sound) : t('None')))}">${SND}<span>${esc(tr.sound ? soundTitle(tr.sound) : t('Sound'))}</span></button>
      </div>
      ${tr.kind === 'morph' ? `<p class="sl-mo-tip">${esc(t('Magic Move slides the parts this slide shares with the one before into their new places. Duplicate a slide, then move or resize things on the copy.'))}</p>` : ''}
      <button type="button" class="sl-link-btn" data-a="tr-all">${esc(t('Use this transition on every slide'))}</button>
      <label class="sl-field"><span>${esc(t('Next slide'))}</span><select data-f="advance">${[...new Set([...ADVANCE, slide.advance || 0])].sort((a, b) => a - b).map(s => `<option value="${s}"${(slide.advance || 0) === s ? ' selected' : ''}>${esc(s ? t('By itself after {} seconds', s) : t('On a click'))}</option>`).join('')}</select></label>
      <div class="sl-mo-music">
        <span class="sl-mo-label">${esc(t('Music'))}</span>
        <button type="button" class="sl-mo-snd" data-a="music">${SND}<span>${esc(m ? soundTitle(m.id) : t('No music'))}</span></button>
        ${m ? `<label class="sl-mo-vol"><span class="sl-sr">${esc(t('Volume'))}</span><input type="range" min="5" max="100" step="5" value="${Math.round((m.vol || 0.6) * 100)}" data-f="vol" aria-label="${esc(t('Volume'))}"></label>
        <label class="sl-mo-check"><input type="checkbox" data-f="carry" ${m.carry ? 'checked' : ''}><span>${esc(t('Keep playing on the next slides'))}</span></label>` : ''}
      </div>
    </section>
    <section class="sl-mo-sec">
      <h4>${esc(t('What moves on this slide'))}</h4>
      ${blocks.length ? `<div class="sl-mo-add">
        <label class="sl-field"><span>${esc(t('Part of the slide'))}</span><select data-f="pick">${blocks.map(b => `<option value="${esc(b.id)}"${b.id === addFor ? ' selected' : ''}>${esc(blockLabel(b))}</option>`).join('')}</select></label>
        <div class="sl-mo-addbtns" role="group" aria-label="${esc(t('Add an effect'))}">
          <button type="button" class="sl-btn sl-btn-ghost" data-add="in">+ ${esc(t('Entrance'))}</button>
          <button type="button" class="sl-btn sl-btn-ghost" data-add="em">+ ${esc(t('Emphasis'))}</button>
          <button type="button" class="sl-btn sl-btn-ghost" data-add="out">+ ${esc(t('Exit'))}</button>
        </div>
      </div>
      <button type="button" class="sl-link-btn" data-a="build">${esc(t('Bring everything in one click at a time'))}</button>` : ''}
      ${anims.length ? `<ol class="sl-mo-list">${anims.map((a, n) => {
        const b = blocks.find(x => x.id === a.block);
        const list = EFFECTS[a.kind];
        return `<li class="sl-mo-item k-${a.kind}" data-id="${esc(a.id)}">
          <div class="sl-mo-top"><b class="sl-mo-n">${n + 1}</b><span class="sl-mo-what"><em>${esc(t(KIND[a.kind]))}</em> ${esc(b ? blockLabel(b) : '')}</span>
            <button type="button" class="sl-icon-btn" data-m="up" aria-label="${esc(t('Earlier'))}" title="${esc(t('Earlier'))}" ${n ? '' : 'disabled'}>${UP}</button>
            <button type="button" class="sl-icon-btn" data-m="down" aria-label="${esc(t('Later'))}" title="${esc(t('Later'))}" ${n < anims.length - 1 ? '' : 'disabled'}>${DOWN}</button>
            <button type="button" class="sl-icon-btn" data-m="del" aria-label="${esc(t('Remove this effect'))}" title="${esc(t('Remove this effect'))}">${DEL}</button></div>
          <div class="sl-mo-grid">
            <label class="sl-field"><span>${esc(t('Effect'))}</span><select data-k="fx">${opts(list, a.fx)}</select></label>
            <label class="sl-field"><span>${esc(t('Starts'))}</span><select data-k="start">${opts(STARTS, a.start)}</select></label>
            <label class="sl-field"><span>${esc(t('Speed'))}</span><select data-k="speed">${opts(SPEEDS, a.speed)}</select></label>
            <button type="button" class="sl-mo-snd" data-m="sound" aria-label="${esc(t('Sound: {}', a.sound ? soundTitle(a.sound) : t('None')))}">${SND}<span>${esc(a.sound ? soundTitle(a.sound) : t('Sound'))}</span></button>
          </div>
          ${a.kind !== 'em' && b && TEXTY.has(b.type) ? `<label class="sl-mo-check"><input type="checkbox" data-k="by" ${a.by === 'para' ? 'checked' : ''}><span>${esc(t('One paragraph at a time'))}</span></label>` : ''}
        </li>`;
      }).join('')}</ol>` : `<p class="sl-mo-empty">${esc(t('Nothing moves on this slide yet. Pick a part of the slide, then add an entrance, an emphasis or an exit.'))}</p>`}
    </section>`;
}

// Numbers on the blocks while the panel is open: the order they move in
export function paintBadges(stage, slide, on) {
  $$('[data-anim-n]', stage).forEach(e => delete e.dataset.animN);
  stage.classList.toggle('motion-on', !!on);
  if (!on) return;
  const nums = new Map();
  (slide.anims || []).forEach((a, n) => nums.set(a.block, [...(nums.get(a.block) || []), n + 1]));
  nums.forEach((ns, id) => { const e = $(`.sl-slide [data-id="${CSS.escape(id)}"]`, stage); if (e) e.dataset.animN = ns.join(' · '); });
}

// change(fn): fn(slide) as one Undo step, then the panel redraws. getDeck / getSlide: what's open.
export function wireMotion(box, { getDeck, getSlide, change }) {
  const anim = id => (getSlide().anims || []).find(a => a.id === id);
  box.addEventListener('change', e => {
    const f = e.target.dataset.f, k = e.target.dataset.k, v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (f === 'pick') { box.dataset.pick = v; return; }
    if (f === 'tr-kind') return change(s => { if (v === 'none' && !s.transition?.sound) delete s.transition; else s.transition = { speed: 'normal', ...s.transition, kind: v }; });
    if (f === 'tr-speed') return change(s => { s.transition = { ...s.transition, speed: v }; });
    if (f === 'advance') return change(s => { if (+v) s.advance = +v; else delete s.advance; });
    if (f === 'vol') return change(s => { if (s.music) s.music.vol = Math.max(0.05, +v / 100); });
    if (f === 'carry') return change(s => { if (s.music) { if (v) s.music.carry = true; else delete s.music.carry; } });
    if (k) {
      const id = e.target.closest('[data-id]')?.dataset.id;
      return change(s => {
        const a = (s.anims || []).find(x => x.id === id);
        if (!a) return;
        if (k === 'by') { if (v) a.by = 'para'; else delete a.by; } else a[k] = v;
      });
    }
  });
  box.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    const s = getSlide();
    const add = b.dataset.add;
    if (add) {
      const block = box.dataset.pick || s.blocks[0]?.id;
      if (!block) return;
      const fx = { in: 'rise', em: 'pulse', out: 'fade' }[add];
      const first = !(s.anims || []).length;
      return change(x => { (x.anims ||= []).push({ id: uid(), block, kind: add, fx, start: first && add === 'in' ? 'click' : 'click', speed: 'normal' }); });
    }
    const m = b.dataset.m, id = b.closest('[data-id]')?.dataset.id;
    if (m === 'up' || m === 'down') return change(x => { const a = x.anims, i = a.findIndex(y => y.id === id), j = i + (m === 'up' ? -1 : 1); if (i < 0 || j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; });
    if (m === 'del') return change(x => { x.anims = x.anims.filter(y => y.id !== id); if (!x.anims.length) delete x.anims; });
    if (m === 'sound') {
      const cur = anim(id)?.sound || '';
      const r = await pickSound({ kind: 'sfx', value: cur });
      if (r === null) return;
      return change(x => { const a = (x.anims || []).find(y => y.id === id); if (!a) return; if (r) a.sound = r; else delete a.sound; });
    }
    const a = b.dataset.a;
    if (a === 'tr-sound') {
      const r = await pickSound({ kind: 'sfx', value: s.transition?.sound || '' });
      if (r === null) return;
      return change(x => {
        if (r) x.transition = { kind: 'none', speed: 'normal', ...x.transition, sound: r };
        else if (x.transition) { delete x.transition.sound; if (x.transition.kind === 'none') delete x.transition; }
      });
    }
    if (a === 'tr-all') {
      const tr = s.transition ? { ...s.transition } : null;
      return change(() => { getDeck().slides.forEach(sl => { if (tr) sl.transition = { ...tr }; else delete sl.transition; }); }, t('This transition is on every slide now'));
    }
    if (a === 'music') {
      const r = await pickSound({ kind: 'music', value: s.music?.id || '' });
      if (r === null) return;
      return change(x => { if (r) x.music = { vol: 0.6, ...x.music, id: r }; else delete x.music; });
    }
    if (a === 'build') return change(x => {
      const have = new Set((x.anims || []).filter(y => y.kind === 'in').map(y => y.block));
      const list = (x.anims ||= []);
      x.blocks.forEach((bl, n) => {
        if (have.has(bl.id)) return;
        const many = TEXTY.has(bl.type) && bl.doc && docText(bl.doc).split('\n').filter(Boolean).length > 1;
        list.push({ id: uid(), block: bl.id, kind: 'in', fx: n === 0 ? 'fade' : 'rise', start: n === 0 ? 'with' : 'click', speed: 'normal', ...(many ? { by: 'para' } : {}) });
      });
      if (!list.length) delete x.anims;
    });
    if (a === 'preview') preview(getDeck(), getSlide());
  });
}

// Preview: the slide comes in (from the one before, with its transition) and plays every step
export function preview(deck, slide) {
  const M = motionRuntime();
  const f = fmtOf(deck);
  const i = deck.slides.indexOf(slide);
  const ov = el('div', { class: 'sl-overlay sl-mo-prev', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('Preview') });
  ov.innerHTML = `<div class="sl-mo-prev-box"><div class="sl-mo-prev-stage"></div>
    <div class="sl-mo-prev-bar"><span class="sl-mo-prev-n" aria-live="polite"></span><button type="button" class="sl-btn sl-btn-ghost" data-p="again">${esc(t('Play again'))}</button><button type="button" class="sl-btn sl-btn-primary" data-p="close">${esc(t('Close'))}</button></div></div>`;
  document.body.append(ov);
  const stage = $('.sl-mo-prev-stage', ov);
  const k = Math.min((innerWidth * 0.8) / f.w, (innerHeight * 0.7) / f.h);
  stage.style.width = f.w * k + 'px';
  stage.style.height = (f.fixed ? f.h : f.h) * k + 'px';
  let timers = [], run = null, alive = true;
  const wrapOf = sl => {
    const w = el('div', { class: 'sl-pwrap' });
    const s = renderSlide(deck, sl);
    s.style.transform = `scale(${k})`;
    w.append(s);
    stage.append(w);
    fitText(s);
    return { w, s };
  };
  const wait = ms => new Promise(r => timers.push(setTimeout(r, ms)));
  const go = async () => {
    timers.forEach(clearTimeout); timers = []; run?.finish(); stopAllSounds();
    stage.innerHTML = '';
    const tr = slide.transition;
    const before = i > 0 && tr && tr.kind !== 'none' ? wrapOf(deck.slides[i - 1]) : null;
    const now = wrapOf(slide);
    const groups = M.plan(now.s, slide.anims);
    M.reset(groups, 0);
    const n = $('.sl-mo-prev-n', ov);
    n.textContent = '';
    if (slide.music) playMusic(slide.music.id, { volume: slide.music.vol || 0.6 });
    if (before) {
      await wait(500);
      if (tr.sound) playSound(tr.sound);
      run = M.transition(stage, before.w, now.w, tr.kind, { speed: tr.speed, k });
      await run.done;
      before.w.remove();
    }
    for (let g = 0; g < groups.length && alive; g++) {
      await wait(groups[g].auto ? 150 : 700);
      if (!alive) return;
      n.textContent = t('Click {} of {}', g + 1, groups.length);
      run = M.play(groups[g], { sound: id => playSound(id) });
      await run.done;
    }
  };
  const close = () => { alive = false; timers.forEach(clearTimeout); run?.finish(); stopAllSounds(); ov.remove(); removeEventListener('keydown', key, true); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  addEventListener('keydown', key, true);
  ov.addEventListener('click', e => { const p = e.target.closest('[data-p]')?.dataset.p; if (p === 'close') close(); if (p === 'again') go(); if (e.target === ov) close(); });
  $('[data-p="close"]', ov).focus();
  go();
  return { close };
}

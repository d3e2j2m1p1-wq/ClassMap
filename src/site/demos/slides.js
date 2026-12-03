// ═══════════════════════════════════════════════
//  Slides, in small: the editor with three slides (a title, a quick poll, the name picker),
//  ink colours for the title, "+ Slide", and Present with arrows. Nothing is saved.
// ═══════════════════════════════════════════════
import { lang, onLang } from '../shell.js';

const NAMES = ['Ava', 'Liam', 'Mia', 'Noah', 'Zoe', 'Leo', 'Grace', 'Owen'];
const T = {
  en: { deck: 'Sample deck', present: 'Present', slide: 'Slide', text: 'Text', welcome: 'Welcome!', today: 'Today: three quick ideas', q: 'Which one is a planet?', opts: ['Mars', 'Moon', 'Sun'], right: 'Correct!', wrong: 'Close. Try again.', next: "Who's next?", spin: 'Spin', ph: 'Title', untitled: 'Untitled slide', nextB: 'Next slide', prevB: 'Previous slide', end: 'End', inks: ['Ink', 'Teal', 'Coral', 'Amber', 'Green'] },
  es: { deck: 'Presentación de ejemplo', present: 'Presentar', slide: 'Diapositiva', text: 'Texto', welcome: '¡Bienvenidos!', today: 'Hoy: tres ideas rápidas', q: '¿Cuál es un planeta?', opts: ['Marte', 'Luna', 'Sol'], right: '¡Correcto!', wrong: 'Casi. Prueba otra vez.', next: '¿Quién sigue?', spin: 'Girar', ph: 'Título', untitled: 'Diapositiva sin título', nextB: 'Siguiente', prevB: 'Anterior', end: 'Terminar', inks: ['Tinta', 'Verde azulado', 'Coral', 'Ámbar', 'Verde'] },
};
const INKS = ['#2B1D1A', 'var(--accent)', '#D93F4C', '#B86E0C', '#1C8C5E'];

export function mountSlides(root) {
  let i = 0, kinds = ['title', 'poll', 'picker'], inks = [null, null, null], answer = null, pick = 0, landed = false, spinning = false, presenting = false, timer = 0;
  root.classList.add('dm', 'dm-slides');

  const title = (k, t) => ({ title: t.welcome, poll: t.q, picker: t.next, blank: t.untitled })[k];
  function slideHTML(k, idx, t, big) {
    const ink = inks[idx] ? `style="color:${inks[idx]}"` : '';
    if (k === 'title') return `<div class="dsl-in title"><b ${ink}>${t.welcome}</b><span>${t.today}</span><p><i></i><i></i><i></i></p></div>`;
    if (k === 'poll') return `<div class="dsl-in poll"><b ${ink}>${t.q}</b><div>${t.opts.map((o, j) => `<button type="button" data-ans="${j}" class="${answer === j ? (j === 0 ? 'ok' : 'no') : ''}">${o}</button>`).join('')}</div><em>${answer === null ? '' : answer === 0 ? t.right : t.wrong}</em></div>`;
    if (k === 'picker') return `<div class="dsl-in picker"><small ${ink}>${t.next}</small><b class="${landed ? 'landed' : ''}">${NAMES[pick]}</b><button type="button" data-act="spin">${t.spin}</button></div>`;
    return `<div class="dsl-in blank"><span>${t.ph}</span></div>`;
  }
  function render() {
    const t = T[lang()], k = kinds[i];
    root.innerHTML = `
      <div class="dsl-top"><img src="/art/wren.webp" width="804" height="728" alt=""><b>Slides</b><i aria-hidden="true">‹</i><span>${t.deck}</span>
        <button type="button" class="dsl-present" data-act="present"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4l14 8-14 8z"/></svg>${t.present}</button></div>
      <div class="dsl-tools"><button type="button" data-act="add"><b>+</b>${t.slide}</button><span aria-hidden="true"><b>T</b>${t.text}</span><i></i>
        ${INKS.map((c, j) => `<button type="button" class="dsl-ink" style="background:${c}" data-ink="${j}" aria-label="${t.inks[j]}" aria-pressed="${inks[i] === c}"></button>`).join('')}</div>
      <div class="dsl-body">
        <div class="dsl-strip">${kinds.map((kk, j) => `<button type="button" class="dsl-thumb ${kk}${j === i ? ' on' : ''}" data-go="${j}" aria-label="${t.slide} ${j + 1}" aria-current="${j === i}"><em>${j + 1}</em><span ${inks[j] ? `style="color:${inks[j]}"` : ''}>${title(kk, t)}</span></button>`).join('')}</div>
        <div class="dsl-stage"><div class="dsl-slide ${k}">${slideHTML(k, i, t)}</div></div>
      </div>
      ${presenting ? `<div class="dsl-show"><div class="dsl-big ${k}" data-act="next">${slideHTML(k, i, t, true)}</div>
        <div class="dsl-ctl"><button type="button" data-act="prev" aria-label="${t.prevB}">‹</button><span>${i + 1} / ${kinds.length}</span><button type="button" data-act="next" aria-label="${t.nextB}">›</button><button type="button" class="end" data-act="stop">${t.end}</button></div></div>` : ''}`;
  }
  function spin() {
    if (spinning) return;
    spinning = true; landed = false;
    let n = 0; const total = 14 + Math.floor(Math.random() * 8);
    const step = () => {
      n++; pick = (pick + 1) % NAMES.length;
      if (n >= total) { spinning = false; landed = true; }
      render();
      if (n < total) timer = setTimeout(step, 45 + n * n * 1.6);
    };
    step();
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button, [data-act]'); if (!b) return;
    const a = b.dataset.act, n = kinds.length;
    if (b.dataset.ans !== undefined) { answer = +b.dataset.ans; e.stopPropagation(); }
    else if (a === 'spin') { e.stopPropagation(); spin(); return; }
    else if (a === 'present') presenting = true;
    else if (a === 'stop') presenting = false;
    else if (a === 'next') i = (i + 1) % n;
    else if (a === 'prev') i = (i - 1 + n) % n;
    else if (a === 'add') { if (n < 6) { kinds.push('blank'); inks.push(null); i = n; } }
    else if (b.dataset.go !== undefined) i = +b.dataset.go;
    else if (b.dataset.ink !== undefined) inks[i] = INKS[+b.dataset.ink];
    else return;
    render();
  });

  const off = onLang(render);
  render();
  return { destroy() { off(); clearTimeout(timer); } };
}

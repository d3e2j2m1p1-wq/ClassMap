// ═══════════════════════════════════════════════
//  ClassMap Notes, in small (the Apps page, and frozen on the home page): your notes as cards,
//  the typing bar (a name makes a page, "- name" a list), a page with a checklist and the "/" menu,
//  a list you cross off (with "# heading"), and a board with sticky notes, a pen and a Live button.
//  Like the real Notes (src/notes/). Nothing is saved and nothing is sent.
// ═══════════════════════════════════════════════
import { lang, onLang } from '../shell.js';

const NOTES = {
  en: [
    { kind: 'page', title: 'Lesson plan: the water cycle', blocks: [['h', 'Goal'], ['p', 'Explain the water cycle with one drawing.'], ['h', 'Materials'], ['todo', 'Paper and coloured pencils'], ['todo', 'Short video (5 min)']] },
    { kind: 'list', title: 'Field trip', groups: [['To bring', ['Permission slips', 'First-aid kit', 'Snacks']], ['Before we go', ['Email the parents', 'Book the bus']]] },
    { kind: 'board', title: 'Volcano ideas', stickies: [['What makes it erupt?', 0], ['Lava or magma?', 1], ['Build a model!', 2]] },
    { kind: 'page', title: 'Sub plan', blocks: [['call', 'Most important: the class list is on the desk.'], ['h', 'Schedule'], ['todo', '8:30 Silent reading'], ['todo', '9:15 Maths, page 42']] },
  ],
  es: [
    { kind: 'page', title: 'Plan de clase: el ciclo del agua', blocks: [['h', 'Objetivo'], ['p', 'Explicar el ciclo del agua con un dibujo.'], ['h', 'Materiales'], ['todo', 'Hojas y lápices de colores'], ['todo', 'Video corto (5 min)']] },
    { kind: 'list', title: 'Excursión', groups: [['Para llevar', ['Permisos firmados', 'Botiquín', 'Refrigerios']], ['Antes de salir', ['Escribir a las familias', 'Reservar el autobús']]] },
    { kind: 'board', title: 'Ideas de volcanes', stickies: [['¿Por qué hace erupción?', 0], ['¿Lava o magma?', 1], ['¡Hacer una maqueta!', 2]] },
    { kind: 'page', title: 'Plan para suplente', blocks: [['call', 'Lo más importante: la lista de la clase está en el escritorio.'], ['h', 'Horario'], ['todo', '8:30 Lectura en silencio'], ['todo', '9:15 Matemáticas, página 42']] },
  ],
};
const T = {
  en: { yours: 'Your notes', kinds: { page: 'Page', list: 'List', board: 'Board' }, bar: 'Type a name, or - for a list', add: 'Add an item (# for a heading)', new: 'New', back: 'Back to your notes',
    slash: 'Type / for a heading, a checklist, a table…', menu: ['Heading', 'Checklist', 'Table', 'Picture', 'From ClassMap…'], newTodo: 'New item', start: 'Start typing…', empty: 'Nothing yet: add the first item below.',
    live: 'Live', liveOn: 'Live · code ABC-234 · 3 joined', sticky: 'Add a sticky note', newSticky: 'New idea', board: 'A whiteboard to draw on', hint: 'Draw here with a mouse or finger', clear: 'Clear the drawing',
    pens: ['Teal', 'Coral', 'Ink'], items: n => (n === 1 ? '1 item' : n + ' items'), left: n => n + ' left' },
  es: { yours: 'Tus notas', kinds: { page: 'Página', list: 'Lista', board: 'Pizarra' }, bar: 'Escribe un nombre, o - para una lista', add: 'Agrega algo (# para un título)', new: 'Nueva', back: 'Volver a tus notas',
    slash: 'Escribe / para un título, una lista de verificación, una tabla…', menu: ['Título', 'Lista de verificación', 'Tabla', 'Imagen', 'De ClassMap…'], newTodo: 'Nuevo elemento', start: 'Empieza a escribir…', empty: 'Todavía nada: agrega lo primero abajo.',
    live: 'En vivo', liveOn: 'En vivo · código ABC-234 · 3 conectados', sticky: 'Agregar una nota adhesiva', newSticky: 'Nueva idea', board: 'Una pizarra para dibujar', hint: 'Dibuja aquí con el ratón o el dedo', clear: 'Borrar el dibujo',
    pens: ['Verde azulado', 'Coral', 'Tinta'], items: n => (n === 1 ? '1 elemento' : n + ' elementos'), left: n => (n === 1 ? 'falta 1' : 'faltan ' + n) },
};
const ICON = {
  page: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/></svg>',
  list: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7l2 2 3-3M4 16l2 2 3-3M12 8h8M12 17h8"/></svg>',
  board: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M7 14c2-4 4 1 6-2s3-3 4-2"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  people: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M16 5.5a3 3 0 0 1 0 5M18 15c2 .6 3 2.3 3 5"/></svg>',
  trash: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
};
const ICONS_SLASH = ['H', '☑', '▦', '▣', '✦'];
const STICKY_SPOTS = [[8, 10, -3], [52, 8, 2], [30, 46, -1], [62, 50, 3], [12, 58, 1]];   // left %, top %, turn
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mountNotes(root) {
  // what you change is kept apart from the words, so the language can switch at any time
  let view = 'home', open = 0, slash = false, pen = 0, live = false, paths = [];
  const done = new Set();             // 'note:item' keys
  const added = {};                   // note → extra page lines / list items / stickies
  const made = [];                    // notes made with the bar (their names stay as typed)
  root.classList.add('dm', 'dm-notes');

  const notes = () => [...NOTES[lang()], ...made];
  const extra = i => (added[i] ||= []);
  // a list's rows: headings and items, the built-in ones then what was added
  function listRows(i, n) {
    const rows = [];
    (n.groups || []).forEach(([h, items], g) => { rows.push({ h }); items.forEach((text, k) => rows.push({ text, key: `${i}:${g}.${k}` })); });
    extra(i).forEach((x, k) => rows.push(x.h ? { h: x.h } : { text: x.text, key: `${i}:+${k}` }));
    return rows;
  }
  const preview = (i, n) => {
    if (n.kind === 'list') { const it = listRows(i, n).filter(r => r.key); return it.slice(0, 3).map(r => `<li class="${done.has(r.key) ? 'on' : ''}">${esc(r.text)}</li>`).join(''); }
    if (n.kind === 'board') return `<li class="dn-mini">${(n.stickies || []).map(([, c]) => `<i class="c${c}"></i>`).join('')}</li>`;
    return (n.blocks || []).filter(b => b[0] !== 'h').slice(0, 2).map(b => `<li>${esc(b[1])}</li>`).join('');
  };

  function bar(t, placeholder) {
    return `<form class="dn-barwrap" autocomplete="off"><label class="dn-bar"><input class="dn-input" type="text" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" enterkeyhint="done"><button type="submit" class="dn-go">${view === 'home' ? t.new : '+'}</button></label></form>`;
  }

  function home(t) {
    return `<div class="dn-home">
        <div class="dn-sec">${t.yours}</div>
        <div class="dn-cards">${notes().map((n, i) => `
          <button type="button" class="dn-card k-${n.kind}" data-open="${i}">
            <span class="dn-card-top"><span class="dn-kind" title="${t.kinds[n.kind]}">${ICON[n.kind]}</span><b>${esc(n.title)}</b></span>
            <ul class="dn-prev">${preview(i, n)}</ul>
          </button>`).join('')}</div>
      </div>${bar(t, t.bar)}`;
  }

  function head(t, n, more = '') {
    return `<div class="dn-head"><button type="button" class="dn-back" data-act="back" aria-label="${t.back}">${ICON.back}</button><span class="dn-kind">${ICON[n.kind]}</span><div class="dn-title">${esc(n.title)}</div>${more}</div>`;
  }

  function page(t, n) {
    const blocks = [...(n.blocks || []), ...extra(open).map(() => ['todo', t.newTodo])];
    return `<div class="dn-page">${head(t, n)}
        ${blocks.length ? '' : `<div class="dn-p dn-ghost">${t.start}</div>`}
        ${blocks.map(([k, txt], i) => {
          const key = open + ':' + i, on = done.has(key);
          if (k === 'h') return `<div class="dn-h">${esc(txt)}</div>`;
          if (k === 'p') return `<div class="dn-p">${esc(txt)}</div>`;
          if (k === 'call') return `<div class="dn-call">${esc(txt)}</div>`;
          return `<button type="button" class="dn-todo${on ? ' on' : ''}" data-todo="${key}" aria-pressed="${on}"><i>${on ? '✓' : ''}</i><span>${esc(txt)}</span></button>`;
        }).join('')}
        <button type="button" class="dn-slash" data-act="slash" aria-expanded="${slash}">${t.slash}</button>
        ${slash ? `<div class="dn-menu" role="menu">${t.menu.map((m, k) => `<button type="button" role="menuitem" data-add="${k}"><b>${ICONS_SLASH[k]}</b>${m}</button>`).join('')}</div>` : ''}
      </div>`;
  }

  function list(t, n) {
    const rows = listRows(open, n), items = rows.filter(r => r.key), left = items.filter(r => !done.has(r.key)).length;
    return `<div class="dn-list">${head(t, n, `<small class="dn-left">${items.length ? t.left(left) : ''}</small>`)}
        ${items.length ? '' : `<div class="dn-p dn-ghost">${t.empty}</div>`}
        ${rows.map(r => r.h ? `<div class="dn-lh">${esc(r.h)}</div>`
          : `<button type="button" class="dn-check${done.has(r.key) ? ' on' : ''}" data-todo="${r.key}" aria-pressed="${done.has(r.key)}"><i>${done.has(r.key) ? '✓' : ''}</i><span>${esc(r.text)}</span></button>`).join('')}
      </div>${bar(t, t.add)}`;
  }

  function board(t, n) {
    const stickies = [...(n.stickies || []), ...extra(open).map(() => [t.newSticky, 3])];
    return `<div class="dn-boardwrap">${head(t, n, `<button type="button" class="dn-live${live ? ' on' : ''}" data-act="live" aria-pressed="${live}">${ICON.people}<span>${live ? t.liveOn : t.live}</span></button>`)}
        <div class="dn-board">
          ${stickies.map(([txt, c], k) => { const [x, y, r] = STICKY_SPOTS[k % STICKY_SPOTS.length]; return `<div class="dn-sticky c${c}" style="left:${x}%;top:${y}%;rotate:${r}deg" aria-hidden="true">${esc(txt)}</div>`; }).join('')}
          <svg class="dn-svg" role="img" aria-label="${t.board}">${paths.map(p => `<path d="${p.d}" stroke="${p.c}"/>`).join('')}</svg>
          ${paths.length ? '' : `<div class="dn-hint">${t.hint}</div>`}
          <div class="dn-tools">
            ${[0, 1, 2].map(k => `<button type="button" class="dn-pen p${k}" data-pen="${k}" aria-label="${t.pens[k]}" aria-pressed="${pen === k}"></button>`).join('')}<i></i>
            <button type="button" class="dn-tool" data-act="sticky" aria-label="${t.sticky}" title="${t.sticky}"><b class="dn-sq"></b></button>
            <button type="button" class="dn-tool" data-act="clear" aria-label="${t.clear}" title="${t.clear}">${ICON.trash}</button>
          </div>
        </div>
      </div>`;
  }

  function render() {
    const t = T[lang()], all = notes();
    if (open >= all.length) { open = 0; view = 'home'; }
    const n = all[open];
    const body = view === 'home' ? home(t) : n.kind === 'page' ? page(t, n) : n.kind === 'list' ? list(t, n) : board(t, n);
    root.innerHTML = `
      <div class="dn-top"><img src="/art/wren.webp" alt="" width="804" height="728"><b>ClassMap</b><span>Notes</span></div>
      <div class="dn-main">${body}</div>`;
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.type === 'submit') return;
    if (b.dataset.open) { open = +b.dataset.open; view = 'note'; slash = false; live = false; paths = []; }
    else if (b.dataset.act === 'back') { view = 'home'; slash = false; }
    else if (b.dataset.todo) { done.has(b.dataset.todo) ? done.delete(b.dataset.todo) : done.add(b.dataset.todo); }
    else if (b.dataset.act === 'slash') slash = !slash;
    else if (b.dataset.add) { extra(open).push(1); slash = false; }
    else if (b.dataset.pen) pen = +b.dataset.pen;
    else if (b.dataset.act === 'clear') paths = [];
    else if (b.dataset.act === 'sticky') extra(open).push(1);
    else if (b.dataset.act === 'live') live = !live;
    else return;
    render();
  });

  // the bar: on the home screen a name makes a page ("- name": a list) and opens it; in a list it adds an item ("# name": a heading)
  root.addEventListener('submit', e => {
    e.preventDefault();
    const input = root.querySelector('.dn-input'), text = input.value.trim().slice(0, 60);
    if (!text) return;
    if (view === 'home') {
      const isList = /^-\s*/.test(text), title = text.replace(/^-\s*/, '') || T[lang()].kinds[isList ? 'list' : 'page'];
      made.push(isList ? { kind: 'list', title, groups: [] } : { kind: 'page', title, blocks: [] });
      open = notes().length - 1; view = 'note';
      render();
      return;
    }
    extra(open).push(/^#\s*/.test(text) ? { h: text.replace(/^#\s*/, '') || '#' } : { text });
    render();
    const l = root.querySelector('.dn-list');
    if (l) l.scrollTop = l.scrollHeight;          // the new item is in view, above the bar
    root.querySelector('.dn-input')?.focus({ preventScroll: true });
  });

  // the pen: one path per stroke, drawn straight into the SVG while you move
  let stroke = null;
  const colour = () => getComputedStyle(root).getPropertyValue(['--d-pen0', '--d-pen1', '--d-pen2'][pen]).trim() || '#0E8A9E';
  root.addEventListener('pointerdown', e => {
    const svg = e.target.closest('.dn-svg'); if (!svg) return;
    e.preventDefault(); svg.setPointerCapture?.(e.pointerId);
    const r = svg.getBoundingClientRect(), x = Math.round(e.clientX - r.left), y = Math.round(e.clientY - r.top);
    stroke = { svg, r, d: `M${x} ${y} L${x + 0.1} ${y}`, c: colour(), el: document.createElementNS('http://www.w3.org/2000/svg', 'path') };
    stroke.el.setAttribute('stroke', stroke.c); stroke.el.setAttribute('d', stroke.d); svg.appendChild(stroke.el);
    root.querySelector('.dn-hint')?.remove();
  });
  root.addEventListener('pointermove', e => {
    if (!stroke) return;
    stroke.d += ` L${Math.round(e.clientX - stroke.r.left)} ${Math.round(e.clientY - stroke.r.top)}`;
    stroke.el.setAttribute('d', stroke.d);
  });
  const end = () => { if (stroke) { paths.push({ d: stroke.d, c: stroke.c }); stroke = null; } };
  root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);

  const off = onLang(render);
  render();
  return { destroy: off };
}

// ═══════════════════════════════════════════════
//  Notes, in small: three templates in the sidebar, Page and Edgeless (whiteboard) modes,
//  ticking to-dos, the "/" menu, and a pen on the whiteboard. Nothing is saved.
// ═══════════════════════════════════════════════
import { lang, onLang } from '../shell.js';

const DOCS = {
  en: [
    ['Lesson plan', [['h', 'Objective'], ['p', 'Explain the water cycle with one drawing.'], ['h', 'Materials'], ['todo', 'Paper and coloured pencils'], ['todo', 'Short video (5 min)']]],
    ['Weekly planner', [['h', 'Monday'], ['todo', 'Review fractions'], ['todo', 'Print the seating chart'], ['h', 'Tuesday'], ['todo', 'Quick reading check']]],
    ['Sub plan', [['callout', 'Most important: the roster is on the desk.'], ['h', 'Schedule'], ['todo', '8:30 Silent reading'], ['todo', '9:15 Maths, page 42']]],
  ],
  es: [
    ['Plan de clase', [['h', 'Objetivo'], ['p', 'Explicar el ciclo del agua con un dibujo.'], ['h', 'Materiales'], ['todo', 'Hojas y lápices de colores'], ['todo', 'Vídeo corto (5 min)']]],
    ['Planificador semanal', [['h', 'Lunes'], ['todo', 'Repasar fracciones'], ['todo', 'Imprimir el mapa de asientos'], ['h', 'Martes'], ['todo', 'Prueba corta de lectura']]],
    ['Plan para suplente', [['callout', 'Lo más importante: la lista está en el escritorio.'], ['h', 'Horario'], ['todo', '8:30 Lectura en silencio'], ['todo', '9:15 Matemáticas, página 42']]],
  ],
};
const T = {
  en: { ws: 'My notes', search: 'Search', all: 'All docs', journals: 'Journals', templates: 'Templates', page: 'Page', edgeless: 'Edgeless whiteboard', slash: 'Type "/" for commands', menu: ['Heading', 'To-do list', 'Table', 'Kanban', 'Equation', 'YouTube video'], newTodo: 'New to-do', sticky: 'Ideas!', board: 'Whiteboard to draw on', hint: 'Draw here with a mouse or finger', clear: 'Clear', pens: ['Teal', 'Coral', 'Ink'] },
  es: { ws: 'Mis notas', search: 'Buscar', all: 'Todos los docs', journals: 'Diarios', templates: 'Plantillas', page: 'Página', edgeless: 'Pizarra sin bordes', slash: 'Escribe "/" para comandos', menu: ['Título', 'Lista de tareas', 'Tabla', 'Kanban', 'Ecuación', 'Vídeo de YouTube'], newTodo: 'Nueva tarea', sticky: '¡Ideas!', board: 'Pizarra para dibujar', hint: 'Dibuja aquí con el ratón o el dedo', clear: 'Borrar', pens: ['Verde azulado', 'Coral', 'Tinta'] },
};
const ICON = ['H', '☑', '▦', '▥', '∑', '▶'];

export function mountNotes(root) {
  let doc = 1, mode = 'page', slash = false, pen = 0, paths = [];
  const done = new Set(), extra = [[], [], []];
  root.classList.add('dm', 'dm-notes');

  function render() {
    const t = T[lang()], docs = DOCS[lang()], [name, blocks] = docs[doc];
    const all = blocks.concat(extra[doc].map(() => ['todo', t.newTodo]));
    const body = mode === 'page' ? `
      <div class="dn-page">
        <div class="dn-title">${name}</div>
        ${all.map(([k, txt], i) => {
          const key = doc + ':' + i, on = done.has(key);
          if (k === 'h') return `<div class="dn-h">${txt}</div>`;
          if (k === 'p') return `<div class="dn-p">${txt}</div>`;
          if (k === 'callout') return `<div class="dn-call">💡 ${txt}</div>`;
          return `<button type="button" class="dn-todo${on ? ' on' : ''}" data-todo="${key}" aria-pressed="${on}"><i>${on ? '✓' : ''}</i><span>${txt}</span></button>`;
        }).join('')}
        <button type="button" class="dn-slash" data-act="slash">${t.slash}</button>
        ${slash ? `<div class="dn-menu" role="menu">${t.menu.map((m, k) => `<button type="button" role="menuitem" data-add="${k}"><b>${ICON[k]}</b>${m}</button>`).join('')}</div>` : ''}
      </div>` : `
      <div class="dn-board">
        <div class="dn-card" aria-hidden="true"><b>${name}</b><i></i><i class="s"></i></div>
        <div class="dn-sticky" aria-hidden="true">${t.sticky}</div>
        <svg class="dn-svg" role="img" aria-label="${t.board}">${paths.map(p => `<path d="${p.d}" stroke="${p.c}"/>`).join('')}</svg>
        ${paths.length ? '' : `<div class="dn-hint">${t.hint}</div>`}
        <div class="dn-tools"><span class="dn-tool" aria-hidden="true">➚</span><span class="dn-tool" aria-hidden="true">✋</span><span class="dn-tool on" aria-hidden="true">✎</span><span class="dn-tool" aria-hidden="true">▢</span><i></i>
          ${[0, 1, 2].map(k => `<button type="button" class="dn-pen p${k}" data-pen="${k}" aria-label="${t.pens[k]}" aria-pressed="${pen === k}"></button>`).join('')}
          <button type="button" class="dn-tool" data-act="clear" aria-label="${t.clear}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button></div>
      </div>`;
    root.innerHTML = `
      <nav class="dn-side" aria-label="${t.templates}">
        <div class="dn-ws"><i>C</i><span>${t.ws}</span></div>
        <div class="dn-search"><span>${t.search}</span><b>+</b></div>
        <div class="dn-item">${t.all}</div><div class="dn-item">${t.journals}</div>
        <div class="dn-sec">${t.templates}</div>
        ${docs.map(([n], i) => `<button type="button" class="dn-doc${i === doc ? ' on' : ''}" data-doc="${i}" aria-current="${i === doc ? 'page' : 'false'}">▸ ${n}</button>`).join('')}
      </nav>
      <div class="dn-main">
        <div class="dn-bar"><div class="dn-mode" role="group">
          <button type="button" data-mode="page" aria-label="${t.page}" aria-pressed="${mode === 'page'}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/></svg></button>
          <button type="button" data-mode="board" aria-label="${t.edgeless}" aria-pressed="${mode === 'board'}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 18c3-6 6 2 9-4s5-6 7-4"/><circle cx="5" cy="6" r="1.5"/></svg></button>
        </div><span class="dn-crumb">${name}</span><span class="dn-more" aria-hidden="true">•••</span></div>
        ${body}
      </div>`;
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.doc) { doc = +b.dataset.doc; slash = false; }
    else if (b.dataset.mode) { mode = b.dataset.mode; slash = false; }
    else if (b.dataset.todo) { done.has(b.dataset.todo) ? done.delete(b.dataset.todo) : done.add(b.dataset.todo); }
    else if (b.dataset.act === 'slash') slash = !slash;
    else if (b.dataset.add) { extra[doc].push(1); slash = false; }
    else if (b.dataset.pen) pen = +b.dataset.pen;
    else if (b.dataset.act === 'clear') paths = [];
    else return;
    render();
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

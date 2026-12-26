// ═══════════════════════════════════════════════
//  Grab from: one picker for what the other ClassMap apps have on this device, with a tab per
//  app, pictures and search. Used by Slides (Insert → From ClassMap…); built to be shared.
//    grabFrom({ apps, exclude, drawDeck, uses }) → { item, as, parcel } | null
//      apps:     which tabs (catalog app ids), in order
//      exclude:  { app, id } to leave out (the deck you're in)
//      drawDeck: (meta, w, h) → an element: a deck's first slide (only Slides can draw one)
//      uses:     { kind: [ways] } in place of catalog USES, for what this app can take
//      kinds:    only these kinds (Seating takes lists and pages as names; Pixel and Library take pictures)
//  Also shown in a page of its own (/grab/, src/site/grabpage.js) for ClassMap Notes.
//  The picked item is turned into a parcel here (see catalog.js), so a problem shows in the picker.
//  Its own words in English and Spanish; lists and people in the teacher's own words (terms.js).
// ═══════════════════════════════════════════════
import './grab.css';
import { CATALOG_APPS, USES, listItems, itemThumb, toParcel, setChartLabels, shownApps } from './catalog.js';
import { currentLang } from './appbar.js';
import { termsEn, termsEs } from './terms.js';

const W = {
  en: {
    title: 'From ClassMap', close: 'Close', search: 'Search', apps: 'Apps',
    seating: 'Seating charts', notes: 'Notes', slides: 'Slides', library: 'Library', pixel: 'Pixel',
    charts: 'Seating charts', lists: 'Classes', one: '1 student', many: '{} students',
    slide: '1 slide', slidesN: '{} slides', paint: 'Paint', untitled: 'Untitled',
    empty: 'Nothing here yet.', open: 'Open {}', none: 'Nothing matches “{}”.',
    add: 'Add “{}”', picture: 'As a picture', names: 'As a name picker', text: 'As a list of names', book: 'As a book slide', slidesUse: 'Copy its slides',
    todo: 'As a checklist', stickies: 'As sticky notes', outline: 'As an outline', bookNote: 'With its cover', asSlides: 'As slides', namesOf: 'Its list as names',
    busy: 'Getting it ready…', failed: 'Couldn’t get that. Try again.', gone: 'That isn’t on this device anymore.',
    webgl: 'Paint pictures need WebGL2, which this browser doesn’t have.', noCover: 'That book has no cover picture.', back: 'Back',
    board: 'Board', teacher: 'Teacher', door: 'Door',
  },
  es: {
    title: 'De ClassMap', close: 'Cerrar', search: 'Buscar', apps: 'Apps',
    seating: 'Mapas de asientos', notes: 'Notas', slides: 'Diapositivas', library: 'Biblioteca', pixel: 'Pixel',
    charts: 'Mapas de asientos', lists: 'Clases', one: '1 estudiante', many: '{} estudiantes',
    slide: '1 diapositiva', slidesN: '{} diapositivas', paint: 'Paint', untitled: 'Sin título',
    empty: 'Todavía no hay nada aquí.', open: 'Abrir {}', none: 'Nada coincide con “{}”.',
    add: 'Agregar “{}”', picture: 'Como imagen', names: 'Como selector de nombres', text: 'Como lista de nombres', book: 'Como diapositiva del libro', slidesUse: 'Copiar sus diapositivas',
    todo: 'Como lista de verificación', stickies: 'Como notas adhesivas', outline: 'Como esquema', bookNote: 'Con su portada', asSlides: 'Como diapositivas', namesOf: 'Su lista como nombres',
    busy: 'Preparándolo…', failed: 'No se pudo obtener. Inténtalo de nuevo.', gone: 'Eso ya no está en este dispositivo.',
    webgl: 'Las imágenes de Paint necesitan WebGL2, y este navegador no lo tiene.', noCover: 'Ese libro no tiene imagen de portada.', back: 'Atrás',
    board: 'Pizarra', teacher: 'Docente', door: 'Puerta',
  },
};
const HREF = { seating: '/app/', notes: '/notes/', slides: '/slides/', library: '/library/', pixel: '/pixel/' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ICON = {
  seating: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M4 5h16v4H4zM5 13h4v4H5zM10 13h4v4h-4zM15 13h4v4h-4z"/></svg>',
  slides: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M3 5h18v12H3zM8 21h8M12 17v4"/></svg>',
  library: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M5 4h4v16H5zM10 4h4v16h-4zM15.5 5l3.5-.8 3 15.6-3.5.8z"/></svg>',
  pixel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4h5v5H4zM10 4h5v5h-5zM4 10h5v5H4zM16 10h4v4h-4zM10 16h5v4h-5z"/></svg>',
  notes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1"/></svg>',
};

export async function grabFrom({ apps = CATALOG_APPS, exclude = null, drawDeck = null, uses: usesFor = null, kinds = null } = {}) {
  apps = await shownApps(apps);       // a retiring app (Pixel) only where this device has something from it
  const L = currentLang(), w = W[L];
  const say = (k, ...a) => { let i = 0; return (w[k] ?? k).replace(/\{\}/g, () => String(a[i++] ?? '')); };
  const words = s => (L === 'es' ? termsEs(s) : termsEn(s));     // "class", "student" → the teacher's own words
  setChartLabels({ board: w.board, teacher: words(w.teacher), door: w.door });
  const before = document.activeElement;

  return new Promise(resolve => {
    const ov = document.createElement('div');
    ov.className = 'cm-grab-ov';
    ov.setAttribute('data-no-i18n', '');   // its own words (Seating translates its page by itself)
    ov.innerHTML = `<div class="cm-grab" role="dialog" aria-modal="true" aria-labelledby="cmGrabTitle" lang="${L}">
      <header class="cm-grab-head"><h2 id="cmGrabTitle">${esc(w.title)}</h2>
        <button type="button" class="cm-grab-x" aria-label="${esc(w.close)}" title="${esc(w.close)}">×</button></header>
      <div class="cm-grab-tabs" role="tablist" aria-label="${esc(w.apps)}">${apps.map((a, i) => `<button type="button" role="tab" id="cmGrabTab-${a}" data-app="${a}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" aria-controls="cmGrabBody">${ICON[a]}<span>${esc(w[a])}</span></button>`).join('')}</div>
      <label class="cm-grab-search"><span class="cm-grab-sr">${esc(w.search)}</span><input type="search" placeholder="${esc(w.search)}" autocomplete="off" spellcheck="false"></label>
      <div class="cm-grab-body" id="cmGrabBody" role="tabpanel" tabindex="-1" aria-live="polite"></div>
      <div class="cm-grab-use" hidden></div>
    </div>`;
    document.body.append(ov);
    const box = ov.querySelector('.cm-grab'), body = ov.querySelector('.cm-grab-body'), use = ov.querySelector('.cm-grab-use'), input = ov.querySelector('input');
    const tabs = [...ov.querySelectorAll('[role="tab"]')];
    let app = apps[0], items = [], token = 0, busy = false;
    const cache = new Map();

    const close = v => {
      ov.remove();
      document.removeEventListener('keydown', onKey, true);
      try { before?.focus?.(); } catch { /* gone */ }
      resolve(v);
    };
    const subOf = it => {
      if (it.kind === 'chart') return [it.list, it.date ? new Date(it.date + 'T12:00').toLocaleDateString(L, { month: 'short', day: 'numeric', year: 'numeric' }) : ''].filter(Boolean).join(' · ');
      if (it.kind === 'list') return words(it.count === 1 ? w.one : say('many', it.count));
      if (it.kind === 'deck') return it.count === 1 ? w.slide : say('slidesN', it.count);
      if (it.kind === 'book') return it.authors.join(', ');
      if (it.kind === 'art') return (it.paint ? w.paint + ' · ' : '') + `${it.w} × ${it.h}`;
      if (it.kind === 'page') return it.notebook;
      return '';
    };
    const card = (it, i) => `<button type="button" class="cm-grab-card k-${it.kind}" data-i="${i}">
      <span class="cm-grab-pic${it.kind === 'art' && !it.paint ? ' px' : ''}">${it.kind === 'page' ? `<span class="cm-grab-text">${esc(it.preview)}</span>` : ''}${it.kind === 'list' ? `<span class="cm-grab-dot" style="--c:${esc(/^#[0-9a-f]{3,8}$/i.test(it.color) ? it.color : '#0e8a9e')}">${ICON.list}</span>` : ''}</span>
      <span class="cm-grab-name">${esc(it.title || w.untitled)}</span><span class="cm-grab-sub">${esc(subOf(it))}</span></button>`;

    async function paint() {
      const my = ++token;
      use.hidden = true;
      if (!cache.has(app)) { body.innerHTML = `<p class="cm-grab-note">${esc(w.busy)}</p>`; cache.set(app, await listItems(app)); }
      if (my !== token) return;
      const q = fold(input.value.trim());
      items = cache.get(app).filter(it => !(exclude && exclude.app === it.app && String(exclude.id) === String(it.id)) && (!kinds || kinds.includes(it.kind)))
        .filter(it => !q || fold([it.title, subOf(it)].join(' ')).includes(q));
      if (!items.length) {
        body.innerHTML = q ? `<p class="cm-grab-note">${esc(say('none', input.value.trim()))}</p>`
          : `<p class="cm-grab-note">${esc(w.empty)} <a href="${HREF[app]}" target="_blank" rel="noopener">${esc(say('open', w[app]))}</a></p>`;
        return;
      }
      if (app === 'seating') {
        const charts = items.map((it, i) => [it, i]).filter(([it]) => it.kind === 'chart'), lists = items.map((it, i) => [it, i]).filter(([it]) => it.kind === 'list');
        body.innerHTML = (charts.length ? `<h3>${esc(w.charts)}</h3><div class="cm-grab-grid">${charts.map(([it, i]) => card(it, i)).join('')}</div>` : '')
          + (lists.length ? `<h3>${esc(words(w.lists))}</h3><div class="cm-grab-grid cm-grab-rows">${lists.map(([it, i]) => card(it, i)).join('')}</div>` : '');
      } else body.innerHTML = `<div class="cm-grab-grid">${items.map(card).join('')}</div>`;
      // pictures fill in as they come
      for (const el of body.querySelectorAll('.cm-grab-card')) {
        const it = items[+el.dataset.i], pic = el.querySelector('.cm-grab-pic');
        if (it.kind === 'list' || it.kind === 'page') continue;
        if (it.kind === 'deck') { if (drawDeck && it.meta?.first) requestAnimationFrame(() => { if (pic.isConnected) try { pic.append(drawDeck(it.meta, pic.clientWidth || 160, pic.clientHeight || 90)); } catch { /* no picture */ } }); continue; }
        itemThumb(it).then(src => { if (src && pic.isConnected) { const im = new Image(); im.alt = ''; im.src = src; pic.append(im); } });
      }
    }
    function choose(app2) {
      app = app2;
      tabs.forEach(t => { const on = t.dataset.app === app; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
      body.setAttribute('aria-labelledby', 'cmGrabTab-' + app);
      paint();
    }
    async function take(it, as) {
      if (busy) return;
      busy = true;
      use.hidden = false;
      use.innerHTML = `<p class="cm-grab-note">${esc(w.busy)}</p>`;
      try { close({ item: it, as, parcel: await toParcel(it, as) }); }
      catch (e) {
        const why = /webgl/i.test(e?.message) ? w.webgl : e?.message === 'gone' || /no longer/i.test(e?.message) ? w.gone : e?.message === 'no-cover' ? w.noCover : w.failed;
        use.innerHTML = `<p class="cm-grab-err" role="alert">${esc(why)}</p>`;
      } finally { busy = false; }
    }
    function pick(it) {
      const uses = usesFor?.[it.kind] || USES[it.kind];
      if (uses.length === 1) { take(it, uses[0]); return; }
      body.querySelectorAll('.cm-grab-card').forEach(c => c.classList.toggle('on', items[+c.dataset.i] === it));
      use.hidden = false;
      const label = u => w[it.kind === 'page' ? (u === 'slides' ? 'asSlides' : 'namesOf') : it.kind === 'book' && u === 'book' && usesFor ? 'bookNote' : u === 'slides' ? 'slidesUse' : u] || u;
      use.innerHTML = `<p>${esc(say('add', it.title || w.untitled))}</p><div class="cm-grab-uses">${uses.map((u, i) => `<button type="button" class="cm-grab-btn${i ? '' : ' primary'}" data-use="${u}">${esc(label(u))}</button>`).join('')}</div>`;
      use.querySelector('[data-use]').focus();
      use.querySelectorAll('[data-use]').forEach(b => b.addEventListener('click', () => take(it, b.dataset.use)));
    }

    ov.addEventListener('mousedown', e => { if (e.target === ov) close(null); });
    ov.querySelector('.cm-grab-x').addEventListener('click', () => close(null));
    tabs.forEach(t => t.addEventListener('click', () => choose(t.dataset.app)));
    ov.querySelector('.cm-grab-tabs').addEventListener('keydown', e => {
      const i = tabs.findIndex(t => t.dataset.app === app);
      const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
      if (n == null) return;
      e.preventDefault();
      const t = tabs[(n + tabs.length) % tabs.length];
      t.focus(); choose(t.dataset.app);
    });
    input.addEventListener('input', () => paint());
    body.addEventListener('click', e => { const c = e.target.closest('.cm-grab-card'); if (c) pick(items[+c.dataset.i]); });
    // Escape closes; Tab stays inside the picker
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(null); return; }
      if (e.key !== 'Tab') return;
      const f = [...box.querySelectorAll('button, input, a[href], [tabindex="0"]')].filter(x => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKey, true);
    choose(app);
    input.focus();
  });
}

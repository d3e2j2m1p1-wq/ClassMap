// ═══════════════════════════════════════════════
//  One app bar for every ClassMap app (Seating charts, Notes, Library, and the retiring Slides and Pixel).
//    mountAppBar(el, { app: 'slides', lang: true, onLang, drive: true })
//  fills `el` with the same things in the same order everywhere:
//    · the ClassMap apps (the one you're in is marked). On a narrow screen they fold into an "Apps"
//      menu, and on a phone the language switch goes into that menu too, to leave room.
//    · the language switch: a square EN / ES button (ClassMap's 'cm-lang', shared by every app).
//      By default it saves the choice and reloads the page; an app that can switch on the spot
//      passes onLang.
//    · Recent: what you opened lately in any app (src/site/catalog.js), one tap to open it again.
//      On a phone it's in the Apps menu.
//    · with drive: the Google Drive pill (src/site/gpill.js): connected or not, synced, uploading,
//      downloading, offline; the account and Sign out are in its menu. (The round account
//      picture is only on the website.)
//  Each app keeps its own wordmark, its own buttons and the light / dark lens around it.
// ═══════════════════════════════════════════════
import { mountDrivePill } from './gpill.js';
import { listRecent, clearRecent, recentHref } from './catalog.js';

// One menu open at a time across the page: a menu says when it opens; the others close.
export const MENU_EVENT = 'cm-menu-open';
export const menuOpened = who => document.dispatchEvent(new CustomEvent(MENU_EVENT, { detail: who }));

const APPS = [
  { id: 'seating', href: '/app/', en: 'Seating charts', es: 'Mapas de asientos' },
  { id: 'notes', href: '/notes/', en: 'Notes', es: 'Notas' },
  { id: 'library', href: '/library/', en: 'Library', es: 'Biblioteca' },
  // Pixel and Slides are retiring (Dec 2026): they're no longer listed. /pixel/ and /slides/ still work
  // for art and decks already made.
];
const S = {
  en: { apps: 'ClassMap apps', menu: 'Apps', code: 'EN', other: 'Español', otherTitle: 'Language: English · Cambiar a español', home: 'ClassMap website',
    recent: 'Recent', recentTitle: 'Recent: what you opened lately', none: 'Nothing yet. What you open in any app shows up here.', clear: 'Clear the list', untitled: 'Untitled' },
  es: { apps: 'Apps de ClassMap', menu: 'Apps', code: 'ES', other: 'English', otherTitle: 'Idioma: español · Switch to English', home: 'Sitio de ClassMap',
    recent: 'Recientes', recentTitle: 'Recientes: lo que abriste hace poco', none: 'Todavía nada. Lo que abras en cualquier app aparece aquí.', clear: 'Borrar la lista', untitled: 'Sin título' },
};
const ICON_GLOBE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z"/></svg>';
const ICON_CLOCK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4.5V12l3 2"/></svg>';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// names for Recent too, including the retiring apps' (art made in Pixel still says "Pixel", a deck "Slides")
const APP_NAME = { ...Object.fromEntries(APPS.map(a => [a.id, a])), pixel: { en: 'Pixel', es: 'Pixel' }, slides: { en: 'Slides', es: 'Diapositivas' } };
// one line of Recent: the app, then the name
const recentLink = (r, L, s) => `<a role="menuitem" class="cm-bar-ritem" href="${esc(recentHref(r))}" data-rapp="${esc(r.app)}"><small>${esc(APP_NAME[r.app]?.[L] || '')}</small><span>${esc(r.title || s.untitled)}</span></a>`;
const ICON_APPS = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/></svg>';

export function currentLang() {
  let l = '';
  try { l = localStorage.getItem('cm-lang') || ''; } catch { /* storage blocked */ }
  if (!l) l = /^es\b/i.test(navigator.language || '') ? 'es' : 'en';
  return l === 'es' ? 'es' : 'en';
}

export function mountAppBar(el, { app, lang = true, onLang, drive = false } = {}) {
  if (!el) return null;
  el.classList.add('cm-bar');
  el.setAttribute('data-no-i18n', '');   // Seating translates its page by itself; this bar has its own words
  let menuOpen = false, recentOpen = false;
  let pill = null;
  if (drive) { pill = document.createElement('span'); pill.className = 'cm-bar-drive'; mountDrivePill(pill); }

  const paint = () => {
    const L = currentLang(), s = S[L];
    el.innerHTML = `
      <nav class="cm-bar-apps" aria-label="${s.apps}">
        ${APPS.map(a => `<a href="${a.href}" data-app="${a.id}"${a.id === app ? ' aria-current="page"' : ''}>${a[L]}</a>`).join('')}
      </nav>
      <div class="cm-bar-menu">
        <button type="button" class="cm-bar-btn cm-bar-menu-btn" aria-haspopup="true" aria-expanded="false" aria-label="${s.apps}" title="${s.apps}">${ICON_APPS}<span>${s.menu}</span></button>
        <div class="cm-bar-pop" role="menu" hidden>
          ${APPS.map(a => `<a role="menuitem" href="${a.href}" data-app="${a.id}"${a.id === app ? ' aria-current="page"' : ''}>${a[L]}</a>`).join('')}
          ${lang ? `<button type="button" role="menuitem" class="cm-bar-pop-lang" lang="${L === 'es' ? 'en' : 'es'}">${ICON_GLOBE}<span>${s.other}</span></button>` : ''}
          <div class="cm-bar-pop-recent"></div>
          <a role="menuitem" class="cm-bar-home" href="/">${s.home}</a>
        </div>
      </div>
      <div class="cm-bar-recentwrap">
        <button type="button" class="cm-bar-btn cm-bar-recent" aria-haspopup="true" aria-expanded="false" aria-label="${s.recent}" title="${s.recentTitle}">${ICON_CLOCK}</button>
        <div class="cm-bar-rpop" role="menu" aria-label="${s.recent}" tabindex="-1" hidden></div>
      </div>
      ${lang ? `<button type="button" class="cm-bar-btn cm-bar-lang" title="${s.otherTitle}" aria-label="${s.otherTitle}">${s.code}</button>` : ''}
`;
    if (pill) el.append(pill);   // made once, so it keeps its state when the bar repaints

    const btn = el.querySelector('.cm-bar-menu-btn'), pop = el.querySelector('.cm-bar-pop');
    const rbtn = el.querySelector('.cm-bar-recent'), rpop = el.querySelector('.cm-bar-rpop');
    const showRecent = open => {
      recentOpen = open; rpop.hidden = !open; rbtn.setAttribute('aria-expanded', String(open));
      if (!open) return;
      menuOpened(el);
      const list = listRecent();
      rpop.innerHTML = `<p class="cm-bar-rhead">${s.recent}</p>` + (list.length
        ? list.map(r => recentLink(r, L, s)).join('') + `<button type="button" role="menuitem" class="cm-bar-rclear">${s.clear}</button>`
        : `<p class="cm-bar-rnone">${s.none}</p>`);
      rpop.querySelector('.cm-bar-rclear')?.addEventListener('click', e => { e.stopPropagation(); clearRecent(); showRecent(true); rbtn.focus(); });
    };
    // on a phone, Recent is in the Apps menu (the five newest)
    const fillPopRecent = () => {
      const list = listRecent().slice(0, 5), box = pop.querySelector('.cm-bar-pop-recent');
      box.innerHTML = list.length ? `<p class="cm-bar-rhead">${s.recent}</p>${list.map(r => recentLink(r, L, s)).join('')}` : '';
    };
    const show = open => { menuOpen = open; pop.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) { fillPopRecent(); showRecent(false); menuOpened(el); } };
    btn.addEventListener('click', e => { e.stopPropagation(); show(!menuOpen); if (menuOpen) pop.querySelector('a')?.focus(); });
    pop.addEventListener('keydown', e => { if (e.key === 'Escape') { show(false); btn.focus(); } });
    rbtn.addEventListener('click', e => { e.stopPropagation(); if (menuOpen) show(false); showRecent(!recentOpen); if (recentOpen) (rpop.querySelector('a, button') || rpop).focus(); });
    // a link on this same page (a deck in Slides, art in Pixel) doesn't reload it: close the menu
    rpop.addEventListener('click', e => { if (e.target.closest('a')) showRecent(false); });
    pop.addEventListener('click', e => { if (e.target.closest('a')) show(false); });
    el.querySelector('.cm-bar-recentwrap').addEventListener('keydown', e => {
      if (!recentOpen) return;
      if (e.key === 'Escape') { showRecent(false); rbtn.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const items = [...rpop.querySelectorAll('a, button')], i = items.indexOf(document.activeElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    });
    const switchLang = () => {
      const next = currentLang() === 'es' ? 'en' : 'es';
      try { localStorage.setItem('cm-lang', next); } catch { /* private mode */ }
      document.documentElement.lang = next;
      if (onLang) { menuOpen = recentOpen = false; onLang(next); paint(); } else location.reload();
    };
    el.querySelector('.cm-bar-lang')?.addEventListener('click', switchLang);
    el.querySelector('.cm-bar-pop-lang')?.addEventListener('click', switchLang);
  };
  const closeAll = () => {
    menuOpen = recentOpen = false;
    const pop = el.querySelector('.cm-bar-pop'), btn = el.querySelector('.cm-bar-menu-btn');
    if (pop) pop.hidden = true;
    btn?.setAttribute('aria-expanded', 'false');
    const rpop = el.querySelector('.cm-bar-rpop'), rbtn = el.querySelector('.cm-bar-recent');
    if (rpop) rpop.hidden = true;
    rbtn?.setAttribute('aria-expanded', 'false');
  };
  document.addEventListener('click', e => { if ((menuOpen || recentOpen) && !el.contains(e.target)) closeAll(); });
  // another menu opened (Seating's ⚙, say, which keeps its click to itself): close ours
  document.addEventListener(MENU_EVENT, e => { if (e.detail !== el && (menuOpen || recentOpen)) closeAll(); });
  paint();
  return { repaint: paint };
}

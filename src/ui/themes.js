// ═══════════════════════════════════════════════
//  Colour themes for the seating app: the same four as the website's "Make it yours"
//  (one setting, "cm-site-theme"). Light / dark stays the lens. Colours are in styles/themes.css;
//  a line in index.html's <head> puts the theme on <html> before anything draws.
// ═══════════════════════════════════════════════
export const THEMES = [
  ['classmap', 'ClassMap', ['#0E8A9E', '#F25F6B', '#FDE68A']],
  ['studio', 'Studio', ['#1E1E21', '#0A6FE0', '#A7A7AC']],
  ['dusk', 'Dusk', ['#4B394C', '#A94F97', '#D7A0C8']],
  ['grove', 'Grove', ['#2C3A2E', '#5E7350', '#C46D4E']],
];
const KEY = 'cm-site-theme';
const root = document.documentElement;

export const currentTheme = () => {
  let t = null;
  try { t = localStorage.getItem(KEY); } catch { /* private mode */ }
  return THEMES.some(([k]) => k === t) ? t : 'classmap';
};

function apply(t) {
  if (t === 'classmap') delete root.dataset.theme; else root.dataset.theme = t;
  // the phone's top bar matches the header
  requestAnimationFrame(() => {
    const top = getComputedStyle(document.body).getPropertyValue('--top').trim();
    if (top) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', top);
  });
  renderPicker();
}

export function setTheme(t) {
  if (!THEMES.some(([k]) => k === t)) return;
  try { localStorage.setItem(KEY, t); } catch { /* private mode */ }
  apply(t);
}

function renderPicker() {
  const host = document.getElementById('hmThemes');
  if (!host) return;
  const cur = currentTheme();
  host.innerHTML = THEMES.map(([k, label, sw]) => `<button type="button" class="hm-theme" data-theme-pick="${k}" aria-pressed="${k === cur}" aria-label="${label}" title="${label}"><span>${sw.map(c => `<i style="background:${c}"></i>`).join('')}</span></button>`).join('');
}

export function initThemes() {
  apply(currentTheme());
  document.getElementById('hmThemes')?.addEventListener('click', e => {
    const b = e.target.closest('[data-theme-pick]');
    if (!b) return;
    e.stopPropagation();
    setTheme(b.dataset.themePick);
    document.querySelector(`#hmThemes [data-theme-pick="${b.dataset.themePick}"]`)?.focus();
  });
  addEventListener('storage', e => { if (e.key === KEY) apply(currentTheme()); });   // changed on the website in another tab
}

// Fonts are bundled with the site (no calls to Google Fonts)
import '@fontsource/nunito/latin-500.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import '@fontsource/caveat/latin-700.css';
import { ES, EN_ONLY } from './strings.js';
import { mountAccount } from './account.js';
import './termspicker.css';
import { termsFields, bindTerms } from './termspicker.js';
// ═══════════════════════════════════════════════
//  What the home page and the Apps page share:
//  · settings: language (cm-lang, the same one the apps use), light / dark (classmap_theme for
//    the apps, cm-site-look for "System"), the site's colour theme (cm-site-theme) and motion
//    (cm-motion). A tiny script in each page's <head> applies them before the first paint.
//  · "Make it yours": a small card on the first visit, and again from the palette button.
//  · the background: soft colour blobs that drift and change colour as you scroll.
//  · the optional Google sign-in in the header (src/site/account.js).
//  Everything is kept in this browser; nothing is sent anywhere.
// ═══════════════════════════════════════════════
const root = document.documentElement;
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const sysDark = () => matchMedia('(prefers-color-scheme: dark)').matches;

export const THEMES = [
  ['classmap', 'thClassmap', ['#0E8A9E', '#F25F6B', '#FDE68A', '#2B1D1A']],
  ['studio', 'thStudio', ['#0A6FE0', '#1E1E21', '#A7A7AC', '#F6F6F8']],
  ['dusk', 'thDusk', ['#4B394C', '#A94F97', '#D7A0C8', '#F2E3E2']],
  ['grove', 'thGrove', ['#2C3A2E', '#5E7350', '#DACAB3', '#AE5B3C']],
];

export const lang = () => (root.lang === 'es' ? 'es' : 'en');
export const calm = () => root.dataset.calm === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const t = key => (lang() === 'es' ? ES[key] : EN_ONLY[key]) ?? EN_ONLY[key] ?? key;
const listeners = new Set();
export const onLang = fn => { listeners.add(fn); return () => listeners.delete(fn); };

// ── Language: swap every data-t element (the English stays in the HTML for search engines) ──
export function applyLang() {
  const es = lang() === 'es';
  for (const el of document.querySelectorAll('[data-t]')) {
    if (el.dataset.en === undefined) el.dataset.en = el.innerHTML;
    const k = el.dataset.t;
    el.innerHTML = es && ES[k] !== undefined ? ES[k] : el.dataset.en;
  }
  for (const [attr, data] of [['aria-label', 'tAria'], ['title', 'tTitle']]) {
    for (const el of document.querySelectorAll(`[data-t-${attr === 'title' ? 'title' : 'aria'}]`)) {
      const store = 'en' + data;
      if (el.dataset[store] === undefined) el.dataset[store] = el.getAttribute(attr) || '';
      const k = el.dataset[data];
      el.setAttribute(attr, es && ES[k] !== undefined ? ES[k] : el.dataset[store]);
    }
  }
  listeners.forEach(fn => fn(lang()));
}

function setLang(l) { root.lang = l; put('cm-lang', l); applyLang(); }
function look() { return get('cm-site-look') || get('classmap_theme') || 'system'; }
function applyLook() {
  const l = look();
  root.dataset.look = l === 'dark' || (l === 'system' && sysDark()) ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--hero').trim() || '#0E8A9E');
}
function setLook(l) {
  put('cm-site-look', l);
  // the apps keep one light / dark setting; "System" passes on what the system shows right now
  put('classmap_theme', l === 'system' ? (sysDark() ? 'dark' : 'light') : l);
  applyLook();
}
function setTheme(k) { root.dataset.theme = k; put('cm-site-theme', k); applyLook(); }
// Seasonal looks (the home page dresses up in October and December): on, or off on this device
function setSeason(v) {
  put('cm-season', v);
  const m = new Date().getMonth(), z = v === 'off' ? '' : m === 9 ? 'october' : m === 11 ? 'december' : '';
  if (z) root.dataset.season = z; else delete root.dataset.season;
}
function setMotion(m) { if (m === 'calm') root.dataset.calm = '1'; else delete root.dataset.calm; put('cm-motion', m); listeners.forEach(fn => fn(lang())); kick(); }

// ── Make it yours ──
let card = null;
let more = false;     // phones: "More choices" open (on a computer everything always shows)
function seg(name, options, current, pick) {
  return `<div class="mi-row"><span class="mi-label">${t(name)}</span><div class="mi-seg" role="group" aria-label="${t(name)}">${
    options.map(([v, label]) => `<button type="button" data-${pick}="${v}" aria-pressed="${v === current}">${label}</button>`).join('')}</div></div>`;
}
function renderCard() {
  if (!card) return;
  const th = root.dataset.theme || 'classmap', lk = look(), mo = get('cm-motion') === 'calm' ? 'calm' : 'full';
  card.setAttribute('aria-label', t('prefsTitle'));
  card.innerHTML = `
    <div class="mi-head"><div><h2 id="miTitle">${t('prefsTitle')}</h2><p>${t('prefsSub')}</p></div>
      <button type="button" class="mi-x" data-close aria-label="${t('close')}">×</button></div>
    ${seg('langLabel', [['en', 'English'], ['es', 'Español']], lang(), 'lang')}
    <div class="mi-row"><span class="mi-label">${t('themeLabel')}</span><div class="mi-themes">${THEMES.map(([k, label, sw]) => `
      <button type="button" data-theme-pick="${k}" aria-pressed="${k === th}"><span class="mi-dots">${sw.map(c => `<i style="background:${c}"></i>`).join('')}</span>${t(label)}</button>`).join('')}
    </div><p class="mi-note">${t('themeNote')}</p></div>
    <button type="button" class="mi-more-btn" data-more aria-expanded="${more}" aria-controls="miMore">${t(more ? 'fewerChoices' : 'moreChoices')}<span aria-hidden="true">${more ? '▴' : '▾'}</span></button>
    <div class="mi-more" id="miMore" data-open="${more}">
    ${seg('lookLabel', [['light', t('light')], ['dark', t('dark')], ['system', t('system')]], lk, 'look')}
    ${seg('motionLabel', [['full', t('full')], ['calm', t('calm')]], mo, 'motion')}
    ${seg('seasonLabel', [['on', t('seasonOn')], ['off', t('seasonOff')]], get('cm-season') === 'off' ? 'off' : 'on', 'season')}
    ${termsFields(lang())}
    </div>
    <div class="mi-foot"><button type="button" class="mi-skip" data-close>${t('skip')}</button><button type="button" class="mi-done" data-close>${t('done')}</button></div>`;
}
export function openCard(focus = true) {
  if (!card) {
    card = document.createElement('div');
    card.className = 'mi-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', 'miTitle');
    document.body.appendChild(card);
    bindTerms(card, lang);   // "What do you call them?": its buttons and boxes look after themselves
    card.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.closest('.cm-terms')) return;
      const a = [...b.attributes].find(x => x.name.startsWith('data-'));
      if (b.dataset.more !== undefined) more = !more;
      else if (b.dataset.lang) setLang(b.dataset.lang);
      else if (b.dataset.themePick) setTheme(b.dataset.themePick);
      else if (b.dataset.look) setLook(b.dataset.look);
      else if (b.dataset.motion) setMotion(b.dataset.motion);
      else if (b.dataset.season) setSeason(b.dataset.season);
      else if (b.dataset.close !== undefined) { closeCard(); return; }
      renderCard();
      if (a) card.querySelector(`[${a.name}="${a.value}"]`)?.focus();
    });
    card.addEventListener('keydown', e => { if (e.key === 'Escape') closeCard(); });
  }
  renderCard();
  card.hidden = false;
  if (focus) card.querySelector('button[aria-pressed="true"]')?.focus();
}
export function closeCard() {
  if (!card) return;
  card.hidden = true;
  put('cm-welcome-seen', '1');
  document.querySelector('[data-prefs]')?.focus();
}

// ── Background: blobs fade from one set of theme colours to another as you scroll ──
const bg = document.querySelector('.bgfx');
let raf = 0, docMax = 0;
const frameFns = new Set();
export const onFrame = fn => frameFns.add(fn);
export function kick() { if (!raf) raf = requestAnimationFrame(frame); }
function frame() {
  raf = 0;
  const y = scrollY;
  let again = false;
  if (bg) {
    if (!docMax) docMax = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    bg.style.setProperty('--sp', Math.min(1, y / docMax).toFixed(3));
    bg.style.setProperty('--sy', calm() ? '0' : Math.min(y, 1600).toFixed(0));
  }
  for (const fn of frameFns) if (fn(y, calm())) again = true;
  if (again) kick();
}
export const invalidate = () => { docMax = 0; kick(); };

// ── Start ──
export function startShell() {
  applyLook();
  applyLang();
  document.querySelector('[data-prefs]')?.addEventListener('click', () => openCard());
  mountAccount(document.querySelector('[data-account]'), { signIn: true });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { applyLook(); renderCard(); });
  addEventListener('scroll', kick, { passive: true });
  addEventListener('resize', invalidate, { passive: true });
  new ResizeObserver(invalidate).observe(document.body);
  const nav = document.querySelector('.sh-nav');
  // phones: slimmer top bar going down, full size going up; the back-to-top wren only going up
  let lastY = scrollY, goingUp = false;
  const onScroll = () => {
    nav?.classList.toggle('scrolled', scrollY > 10);
    const dy = scrollY - lastY;
    if (Math.abs(dy) > 6) { goingUp = dy < 0; lastY = scrollY; }
    nav?.classList.toggle('slim', scrollY > 120 && !goingUp);
    document.querySelector('.to-top')?.classList.toggle('up', goingUp);
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  const up = document.querySelector('.to-top');
  const showUp = () => up?.classList.toggle('show', scrollY > innerHeight * 1.2);
  addEventListener('scroll', showUp, { passive: true });
  showUp();
  const year = document.getElementById('year'); if (year) year.textContent = new Date().getFullYear();
  if (!get('cm-welcome-seen')) setTimeout(() => { if (!get('cm-welcome-seen')) openCard(false); }, 1500);
  kick();
}

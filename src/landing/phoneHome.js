// ═══════════════════════════════════════════════
//  Seating's home screen on a phone (760 px wide or less), once there is at least one class.
//  · The classes slide in from the left: "☰ 6C" at the top opens them; tap a class, tap outside,
//    swipe left or press Escape to close. "New class name… / Add" is in there too.
//  · The class's header is one slim row: ☰ 6C · ⋯ · ＋ New chart. ⋯ has Send class and Ask ClassMap.
//  · Charts / Roster / Rules / Tools are the tab bar at the bottom (the phone kit, src/site/phone).
//  · A chart card has one ⋯ (send, Slides or Notes, copy to today, delete) instead of four buttons
//    on its picture.
//  The words are English; the translator (src/i18n) turns them into Spanish and the teacher's words.
//  On a computer nothing here shows (styles in src/styles/mobile.css, all inside the phone width).
// ═══════════════════════════════════════════════
import { isPhone, onPhoneChange, enhanceTabBar, openSheet, closeSheets } from '../site/phone/index.js';

const MENU = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
const DOTS = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
const noEvent = { stopPropagation() {}, preventDefault() {} };

let listsBtn = null;

export function openLists() {
  if (!isPhone()) return;
  document.body.classList.add('ph-lists-open');
  listsBtn?.setAttribute('aria-expanded', 'true');
  const panel = document.querySelector('.landing-classes');
  (panel?.querySelector('.class-item.active') || panel?.querySelector('.class-item'))?.focus?.({ preventScroll: true });
}
export function closeLists({ focus = true } = {}) {
  if (!document.body.classList.contains('ph-lists-open')) return;
  document.body.classList.remove('ph-lists-open');
  listsBtn?.setAttribute('aria-expanded', 'false');
  if (focus) listsBtn?.focus({ preventScroll: true });
}

// one row of a sheet: [icon] Label
function row(label, onTap, { danger = false, icon = '' } = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ph-row' + (danger ? ' ph-row-danger' : '');
  b.innerHTML = `${icon ? `<span class="ph-row-ic" aria-hidden="true">${icon}</span>` : ''}<span>${label}</span>`;
  b.addEventListener('click', () => { closeSheets(); setTimeout(onTap, 0); });
  return b;
}
function menu(title, rows, className) {
  const list = document.createElement('div');
  list.className = 'ph-home-menu';
  rows.forEach(r => list.append(r));
  // inside the home screen: it's its own layer, above the page's other layers
  return openSheet({ title, content: list, modal: true, className, parent: document.getElementById('landing-page') || document.body });
}

// ⋯ on a chart card
export function openChartMenu(ch) {
  menu(ch.name || 'Untitled', [
    row('Send chart', () => window.sendChart(ch.id, noEvent), { icon: '↗' }),
    row('Send chart to Slides or Notes', () => window.chartToSlides(ch.id, noEvent), { icon: '▶' }),
    row('Copy to today', () => window.duplicateChart(ch.id, noEvent), { icon: '⧉' }),
    row('Delete chart', () => window.deleteChart(ch.id, noEvent), { icon: '✕', danger: true }),
  ], 'ph-chart-menu');
  // the chart's name is the teacher's own: never translated
  document.querySelector('.ph-chart-menu .ph-sheet-title')?.setAttribute('data-no-i18n', '');
}

function syncState() {
  const page = document.getElementById('landing-page');
  const detail = document.getElementById('landingDetailContent');
  const on = isPhone() && page && !page.classList.contains('hidden') && !page.classList.contains('no-classes')
    && detail && detail.style.display !== 'none';
  document.body.classList.toggle('ph-home-tabs', !!on);
  if (!on) closeLists({ focus: false });
}

export function initPhoneHome() {
  const page = document.getElementById('landing-page');
  const header = document.querySelector('.landing-detail-header');
  const tabs = document.querySelector('.landing-detail-tabs');
  const panel = document.querySelector('.landing-classes');
  if (!page || !header || !tabs || !panel) return;

  // ☰ 6C: opens the classes
  const nameEl = document.getElementById('landingDetailClassName');
  listsBtn = document.createElement('button');
  listsBtn.type = 'button';
  listsBtn.className = 'ph-lists-btn';
  listsBtn.setAttribute('aria-label', 'Classes');
  listsBtn.setAttribute('aria-expanded', 'false');
  listsBtn.setAttribute('aria-controls', 'phListsPanel');
  listsBtn.innerHTML = `${MENU}<span class="ph-lists-name" data-no-i18n></span>`;
  header.prepend(listsBtn);
  const showName = () => { listsBtn.querySelector('.ph-lists-name').textContent = nameEl?.textContent || ''; };
  if (nameEl) new MutationObserver(showName).observe(nameEl, { childList: true, characterData: true, subtree: true });
  showName();
  listsBtn.addEventListener('click', openLists);

  // ⋯: Send class, Ask ClassMap
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'ph-class-more';
  more.setAttribute('aria-label', 'More for this class');
  more.innerHTML = DOTS;
  header.querySelector('.btn-primary')?.before(more);
  more.addEventListener('click', () => {
    menu(nameEl?.textContent || '', [
      row('Send class', () => window.sendClass(), { icon: '↗' }),
      row('Ask ClassMap', () => window.openAssistant(), { icon: '💬' }),
    ], 'ph-class-menu');
    document.querySelector('.ph-class-menu .ph-sheet-title')?.setAttribute('data-no-i18n', '');   // the class's own name
  });

  // the panel of classes and the shade behind it
  panel.id = panel.id || 'phListsPanel';
  const shade = document.createElement('div');
  shade.className = 'ph-lists-shade';
  shade.setAttribute('aria-hidden', 'true');
  page.append(shade);
  shade.addEventListener('click', () => closeLists());
  panel.addEventListener('click', e => {
    if (!isPhone()) return;
    const item = e.target.closest('.class-item');
    if (item && !e.target.closest('button, input')) setTimeout(() => closeLists(), 160);   // let the class open first
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('ph-lists-open')) closeLists(); });
  // swipe the panel to the left to close it
  let x0 = null, y0 = 0;
  panel.addEventListener('pointerdown', e => { if (document.body.classList.contains('ph-lists-open')) { x0 = e.clientX; y0 = e.clientY; } });
  panel.addEventListener('pointermove', e => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    if (dx < -60 && Math.abs(e.clientY - y0) < 50) { x0 = null; closeLists(); }
  });
  ['pointerup', 'pointercancel'].forEach(t => panel.addEventListener(t, () => { x0 = null; }));

  // Charts / Roster / Rules / Tools at the bottom
  enhanceTabBar(tabs, { tabSelector: '.ld-tab' });

  // keep the phone state in step with what's showing
  const mo = new MutationObserver(syncState);
  mo.observe(page, { attributes: true, attributeFilter: ['class'] });
  const detail = document.getElementById('landingDetailContent');
  if (detail) mo.observe(detail, { attributes: true, attributeFilter: ['style'] });
  onPhoneChange(() => { syncState(); if (!isPhone()) closeLists({ focus: false }); });
  syncState();
}

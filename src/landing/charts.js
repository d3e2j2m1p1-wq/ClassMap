import { store } from '../core/store.js';
import { esc } from '../core/state.js';
import { createNewChart, openChart } from './chartOpen.js';
import { MONTHS, localDateStr, saveLandingData } from '../storage/landingData.js';
import { chartPreview } from './chartPreview.js';
import { icon } from '../ui/icons.js';
import { getLang } from '../i18n/i18n.js';
import { sendTo, toParcel, setChartLabels } from '../site/catalog.js';
import { showToast, choiceDialog } from '../core/ui.js';
import { openChartMenu } from './phoneHome.js';

// "Wed, Dec 2" in the app's language (the date picker stays underneath, for changing it)
const dayLabel = ymd => { const [y, m, d] = ymd.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(getLang() === 'es' ? 'es' : 'en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };

// ── Charts tab ──
export function renderTimeline(classId) {
  const content = document.getElementById('timelineContent');
  const dateOf = ch => ch.date || localDateStr(ch.savedAt);
  const charts = store.landingData.charts
    .filter(ch => ch.classId === classId)
    .sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || (b.savedAt - a.savedAt));

  if (charts.length === 0) {
    content.className = 'timeline-empty';
    content.innerHTML = '<img class="empty-art" src="/art/wren-nap.webp" width="640" height="589" alt=""><p>No seating charts yet.<br>Click "+ New Chart" to create one.</p>';
    return;
  }

  content.className = 'timeline-scroll';
  const now = new Date();
  const currentMonth = now.getMonth(), currentYear = now.getFullYear();
  const groups = {};
  charts.forEach(ch => {
    const [yy, mm] = dateOf(ch).split('-').map(Number);
    const key = `${yy}-${mm - 1}`;
    if (!groups[key]) groups[key] = { year: yy, month: mm - 1, charts: [] };
    groups[key].charts.push(ch);
  });
  const sortedKeys = Object.keys(groups).sort((a, b) => {
    const [ay,am] = a.split('-').map(Number), [by,bm] = b.split('-').map(Number);
    const ac = ay===currentYear&&am===currentMonth, bc = by===currentYear&&bm===currentMonth;
    if (ac) return -1; if (bc) return 1;
    return (by*12+bm)-(ay*12+am);
  });

  content.innerHTML = '';
  sortedKeys.forEach(key => {
    const g = groups[key];
    const isCurrent = g.year===currentYear && g.month===currentMonth;
    const div = document.createElement('div');
    div.className = 'month-group';
    div.innerHTML = `<div class="month-label ${isCurrent?'current-month':''}">
      ${MONTHS[g.month]} ${g.year!==currentYear?g.year:''}
      ${isCurrent?'<span class="current-badge">Current</span>':''}
    </div><div class="chart-cards" id="cards_${key}"></div>`;
    content.appendChild(div);

    const cardsEl = div.querySelector('.chart-cards');
    g.charts.forEach(ch => {
      const card = document.createElement('div');
      card.className = 'chart-card';
      const cls = store.landingData.classes.find(c => c.id === ch.classId);
      const seated = Object.keys(ch.data?.assignments || {}).length;
      const total = (cls?.students || []).length;
      const dateVal = dateOf(ch);
      card.innerHTML = `
        <div class="chart-card-pic">${chartPreview(ch.data)}</div>
        <div class="chart-card-tools">
          <button class="chart-card-send" onclick="sendChart('${ch.id}',event)" title="Send this chart to another device or person" aria-label="Send chart">${icon('send', 16)}</button>
          <button class="chart-card-slides" onclick="chartToSlides('${ch.id}',event)" title="Send this chart to Slides or Notes" aria-label="Send chart to Slides or Notes">${icon('present', 16)}</button>
          <button class="chart-card-dup" onclick="duplicateChart('${ch.id}',event)" title="Copy to today" aria-label="Copy chart to today">${icon('copy', 16)}</button>
          <button class="chart-card-del" onclick="deleteChart('${ch.id}',event)" title="Delete" aria-label="Delete chart">${icon('close', 16)}</button>
        </div>
        <div class="chart-card-body">
          <button type="button" class="chart-card-more" aria-label="More for this chart">${'<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>'}</button>
          <div class="chart-card-title">${esc(ch.name || 'Untitled')}</div>
          <div class="chart-card-date-row">
            <button type="button" class="chart-date-btn" title="Change the date" data-no-i18n>${esc(dayLabel(dateVal))}</button>
            <input type="date" class="chart-date-input" data-chart-id="${ch.id}" value="${dateVal}" tabindex="-1" aria-label="Chart date">
          </div>
          <div class="chart-card-meta">
            <span>${icon('people', 14)} ${total} students</span>
            <span>${icon('seat', 14)} ${seated} seated</span>
          </div>
        </div>`;
      const dateInput = card.querySelector('.chart-date-input');
      dateInput.addEventListener('change', e => {
        e.stopPropagation();
        if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { ch.date = e.target.value; saveLandingData(); renderTimeline(store.activeClassId); }
      });
      dateInput.addEventListener('click', e => e.stopPropagation());
      dateInput.addEventListener('mousedown', e => e.stopPropagation());
      card.querySelector('.chart-date-btn').addEventListener('click', e => {
        e.stopPropagation();
        try { dateInput.showPicker(); } catch { dateInput.focus(); }
      });
      // phones: one ⋯ instead of the four buttons on the picture (src/landing/phoneHome.js)
      card.querySelector('.chart-card-more').addEventListener('click', e => { e.stopPropagation(); openChartMenu(ch); });
      card.addEventListener('click', () => openChart(ch));
      cardsEl.appendChild(card);
    });

    if (isCurrent) {
      const nc = document.createElement('div');
      nc.className = 'new-chart-card'; nc.innerHTML = `${icon('plus', 22)}<span>New chart</span>`; nc.onclick = createNewChart;
      cardsEl.appendChild(nc);
    }
  });
}

// Send to Slides or Notes (src/site/catalog.js): a picture of this chart. The app opens in a new tab
// (Slides asks which deck it goes in; Notes makes a new page).
export async function chartToSlides(chartId, e) {
  e?.stopPropagation();
  const to = await choiceDialog({ title: 'Send this chart to', choices: [{ label: 'Slides', value: 'slides', primary: true }, { label: 'Notes', value: 'notes' }] });
  if (!to) return;
  const es = getLang() === 'es';
  setChartLabels(es ? { board: 'Pizarra', teacher: 'Docente', door: 'Puerta' } : { board: 'Board', teacher: 'Teacher', door: 'Door' });
  const ch = store.landingData.charts.find(c => c.id === chartId);
  const cls = store.landingData.classes.find(c => c.id === ch?.classId);
  if (!ch || !(ch.data?.layoutItems || []).length) { showToast('Add seats in the Layout tab first'); return; }
  sendTo(to, () => toParcel({ kind: 'chart', id: chartId, title: ch.name || '', list: cls?.name || '' }))
    .catch(() => showToast("Couldn't send it. Try again."));
}

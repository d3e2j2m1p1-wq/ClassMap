// ═══════════════════════════════════════════════
//  ClassMap Slides: setting up the classroom blocks (timer, name picker, seating chart, tally,
//  review game board, flashcards), and the ready-made bell ringer and exit ticket slides.
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { $, el, esc, openDialog } from './ui.js';
import { loadClassData } from './classroom.js';
import { parseOutline } from './diagrams.js';
import { uid, textBlock } from './model.js';
import { docFromLines } from './pptx.js';

const txt = s => (s ? [{ type: 'text', text: s }] : []);
async function classSelect(current) {
  const { classes } = await loadClassData();
  return { classes, html: classes.length
    ? `<select class="ce-class">${classes.map(c => `<option value="${esc(c.id)}" ${c.id === current ? 'selected' : ''}>${esc(c.name)} (${(c.students || []).length})</option>`).join('')}</select>`
    : `<p class="sl-hint-line">${esc(t('No class on this device yet. Make one in ClassMap seating charts (it stays on this device), or type names below.'))}</p>` };
}
const dialog = async (title, body, read) => {
  let out = null;
  await openDialog({ title, body, actions: [{ label: t('Cancel'), value: null }, { label: t('Done'), kind: 'primary', onClick: () => { out = read(); if (out === false) return false; } }] });
  return out;
};

export async function editTimer(b = {}) {
  const s = b.seconds || 300;
  const body = el('div', { class: 'sl-dialog-col' });
  body.innerHTML = `<div class="sl-colors-row"><label class="sl-field"><span>${esc(t('Minutes'))}</span><input type="number" class="ce-min" min="0" max="99" value="${Math.floor(s / 60)}" autofocus></label>
    <label class="sl-field"><span>${esc(t('Seconds'))}</span><input type="number" class="ce-sec" min="0" max="59" value="${s % 60}"></label></div>
    <label class="sl-field"><span>${esc(t('Label (optional)'))}</span><input type="text" class="ce-label" maxlength="120" placeholder="${esc(t('For example: Quiet reading'))}"></label>
    <p class="sl-hint-line">${esc(t('It chimes at the end, with the sound chosen in ClassMap’s timer.'))}</p>`;
  $('.ce-label', body).value = b.label || '';
  return dialog(t('Timer'), body, () => ({ seconds: Math.max(5, (+$('.ce-min', body).value || 0) * 60 + (+$('.ce-sec', body).value || 0)), label: $('.ce-label', body).value.trim() }));
}
export async function editPicker(b = {}) {
  const sel = await classSelect(b.classId);
  const body = el('div', { class: 'sl-dialog-col' });
  body.innerHTML = `<label class="sl-field"><span>${esc(t('Class'))}</span>${sel.html}</label>
    <label class="sl-field"><span>${esc(t('Or type names, one a line (used instead of the class)'))}</span><textarea class="ce-names" rows="5"></textarea></label>
    <p class="sl-hint-line">${esc(t('Students marked absent today in ClassMap are skipped. Nobody is picked twice until everyone has had a turn.'))}</p>`;
  $('.ce-names', body).value = b.names || '';
  return dialog(t('Name picker'), body, () => ({ classId: $('.ce-class', body)?.value || '', names: $('.ce-names', body).value.trim() }));
}
export async function editSeating(b = {}) {
  const sel = await classSelect(b.classId);
  const body = el('div', { class: 'sl-dialog-col' });
  body.innerHTML = `<label class="sl-field"><span>${esc(t('Class'))}</span>${sel.html}</label>
    <p class="sl-hint-line">${esc(t('Shows the chart for today (or the latest one) each time the slide is shown, so it’s always up to date.'))}</p>`;
  return dialog(t('Seating chart'), body, () => (sel.classes.length ? { classId: $('.ce-class', body).value } : false));
}
export async function editTally(b = {}) {
  const body = el('div', { class: 'sl-dialog-col' });
  body.innerHTML = `<label class="sl-field"><span>${esc(t('Choices, one a line'))}</span><textarea class="ce-opts" rows="5" autofocus></textarea></label>`;
  $('.ce-opts', body).value = (b.options?.length ? b.options : [t('Yes'), t('No'), t('Not sure')]).join('\n');
  return dialog(t('Hands-up tally'), body, () => ({ options: $('.ce-opts', body).value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 8) }));
}
const qa = l => { const m = String(l).split(/\s*\|\s*/); return { q: m[0] || '', a: m.slice(1).join(' | ') }; };
export async function editGame(b = {}) {
  const body = el('div', { class: 'sl-dialog-col' });
  const sample = [t('Animals'), '  ' + t('What do we call a baby frog? | A tadpole'), '  ' + t('Which animal has black and white stripes? | A zebra'), t('Space'), '  ' + t('What is the closest star to Earth? | The Sun'), '  ' + t('Which planet is called the red planet? | Mars')].join('\n');
  body.innerHTML = `<label class="sl-field"><span>${esc(t('Each category on its own line; its questions indented under it, as question | answer'))}</span><textarea class="ce-game" rows="12" autofocus spellcheck="true"></textarea></label>
    <label class="sl-field"><span>${esc(t('Points go up by'))}</span><input type="number" class="ce-step" min="1" max="1000" value="${b.step || 100}"></label>`;
  const ta = $('.ce-game', body);
  ta.value = b.cats?.length ? b.cats.map(c => [c.name, ...c.items.map(i => '  ' + i.q + (i.a ? ' | ' + i.a : ''))].join('\n')).join('\n') : sample;
  ta.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionStart, 'end'); } });
  return dialog(t('Review game board'), body, () => {
    const cats = parseOutline(ta.value).slice(0, 6).map(n => ({ name: n.text, items: n.children.slice(0, 8).map(c => qa(c.text)) }));
    return cats.length ? { cats, step: Math.max(1, +$('.ce-step', body).value || 100) } : false;
  });
}
export async function editCards(b = {}) {
  const body = el('div', { class: 'sl-dialog-col' });
  body.innerHTML = `<label class="sl-field"><span>${esc(t('One card a line: front | back'))}</span><textarea class="ce-cards" rows="10" autofocus spellcheck="true"></textarea></label>`;
  $('.ce-cards', body).value = b.cards?.length ? b.cards.map(c => c.front + ' | ' + c.back).join('\n') : [t('photosynthesis | how plants make food from light'), t('evaporation | water turning into vapour')].join('\n');
  return dialog(t('Flashcards'), body, () => {
    const cards = $('.ce-cards', body).value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.split(/\s*\|\s*/); return { front: m[0], back: m.slice(1).join(' | ') }; });
    return cards.length ? { cards } : false;
  });
}

// Ready-made classroom slides
export function bellRingerSlide() {
  return { id: uid(), notes: '', layout: 'stack', blocks: [
    textBlock(docFromLines([{ kind: 'h2', content: txt(t('Bell ringer')) }, { kind: 'p', content: txt(t('Answer in your notebook: …')) }])),
    { id: uid(), type: 'timer', seconds: 180, label: t('Quiet work'), size: 'm' },
  ] };
}
export function exitTicketSlide() {
  return { id: uid(), notes: '', layout: 'stack', blocks: [
    textBlock(docFromLines([{ kind: 'h2', content: txt(t('Exit ticket')) }, { kind: 'li', level: 0, ordered: true, content: txt(t('3 things I learned')) }, { kind: 'li', level: 0, ordered: true, content: txt(t('2 questions I still have')) }, { kind: 'li', level: 0, ordered: true, content: txt(t("1 way I'll use this")) }])),
    { id: uid(), type: 'timer', seconds: 120, label: '', size: 's' },
  ] };
}

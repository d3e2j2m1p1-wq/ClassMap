// ═══════════════════════════════════════════════
//  ClassMap Library: checking books out to students and back in.
//  Check out = three taps: the book, Check out, the student's name. The due date is a set number
//  of weeks away (remembered). Return asks, optionally, whether they finished it and how many
//  stars, which goes in the student's reading log.
//  The Checked out tab lists every copy that's out, overdue ones first, for one class or all.
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { $, $$, el, esc, ICONS, openDialog, toast } from './ui.js';
import { saveLoan, saveLog } from './store.js';
import { shortNames } from './classes.js';
import { state, hooks, today, addDays, daysBetween, fmtDay, openLoans, available, studentName, leftClass, className, coverHTML, paintCovers, cmp } from './common.js';

const DAYS_KEY = 'cm-lib-days';
export const loanDays = () => { const n = +localStorage.getItem(DAYS_KEY); return [7, 14, 21, 28].includes(n) ? n : 14; };
const setLoanDays = n => { try { localStorage.setItem(DAYS_KEY, String(n)); } catch { /* private mode */ } };
const lastClass = () => { const id = state.view.cls; return state.classes.find(c => c.id === id) || state.classes[0] || null; };

// "Due Dec 14", "Due today", "3 days late"
export function dueText(l) {
  if (!l.due) return '';
  const d = daysBetween(today(), l.due);
  if (d < 0) return tn(-d, '{} day late', '{} days late');
  if (d === 0) return t('Due today');
  return t('Due {}', fmtDay(l.due));
}
export const isLate = l => !!l.due && l.due < today();

// Pick a student and check the book out to them. student: skip the picker (from a reader's page)
export async function checkOut(book, { student = null } = {}) {
  if (available(book) < 1) { toast(t('Every copy of “{}” is checked out.', book.title)); return false; }
  const lend = async (s, cls, due) => {
    await saveLoan({ bookId: book.id, title: book.title, classId: cls?.id || '', className: cls?.name || '', studentId: s.id, name: s.name, out: Date.now(), due });
    toast(t('“{}” is checked out to {}. {}', book.title, s.name.split(/\s+/)[0], t('Due {}', fmtDay(due))));
    await hooks.reload();
    return true;
  };
  if (student) return lend(student, state.classes.find(c => c.id === student.classId) || null, addDays(today(), loanDays()));

  let cls = lastClass();
  const body = el('div', { class: 'lb-lend-box' });
  let api = null;
  const draw = () => {
    const days = loanDays();
    const has = new Set(openLoans().filter(l => l.bookId === book.id).map(l => l.classId + '|' + l.studentId));
    const names = cls ? shortNames(cls.students) : new Map();
    const students = cls ? [...cls.students].sort((a, b) => cmp(a.name, b.name)) : [];
    body.innerHTML = `
      ${state.classes.length > 1 ? `<label class="lb-field"><span>${esc(t('Class'))}</span><select class="lb-lend-class">${state.classes.map(c => `<option value="${esc(c.id)}"${c.id === cls?.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>` : ''}
      ${cls && students.length ? `<p class="lb-msg">${esc(t('Who is borrowing it?'))}</p>
        ${students.length > 14 ? `<input type="search" class="lb-lend-q" aria-label="${esc(t('Find a student'))}" placeholder="${esc(t('Find a student'))}" data-enter="1">` : ''}
        <div class="lb-names" role="group" aria-label="${esc(t('Students'))}">${students.map(s => `<button type="button" class="lb-name" data-id="${esc(s.id)}"${has.has(cls.id + '|' + s.id) ? ' data-has="1" title="' + esc(t('Already has a copy')) + '"' : ''}>${esc(names.get(s.id))}</button>`).join('')}</div>`
        : `<p class="lb-msg">${esc(cls ? t('This class has no students yet.') : t('There are no classes on this device yet. Add them in Seating charts, or type the reader’s name.'))}</p>`}
      <form class="lb-lend-other"><label class="lb-field"><span>${esc(t('Someone else'))}</span><input type="text" class="lb-lend-name" maxlength="120" placeholder="${esc(t('Name'))}" data-enter="1"></label><button type="submit" class="lb-btn lb-btn-ghost">${esc(t('Check out'))}</button></form>
      <label class="lb-due"><span>${esc(t('Due back in'))}</span><select class="lb-lend-days">${[7, 14, 21, 28].map(n => `<option value="${n}"${n === days ? ' selected' : ''}>${esc(tn(n / 7, '{} week', '{} weeks'))}</option>`).join('')}</select><b class="lb-due-day">${esc(fmtDay(addDays(today(), days)))}</b></label>`;
    $('.lb-lend-class', body)?.addEventListener('change', e => { cls = state.classes.find(c => c.id === e.target.value); state.view.cls = cls.id; hooks.saveView?.(); draw(); $('.lb-lend-class', body).focus(); });
    $('.lb-lend-days', body).addEventListener('change', e => { setLoanDays(+e.target.value); $('.lb-due-day', body).textContent = fmtDay(addDays(today(), +e.target.value)); });
    const q = $('.lb-lend-q', body);
    q?.addEventListener('input', () => { const w = q.value.trim().toLowerCase(); $$('.lb-name', body).forEach(b => { b.hidden = !!w && !cls.students.find(s => s.id === b.dataset.id).name.toLowerCase().includes(w); }); });
    $$('.lb-name', body).forEach(b => b.addEventListener('click', async () => {
      const s = cls.students.find(x => x.id === b.dataset.id);
      api.close(null);
      await lend(s, cls, addDays(today(), loanDays()));
    }));
    $('.lb-lend-other', body).addEventListener('submit', async e => {
      e.preventDefault();
      const name = $('.lb-lend-name', body).value.trim();
      if (!name) { $('.lb-lend-name', body).focus(); return; }
      api.close(null);
      await lend({ id: 'n:' + name.toLowerCase(), name }, null, addDays(today(), loanDays()));
    });
  };
  draw();
  await openDialog({ title: t('Check out “{}”', book.title), body, className: 'lb-lend-dialog', actions: [], onOpen: (ov, a) => { api = a; ($('.lb-name', body) || $('.lb-lend-name', body))?.focus(); } });
  return true;
}

// Stars to tap (0–5); returns { root, value() }
export function starPicker(start = 0) {
  let v = start;
  const root = el('div', { class: 'lb-stars', role: 'radiogroup', 'aria-label': t('Stars') });
  const draw = () => $$('button', root).forEach((b, i) => { b.classList.toggle('on', i < v); b.setAttribute('aria-checked', String(i + 1 === v)); });
  for (let i = 1; i <= 5; i++) {
    const b = el('button', { type: 'button', role: 'radio', 'aria-label': tn(i, '{} star', '{} stars') }, ICONS.star);
    b.addEventListener('click', () => { v = v === i ? 0 : i; draw(); });
    root.append(b);
  }
  draw();
  return { root, value: () => v };
}

// Bring a copy back; optionally into the reading log
export async function giveBack(loan) {
  const who = studentName(loan).split(/\s+/)[0];
  const body = el('div', { class: 'lb-return' }, `<p>${esc(t('From {}.', studentName(loan)))} ${esc(dueText(loan))}</p>
    <label class="lb-check"><input type="checkbox" class="lb-finished"><span>${esc(t('{} finished it', who))}</span></label>
    <div class="lb-field"><span>${esc(t('How did {} like it? (optional)', who))}</span></div>`);
  const stars = starPicker();
  $('.lb-field', body).append(stars.root);
  const r = await openDialog({
    title: t('Return “{}”', loan.title), body, className: 'lb-return-dialog',
    actions: [{ label: t('Cancel'), value: null }, { label: t('Return'), kind: 'primary', value: 'back' }],
  });
  if (r !== 'back') return false;
  const finished = $('.lb-finished', body).checked, n = stars.value();
  await saveLoan({ ...loan, back: Date.now() });
  if (finished || n) await saveLog({ classId: loan.classId, studentId: loan.studentId, name: studentName(loan), bookId: loan.bookId, title: loan.title, date: today(), finished, stars: n });
  toast(t('“{}” is back on the shelf', loan.title));
  await hooks.reload();
  return true;
}

// ── The Checked out tab ──
export function renderOut(area) {
  const cls = state.view.outCls || '';
  const list = openLoans().filter(l => !cls || l.classId === cls).sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || a.title.localeCompare(b.title));
  const soon = addDays(today(), 7);
  const groups = [
    { name: t('Late'), late: true, items: list.filter(isLate) },
    { name: t('Due in the next week'), items: list.filter(l => !isLate(l) && l.due && l.due <= soon) },
    { name: t('Later'), items: list.filter(l => !isLate(l) && (!l.due || l.due > soon)) },
  ].filter(g => g.items.length);
  const byId = new Map(state.books.map(b => [b.id, b]));
  area.innerHTML = `
    <div class="lb-tools">
      ${state.classes.length ? `<label class="lb-pick"><span>${esc(t('Class'))}</span><select class="lb-out-class"><option value="">${esc(t('All classes'))}</option>${state.classes.map(c => `<option value="${esc(c.id)}"${c.id === cls ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>` : ''}
      <div class="lb-tools-spacer"></div>
      ${list.length ? `<button type="button" class="lb-btn lb-btn-ghost lb-print">${esc(t('Print the list'))}</button>` : ''}
    </div>
    ${groups.length ? groups.map(g => `<section class="lb-out-group${g.late ? ' late' : ''}" aria-label="${esc(g.name)}"><h2>${esc(g.name)} <small>${g.items.length}</small></h2>
      <ul class="lb-out-list">${g.items.map(l => {
        const b = byId.get(l.bookId) || { title: l.title, authors: [], cover: null };
        return `<li class="lb-out-row" data-id="${esc(l.id)}"><span class="lb-out-cover">${coverHTML(b)}</span>
          <span class="lb-out-text"><b>${esc(l.title)}</b><span>${esc(studentName(l))}${leftClass(l) ? ` <em>(${esc(t('left the class'))})</em>` : ''}${!cls && l.classId ? ` · ${esc(className(l.classId) || l.className)}` : ''}</span></span>
          <span class="lb-out-due${isLate(l) ? ' late' : ''}">${esc(dueText(l))}</span>
          <button type="button" class="lb-btn lb-btn-ghost lb-return-btn">${esc(t('Return'))}</button></li>`;
      }).join('')}</ul></section>`).join('')
    : `<p class="lb-none">${esc(cls ? t('No books are checked out to this class.') : t('No books are checked out.'))}</p>`}`;
  paintCovers(area);
  $('.lb-out-class', area)?.addEventListener('change', e => { state.view.outCls = e.target.value; hooks.saveView?.(); renderOut(area); });
  $('.lb-print', area)?.addEventListener('click', () => print());
  $$('.lb-return-btn', area).forEach(b => b.addEventListener('click', () => giveBack(state.loans.find(l => l.id === b.closest('.lb-out-row').dataset.id))));
}

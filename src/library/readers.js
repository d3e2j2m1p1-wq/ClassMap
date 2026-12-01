// ═══════════════════════════════════════════════
//  ClassMap Library: readers. A class's students with what they have and what they've read;
//  one student's page with their books, their reading log and "Try next" (simple rules, no AI).
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { $, $$, el, esc, ICONS, openDialog, confirmBox, toast } from './ui.js';
import { saveLog, deleteLog } from './store.js';
import { shortNames } from './classes.js';
import { suggestFor } from './suggest.js';
import { checkOut, giveBack, dueText, isLate, starPicker } from './loans.js';
import { classStats, studentStats, classTiles, studentTiles, tilesHTML, wireTiles } from './stats.js';
import { certificate } from './cards.js';
import { state, hooks, today, fmtDay, openLoans, available, studentName, className, cmp, genreWord, norm, coverHTML, paintCovers } from './common.js';

const key = r => r.classId + '|' + r.studentId;
const month = () => today().slice(0, 7);

// everyone with a record in this class (students now, and ones who left)
function readersOf(cls) {
  const now = cls ? cls.students.map(s => ({ classId: cls.id, studentId: s.id, name: s.name, left: false })) : [];
  const seen = new Set(now.map(key));
  const past = [];
  for (const r of [...state.loans, ...state.logs]) {
    if ((cls ? r.classId !== cls.id : r.classId) || seen.has(key(r))) continue;
    seen.add(key(r));
    past.push({ classId: r.classId, studentId: r.studentId, name: r.name, left: !!cls });
  }
  return { now, past };
}
function totals(who) {
  const logs = state.logs.filter(g => key(g) === key(who));
  const thisMonth = logs.filter(g => g.date.startsWith(month()));
  return {
    has: openLoans().filter(l => key(l) === key(who)),
    finished: logs.filter(g => g.finished).length,
    pages: thisMonth.reduce((n, g) => n + (g.pages || 0), 0),
    minutes: thisMonth.reduce((n, g) => n + (g.minutes || 0), 0),
  };
}

export function renderReaders(area) {
  if (!state.classes.length && !state.loans.length && !state.logs.length) {
    area.innerHTML = `<p class="lb-none">${esc(t('Readers come from your classes in Seating charts. Add a class there, then come back.'))} <a class="lb-link" href="/app/">${esc(t('Open Seating charts'))}</a></p>`;
    return;
  }
  let cls = state.classes.find(c => c.id === state.view.cls) || state.classes[0] || null;
  const { now, past } = readersOf(cls);
  const names = cls ? shortNames(cls.students) : new Map();
  const row = (w, short) => {
    const s = totals(w);
    const late = s.has.some(isLate);
    return `<li><button type="button" class="lb-reader" data-c="${esc(w.classId)}" data-s="${esc(w.studentId)}" data-n="${esc(w.name)}">
      <b class="lb-reader-name">${esc(short || w.name)}</b>
      <span class="lb-reader-has${late ? ' late' : ''}">${s.has.length ? esc(s.has.map(l => l.title).join(', ')) : '—'}</span>
      <span class="lb-reader-num" title="${esc(t('Books finished'))}">${esc(tn(s.finished, '{} finished', '{} finished'))}</span>
      <span class="lb-reader-num">${esc([s.pages ? tn(s.pages, '{} page', '{} pages') : '', s.minutes ? tn(s.minutes, '{} min', '{} min') : ''].filter(Boolean).join(' · ') || '')}</span></button></li>`;
  };
  area.innerHTML = `
    <div class="lb-tools">
      ${state.classes.length ? `<label class="lb-pick"><span>${esc(t('Class'))}</span><select class="lb-readers-class">${state.classes.map(c => `<option value="${esc(c.id)}"${c.id === cls?.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>` : ''}
    </div>
    ${cls ? tilesHTML(classTiles(classStats(cls, state, today()), genreWord)) : ''}
    ${now.length ? `<div class="lb-readers-head" aria-hidden="true"><span>${esc(t('Student'))}</span><span>${esc(t('Has now'))}</span><span>${esc(t('Finished'))}</span><span>${esc(t('This month'))}</span></div>
      <ul class="lb-readers">${now.map(w => row(w, names.get(w.studentId))).join('')}</ul>` : cls ? `<p class="lb-none">${esc(t('This class has no students yet.'))}</p>` : ''}
    ${past.length ? `<h2 class="lb-sub-title">${esc(cls ? t('No longer in this class') : t('Readers without a class'))}</h2><ul class="lb-readers">${past.map(w => row(w)).join('')}</ul>` : ''}`;
  wireTiles(area);
  $('.lb-readers-class', area)?.addEventListener('change', e => { state.view.cls = e.target.value; hooks.saveView?.(); renderReaders(area); });
  $$('.lb-reader', area).forEach(b => b.addEventListener('click', () => openReader({ classId: b.dataset.c, studentId: b.dataset.s, name: b.dataset.n })));
}

const REASON = {
  level: v => t('Level {}, like their recent books', v),
  levelUp: v => t('Level {}: one step up', v),
  readers: v => t('Readers who finished “{}” liked it', v),
  genre: v => t('{}, like books they finished', genreWord(v)),
};

export async function openReader(who) {
  const body = el('div', { class: 'lb-reader-page' });
  let api = null;
  const name = () => studentName(who);
  const draw = () => {
    const s = totals(who);
    const logs = state.logs.filter(g => key(g) === key(who)).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
    const sug = suggestFor(who, { books: state.books, loans: state.loans, logs: state.logs, available });
    body.innerHTML = `
      <p class="lb-reader-sum">${esc([tn(s.finished, '{} book finished', '{} books finished'), s.pages ? t('{} this month', tn(s.pages, '{} page', '{} pages')) : '', s.minutes ? t('{} this month', tn(s.minutes, '{} minute', '{} minutes')) : ''].filter(Boolean).join(' · '))}</p>
      ${tilesHTML(studentTiles(studentStats(who, state, today()), genreWord))}
      <p><button type="button" class="lb-btn lb-btn-ghost lb-cert-btn">${esc(t('Reading certificate'))}</button></p>
      <section><h3>${esc(t('Has now'))}</h3>
        ${s.has.length ? `<ul class="lb-mini-list">${s.has.map(l => `<li data-id="${esc(l.id)}"><b>${esc(l.title)}</b><span class="${isLate(l) ? 'late' : ''}">${esc(dueText(l))}</span><button type="button" class="lb-btn lb-btn-ghost lb-r-return">${esc(t('Return'))}</button></li>`).join('')}</ul>` : `<p>${esc(t('No books checked out.'))}</p>`}</section>
      <section><h3>${esc(t('Try next'))}</h3>
        ${sug.length ? `<ul class="lb-sug">${sug.map(x => `<li data-id="${esc(x.book.id)}"><span class="lb-sug-cover">${coverHTML(x.book)}</span><span class="lb-sug-text"><b>${esc(x.book.title)}</b><small>${esc(x.reasons.map(r => REASON[r.k](r.v)).join(' · '))}</small></span><button type="button" class="lb-btn lb-btn-ghost lb-sug-lend">${esc(t('Check out'))}</button></li>`).join('')}</ul>`
          : `<p>${esc(t('Suggestions appear once {} has finished a book or two (with levels or genres) and a copy is on the shelf.', name().split(/\s+/)[0]))}</p>`}</section>
      <section><h3>${esc(t('Reading log'))}</h3>
        <form class="lb-log-form">
          <label class="lb-field lb-log-book"><span>${esc(t('Book'))}</span><input name="title" list="lb-log-titles" maxlength="200" data-enter="1" placeholder="${esc(t('A book from the library, or any title'))}"></label>
          <label class="lb-field"><span>${esc(t('Date'))}</span><input name="date" type="date" value="${today()}" data-enter="1"></label>
          <label class="lb-field"><span>${esc(t('Pages'))}</span><input name="pages" type="number" min="1" max="100000" inputmode="numeric" data-enter="1"></label>
          <label class="lb-field"><span>${esc(t('Minutes'))}</span><input name="minutes" type="number" min="1" max="10000" inputmode="numeric" data-enter="1"></label>
          <div class="lb-log-stars"></div>
          <label class="lb-check"><input type="checkbox" name="finished"><span>${esc(t('Finished'))}</span></label>
          <button type="submit" class="lb-btn lb-btn-primary lb-log-add">${ICONS.plus}<span>${esc(t('Add to the log'))}</span></button>
          <datalist id="lb-log-titles">${[...state.books].sort((a, b) => cmp(a.title, b.title)).map(b => `<option value="${esc(b.title)}">`).join('')}</datalist>
        </form>
        ${logs.length ? `<ul class="lb-log">${logs.map(g => `<li data-id="${esc(g.id)}"><span class="lb-log-date">${esc(fmtDay(g.date))}</span><b>${esc(g.title)}</b>
          <span class="lb-log-what">${esc([g.pages ? tn(g.pages, '{} page', '{} pages') : '', g.minutes ? tn(g.minutes, '{} minute', '{} minutes') : '', g.finished ? t('finished') : ''].filter(Boolean).join(' · '))}</span>
          <span class="lb-log-stars-shown" aria-label="${esc(tn(g.stars, '{} star', '{} stars'))}">${'★'.repeat(g.stars)}</span>
          <button type="button" class="lb-icon-btn lb-log-del" aria-label="${esc(t('Delete this entry'))}">${ICONS.trash}</button></li>`).join('')}</ul>` : `<p>${esc(t('Nothing logged yet.'))}</p>`}</section>`;
    paintCovers(body);
    wireTiles(body);
    $('.lb-cert-btn', body).addEventListener('click', () => {
      const st = studentStats(who, state, today());
      certificate({ name: name(), className: className(who.classId), titles: st.titles, count: st.finishedAll });
    });
    const stars = starPicker();
    $('.lb-log-stars', body).append(stars.root);
    $$('.lb-r-return', body).forEach(b => b.addEventListener('click', async () => { if (await giveBack(state.loans.find(l => l.id === b.closest('li').dataset.id))) draw(); }));
    $$('.lb-sug-lend', body).forEach(b => b.addEventListener('click', async () => {
      const book = state.books.find(x => x.id === b.closest('li').dataset.id);
      if (await checkOut(book, { student: { id: who.studentId, classId: who.classId, name: name() } })) draw();
    }));
    $$('.lb-log-del', body).forEach(b => b.addEventListener('click', async () => {
      const g = state.logs.find(x => x.id === b.closest('li').dataset.id);
      if (!(await confirmBox(t('Delete this entry?'), t('“{}” on {} comes out of {}’s reading log.', g.title, fmtDay(g.date), name().split(/\s+/)[0]), { ok: t('Delete'), danger: true }))) return;
      await deleteLog(g.id);
      await hooks.reload();
      draw();
    }));
    const form = $('.lb-log-form', body);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const f = n => form.elements[n];
      const title = f('title').value.trim();
      if (!title) { f('title').focus(); return; }
      const book = state.books.find(b => norm(b.title) === norm(title));
      await saveLog({ classId: who.classId, studentId: who.studentId, name: name(), bookId: book?.id || '', title: book?.title || title, date: f('date').value || today(), pages: f('pages').value, minutes: f('minutes').value, stars: stars.value(), finished: f('finished').checked });
      toast(t('Added to {}’s reading log', name().split(/\s+/)[0]));
      await hooks.reload();
      draw();
      $('.lb-log-form [name=title]', body).focus();
    });
  };
  draw();
  await openDialog({ title: name(), body, className: 'lb-reader-dialog', actions: [{ label: t('Done'), kind: 'primary', value: null }], onOpen: (ov, a) => { api = a; } });
  return api;
}

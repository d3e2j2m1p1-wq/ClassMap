// ═══════════════════════════════════════════════
//  "What do you call them?": the picker for the words in src/site/terms.js.
//    termsFields(lang)        the rows, as HTML (Make it yours puts them in its card)
//    bindTerms(el, lang, done) makes them work inside el; done() after each change
//    openTermsDialog(lang)    the same rows in a small window (Seating's ⚙ menu)
//  Its own words come in English and Spanish.
// ═══════════════════════════════════════════════
import { LIST_WORDS, PEOPLE_WORDS, savedTerms, setTerms, termsEn, termsEs } from './terms.js';

const S = {
  en: { title: 'What do you call them?', sub: 'Every ClassMap app uses these words. Names you type never change.', list: 'Your lists', people: 'The people in them',
    list_list: 'List', list_class: 'Class', list_team: 'Team', list_group: 'Group', people_people: 'People', people_students: 'Students', people_players: 'Players', people_members: 'Members',
    own: 'Your own word', one: 'One', many: 'More than one', gender: 'In Spanish it takes', example: 'For example', done: 'Done', close: 'Close',
    phOneList: 'crew', phManyList: 'crews', phOnePeople: 'camper', phManyPeople: 'campers' },
  es: { title: '¿Cómo los llamas?', sub: 'Todas las apps de ClassMap usan estas palabras. Los nombres que escribes no cambian.', list: 'Tus listas', people: 'Las personas en ellas',
    list_list: 'Lista', list_class: 'Clase', list_team: 'Equipo', list_group: 'Grupo', people_people: 'Personas', people_students: 'Estudiantes', people_players: 'Jugadores', people_members: 'Miembros',
    own: 'Tu propia palabra', one: 'Uno', many: 'Varios', gender: 'Lleva', example: 'Por ejemplo', done: 'Listo', close: 'Cerrar',
    phOneList: 'cuadrilla', phManyList: 'cuadrillas', phOnePeople: 'campista', phManyPeople: 'campistas' },
};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function row(kind, lang) {
  const s = S[lang], cur = savedTerms(), table = kind === 'list' ? LIST_WORDS : PEOPLE_WORDS;
  const picked = cur[kind], custom = cur[kind + 'Custom'] || {};
  const words = lang === 'es' ? custom.es || [] : custom.en || [];
  const ph = kind === 'list' ? [s.phOneList, s.phManyList] : [s.phOnePeople, s.phManyPeople];
  return `<div class="mi-row cm-terms-row"><span class="mi-label" id="cmTerms-${kind}">${s[kind]}</span>
    <div class="mi-seg" role="group" aria-labelledby="cmTerms-${kind}">${Object.keys(table).map(k =>
      `<button type="button" data-terms-${kind}="${k}" aria-pressed="${picked === k}">${s[kind + '_' + k]}</button>`).join('')}
      <button type="button" data-terms-${kind}="custom" aria-pressed="${picked === 'custom'}">${s.own}</button></div>
    ${picked === 'custom' ? `<div class="cm-terms-own" data-terms-own="${kind}">
      <label>${s.one}<input type="text" maxlength="24" data-own="0" value="${esc(words[0])}" placeholder="${ph[0]}"></label>
      <label>${s.many}<input type="text" maxlength="24" data-own="1" value="${esc(words[1])}" placeholder="${ph[1]}"></label>
      ${lang === 'es' ? `<span class="cm-terms-g" role="group" aria-label="${s.gender}">${s.gender} <button type="button" data-own-g="m" aria-pressed="${(custom.es || [])[2] !== 'f'}">el</button><button type="button" data-own-g="f" aria-pressed="${(custom.es || [])[2] === 'f'}">la</button></span>` : ''}
    </div>` : ''}</div>`;
}
const example = lang => (lang === 'es'
  ? `${termsEs('Agregar una clase')} · ${termsEs('Agregar estudiantes')}`
  : `${termsEn('Add a class')} · ${termsEn('Add students')}`);

export function termsFields(lang = 'en') {
  const s = S[lang === 'es' ? 'es' : 'en'];
  lang = lang === 'es' ? 'es' : 'en';
  return `<div class="cm-terms" data-terms-lang="${lang}">${row('list', lang)}${row('people', lang)}
    <p class="mi-note cm-terms-example">${s.example}: <b>${esc(example(lang))}</b></p></div>`;
}

export function bindTerms(el, langOf = 'en', done = () => {}) {
  // the language can change while the card is open (Make it yours has a language row too)
  const L = () => ((typeof langOf === 'function' ? langOf() : langOf) === 'es' ? 'es' : 'en');
  const repaint = () => { const box = el.querySelector('.cm-terms'); if (box) box.outerHTML = termsFields(L()); done(); };
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || !el.contains(b)) return;
    for (const kind of ['list', 'people']) {
      const v = b.getAttribute('data-terms-' + kind);
      if (v) { e.stopPropagation(); setTerms({ [kind]: v }); repaint(); el.querySelector(`[data-terms-${kind}="${v}"]`)?.focus(); return; }
    }
    if (b.dataset.ownG) {
      e.stopPropagation();
      const kind = b.closest('[data-terms-own]').dataset.termsOwn;
      const c = savedTerms()[kind + 'Custom'] || {};
      setTerms({ [kind + 'Custom']: { ...c, es: [c.es?.[0] || c.en?.[0] || '', c.es?.[1] || c.en?.[1] || '', b.dataset.ownG] } });
      repaint();
      el.querySelector(`[data-terms-own="${kind}"] [data-own-g="${b.dataset.ownG}"]`)?.focus();
    }
  });
  // a word typed in: saved when you leave the box (in this language, and as the other's start)
  el.addEventListener('change', e => {
    const inp = e.target.closest('[data-own]');
    if (!inp || !el.contains(inp)) return;
    const box = inp.closest('[data-terms-own]'), kind = box.dataset.termsOwn, lang = L();
    const typed = [...box.querySelectorAll('[data-own]')].map(i => i.value.trim());
    if (typed[0] && !typed[1]) typed[1] = typed[0] + (lang === 'es' ? (/[aeiou]$/i.test(typed[0]) ? 's' : 'es') : 's');
    const c = savedTerms()[kind + 'Custom'] || {};
    const other = lang === 'es' ? 'en' : 'es';
    const next = { ...c, [lang]: lang === 'es' ? [typed[0], typed[1], c.es?.[2] || 'm'] : [typed[0], typed[1]] };
    if (!c[other]?.[0]) next[other] = other === 'es' ? [typed[0], typed[1], 'm'] : [typed[0], typed[1]];
    setTerms({ [kind + 'Custom']: next });
    repaint();
  });
}

// A small window with the same rows (for the apps)
export function openTermsDialog(lang = 'en') {
  lang = lang === 'es' ? 'es' : 'en';
  const s = S[lang];
  const prev = document.activeElement;
  const wrap = document.createElement('div');
  wrap.className = 'cm-terms-dialog';
  wrap.setAttribute('data-no-i18n', '');
  wrap.innerHTML = `<div class="cm-terms-card" role="dialog" aria-modal="true" aria-labelledby="cmTermsTitle">
    <div class="mi-head"><div><h2 id="cmTermsTitle">${s.title}</h2><p>${s.sub}</p></div><button type="button" class="mi-x" data-close aria-label="${s.close}">×</button></div>
    ${termsFields(lang)}
    <div class="mi-foot"><button type="button" class="mi-done" data-close>${s.done}</button></div></div>`;
  document.body.appendChild(wrap);
  const close = () => { wrap.remove(); prev?.focus?.(); };
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  wrap.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  bindTerms(wrap, lang);
  wrap.querySelector('[aria-pressed="true"]')?.focus();
  return wrap;
}

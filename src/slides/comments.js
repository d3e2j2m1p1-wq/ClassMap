// ═══════════════════════════════════════════════
//  ClassMap Slides: comments and reactions on a slide. They live in the deck itself, so they
//  travel with any copy that's sent (Send & receive, a .cmslides file, Google Drive) and come
//  back with the reply. There are no accounts: each person types the name shown on their
//  comments once, and it stays on their device.
//    slide.comments  [{ id, by, text, at, done?, re? }]   (re: the comment this one answers)
//    slide.reactions [{ e, by }]
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { el, esc, promptBox } from './ui.js';
import { uid, REACTIONS } from './model.js';

const ME = 'slides:me';
export const myName = () => { try { return localStorage.getItem(ME) || ''; } catch { return ''; } };
export async function askName(force = false) {
  let n = myName();
  if (n && !force) return n;
  n = await promptBox(t('Your name'), n, { label: t('Shown on your comments and reactions'), ok: t('Save'), placeholder: t('For example: Ms. Rivera') });
  if (!n) return '';
  try { localStorage.setItem(ME, n.slice(0, 60)); } catch { /* */ }
  return n.slice(0, 60);
}
export const openComments = s => (s.comments || []).filter(c => !c.done && !c.re).length;

function when(at) {
  const d = new Date(at), now = new Date();
  const lang = document.documentElement.lang || 'en';
  const time = d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return t('Today, {}', time);
  return d.toLocaleDateString(lang, { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) }) + ', ' + time;
}

// The panel for one slide. change(fn) runs fn on the slide as one undoable change and saves.
export function paintComments(box, slide, change) {
  const me = myName();
  const comments = slide.comments || [];
  const reactions = slide.reactions || [];
  const top = comments.filter(c => !c.re);
  const replies = id => comments.filter(c => c.re === id);
  const showDone = box.dataset.done === '1';
  const done = top.filter(c => c.done).length;
  box.innerHTML = `<div class="sl-cm-head"><b>${esc(t('Comments on this slide'))}</b>
      <span class="sl-cm-react" role="group" aria-label="${esc(t('Reactions'))}">${REACTIONS.map(e => {
        const n = reactions.filter(r => r.e === e).length, mine = !!me && reactions.some(r => r.e === e && r.by === me);
        const who = reactions.filter(r => r.e === e).map(r => r.by || t('Someone')).join(', ');
        return `<button type="button" class="sl-cm-r${n ? ' has' : ''}" data-e="${e}" aria-pressed="${mine}" title="${esc(who)}" aria-label="${esc(n ? tn(n, '{} reaction', '{} reactions') + ': ' + who : t('React'))}">${e}${n ? `<small>${n}</small>` : ''}</button>`;
      }).join('')}</span></div>
    <ol class="sl-cm-list">${top.filter(c => showDone || !c.done).map(c => `<li class="sl-cm${c.done ? ' done' : ''}" data-id="${esc(c.id)}">
      <p class="sl-cm-meta"><b>${esc(c.by || t('Someone'))}</b> <span>${esc(when(c.at))}</span></p>
      <p class="sl-cm-text">${esc(c.text)}</p>
      ${replies(c.id).map(r => `<div class="sl-cm-reply" data-id="${esc(r.id)}"><p class="sl-cm-meta"><b>${esc(r.by || t('Someone'))}</b> <span>${esc(when(r.at))}</span></p><p class="sl-cm-text">${esc(r.text)}</p></div>`).join('')}
      <p class="sl-cm-acts"><button type="button" data-c="reply">${esc(t('Reply'))}</button><button type="button" data-c="done">${esc(c.done ? t('Reopen') : t('Resolve'))}</button>${!c.by || c.by === me ? `<button type="button" data-c="del">${esc(t('Delete'))}</button>` : ''}</p>
    </li>`).join('') || `<li class="sl-cm-none">${esc(t('No comments yet. Comments go with the deck when you send or save a copy.'))}</li>`}</ol>
    ${done ? `<button type="button" class="sl-cm-toggle">${esc(showDone ? t('Hide resolved') : tn(done, 'Show {} resolved', 'Show {} resolved'))}</button>` : ''}
    <form class="sl-cm-add"><textarea rows="2" maxlength="2000" aria-label="${esc(t('Add a comment'))}" placeholder="${esc(t('Add a comment…'))}"></textarea><button type="submit" class="sl-btn sl-btn-primary">${esc(t('Comment'))}</button></form>`;
}

export function wireComments(box, getSlide, change) {
  let replyTo = null;
  box.addEventListener('click', async e => {
    const r = e.target.closest('.sl-cm-r');
    if (r) {
      const name = await askName(); if (!name) return;
      change(s => {
        s.reactions ||= [];
        const i = s.reactions.findIndex(x => x.e === r.dataset.e && x.by === name);
        if (i >= 0) s.reactions.splice(i, 1); else s.reactions.push({ e: r.dataset.e, by: name });
        if (!s.reactions.length) delete s.reactions;
      });
      return;
    }
    if (e.target.closest('.sl-cm-toggle')) { box.dataset.done = box.dataset.done === '1' ? '' : '1'; paintComments(box, getSlide(), change); return; }
    const b = e.target.closest('[data-c]');
    if (!b) return;
    const id = b.closest('[data-id]').dataset.id;
    if (b.dataset.c === 'reply') { replyTo = id; const ta = box.querySelector('.sl-cm-add textarea'); ta.placeholder = t('Reply…'); ta.focus(); return; }
    change(s => {
      const c = (s.comments || []).find(x => x.id === id);
      if (!c) return;
      if (b.dataset.c === 'done') { if (c.done) delete c.done; else c.done = true; }
      if (b.dataset.c === 'del') s.comments = s.comments.filter(x => x.id !== id && x.re !== id);
      if (!s.comments.length) delete s.comments;
    });
  });
  box.addEventListener('submit', async e => {
    e.preventDefault();
    const ta = box.querySelector('.sl-cm-add textarea');
    const text = ta.value.trim();
    if (!text) return;
    const name = await askName(); if (!name) return;
    const re = replyTo; replyTo = null;
    change(s => { (s.comments ||= []).push({ id: uid(), by: name, text, at: Date.now(), ...(re ? { re } : {}) }); });
  });
  box.addEventListener('keydown', e => {
    e.stopPropagation();          // typing here isn't a shortcut for the editor (Ctrl+Enter would present)
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && e.target.tagName === 'TEXTAREA') { e.preventDefault(); box.querySelector('.sl-cm-add').requestSubmit(); }
  });
}
export const commentsBox = () => el('div', { class: 'sl-comments', hidden: true, role: 'region', 'aria-label': t('Comments') });

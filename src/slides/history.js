// ═══════════════════════════════════════════════
//  ClassMap Slides: version history. Slides keeps a snapshot of a deck when it's opened and
//  every 10 minutes or so while it's edited (on this device; see store.js). Pick one to look
//  at it, then restore it (the current version is kept as a snapshot too) or make a copy.
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { $, $$, el, esc, openDialog } from './ui.js';
import { listSnapshots, getSnapshot } from './store.js';
import { thumb, fitText } from './render.js';

const fmtWhen = at => {
  const d = new Date(at), now = new Date(), lang = document.documentElement.lang || 'en';
  const time = d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
  const y = new Date(now); y.setDate(y.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return t('Today, {}', time);
  if (d.toDateString() === y.toDateString()) return t('Yesterday, {}', time);
  return d.toLocaleDateString(lang, { weekday: 'short', month: 'short', day: 'numeric' }) + ', ' + time;
};
const WHY = { opened: 'When it was opened', 'before-restore': 'Before a restore', received: 'Before a copy came in' };

export async function historyDialog(deck) {
  const snaps = await listSnapshots(deck.id).catch(() => []);
  const body = el('div', { class: 'sl-hist' });
  if (!snaps.length) {
    body.innerHTML = `<p>${esc(t('No earlier versions yet. Slides keeps one when a deck is opened and every 10 minutes while it\'s edited, on this device.'))}</p>`;
    await openDialog({ title: t('Version history'), body });
    return null;
  }
  body.innerHTML = `<ol class="sl-hist-list" role="listbox" aria-label="${esc(t('Versions'))}">${snaps.map((s, i) => `<li role="option" tabindex="${i ? -1 : 0}" data-key="${esc(s.key)}" aria-selected="${i === 0}">
      <b>${esc(fmtWhen(s.at))}</b><small>${esc(tn(s.slides, '{} slide', '{} slides'))}${WHY[s.why] ? ' · ' + esc(t(WHY[s.why])) : ''}</small></li>`).join('')}</ol>
    <div class="sl-hist-view"><p class="sl-hist-title"></p><div class="sl-hist-thumbs"></div></div>
    <p class="sl-hist-note">${esc(t('Versions are kept on this device: every one from the last day, then one a day for a month.'))}</p>`;
  let picked = null;
  const show = async key => {
    $$('.sl-hist-list li', body).forEach(li => { const on = li.dataset.key === key; li.setAttribute('aria-selected', String(on)); li.tabIndex = on ? 0 : -1; });
    picked = await getSnapshot(key);
    const box = $('.sl-hist-thumbs', body);
    box.innerHTML = '';
    if (!picked) return;
    $('.sl-hist-title', body).textContent = picked.deck.title || t('Untitled deck');
    for (const s of picked.deck.slides.slice(0, 6)) {
      const th = thumb(picked.deck, s, 200);
      box.append(th);
      requestAnimationFrame(() => fitText(th.firstElementChild));
    }
    if (picked.deck.slides.length > 6) box.append(el('span', { class: 'sl-hist-more' }, esc(t('+ {} more', picked.deck.slides.length - 6))));
  };
  body.addEventListener('click', e => { const li = e.target.closest('.sl-hist-list li'); if (li) show(li.dataset.key); });
  body.addEventListener('keydown', e => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !e.target.closest('.sl-hist-list')) return;
    e.preventDefault();
    const li = e.key === 'ArrowDown' ? e.target.nextElementSibling : e.target.previousElementSibling;
    if (li) { li.focus(); show(li.dataset.key); }
  });
  let out = null;
  const r = await openDialog({
    title: t('Version history'), body, className: 'sl-hist-dlg',
    onOpen: () => show(snaps[0].key),
    actions: [
      { label: t('Make a copy'), value: 'copy', onClick: () => { out = picked && { copy: picked.deck }; } },
      { label: t('Restore this version'), kind: 'primary', value: 'restore', onClick: () => { out = picked && { restore: picked.deck, when: fmtWhen(picked.at) }; } },
    ],
  });
  return r ? out : null;
}

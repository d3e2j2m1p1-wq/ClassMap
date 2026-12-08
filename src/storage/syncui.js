// ═══════════════════════════════════════════════
//  SYNC: the two windows people see
//   • askAboutMatches(plan, …)  "Sync found classes to check": for each list that changed on both
//     devices, or two lists with the same name: Merge / Keep both / this device's / Drive's,
//     and Compare to see who and what differs. Nothing changes until Apply.
//   • openBeforeSync()  ⚙ → Before sync: the copies saved before each sync, with Bring back,
//     and this device's name.
//  Written in English; Seating's translator gives the Spanish (src/i18n/es.js) and the words
//  for lists and people (Make it yours). Names people typed are marked so they never change.
// ═══════════════════════════════════════════════
import { compareLists } from './syncplan.js';
import { deviceName, setDeviceName } from './device.js';
import { listSnapshots, getSnapshot } from './snapshots.js';
import { getLang } from '../i18n/i18n.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const name = s => `<b class="cm-sync-name" data-no-i18n>${esc(String(s ?? '').trim())}</b>`;
const when = t => (t ? new Date(t).toLocaleString(getLang() === 'es' ? 'es' : 'en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const count = (n, one, many) => (n === 1 ? `1 ${one}` : `${n} ${many}`);

function overlay(html, label) {
  const prev = document.activeElement;
  const wrap = document.createElement('div');
  wrap.className = 'cm-sync-overlay';
  wrap.innerHTML = `<div class="cm-sync-card" role="dialog" aria-modal="true" aria-labelledby="${label}">${html}</div>`;
  document.body.appendChild(wrap);
  const close = () => { wrap.remove(); prev?.focus?.(); };
  return { wrap, close };
}

function side(title, list, charts, from) {
  const n = (list?.students || []).length;
  return `<div class="cm-sync-side"><span class="cm-sync-where">${title}</span>
    ${from ? `<span class="cm-sync-from">${esc(from)}</span>` : ''}
    ${list?.changedAt ? `<span>Changed ${esc(when(list.changedAt))}</span>` : ''}
    <span>${count(n, 'student', 'students')}</span><span>${count(charts, 'chart', 'charts')}</span></div>`;
}
function namesLine(title, names) {
  return `<div class="cm-sync-diff"><span>${title}</span>${names.length ? `<ul>${names.map(n => `<li>${name(n)}</li>`).join('')}</ul>` : '<em>Nobody</em>'}</div>`;
}

/**
 * @param plan       from planSync: { conflicts }
 * @param localData  this device's data (for its charts)
 * @param remoteData Google Drive's data
 * @returns Promise<choices | null>  null = Not now (nothing changes)
 */
export function askAboutMatches(plan, localData, remoteData) {
  return new Promise(resolve => {
    const choices = {};
    const items = plan.conflicts.map((c, i) => {
      choices[c.key] = 'merge';
      const cmp = compareLists(c.local, c.remote, localData.charts || [], remoteData.charts || []);
      const opts = [['merge', 'Merge', 'Everyone and every chart from both sides'],
        ...(c.kind === 'name' ? [['both', 'Keep both classes', 'Two classes, the copy from Google Drive renamed']] : []),
        ['local', "Use this device's class", "Google Drive's copy is set aside"],
        ['remote', "Use Google Drive's class", "This device's copy is set aside"]];
      const from = c.remote.changedOn ? `from ${c.remote.changedOn}` : '';
      return `<section class="cm-sync-item" data-key="${esc(c.key)}">
        <h3>${name(c.local.name)}${c.kind === 'name' && String(c.remote.name).trim() !== String(c.local.name).trim() ? ` · ${name(c.remote.name)}` : ''}
          <small>${c.kind === 'same' ? 'Changed on both devices' : 'Two classes with the same name'}</small></h3>
        <div class="cm-sync-sides">${side('This device', c.local, cmp.chartsA.length, deviceName())}${side('Google Drive', c.remote, cmp.chartsB.length, from)}</div>
        <div class="cm-sync-opts" role="radiogroup" aria-label="What to do">
          ${opts.map(([v, label, hint], j) => `<button type="button" role="radio" data-v="${v}" aria-checked="${j === 0}" tabindex="${j === 0 ? 0 : -1}">
            <b>${label}</b>${j === 0 ? '<span class="cm-sync-rec">Recommended</span>' : ''}<small>${hint}</small></button>`).join('')}
        </div>
        <details class="cm-sync-compare"${i === 0 && plan.conflicts.length === 1 ? ' open' : ''}><summary>Compare</summary>
          <div class="cm-sync-diffs">
            ${namesLine('Only on this device', cmp.onlyA)}${namesLine('Only on Google Drive', cmp.onlyB)}
            <div class="cm-sync-diff"><span>On both: ${cmp.both}</span></div>
            ${cmp.rulesOnlyA || cmp.rulesOnlyB ? `<div class="cm-sync-diff"><span>Rules only here: ${cmp.rulesOnlyA}</span><span>Rules only on Google Drive: ${cmp.rulesOnlyB}</span></div>` : ''}
            <div class="cm-sync-diff"><span>Charts here: ${cmp.chartsA.length}</span><span>Charts on Google Drive: ${cmp.chartsB.length}</span></div>
          </div></details>
      </section>`;
    }).join('');
    const { wrap, close } = overlay(`
      <h2 id="cmSyncTitle">Sync found classes to check</h2>
      <p class="cm-sync-lead">Nothing has changed yet. Choose for each one, then Apply.</p>
      <div class="cm-sync-items">${items}</div>
      <div class="cm-sync-foot"><button type="button" class="cm-sync-later">Not now</button><button type="button" class="cm-sync-apply">Apply</button></div>`, 'cmSyncTitle');
    const finish = v => { close(); resolve(v); };
    wrap.addEventListener('click', e => {
      const opt = e.target.closest('.cm-sync-opts [role=radio]');
      if (opt) {
        const item = opt.closest('.cm-sync-item');
        item.querySelectorAll('[role=radio]').forEach(b => { const on = b === opt; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
        choices[item.dataset.key] = opt.dataset.v;
        return;
      }
      if (e.target.closest('.cm-sync-apply')) finish(choices);
      else if (e.target.closest('.cm-sync-later')) finish(null);
    });
    wrap.addEventListener('keydown', e => {
      if (e.key === 'Escape') { finish(null); return; }
      const opt = e.target.closest?.('.cm-sync-opts [role=radio]');
      if (opt && /^Arrow/.test(e.key)) {
        const all = [...opt.parentElement.querySelectorAll('[role=radio]')];
        const next = all[(all.indexOf(opt) + (/Right|Down/.test(e.key) ? 1 : all.length - 1)) % all.length];
        next.click(); next.focus(); e.preventDefault();
      }
    });
    wrap.querySelector('.cm-sync-apply').focus();
  });
}

const REASON = { sync: 'Before syncing with Google Drive', restore: 'Before restoring a backup', bringback: 'Before bringing back a copy' };

/** ⚙ → Before sync. onBringBack(snapshot) puts its lists back (and returns how many) */
export async function openBeforeSync(onBringBack) {
  const snaps = await listSnapshots();
  const rows = snaps.map(s => `<li class="cm-sync-snap" data-id="${esc(s.id)}">
      <div><b>${esc(when(s.at))}</b> <span>${REASON[s.reason] || REASON.sync}</span>
        <small><span>${count(s.lists, 'class', 'classes')}</span> · <span>${count(s.charts, 'chart', 'charts')}</span>${s.device ? ` · <span data-no-i18n>${esc(s.device)}</span>` : ''}</small>
        <small class="cm-sync-snap-names" data-no-i18n>${esc(s.names.slice(0, 6).join(', '))}${s.names.length > 6 ? '…' : ''}</small></div>
      <button type="button" class="cm-sync-bring">Bring back</button></li>`).join('');
  const { wrap, close } = overlay(`
    <h2 id="cmBeforeTitle">Before sync</h2>
    <p class="cm-sync-lead">A copy of your classes and charts from just before each sync changed them. Kept for 30 days on this device.</p>
    <label class="cm-sync-device">This device's name <input type="text" maxlength="30" value="${esc(deviceName())}" data-no-i18n></label>
    ${rows ? `<ul class="cm-sync-snaps">${rows}</ul><p class="cm-sync-note">Nothing is removed: what's missing comes back, and what changed comes back as a copy.</p>`
    : '<p class="cm-sync-empty">No copies yet. One is made each time a sync changes this device.</p>'}
    <div class="cm-sync-foot"><button type="button" class="cm-sync-apply cm-sync-close">Close</button></div>`, 'cmBeforeTitle');
  const input = wrap.querySelector('.cm-sync-device input');
  input.addEventListener('change', () => { input.value = setDeviceName(input.value); });
  wrap.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  wrap.addEventListener('click', async e => {
    if (e.target === wrap || e.target.closest('.cm-sync-close')) { close(); return; }
    const b = e.target.closest('.cm-sync-bring');
    if (!b) return;
    const snap = await getSnapshot(b.closest('.cm-sync-snap').dataset.id);
    if (!snap) return;
    close();
    onBringBack(snap);
  });
  wrap.querySelector('.cm-sync-close').focus();
  return wrap;
}

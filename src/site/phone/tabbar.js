// ═══════════════════════════════════════════════
//  Tab bar at the bottom of a phone (phone.css: .ph-tabbar)
//  · enhanceTabBar(el, { tabs }): an app's own row of tab buttons becomes the bar on phones.
//    Its buttons and handlers stay as they are; the kit adds the class, the sliding pill and
//    tab roles. On a computer nothing changes.
//  · phoneTabBar({ tabs, active, onChange }): a new bar, for apps that have none
//  The active tab is the button with .active (or aria-selected="true").
// ═══════════════════════════════════════════════
import { isPhone, onPhoneChange } from './core.js';

function place(bar) {
  const pill = bar.querySelector(':scope > .ph-tab-pill');
  const on = bar.querySelector('.ph-tab.active, .ph-tab[aria-selected="true"]');
  if (!pill) return;
  if (!on || !isPhone()) { pill.style.width = '0px'; return; }
  pill.style.width = on.offsetWidth + 'px';
  pill.style.transform = `translateX(${on.offsetLeft}px)`;
}

export function enhanceTabBar(bar, { tabSelector = 'button' } = {}) {
  if (!bar || bar.dataset.phTabs) return bar;
  bar.dataset.phTabs = '1';
  const tabs = [...bar.querySelectorAll(`:scope > ${tabSelector}`)];
  const pill = document.createElement('span');
  pill.className = 'ph-tab-pill';
  pill.setAttribute('aria-hidden', 'true');
  bar.prepend(pill);
  const sync = () => {
    const phone = isPhone();
    bar.classList.toggle('ph-tabbar', phone);
    document.body.classList.toggle('ph-has-tabs', phone && !bar.closest('[hidden]'));
    tabs.forEach(t => {
      t.classList.toggle('ph-tab', phone);
      if (phone) t.setAttribute('aria-selected', String(t.classList.contains('active')));
      else t.removeAttribute('aria-selected');
    });
    if (phone) bar.setAttribute('role', 'tablist'); else bar.removeAttribute('role');
    tabs.forEach(t => { if (phone) t.setAttribute('role', 'tab'); else t.removeAttribute('role'); });
    place(bar);
  };
  // the app switches tabs by moving .active: follow it
  new MutationObserver(() => {
    tabs.forEach(t => { if (isPhone()) t.setAttribute('aria-selected', String(t.classList.contains('active'))); });
    place(bar);
  }).observe(bar, { subtree: true, attributes: true, attributeFilter: ['class'] });
  onPhoneChange(sync);
  window.addEventListener('resize', () => place(bar));
  sync();
  return bar;
}

export function phoneTabBar({ tabs, active, onChange, label = 'Sections' }) {
  const bar = document.createElement('nav');
  bar.setAttribute('aria-label', label);
  tabs.forEach(t => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.tab = t.id;
    b.innerHTML = `${t.icon || ''}<span>${t.label}</span>`;
    if (t.id === active) b.classList.add('active');
    b.onclick = () => {
      bar.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
      onChange?.(t.id);
    };
    bar.appendChild(b);
  });
  return enhanceTabBar(bar);
}

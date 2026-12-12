// ═══════════════════════════════════════════════
//  Top bar for a phone (phone.css: .ph-topbar): back, the name of what's open, up to two
//  buttons, and ⋯ for everything else.
//  · phoneTopBar({ back, title, onTitle, actions, more }) → { el, setTitle, setDot }
//      back:    { label, icon, run }
//      actions: [{ label, icon, run, id }] (two at most; the rest belong in more)
//      more:    [{ label, hint, run }]   the ⋯ menu; it opens above sheets and panels
//  An app whose header is plain HTML can instead give it the classes .ph-topbar and
//  .ph-icon-btn in its own phone rules (Seating does).
// ═══════════════════════════════════════════════
const MORE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg>';

export function phoneTopBar({ back, title = '', onTitle, actions = [], more = [] } = {}) {
  const el = document.createElement('div');
  el.className = 'ph-topbar';
  const btn = (a, cls = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ph-icon-btn ' + cls;
    b.setAttribute('aria-label', a.label);
    b.title = a.label;
    b.innerHTML = a.icon || '';
    if (a.id) b.id = a.id;
    b.onclick = e => a.run?.(e);
    return b;
  };
  if (back) el.appendChild(btn(back, 'ph-back'));
  const name = document.createElement(onTitle ? 'button' : 'div');
  name.className = 'ph-topbar-title';
  if (onTitle) { name.type = 'button'; name.onclick = onTitle; name.style.cssText = 'border:0;background:transparent;color:inherit;font:inherit;font-weight:800;text-align:left;cursor:pointer'; }
  name.textContent = title;
  el.appendChild(name);
  actions.slice(0, 2).forEach(a => el.appendChild(btn(a)));
  let moreBtn = null;
  if (more.length) {
    const wrap = document.createElement('div');
    wrap.style.position = 'relative';
    moreBtn = btn({ label: 'More options', icon: MORE });
    moreBtn.setAttribute('aria-haspopup', 'menu');
    moreBtn.setAttribute('aria-expanded', 'false');
    const menu = document.createElement('div');
    menu.className = 'ph-menu';
    menu.setAttribute('role', 'menu');
    menu.hidden = true;
    menu.style.cssText = 'position:absolute;right:0;top:48px;z-index:130;min-width:230px;max-width:calc(100vw - 16px);max-height:70vh;overflow:auto;padding:6px;border-radius:16px;background:var(--ph-bg);border:1px solid var(--ph-line);box-shadow:0 18px 40px rgba(20,30,40,.22)';
    more.forEach(m => {
      const it = document.createElement('button');
      it.type = 'button';
      it.className = 'ph-row';
      it.setAttribute('role', 'menuitem');
      it.innerHTML = `<span></span>${m.hint ? '<small></small>' : ''}`;
      it.querySelector('span').textContent = m.label;
      if (m.hint) it.querySelector('small').textContent = m.hint;
      it.onclick = e => { shut(); m.run?.(e); };
      menu.appendChild(it);
    });
    const outside = e => { if (!wrap.contains(e.target)) shut(); };
    const key = e => { if (e.key === 'Escape') { shut(); moreBtn.focus(); } };
    function shut() { menu.hidden = true; moreBtn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', key); }
    moreBtn.onclick = () => {
      if (!menu.hidden) return shut();
      menu.hidden = false;
      moreBtn.setAttribute('aria-expanded', 'true');
      document.addEventListener('pointerdown', outside, true);
      document.addEventListener('keydown', key);
      menu.querySelector('button')?.focus();
    };
    wrap.append(moreBtn, menu);
    el.appendChild(wrap);
  }
  return {
    el,
    setTitle: t => { name.textContent = t; },
    setDot: on => moreBtn?.classList.toggle('ph-dot', !!on),
  };
}

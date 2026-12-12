// ═══════════════════════════════════════════════
//  The Slides editor on a phone (the phone kit, src/site/phone; plan batch P3)
//  · four tabs at the bottom: Slides, Add, Style, Notes; each opens a sheet over the page
//      Slides  the strip of slides (moved into the sheet while it's open: same buttons, same menus)
//      Add     slide, text, picture, camera, everything in the / menu
//      Style   layout, theme, style, animate, layers, freeform, high contrast, AI helper
//      Notes   the speaker notes box, and Comments
//    A row presses the toolbar's own button, so every action works exactly as on a computer.
//  · the toolbar shows only while something is selected (text, picture, table…): it is the format bar
//  On a computer none of this shows (the tab bar has no .ph-tabbar class there, see slides.css).
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { esc, ICONS } from './ui.js';
import { isPhone, openSheet, phoneTabBar } from '../site/phone/index.js';

let root, bar, sheet = null, openTab = null;

const press = a => { const b = root.querySelector(`.sl-toolbar [data-a="${a}"]`); if (b && !b.hidden) b.click(); };
const row = (icon, label, act, hint = '') => `<button type="button" class="ph-row" data-act="${act}">${icon || ''}<span>${esc(label)}</span>${hint ? `<small>${esc(hint)}</small>` : ''}</button>`;
const shown = a => { const b = root.querySelector(`.sl-toolbar [data-a="${a}"]`); return !!b && !b.hidden; };

function setActive(id) {
  openTab = id;
  bar.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
}

function close() { sheet?.close(); }

function open(id) {
  if (openTab === id) { close(); return; }
  sheet?.close(true);
  setActive(id);
  const done = () => { sheet = null; if (openTab === id) setActive(null); };
  if (id === 'slides') {
    const strip = root.querySelector('.sl-strip');
    const home = strip.parentElement;
    sheet = openSheet({ title: t('Slides'), modal: false, snap: 'half', className: 'sl-ph-sheet sl-ph-slides', closeLabel: t('Close'), parent: root,
      onClose: () => { home.prepend(strip); done(); } });
    sheet.body.append(strip);
    strip.querySelector('.sl-strip-item.current')?.scrollIntoView({ block: 'nearest' });
    // picking a slide shows it: the sheet steps away
    strip.addEventListener('click', function pick(e) {
      if (!sheet || !strip.isConnected) return strip.removeEventListener('click', pick);
      if (e.target.closest('.sl-strip-item') && !e.target.closest('.sl-strip-more')) { strip.removeEventListener('click', pick); setTimeout(close, 120); }
    });
    return;
  }
  if (id === 'notes') {
    const box = root.querySelector('.sl-notes');
    const home = box.parentElement, was = box.hidden;
    sheet = openSheet({ title: t('Speaker notes'), modal: false, className: 'sl-ph-sheet sl-ph-notes', closeLabel: t('Close'), parent: root,
      content: `<div class="sl-ph-notes-box"></div>${row(ICONS.comment, t('Comments'), 'comments')}`,
      onClose: () => { box.hidden = was; home.insertBefore(box, home.querySelector('.sl-comments')); done(); } });
    box.hidden = false;
    sheet.body.querySelector('.sl-ph-notes-box').append(box);
    wire();
    return;
  }
  const rows = id === 'add'
    ? row(ICONS.plus, t('New slide'), 'add-slide') + row(ICONS.text, t('Text'), 'add-text') + row(ICONS.image, t('Picture'), 'add-image')
      + (shown('add-camera') ? row(ICONS.camera, t('Camera'), 'add-camera') : '')
      + row(ICONS.grid, t('More: tables, charts, diagrams, classroom slides…'), 'insert')
    : row(ICONS.layout, t('Layout'), 'layout') + row(ICONS.palette, t('Theme'), 'theme') + row('', t('Style'), 'style', t('Fonts, colours, borders')) +
      row('', t('Animate'), 'motion') + row('', t('Layers'), 'layers') + row(ICONS.free, t('Freeform'), 'free') +
      row('', t('High contrast'), 'hc') + (shown('ai') ? row('', t('AI helper'), 'ai') : '');
  sheet = openSheet({ title: id === 'add' ? t('Add') : t('Style'), modal: true, className: 'sl-ph-sheet', closeLabel: t('Close'), parent: root, content: rows, onClose: done });
  wire();
}

function wire() {
  sheet.body.querySelectorAll('[data-act]').forEach(b => {
    b.onclick = () => {
      const a = b.dataset.act;
      close();
      if (a === 'hc') root.querySelector('.sl-vb-hc')?.click();
      else press(a);
    };
  });
}

export function initPhone(el) {
  root = el;
  bar = phoneTabBar({
    label: t('Editor'),
    tabs: [
      { id: 'slides', icon: ICONS.grid, label: t('Slides') },
      { id: 'add', icon: ICONS.plus, label: t('Add') },
      { id: 'style', icon: ICONS.palette, label: t('Style') },
      { id: 'notes', icon: ICONS.notes, label: t('Notes') },
    ],
    onChange: id => open(id),
  });
  bar.classList.add('sl-phone-tabs');
  bar.querySelectorAll('button').forEach(b => b.classList.remove('active'));   // nothing is open yet
  root.append(bar);
}

// Leaving the editor (or the phone turned into a wide screen): put the sheet away
export function closePhoneSheets() { if (sheet) sheet.close(true); }
export { isPhone };

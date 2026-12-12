// ═══════════════════════════════════════════════
//  Pixel on phones (plan batch P5). The editor's top bar keeps Back, the name, ⋯ and Export;
//  Timeline, Layers, Reference images, Send and Settings move into ⋯, which opens a sheet from the
//  bottom (the phone kit, src/site/phone). Each row presses the real (hidden) top-bar button, so
//  nothing about what they do changes. A tool's options (tap the tool again) also come up from the
//  bottom on phones: that's pixel.css (.px-opts-pop).
// ═══════════════════════════════════════════════
import { openSheet, closeSheets } from '../../site/phone/index.js';
import { ICONS } from './icons.js';

const ROWS = [
  // [button in the top bar, icon, label, a toggle that shows on/off]
  ['.px-timeline-btn', 'film', 'Timeline', 'px-show-timeline'],
  ['.px-layers-btn', 'layers', 'Layers', 'px-show-layers'],
  ['.px-refs-btn', 'image', 'Reference images'],
  ['.px-send-btn', 'share', 'Send to another device'],
  ['.px-settings', 'gear', 'Settings'],
];

export function initPhoneTop() {
  const more = document.querySelector('.px-more-btn');
  if (!more) return;
  more.innerHTML = ICONS.more;
  more.addEventListener('click', () => {
    const list = document.createElement('div');
    list.className = 'px-more-list';
    for (const [sel, icon, label, flag] of ROWS) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ph-row'; b.dataset.for = sel;
      b.innerHTML = `${ICONS[icon] || ''}<span>${label}</span>`;
      if (flag) {
        const on = document.body.classList.contains(flag);
        b.setAttribute('aria-pressed', String(on));
        b.insertAdjacentHTML('beforeend', `<small>${on ? 'Showing' : 'Hidden'}</small>`);
      }
      b.addEventListener('click', () => {
        sheet.close();
        // after the sheet is gone, so a pop-over the button opens isn't closed by this tap
        setTimeout(() => document.querySelector(sel)?.click(), 0);
      });
      list.append(b);
    }
    const sheet = openSheet({ title: 'More', content: list, modal: true, className: 'px-more-sheet', label: 'More' });
  });
  // going back to the gallery closes it
  document.querySelector('.px-back')?.addEventListener('click', () => closeSheets());
}

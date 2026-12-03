// ═══════════════════════════════════════════════
//  Pixel, in small: a 16 × 16 canvas with a heart, pencil / eraser / fill / colour picker,
//  and the ClassMap palette (the same 20 colours as the app). Nothing is saved.
// ═══════════════════════════════════════════════
import { lang, onLang } from '../shell.js';

const PALETTE = ['#2b1d1a', '#5a4740', '#8a746a', '#cfbc9b', '#f7efdf', '#fff8ec', '#08525f', '#0e8a9e', '#7fd0dc', '#3fe0d0', '#d93f4c', '#f25f6b', '#f8b4be', '#b86e0c', '#f5b544', '#ffd66b', '#1c8c5e', '#4fd69c', '#6e4fc0', '#b9a3ff'];
const ART = ['................', '................', '...KKK....KKK...', '..KRRRK..KRRRK..', '.KRWPRRKKRRRRDK.', '.KRPRRRRRRRRRDK.', '.KRRRRRRRRRRRDK.', '.KRRRRRRRRRRRDK.', '..KRRRRRRRRRDK..', '...KRRRRRRRDK...', '....KRRRRRDK....', '.....KRRRDK.....', '......KRDK......', '.......KK.......', '................', '................'];
const MAP = { K: '#2b1d1a', R: '#f25f6b', D: '#d93f4c', W: '#fff8ec', P: '#f8b4be' };
const ICONS = { pencil: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3', eraser: 'M8 20h12M5 15l8-8 5 5-6 6H8z', fill: 'M5 11l7-7 7 7-7 7zM5 11h14', picker: 'M14 4l6 6-2 2-6-6zM12 8l-7 7v4h4l7-7' };
const T = {
  en: { name: 'Heart', export: 'Export', tools: 'Tools', canvas: 'Pixel art canvas', pencil: 'Pencil', eraser: 'Eraser', fill: 'Fill', picker: 'Colour picker' },
  es: { name: 'Corazón', export: 'Exportar', tools: 'Herramientas', canvas: 'Lienzo de pixel art', pencil: 'Lápiz', eraser: 'Borrador', fill: 'Relleno', picker: 'Cuentagotas' },
};

export function mountPixel(root) {
  const px = ART.join('').split('').map(ch => MAP[ch] || null);
  let color = '#0e8a9e', tool = 'pencil', painting = false;
  root.classList.add('dm', 'dm-pixel');

  function render() {
    const t = T[lang()];
    root.innerHTML = `
      <div class="dp-top"><img src="/art/wren.webp" width="804" height="728" alt=""><b>ClassMap</b><em>Pixel</em><i aria-hidden="true">‹</i><span>${t.name}</span><u aria-hidden="true">↓ ${t.export}</u></div>
      <div class="dp-body">
        <div class="dp-tools" role="toolbar" aria-label="${t.tools}">${Object.keys(ICONS).map(k => `<button type="button" data-tool="${k}" aria-label="${t[k]}" aria-pressed="${tool === k}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[k]}"/></svg></button>`).join('')}</div>
        <div class="dp-mid"><div class="dp-grid" role="img" aria-label="${t.canvas}">${px.map((c, i) => `<i data-cell="${i}"${c ? ` style="background:${c}"` : ''}></i>`).join('')}</div><span class="dp-size">16 × 16</span></div>
        <div class="dp-pal"><div class="dp-fg"><i style="background:${color}"></i><span>${color.toUpperCase()}</span></div>
          <div class="dp-sw">${PALETTE.map(c => `<button type="button" data-color="${c}" aria-label="${c}" aria-pressed="${c === color}" style="background:${c}"></button>`).join('')}</div></div>
      </div>`;
  }
  const cellAt = e => { const el = document.elementFromPoint(e.clientX, e.clientY); return el?.dataset?.cell !== undefined && root.contains(el) ? +el.dataset.cell : -1; };
  function paintCell(i) {
    if (i < 0) return;
    const cell = root.querySelector(`[data-cell="${i}"]`);
    if (tool === 'picker') { if (px[i]) { color = px[i]; tool = 'pencil'; painting = false; render(); } return; }
    if (tool === 'fill') {
      const from = px[i], to = color; if (from === to) return;
      const stack = [i], seen = new Set();
      while (stack.length) {
        const k = stack.pop(); if (seen.has(k) || px[k] !== from) continue;
        seen.add(k); px[k] = to; const x = k % 16, y = (k / 16) | 0;
        if (x > 0) stack.push(k - 1); if (x < 15) stack.push(k + 1); if (y > 0) stack.push(k - 16); if (y < 15) stack.push(k + 16);
      }
      painting = false; render(); return;
    }
    const v = tool === 'eraser' ? null : color;
    if (px[i] === v) return;
    px[i] = v; cell.style.background = v || '';
  }
  root.addEventListener('pointerdown', e => {
    if (!e.target.closest('.dp-grid')) return;
    e.preventDefault(); painting = tool === 'pencil' || tool === 'eraser'; paintCell(cellAt(e));
  });
  const move = e => { if (painting) paintCell(cellAt(e)); };
  const up = () => { painting = false; };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tool) tool = b.dataset.tool;
    else if (b.dataset.color) { color = b.dataset.color; if (tool === 'eraser' || tool === 'picker') tool = 'pencil'; }
    else return;
    render();
  });

  const off = onLang(render);
  render();
  return { destroy() { off(); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); } };
}

// ═══════════════════════════════════════════════
//  ClassMap Slides: drawing each kind of block (read-only: present mode, thumbnails, Your decks;
//  the editor uses these too for everything that isn't edited in place).
//  Interactive bits work in present mode: toggles open, tabs switch, embed covers load on a tap,
//  buttons open a link or jump to a slide (present mode handles [data-goto]).
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { renderDoc } from './pm.js';
import { chartSVG } from './charts.js';
import { diagramSVG } from './diagrams.js';
import { providerName, embedKind } from './embeds.js';
import { luminance } from './themes.js';
import { renderClassBlock, CLASS_TYPES } from './classblocks.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mk = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

// Text colours by name, so drawings and icons follow the theme
export const colorVar = c => (['ink', 'teal', 'coral', 'amber', 'green'].includes(c) ? `var(--s-c-${c})` : c === 'accent' ? 'var(--s-accent)' : c === 'white' ? '#FFFFFF' : c === 'black' ? '#111111' : 'var(--s-fg)');

// A pen stroke as a smooth path. pts = [x, y, pressure(0–100), …]
export function strokePath(pts) {
  const n = pts.length / 3;
  if (n < 1) return '';
  if (n === 1) return `M${pts[0]},${pts[1]} l0.01,0`;
  let d = `M${pts[0]},${pts[1]}`;
  for (let i = 1; i < n - 1; i++) {
    const x = pts[i * 3], y = pts[i * 3 + 1], nx = pts[i * 3 + 3], ny = pts[i * 3 + 4];
    d += ` Q${x},${y} ${(x + nx) / 2},${(y + ny) / 2}`;
  }
  return d + ` L${pts[(n - 1) * 3]},${pts[(n - 1) * 3 + 1]}`;
}
export const strokeWidth = s => { const n = s.pts.length / 3; let p = 0; for (let i = 0; i < n; i++) p += s.pts[i * 3 + 2]; return Math.max(1, s.s * (0.55 + (n ? p / n / 100 : 0.5) * 0.9)); };
export function drawingSVG(b) {
  const paths = b.strokes.map(s => `<path d="${strokePath(s.pts)}" fill="none" stroke="${colorVar(s.c)}" stroke-width="${strokeWidth(s).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${s.hl ? ' stroke-opacity="0.38"' : ''}/>`).join('');
  return `<svg viewBox="0 0 ${b.w} ${b.h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(b.alt || t('Drawing'))}">${paths}</svg>`;
}

// One block, read-only
export function renderBlock(b, { imageEl }) {
  let e;
  switch (b.type) {
    case 'text': e = renderDoc(b.doc); break;
    case 'image': e = imageEl(b); break;
    case 'video': {
      e = mk('figure', `sl-video size-${b.size || 'l'}`);
      const v = mk('video');
      v.controls = true; v.playsInline = true; v.preload = 'metadata';
      v.dataset.asset = b.asset;
      if (b.alt) v.setAttribute('aria-label', b.alt);
      e.append(v);
      break;
    }
    case 'table': {
      e = mk('div', 'sl-table-wrap');
      const tb = mk('table', 'sl-table');
      b.rows.forEach((r, i) => {
        const tr = mk('tr');
        r.forEach(c => { const td = mk(i === 0 && b.header ? 'th' : 'td'); td.textContent = c; tr.append(td); });
        tb.append(tr);
      });
      e.append(tb);
      break;
    }
    case 'chart': e = mk('figure', `sl-chart size-${b.size || 'l'}`, chartSVG(b)); break;
    case 'diagram': e = mk('figure', `sl-diagram size-${b.size || 'l'}`, diagramSVG(b)); break;
    case 'drawing': e = mk('figure', `sl-drawing size-${b.size || 'l'}`, drawingSVG(b)); break;
    case 'icon':
      e = mk('div', `sl-icon size-${b.size || 's'}`, `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${esc(b.alt || b.name)}">${b.svg}</svg>`);
      e.style.color = colorVar(b.color);
      break;
    case 'embed': e = embedEl(b); break;
    case 'button': {
      e = mk('div', 'sl-button-wrap');
      const a = mk('a', `sl-btnblock look-${b.look || 'solid'}`);
      a.textContent = b.label;
      if (b.sound) { a.href = '#'; a.dataset.sound = b.sound; a.classList.add('has-sound'); a.setAttribute('role', 'button'); }
      else if (b.slide) { a.href = '#'; a.dataset.goto = b.slide; }
      else if (b.href) { a.href = b.href; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      else a.href = '#';
      e.append(a);
      break;
    }
    case 'sources': {
      e = mk('div', 'sl-sources');
      const title = b.title ?? t('Sources');
      e.innerHTML = `${title ? `<h3 class="sl-sources-h">${esc(title)}</h3>` : ''}<ol>${b.items.map(i => {
        let host = '';
        try { host = new URL(i.url).hostname.replace(/^www\./, ''); } catch { /* */ }
        return `<li><a href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">${esc(i.title || i.url)}</a>${i.title && host ? ` <span class="sl-src-host">${esc(host)}</span>` : ''}</li>`;
      }).join('')}</ol>`;
      break;
    }
    case 'toggle': {
      e = mk('details', 'sl-toggle');
      if (b.open) e.open = true;
      const s = mk('summary');
      s.textContent = b.title || t('More');
      e.append(s, Object.assign(renderDoc(b.doc), { className: 'sl-text sl-toggle-body' }));
      break;
    }
    case 'tabs': {
      e = mk('div', 'sl-tabs');
      const list = mk('div', 'sl-tablist');
      list.setAttribute('role', 'tablist');
      const panels = b.tabs.map((x, i) => {
        const btn = mk('button', 'sl-tab');
        btn.type = 'button';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(i === 0));
        btn.textContent = x.label || t('Tab {}', i + 1);
        list.append(btn);
        const p = renderDoc(x.doc);
        p.classList.add('sl-tabpanel');
        p.setAttribute('role', 'tabpanel');
        p.hidden = i !== 0;
        btn.addEventListener('click', ev => {
          ev.stopPropagation();
          [...list.children].forEach((c, j) => c.setAttribute('aria-selected', String(j === i)));
          panels.forEach((q, j) => { q.hidden = j !== i; });
        });
        return p;
      });
      e.append(list, ...panels);
      break;
    }
    case 'card': e = mk('div', `sl-cardblock tone-${b.tone || 'plain'}`); e.append(renderDoc(b.doc)); break;
    case 'shape': e = shapeEl(b); if (b.doc) { const tx = renderDoc(b.doc); tx.classList.add('sl-shape-text'); e.append(tx); } break;
    default: e = CLASS_TYPES.includes(b.type) ? renderClassBlock(b) : mk('div');
  }
  e.dataset.id = b.id;
  e.dataset.mm = b.mm || b.id;      // Magic Move: a copied block keeps its original's key
  return e;
}

// An embed shows a cover until it's tapped; nothing is fetched before that
export function embedEl(b) {
  const e = mk('figure', `sl-embed size-${b.size || 'l'}`);
  const who = providerName(b);
  const cover = mk('div', 'sl-embed-cover');
  cover.innerHTML = `<span class="sl-embed-kind">${esc(t(embedKind(b.provider)))}</span>
    <b class="sl-embed-who">${esc(who)}</b>
    <span class="sl-embed-url">${esc(b.url)}</span>
    <button type="button" class="sl-embed-load">${esc(t('Load from {}', who))}</button>
    <small>${esc(t('Loading it shares your internet address with {}.', who))}</small>`;
  e.append(cover);
  cover.querySelector('.sl-embed-load').addEventListener('click', ev => {
    ev.stopPropagation();
    loadEmbed(e, b);
  });
  return e;
}
export function loadEmbed(fig, b) {
  const f = document.createElement('iframe');
  f.src = b.src;
  f.title = providerName(b);
  f.allow = 'fullscreen; picture-in-picture; clipboard-write; encrypted-media';
  f.allowFullscreen = true;
  f.referrerPolicy = 'strict-origin-when-cross-origin';
  f.loading = 'eager';
  fig.querySelector('.sl-embed-cover')?.replaceWith(f);
  fig.classList.add('loaded');
}

// ── Shapes (from PowerPoint, or Insert → Shape). Drawn to the block's own proportions. ──
const isHex = c => /^#[0-9a-f]{6}$/i.test(c || '');
const paint = c => (!c ? 'none' : isHex(c) ? c : colorVar(c));
export function shapeEl(b) {
  const e = mk('div', `sl-shape size-${b.size || 'm'}`);
  e.style.aspectRatio = String(b.ar || 1.6);
  // text on the shape: light or dark, whichever reads on the fill
  e.style.color = !b.fill ? '' : isHex(b.fill) ? (luminance(b.fill) < 0.4 ? '#FFFFFF' : '#111111') : 'var(--s-bg)';
  e.innerHTML = shapeSVG(b);
  return e;
}
export function shapeSVG(b) {
  const W = Math.round(100 * (b.ar || 1.6) * 100) / 100, H = 100;
  const px = b.box?.w ? W / b.box.w : 0.25;               // viewBox units per design pixel
  const sw = b.line ? Math.max(0.5, (b.lw || 2) * px) : 0;
  const i = sw / 2;
  const fill = paint(b.fill), stroke = b.line ? paint(b.line) : 'none';
  const at = `fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"`;
  const n = Math.min(W * 0.3, 50), hw = Math.min(W * 0.45, 55), hh = Math.min(45, W * 0.5);
  let d;
  switch (b.shape) {
    case 'ellipse': d = `<ellipse cx="${W / 2}" cy="50" rx="${W / 2 - i}" ry="${50 - i}" ${at}/>`; break;
    case 'roundRect': d = `<rect x="${i}" y="${i}" width="${W - sw}" height="${H - sw}" rx="${Math.min(W, H) * 0.16}" ${at}/>`; break;
    case 'triangle': d = `<path d="M${W / 2},${i} L${W - i},${H - i} L${i},${H - i} Z" ${at}/>`; break;
    case 'rtTriangle': d = `<path d="M${i},${i} L${W - i},${H - i} L${i},${H - i} Z" ${at}/>`; break;
    case 'diamond': d = `<path d="M${W / 2},${i} L${W - i},50 L${W / 2},${H - i} L${i},50 Z" ${at}/>`; break;
    case 'rightArrow': d = `<path d="M${i},25 H${W - hw} V${i} L${W - i},50 L${W - hw},${H - i} V75 H${i} Z" ${at}/>`; break;
    case 'leftArrow': d = `<path d="M${W - i},25 H${hw} V${i} L${i},50 L${hw},${H - i} V75 H${W - i} Z" ${at}/>`; break;
    case 'upArrow': d = `<path d="M${W * 0.25},${H - i} V${hh} H${i} L${W / 2},${i} L${W - i},${hh} H${W * 0.75} V${H - i} Z" ${at}/>`; break;
    case 'downArrow': d = `<path d="M${W * 0.25},${i} V${H - hh} H${i} L${W / 2},${H - i} L${W - i},${H - hh} H${W * 0.75} V${i} Z" ${at}/>`; break;
    case 'chevron': d = `<path d="M${i},${i} H${W - n} L${W - i},50 L${W - n},${H - i} H${i} L${n},50 Z" ${at}/>`; break;
    case 'homePlate': d = `<path d="M${i},${i} H${W - n} L${W - i},50 L${W - n},${H - i} H${i} Z" ${at}/>`; break;
    case 'hexagon': d = `<path d="M${n / 2},${i} H${W - n / 2} L${W - i},50 L${W - n / 2},${H - i} H${n / 2} L${i},50 Z" ${at}/>`; break;
    case 'star5': {
      const pts = [];
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 0.4 : 1; pts.push(`${(W / 2 + (W / 2 - i) * r * Math.cos(a)).toFixed(1)},${(52 + (50 - i) * r * Math.sin(a)).toFixed(1)}`); }
      d = `<polygon points="${pts.join(' ')}" ${at}/>`;
      break;
    }
    case 'line': {
      const lw = Math.max(1, (b.lw || 3) * px), s = paint(b.line || b.fill || 'ink');
      const [x1, y1, x2, y2] = b.flat === 'h' ? [0, 50, W, 50] : b.flat === 'v' ? [W / 2, 0, W / 2, H] : (b.flip || '').includes('h') !== (b.flip || '').includes('v') ? [W, 0, 0, H] : [0, 0, W, H];
      d = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${s}" stroke-width="${lw}" stroke-linecap="round"/>`;
      break;
    }
    default: d = `<rect x="${i}" y="${i}" width="${W - sw}" height="${H - sw}" ${at}/>`;
  }
  const flip = b.shape !== 'line' && b.flip ? ` style="transform:scale(${b.flip.includes('h') ? -1 : 1},${b.flip.includes('v') ? -1 : 1})"` : '';
  return `<svg class="sl-shape-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"${flip}>${d}</svg>`;
}

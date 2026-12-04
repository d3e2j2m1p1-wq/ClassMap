// ═══════════════════════════════════════════════
//  ClassMap Slides: drawing each kind of block (read-only: present mode, thumbnails, Your decks;
//  the editor uses these too for everything that isn't edited in place).
//  Interactive bits work in present mode: toggles open, tabs switch, embed covers load on a tap,
//  buttons open a link or jump to a slide (present mode handles [data-goto]).
// ═══════════════════════════════════════════════
import { t } from './i18n.js';
import { renderDoc } from './pm.js';
import { applyStyle, svgFill, markers, DASH, cssColor } from './style.js';
import { chartSVG } from './charts.js';
import { shownRows, isFormula } from './formulas.js';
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
      const shown = shownRows(b.rows);   // Slides 18: formulas show their answers
      b.rows.forEach((r, i) => {
        const tr = mk('tr');
        r.forEach((c, j) => { const td = mk(i === 0 && b.header ? 'th' : 'td', isFormula(c) ? 'sl-fx' : ''); td.textContent = shown[i][j]; tr.append(td); });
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
    case 'sticky': e = mk('div', `sl-sticky c-${b.color || 'yellow'}`); e.append(renderDoc(b.doc)); break;   // Slides 17
    case 'shape': e = shapeEl(b); if (b.doc) { const tx = renderDoc(b.doc); tx.classList.add('sl-shape-text'); e.append(tx); } break;
    case 'connector': {
      // drawn once the slide is on the page (style.js layoutSlide): it needs where the two blocks are
      e = mk('div', 'sl-connector');
      Object.assign(e.dataset, { from: b.from, to: b.to, route: b.route || 'straight', head: b.head || 'arrow', tail: b.tail || 'none', lw: String(b.lw || 4), dash: b.dash || '', color: cssColor(b.line) || colorVar(b.line || 'ink') });
      e.innerHTML = '<svg class="sl-cn-svg" preserveAspectRatio="none" aria-hidden="true"></svg>';
      break;
    }
    default: e = CLASS_TYPES.includes(b.type) ? renderClassBlock(b) : mk('div');
  }
  e.dataset.id = b.id;
  e.dataset.mm = b.mm || b.id;      // Magic Move: a copied block keeps its original's key
  if (b.type !== 'connector') applyStyle(e, b);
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
  const st = b.style || {};
  const bd = st.bd;                                   // Style panel border, else the shape's own outline
  const lineC = bd ? bd.c : b.line, lineW = bd ? bd.w : b.lw || 2;
  const sw = lineC ? Math.max(0.5, lineW * px) : 0;
  const i = sw / 2;
  const sf = st.fill ? svgFill(st.fill, b.id) : null;
  const fill = sf ? sf.paint : paint(b.fill), stroke = lineC ? paint(lineC) : 'none';
  const dash = bd && DASH[bd.d] ? ` stroke-dasharray="${DASH[bd.d](sw)}" stroke-linecap="round"` : '';
  const at = `fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"${dash}`;
  const defs = sf?.defs || '';
  const q = (k, v) => (v * (b.ar || 1.6) * 100) / 100;     // x in viewBox units (W wide)
  const poly = pts => `<polygon points="${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" ${at}/>`;
  const star = (n, inner) => { const pts = []; for (let k = 0; k < n * 2; k++) { const a = -Math.PI / 2 + (k * Math.PI) / n, r = k % 2 ? inner : 1; pts.push([W / 2 + (W / 2 - i) * r * Math.cos(a), 50 + (50 - i) * r * Math.sin(a)]); } return poly(pts); };
  const ngon = n => { const pts = []; for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + (k * 2 * Math.PI) / n; pts.push([W / 2 + (W / 2 - i) * Math.cos(a), 50 + (50 - i) * Math.sin(a)]); } return poly(pts); };
  void q;
  const n = Math.min(W * 0.3, 50), hw = Math.min(W * 0.45, 55), hh = Math.min(45, W * 0.5);
  let d;
  switch (b.shape) {
    case 'ellipse': d = `<ellipse cx="${W / 2}" cy="50" rx="${W / 2 - i}" ry="${50 - i}" ${at}/>`; break;
    case 'roundRect': d = `<rect x="${i}" y="${i}" width="${W - sw}" height="${H - sw}" rx="${st.r ? Math.min(W, H) / 2 * Math.min(1, st.r / 100) : Math.min(W, H) * 0.16}" ${at}/>`; break;
    // Slides 10: more shapes
    case 'pentagon': d = ngon(5); break;
    case 'octagon': d = ngon(8); break;
    case 'star4': d = star(4, 0.42); break;
    case 'star6': d = star(6, 0.55); break;
    case 'burst': d = star(12, 0.78); break;
    case 'parallelogram': d = `<path d="M${W * 0.22},${i} H${W - i} L${W * 0.78},${H - i} H${i} Z" ${at}/>`; break;
    case 'trapezoid': d = `<path d="M${W * 0.2},${i} H${W * 0.8} L${W - i},${H - i} H${i} Z" ${at}/>`; break;
    case 'plus': d = `<path d="M${W * 0.36},${i} H${W * 0.64} V36 H${W - i} V64 H${W * 0.64} V${H - i} H${W * 0.36} V64 H${i} V36 H${W * 0.36} Z" ${at}/>`; break;
    case 'heart': d = `<path d="M${W / 2},${H - i} C${W * 0.1},70 ${i},45 ${i},28 C${i},12 ${W * 0.14},${i + 2} ${W * 0.28},${i + 2} C${W * 0.4},${i + 2} ${W / 2},14 ${W / 2},24 C${W / 2},14 ${W * 0.6},${i + 2} ${W * 0.72},${i + 2} C${W * 0.86},${i + 2} ${W - i},12 ${W - i},28 C${W - i},45 ${W * 0.9},70 ${W / 2},${H - i} Z" ${at}/>`; break;
    case 'speech': d = `<path d="M${W * 0.08},${i} H${W * 0.92} Q${W - i},${i} ${W - i},10 V62 Q${W - i},72 ${W * 0.92},72 H${W * 0.34} L${W * 0.16},${H - i} L${W * 0.2},72 H${W * 0.08} Q${i},72 ${i},62 V10 Q${i},${i} ${W * 0.08},${i} Z" ${at}/>`; break;
    case 'thought': d = `<path d="M${W * 0.2},64 C${W * 0.02},66 ${W * 0.02},36 ${W * 0.16},32 C${W * 0.14},10 ${W * 0.4},4 ${W * 0.48},16 C${W * 0.56},2 ${W * 0.84},4 ${W * 0.84},26 C${W - i},28 ${W - i},58 ${W * 0.82},62 C${W * 0.8},76 ${W * 0.56},78 ${W * 0.5},68 C${W * 0.42},80 ${W * 0.22},78 ${W * 0.2},64 Z" ${at}/><circle cx="${W * 0.2}" cy="82" r="5" ${at}/><circle cx="${W * 0.12}" cy="94" r="3" ${at}/>`; break;
    case 'cloud': d = `<path d="M${W * 0.22},${H - i} C${W * 0.04},${H - i} ${i},70 ${W * 0.12},58 C${W * 0.06},34 ${W * 0.28},24 ${W * 0.38},32 C${W * 0.42},8 ${W * 0.7},4 ${W * 0.74},28 C${W * 0.94},24 ${W - i},52 ${W * 0.88},62 C${W - i},76 ${W * 0.9},${H - i} ${W * 0.78},${H - i} Z" ${at}/>`; break;
    case 'banner': d = `<path d="M${i},${i} H${W - i} L${W * 0.9},50 L${W - i},${H - i} H${i} L${W * 0.1},50 Z" ${at}/>`; break;
    case 'tag': d = `<path d="M${i},${i} H${W * 0.8} L${W - i},50 L${W * 0.8},${H - i} H${i} Z" ${at}/><circle cx="${W * 0.8}" cy="50" r="6" fill="var(--s-bg)"/>`; break;
    case 'ring': d = `<path fill-rule="evenodd" d="M${W / 2},${i} A${W / 2 - i},${50 - i} 0 1 1 ${W / 2 - 0.01},${i} Z M${W / 2},28 A${W * 0.22},22 0 1 0 ${W / 2 + 0.01},28 Z" ${at}/>`; break;
    case 'doubleArrow': d = `<path d="M${i},50 L${hw * 0.8},${i} V25 H${W - hw * 0.8} V${i} L${W - i},50 L${W - hw * 0.8},${H - i} V75 H${hw * 0.8} V${H - i} Z" ${at}/>`; break;
    case 'frame': d = `<path fill-rule="evenodd" d="M${i},${i} H${W - i} V${H - i} H${i} Z M${W * 0.1},14 V86 H${W * 0.9} V14 Z" ${at}/>`; break;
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
      const mk = markers(b, 'ln-' + String(b.id).replace(/[^\w-]/g, ''), s);
      const dd = DASH[b.dash] ? ` stroke-dasharray="${DASH[b.dash](lw)}"` : '';
      d = `<defs>${mk.defs}</defs><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${s}" stroke-width="${lw}" stroke-linecap="round"${dd}${mk.start}${mk.end}/>`;
      break;
    }
    default: d = `<rect x="${i}" y="${i}" width="${W - sw}" height="${H - sw}" ${at}/>`;
  }
  const flip = b.shape !== 'line' && b.flip ? ` style="transform:scale(${b.flip.includes('h') ? -1 : 1},${b.flip.includes('v') ? -1 : 1})"` : '';
  return `<svg class="sl-shape-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"${flip}>${defs ? `<defs>${defs}</defs>` : ''}${d}</svg>`;
}

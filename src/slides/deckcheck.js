// ═══════════════════════════════════════════════
//  ClassMap Slides: Deck check. A quick look over the whole deck before teaching or sharing,
//  by fixed rules (no AI): pictures without alt text, slides without a title, too much text,
//  text that runs off a slide, empty slides, two slides with the same title, links that say
//  only "click here", tables without a header row. Each one says which slide; some fix in a tap.
//  Slides 21: words that are hard to read against what's behind them (contrast, measured on the
//  drawn slide, so pictures and colour fills count), and freeform slides that may read out of order.
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { $, el, esc, openDialog } from './ui.js';
import { FORMATS, fmtOf, docText } from './model.js';
import { proseWords } from './blockdata.js';
import { stage } from './export.js';
import { overflowing } from './render.js';
import { snap } from './export.js';
import { contrast } from './themes.js';
import { readsOddly } from './readorder.js';

export const TOO_MANY_WORDS = 70;
const VAGUE = /^(click here|here|link|this link|more|read more|this|haz clic aquí|haga clic aquí|clic aquí|aquí|enlace|este enlace|más|leer más)$/i;
// The kinds, in the order they're listed (most important first)
export const KINDS = {
  alt: ['Pictures without alt text', 'Add alt text'],
  contrast: ['Words that are hard to read', 'Make the words readable'],
  overflow: ['Text runs off the slide', ''],
  title: ['Slides without a title', ''],
  order: ['Slides that may be read in the wrong order', 'Read top to bottom'],
  text: ['A lot of text', ''],
  empty: ['Empty slides', 'Delete the slide'],
  dup: ['Two slides with the same title', ''],
  link: ['Links that don’t say where they go', ''],
  table: ['Tables without a header row', 'Turn on the header row'],
};
const wordsOf = s => s.blocks.map(b => proseWords(b, docText)).join(' ').split(/\s+/).filter(Boolean).length;
const links = doc => {
  const out = [];
  const walk = n => { if (!n) return; if (n.type === 'text' && n.marks?.some(m => m.type === 'link')) out.push(n.text); (n.content || []).forEach(walk); };
  walk(doc);
  return out;
};
const headingOf = s => {
  for (const b of s.blocks) {
    const h = (b.type === 'text' || b.type === 'card') && (b.doc?.content || []).find(n => n.type === 'heading');
    if (h) { const x = docText({ type: 'doc', content: [h] }).trim(); if (x) return x; }
  }
  return '';
};
const docsOf = b => (b.type === 'tabs' ? (b.tabs || []).map(x => x.doc) : b.doc ? [b.doc] : []);
const hasContent = s => s.blocks.some(b => b.type !== 'text' || docText(b.doc).trim());
// a slide that's just its title (a section break) has a title, so it isn't empty

// → [{ kind, slide (id), n (1-based), block?, note }]
export async function checkDeck(deck, { measure = true } = {}) {
  const found = [];
  const add = (kind, s, note, block = null) => found.push({ kind, slide: s.id, n: deck.slides.indexOf(s) + 1, block, note });
  const fixed = fmtOf(deck).fixed;
  const seen = new Map();
  for (const s of deck.slides) {
    if (!hasContent(s)) { add('empty', s, t('Nothing on this slide yet.')); continue; }
    for (const b of s.blocks) {
      if (b.type === 'image' && !String(b.alt || '').trim() && !b.decorative) add('alt', s, t('A picture with no description for screen readers.'), b.id);
      if (b.type === 'table' && b.header === false && (b.rows?.length || 0) > 1) add('table', s, t('Screen readers read tables by their header row.'), b.id);
      for (const d of docsOf(b)) for (const l of links(d)) if (VAGUE.test(l.trim())) add('link', s, t('A link says “{}”: say where it goes instead.', l.trim()));
    }
    // a title is a heading (a slide that starts with a plain sentence has none)
    const title = headingOf(s);
    const onlyPictures = s.blocks.every(b => b.type === 'image' || b.type === 'video');
    if (!title && !onlyPictures && deck.slides.length > 1) add('title', s, t('A title helps everyone follow along, and screen readers use it.'));
    if (title) {
      const key = title.toLowerCase();
      if (seen.has(key) && !/\((continued|continuación)\)$/i.test(title)) add('dup', s, t('Same title as slide {}: “{}”.', seen.get(key), title));
      else seen.set(key, deck.slides.indexOf(s) + 1);
    }
    const w = wordsOf(s);
    if (fixed && w > TOO_MANY_WORDS) add('text', s, t('{} words: a lot to read on one slide.', w));
  }
  // what runs off a slide, and how readable the words are, only show once it's drawn
  if (measure) {
    const st = await stage(deck);
    try {
      for (const it of st.shells) {
        if (fixed && overflowing(it.shell)) add('overflow', it.slide, t('Make it shorter, or move some of it to a new slide.'));
        const heights = new Map([...it.shell.querySelectorAll('[data-id]')].map(e => [e.dataset.id, e.offsetHeight]));
        if (fixed && readsOddly(it.slide, heights)) add('order', it.slide, t('Screen readers go through it in the order things were added, not from top to bottom.'));
        for (const c of await contrastOf(it.shell).catch(() => [])) {
          found.push({ kind: 'contrast', slide: it.slide.id, n: deck.slides.indexOf(it.slide) + 1, block: c.block, color: c.fix, nofix: !c.block,
            note: t('Contrast {}:1, but words this size need {}:1: “{}”', c.ratio.toFixed(1), c.need, c.text) });
        }
      }
    } finally { st.done(); }
  } else for (const s of deck.slides) if (fixed && readsOddly(s)) add('order', s, t('Screen readers go through it in the order things were added, not from top to bottom.'));
  const order = Object.keys(KINDS);
  return found.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.n - b.n);
}

// The dialog. actions: { go(slideId), fix(finding) → Promise } ; it re-checks after a fix.
export async function deckCheckDialog(deck, actions) {
  const body = el('div', { class: 'sl-dialog-col sl-check' });
  let found = [];
  let out = null;
  const draw = async () => {
    body.innerHTML = `<p class="sl-hint-line" role="status">${esc(t('Checking…'))}</p>`;
    found = await checkDeck(deck);
    if (!found.length) { body.innerHTML = `<p class="sl-check-ok" role="status">${esc(t('Everything looks good: every slide has a title, every picture has alt text, and nothing runs off a slide.'))}</p>`; return; }
    const groups = Object.keys(KINDS).filter(k => found.some(f => f.kind === k));
    body.innerHTML = `<p class="sl-hint-line" role="status">${esc(tn(found.length, '{} thing to look at', '{} things to look at'))}</p>` + groups.map(k => `<section class="sl-check-group"><h3>${esc(t(KINDS[k][0]))}</h3><ul>${found.map((f, i) => f.kind !== k ? '' : `<li><span><b>${esc(t('Slide {}', f.n))}</b> ${esc(f.note)}</span>
      <span class="sl-check-btns"><button type="button" class="sl-btn sl-btn-ghost" data-go="${i}">${esc(t('Go to slide'))}</button>${KINDS[k][1] && !f.nofix ? `<button type="button" class="sl-btn sl-btn-ghost" data-fix="${i}">${esc(t(KINDS[k][1]))}</button>` : ''}</span></li>`).join('')}</ul></section>`).join('');
  };
  body.addEventListener('click', async e => {
    const g = e.target.closest('[data-go]'), f = e.target.closest('[data-fix]');
    if (g) { out = { go: found[+g.dataset.go].slide }; $('.sl-dialog-x', body.closest('.sl-overlay')).click(); }
    if (f) { const done = await actions.fix(found[+f.dataset.fix]); if (done) await draw(); body.querySelector('button')?.focus(); }
  });
  const p = openDialog({ title: t('Deck check'), body, className: 'sl-wide-dialog sl-check-dialog', actions: [{ label: t('Close'), kind: 'primary', value: null }] });
  await draw();
  await p;
  if (out?.go) actions.go(out.go);
}

// ── Contrast, measured (WCAG AA: 4.5:1, or 3:1 for big or bold words) ──
const hex2 = n => n.toString(16).padStart(2, '0');
const toHex = (r, g, b) => '#' + hex2(r) + hex2(g) + hex2(b);
const rgbaOf = css => { const m = String(css).match(/[\d.]+/g) || [0, 0, 0]; return [+m[0], +m[1], +m[2], m[3] == null ? 1 : +m[3]]; };
// Each block's words against what's really behind them: the slide is drawn without its words,
// and the colours behind each line are read from the picture.
export async function contrastOf(shell) {
  const sr = shell.getBoundingClientRect(), k = sr.width / (shell.offsetWidth || sr.width) || 1;
  const runs = [];
  const walk = document.createTreeWalker(shell, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const text = n.nodeValue.trim();
    const e = n.parentElement;
    if (!text || !e || e.closest('svg, [aria-hidden="true"], .sl-fx, .sl-curved, video, iframe')) continue;
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    const rg = document.createRange();
    rg.selectNodeContents(n);
    const rects = [...rg.getClientRects()].filter(r => r.width > 3 && r.height > 3);
    if (!rects.length) continue;
    const size = parseFloat(cs.fontSize) || 16, bold = (+cs.fontWeight || 400) >= 700;
    runs.push({ color: rgbaOf(cs.color), need: size >= 24 || (bold && size >= 18.66) ? 3 : 4.5, rects, block: e.closest('[data-id]')?.dataset.id || null, text });
  }
  if (!runs.length) return [];
  // the slide without its words
  shell.classList.add('sl-ctr-hide');
  let bmp;
  try { bmp = await createImageBitmap(await snap(shell, { scale: 1 })); } finally { shell.classList.remove('sl-ctr-hide'); }
  const W = shell.offsetWidth, H = shell.offsetHeight;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
  g.drawImage(bmp, 0, 0, W, H);
  bmp.close?.();
  const px = g.getImageData(0, 0, W, H).data;
  const at = (x, y) => { x = Math.max(0, Math.min(W - 1, Math.round(x))); y = Math.max(0, Math.min(H - 1, Math.round(y))); const i = (y * W + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  const worst = new Map();       // block (or 'chrome') → the hardest to read
  for (const r of runs) {
    const ratios = [], backs = [];
    for (const q of r.rects) {
      const x0 = (q.left - sr.left) / k, y0 = (q.top - sr.top) / k, w = q.width / k, h = q.height / k;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
        const bg = at(x0 + w * (i + 0.5) / 6, y0 + h * (j + 0.5) / 3);
        const [cr, cg, cb, ca] = r.color;
        const fg = [cr * ca + bg[0] * (1 - ca), cg * ca + bg[1] * (1 - ca), cb * ca + bg[2] * (1 - ca)].map(Math.round);
        ratios.push(contrast(toHex(...fg), toHex(...bg)));
        backs.push(bg);
      }
    }
    ratios.sort((a, b) => a - b);
    const ratio = ratios[Math.floor(ratios.length * 0.2)];           // the harder part of the line
    if (ratio >= r.need) continue;
    const key = r.block || 'chrome', had = worst.get(key);
    if (had && had.ratio / had.need <= ratio / r.need) continue;
    // the fix: black or white words, whichever reads better on what's behind them
    const mid = backs[Math.floor(backs.length / 2)];
    const fix = contrast('#000000', toHex(...mid)) >= contrast('#FFFFFF', toHex(...mid)) ? '#000000' : '#FFFFFF';
    worst.set(key, { block: r.block, ratio, need: r.need, fix, text: r.text.length > 40 ? r.text.slice(0, 39) + '…' : r.text });
  }
  return [...worst.values()];
}

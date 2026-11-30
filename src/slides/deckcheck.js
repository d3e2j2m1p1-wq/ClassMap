// ═══════════════════════════════════════════════
//  ClassMap Slides: Deck check. A quick look over the whole deck before teaching or sharing,
//  by fixed rules (no AI): pictures without alt text, slides without a title, too much text,
//  text that runs off a slide, empty slides, two slides with the same title, links that say
//  only "click here", tables without a header row. Each one says which slide; some fix in a tap.
// ═══════════════════════════════════════════════
import { t, tn } from './i18n.js';
import { $, el, esc, openDialog } from './ui.js';
import { FORMATS, docText } from './model.js';
import { proseWords } from './blockdata.js';
import { stage } from './export.js';
import { overflowing } from './render.js';

export const TOO_MANY_WORDS = 70;
const VAGUE = /^(click here|here|link|this link|more|read more|this|haz clic aquí|haga clic aquí|clic aquí|aquí|enlace|este enlace|más|leer más)$/i;
// The kinds, in the order they're listed (most important first)
export const KINDS = {
  alt: ['Pictures without alt text', 'Add alt text'],
  overflow: ['Text runs off the slide', ''],
  title: ['Slides without a title', ''],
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
  const fixed = FORMATS[deck.format]?.fixed;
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
  // what runs off a slide only shows once it's drawn
  if (measure && fixed) {
    const st = await stage(deck);
    try { st.shells.forEach(it => { if (overflowing(it.shell)) add('overflow', it.slide, t('Make it shorter, or move some of it to a new slide.')); }); } finally { st.done(); }
  }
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
      <span class="sl-check-btns"><button type="button" class="sl-btn sl-btn-ghost" data-go="${i}">${esc(t('Go to slide'))}</button>${KINDS[k][1] ? `<button type="button" class="sl-btn sl-btn-ghost" data-fix="${i}">${esc(t(KINDS[k][1]))}</button>` : ''}</span></li>`).join('')}</ul></section>`).join('');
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

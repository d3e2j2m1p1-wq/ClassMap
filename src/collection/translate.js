// ═══════════════════════════════════════════════
//  ClassMap Library · Collection in Spanish.
//  The Collection pages are written in English (they came from Vetro). In Spanish, this
//  translates what's on screen as it appears (text, and placeholder / title / aria-label /
//  alt), using the dictionary in ./es.js, and keeps up as React changes the page.
//  Never translated: what people add or type (titles, notes, names: marked data-no-i18n),
//  inputs, and the parts with their own Spanish (the Shelf, the app bar, the account button).
//  A phrase with no Spanish yet is listed in window.__collMissing (the tests check it).
// ═══════════════════════════════════════════════
import ES from './es.js';

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP = '[data-no-i18n], script, style, noscript, textarea, input, svg, .lb-embed, .cm-bar, .cm-acct, [data-account], .theme-switch';
const norm = s => String(s).replace(/\s+/g, ' ').trim();
const missing = new Set();
let exact = null, templates = null;
const cache = new Map();
const done = new WeakMap();       // text node → the Spanish we put there
const doneAttr = new WeakMap();   // element → { attr: the Spanish we put there }

function compile() {
  exact = new Map(); templates = [];
  for (const [en, es] of Object.entries(ES)) {
    const k = norm(en);
    if (!/\{n?\}/.test(k)) { exact.set(k, es); continue; }
    // {n} is a number, {} is anything (a title, a name, a date)
    const src = k.split(/(\{n?\})/).map(p => p === '{}' ? '(.+?)' : p === '{n}' ? '([\\d.,]+)' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
    templates.push({ re: new RegExp('^' + src + '$'), out: es, weight: k.replace(/\{n?\}/g, '').length });
  }
  templates.sort((a, b) => b.weight - a.weight);
}

export function tr(text) {
  const k = norm(text);
  if (!k || !/[A-Za-z]{2}/.test(k)) return null;
  if (cache.has(k)) return cache.get(k);
  if (!exact) compile();
  const out = lookup(k, 0);
  if (out == null) missing.add(k);
  cache.set(k, out);
  return out;
}
function lookup(k, depth) {
  let out = exact.get(k) ?? null;
  if (out == null && depth < 2) for (const t of templates) {
    const m = t.re.exec(k);
    if (!m) continue;
    // the parts that change can be app words too ("{} · On this device" holding "4 titles")
    const vals = m.slice(1).map(v => lookup(norm(v), depth + 1) ?? v);
    let i = 0;
    out = t.out.replace(/\{(\d*|n)\}/g, (_, n) => (/^\d+$/.test(n) ? vals[+n] : vals[i++]) ?? '');
    break;
  }
  // "Anime · 12 episodes": each part on its own
  if (out == null && depth < 2 && k.includes(' · ')) {
    const parts = k.split(' · ');
    const done = parts.map(p => lookup(p, depth + 1) ?? p);
    if (done.join(' · ') !== k) out = done.join(' · ');
  }
  return out;
}

const skipped = el => !el || !!el.closest(SKIP);
function doText(node) {
  const el = node.parentElement;
  if (skipped(el)) return;
  if (done.get(node) === node.data) return;          // already ours
  const es = tr(node.data);
  if (es == null) return;
  const lead = node.data.match(/^\s*/)[0], trail = node.data.match(/\s*$/)[0];
  const out = lead + es + trail;
  done.set(node, out);
  if (node.data !== out) node.data = out;
}
function doAttrs(el) {
  if (!el.closest || el.closest('[data-no-i18n], script, style, .lb-embed, .cm-bar, .cm-acct')) return;
  let rec = doneAttr.get(el);
  for (const a of ATTRS) {
    const cur = el.getAttribute(a);
    if (cur == null || (rec && rec[a] === cur)) continue;
    const es = tr(cur);
    if (es == null) continue;
    (rec ||= {})[a] = es;
    doneAttr.set(el, rec);
    if (cur !== es) el.setAttribute(a, es);
  }
}
function walk(root) {
  if (root.nodeType === 3) { doText(root); return; }
  if (root.nodeType !== 1) return;
  if (root.matches && root.matches('input, textarea') && !root.closest('[data-no-i18n], .lb-embed')) { doAttrs(root); return; }
  if (root.closest && skipped(root)) return;
  doAttrs(root);
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: n => {
      if (n.nodeType !== 1 || !n.matches(SKIP)) return NodeFilter.FILTER_ACCEPT;
      if (n.matches('input, textarea')) doAttrs(n);   // what's typed stays; the placeholder is ours
      return NodeFilter.FILTER_REJECT;
    },
  });
  let n;
  while ((n = tw.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
}

export function startSpanish(root = document.body) {
  if (typeof window !== 'undefined') window.__collMissing = missing;
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') doText(m.target);
      else doAttrs(m.target);
    }
  }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  walk(root);
}

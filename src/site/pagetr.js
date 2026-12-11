// ═══════════════════════════════════════════════
//  A page translator: an app written in English shows in another language by translating what
//  appears on screen (text, and title / aria-label / placeholder / alt), as it appears, from a
//  dictionary of English → that language. The same idea as Seating's translator (src/i18n/i18n.js),
//  made general; used by Pixel.
//    const tr = pageTranslator({ dict });   tr.start(document.body);   tr.t('Leave without saving?')
//  Dictionary keys are the English as it shows on screen:
//    {} anything · {n} a number · {t} one of the app's own words (it must translate too)
//    {0} {1} in the translation when the order changes
//  Only text found in the dictionary changes, so names people typed stay as they are (unless a name
//  is exactly one of the app's words, like the default "Untitled", which then reads in the language).
//  Never translated: [data-no-i18n] (and what's inside), inputs' values, textareas, script, style.
//  In development, English with no translation is collected in tr.missing (the tests check it).
// ═══════════════════════════════════════════════
const ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
const norm = s => String(s).replace(/\s+/g, ' ').trim();

export function pageTranslator({ dict, skip = '[data-no-i18n], script, style, textarea, svg text', ignore = null }) {
  const exact = new Map(), templates = [];
  for (const [en, out] of Object.entries(dict)) {
    const k = norm(en);
    if (!/\{(n|t|\d*)\}/.test(k)) { exact.set(k, out); continue; }
    const kinds = [];
    const src = k.split(/(\{(?:n|t|\d*)\})/).map(p => {
      if (p === '{}' || p === '{t}' || /^\{\d+\}$/.test(p)) { kinds.push(p); return '(.+?)'; }
      if (p === '{n}') { kinds.push(p); return '(-?\\d+(?:[.,]\\d+)?)'; }
      return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    templates.push({ re: new RegExp('^' + src + '$'), out, kinds, weight: k.replace(/\{(n|t|\d*)\}/g, '').length + (k.includes('{n}') ? 0.5 : 0) });
  }
  templates.sort((a, b) => b.weight - a.weight);       // the most specific first
  const cache = new Map();
  const missing = new Set();
  const isWords = k => /[A-Za-z]{2}/.test(k) && !(ignore && ignore.test(k));

  function lookup(k, depth) {
    const hit = exact.get(k);
    if (hit != null) return hit;
    if (depth > 1) return null;
    for (const tp of templates) {
      const m = tp.re.exec(k);
      if (!m) continue;
      // the parts that change are translated too when they're app words ("Delete Layer 1" → "Borrar Capa 1")
      const tr = m.slice(1).map(v => lookup(norm(v), depth + 1));
      if (tp.kinds.some((kind, i) => kind === '{t}' && tr[i] == null)) continue;      // {t}: must be one of the app's words
      const vals = tr.map((v, i) => v ?? m[i + 1]);
      let i = 0;
      return tp.out.replace(/\{(\d*|n|t)\}/g, (_, n) => (/^\d+$/.test(n) ? vals[+n] : vals[i++]) ?? '');
    }
    return null;
  }
  function translate(text) {
    const k = norm(text);
    if (!k || !/[A-Za-z]/.test(k)) return text;
    if (cache.has(k)) return cache.get(k) ?? text;
    let out = lookup(k, 0);
    // "a · b · c": each part on its own
    if (out == null && k.includes(' · ')) {
      const parts = k.split(' · '), tr = parts.map(p => lookup(p, 0) ?? p);
      if (tr.some((p, i) => p !== parts[i])) out = tr.join(' · ');
    }
    cache.set(k, out);
    if (out == null && isWords(k)) missing.add(k);
    return out ?? text;
  }

  const original = new WeakMap(), originalAttr = new WeakMap();
  const skipped = el => !!el?.closest?.(skip);
  function doText(node) {
    if (skipped(node.parentElement)) return;
    const cur = node.data, known = original.get(node);
    const en = known && known.out === cur ? known.en : cur;     // the app changed it since: that's the new English
    const tr = translate(en);
    if (tr === en) return;
    const out = en.match(/^\s*/)[0] + tr + en.match(/\s*$/)[0];
    original.set(node, { en, out });
    if (node.data !== out) node.data = out;
  }
  function doAttrs(el) {
    if (el.closest('[data-no-i18n], script, style')) return;
    let rec = originalAttr.get(el);
    for (const a of ATTRS) {
      const cur = el.getAttribute(a);
      if (cur == null) continue;
      const known = rec?.[a];
      const en = known && known.out === cur ? known.en : cur;
      const tr = translate(en);
      if (tr === en) continue;
      rec ||= {};
      rec[a] = { en, out: tr };
      originalAttr.set(el, rec);
      if (cur !== tr) el.setAttribute(a, tr);
    }
  }
  function walk(root) {
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 || root.closest?.('[data-no-i18n]')) return;
    doAttrs(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.nodeType === 1 && n.matches('[data-no-i18n], script, style, noscript') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let n;
    while ((n = tw.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
  }
  let observer = null;
  return {
    translate,
    t: translate,
    missing,
    start(root = document.body) {
      walk(root);
      observer = new MutationObserver(list => {
        for (const m of list) {
          if (m.type === 'childList') m.addedNodes.forEach(walk);
          else if (m.type === 'characterData') doText(m.target);
          else if (m.type === 'attributes') doAttrs(m.target);
        }
      });
      observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    },
    stop() { observer?.disconnect(); },
  };
}

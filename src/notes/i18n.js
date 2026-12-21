// ═══════════════════════════════════════════════
//  The new ClassMap Notes: English or Spanish, following ClassMap's language setting ('cm-lang',
//  shared with every app), else the browser's language. The same t() as Slides:
//  t('Trash') → the words for the current language; {} in a phrase is filled in order.
//  What people type (note names, list items) is never translated.
// ═══════════════════════════════════════════════
import ES from './es.js';

const KEY = 'cm-lang';
let lang = 'en';
try { lang = localStorage.getItem(KEY) || (/^es\b/i.test(navigator.language || '') ? 'es' : 'en'); } catch { /* blocked */ }
if (lang !== 'es') lang = 'en';

export const getLang = () => lang;

// A phrase with no Spanish yet is listed here (the tests check it stays empty)
const missing = new Set();
if (typeof window !== 'undefined') window.__notesMissing = missing;

export function t(en, ...args) {
  let s = en;
  if (lang === 'es') {
    if (Object.prototype.hasOwnProperty.call(ES, en)) s = ES[en];
    else missing.add(en);
  }
  let i = 0;
  return s.replace(/\{\}/g, () => String(args[i++] ?? ''));
}
// Plurals: tn(n, '{} day', '{} days')
export const tn = (n, one, many) => t(n === 1 ? one : many, n);

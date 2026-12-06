// ═══════════════════════════════════════════════
//  ClassMap Library: English or Spanish, following ClassMap's language setting ('cm-lang',
//  shared with the seating charts, Notes and Slides), else the browser's language.
//  t('Saved') → the words for the current language; {} in a phrase is filled in order.
//  What people type (book titles, authors, levels) is never translated.
// ═══════════════════════════════════════════════
import ES from './es.js';
import { termsEn, termsEs } from '../site/terms.js';

const KEY = 'cm-lang';
let lang = 'en';
try { lang = localStorage.getItem(KEY) || (/^es\b/i.test(navigator.language || '') ? 'es' : 'en'); } catch { /* blocked */ }
if (lang !== 'es') lang = 'en';

export const getLang = () => lang;
export function setLang(l) {
  lang = l === 'es' ? 'es' : 'en';
  try { localStorage.setItem(KEY, lang); } catch { /* private mode */ }
  document.documentElement.lang = lang;
}
// A phrase with no Spanish yet is listed here (the tests check it stays empty)
const missing = new Set();
if (typeof window !== 'undefined') window.__libMissing = missing;

export function t(en, ...args) {
  let s = en;
  if (lang === 'es') {
    if (Object.prototype.hasOwnProperty.call(ES, en)) s = ES[en];
    else missing.add(en);
  }
  s = lang === 'es' ? termsEs(s) : termsEn(s);   // the words for lists and people from Make it yours
  let i = 0;
  return s.replace(/\{\}/g, () => String(args[i++] ?? ''));
}
// Plurals: tn(n, '{} book', '{} books')
export const tn = (n, one, many) => t(n === 1 ? one : many, n);

// ═══════════════════════════════════════════════
//  ClassMap Slides: the reading-level meter. Counted on the device from the slide's words:
//  English uses the Flesch-Kincaid grade, Spanish the Fernández-Huerta score. It's a rough
//  guide (short slides fool every formula), so it shows only with enough text.
// ═══════════════════════════════════════════════
const ES = /\b(el|la|los|las|de|del|que|y|en|un|una|es|por|con|para|se|su|al|lo|como|más|pero|sus|le|ya|o|este|sí|porque|esta|muy|también|cuando|son|hay)\b/g;
const EN = /\b(the|of|and|to|in|is|you|that|it|he|was|for|on|are|as|with|his|they|at|be|this|have|from|or|one|had|by|but|not|what|all|were|we|when|can|there|which|do|how|their|if|will|each)\b/g;
export function guessLang(text, fallback = 'en') {
  const t = text.toLowerCase(), es = (t.match(ES) || []).length, en = (t.match(EN) || []).length;
  if (/[ñ¿¡]/.test(t)) return 'es';
  return es > en ? 'es' : en > es ? 'en' : fallback;
}
function sylEn(w) {
  w = w.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  return Math.max(1, (w.match(/[aeiouy]{1,2}/g) || []).length);
}
const sylEs = w => Math.max(1, (w.toLowerCase().replace(/[^a-záéíóúüñ]/g, '').replace(/[iuü](?=[aeoáéó])|(?<=[aeoáéó])[iuy](?![aeiouáéíóú])/g, '').match(/[aeiouáéíóúü]+/g) || []).length);

// → null (too little text) or { lang, grade?, score?, band }
export function readingLevel(text, fallback = 'en') {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  const words = clean.match(/[\p{L}’'-]+/gu) || [];
  if (words.length < 12) return null;
  // each line on a slide reads like its own sentence
  const sentences = Math.max(1, (String(text).match(/[.!?]+(\s|$)|\n+/g) || []).length);
  const lang = guessLang(clean, fallback);
  if (lang === 'es') {
    const syl = words.reduce((a, w) => a + sylEs(w), 0);
    const P = (syl / words.length) * 100, F = (sentences / words.length) * 100;
    const score = Math.round(206.84 - 0.6 * P - 1.02 * F);
    const band = score >= 90 ? 'Very easy' : score >= 80 ? 'Easy' : score >= 70 ? 'Fairly easy' : score >= 60 ? 'Standard' : score >= 50 ? 'Fairly hard' : score >= 30 ? 'Hard' : 'Very hard';
    return { lang, score, band };
  }
  const syl = words.reduce((a, w) => a + sylEn(w), 0);
  const grade = Math.max(1, Math.round(0.39 * (words.length / sentences) + 11.8 * (syl / words.length) - 15.59));
  const band = grade <= 3 ? 'Very easy' : grade <= 5 ? 'Easy' : grade <= 8 ? 'Fairly easy' : grade <= 10 ? 'Standard' : grade <= 12 ? 'Fairly hard' : 'Hard';
  return { lang, grade: Math.min(grade, 16), band };
}

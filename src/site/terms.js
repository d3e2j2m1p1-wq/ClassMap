// ═══════════════════════════════════════════════
//  The words for your lists and the people in them, chosen once and used by every app.
//  ClassMap's own text is written with "class" and "student" (Spanish "clase", "estudiante" or
//  "alumno"). By default they show as "list" and "person/people"; in Make it yours you can pick
//  Class, Team, Group or your own word, and Students, Players, Members or your own.
//  Only ClassMap's own wording changes (the apps pass their text through termsEn / termsEs);
//  names people typed never come here. Saved on this device ('cm-terms').
// ═══════════════════════════════════════════════
const KEY = 'cm-terms';

// en: [one, many]; es: [one, many, 'f' | 'm']
export const LIST_WORDS = {
  list: { en: ['list', 'lists'], es: ['lista', 'listas', 'f'] },
  class: { en: ['class', 'classes'], es: ['clase', 'clases', 'f'] },
  team: { en: ['team', 'teams'], es: ['equipo', 'equipos', 'm'] },
  group: { en: ['group', 'groups'], es: ['grupo', 'grupos', 'm'] },
};
export const PEOPLE_WORDS = {
  people: { en: ['person', 'people'], es: ['persona', 'personas', 'f'] },
  students: { en: ['student', 'students'], es: ['estudiante', 'estudiantes', 'm'] },
  players: { en: ['player', 'players'], es: ['jugador', 'jugadores', 'm'] },
  members: { en: ['member', 'members'], es: ['miembro', 'miembros', 'm'] },
};

// List and People unless set; the tests run with the words the apps are written in
// (VITE_TERMS_DEFAULT=class in playwright.config.js), so their checks read as written
const DEFAULT = (() => { try { return import.meta.env?.VITE_TERMS_DEFAULT === 'class' ? ['class', 'students'] : ['list', 'people']; } catch { return ['list', 'people']; } })();
let cached = null;
function read() {
  if (cached) return cached;
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { s = {}; }
  const pick = (table, id, custom, dflt) => {
    if (id === 'custom' && custom && clean(custom.en?.[0]) && clean(custom.en?.[1])) {
      const en = [clean(custom.en[0]).toLowerCase(), clean(custom.en[1]).toLowerCase()];
      const es = [clean(custom.es?.[0]) || en[0], clean(custom.es?.[1]) || en[1], custom.es?.[2] === 'f' ? 'f' : 'm'].map((w, i) => i < 2 ? w.toLowerCase() : w);
      return { id: 'custom', en, es };
    }
    const w = table[id] ? id : dflt;
    return { id: w, ...table[w] };
  };
  cached = { list: pick(LIST_WORDS, s.list, s.listCustom, DEFAULT[0]), people: pick(PEOPLE_WORDS, s.people, s.peopleCustom, DEFAULT[1]), saved: s };
  return cached;
}
const clean = w => String(w || '').replace(/[^\p{L}\p{N}' -]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24);

export const getTerms = () => read();
// what Make it yours shows: { list, listCustom, people, peopleCustom }
// (Your own word is shown as picked even before its words are typed in; until then the default shows)
export const savedTerms = () => {
  const { list, people, saved } = read();
  return { list: saved.list === 'custom' ? 'custom' : list.id, people: saved.people === 'custom' ? 'custom' : people.id, listCustom: saved.listCustom, peopleCustom: saved.peopleCustom };
};
export function setTerms(next) {
  const s = { ...read().saved, ...next };
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ }
  cached = null;
  enCache.clear(); esCache.clear();
  try { window.dispatchEvent(new CustomEvent('cm-terms')); } catch { /* not in a page */ }
}
// another tab or app changed them
try { window.addEventListener('storage', e => { if (e.key === KEY) { cached = null; enCache.clear(); esCache.clear(); window.dispatchEvent(new CustomEvent('cm-terms')); } }); } catch { /* not in a page */ }

// ── English ──
const cap = (w, like) => (like[0] === like[0].toUpperCase() && like[0] !== like[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w);
const enCache = new Map();
export function termsEn(text) {
  if (!text || !/class|student/i.test(text)) return text;
  if (enCache.has(text)) return enCache.get(text);
  const { list, people } = read();
  const out = String(text).replace(/\b(an? )?(class(?:es)?|student(?:s)?)\b('s|')?/gi, (m, art, word, poss) => {
    const lower = word.toLowerCase();
    const isList = lower.startsWith('class');
    const many = isList ? lower === 'classes' : lower === 'students';
    const T = isList ? list.en : people.en;
    let w = T[many ? 1 : 0];
    if (word === word.toUpperCase() && word.length > 1) w = w.toUpperCase();
    else w = cap(w, word);
    let a = '';
    if (art) {
      const an = /^[aeiou]/i.test(w);
      a = (art[0] === 'A' ? (an ? 'An ' : 'A ') : (an ? 'an ' : 'a '));
    }
    let p = poss || '';
    if (p === "'" && !/s$/i.test(w)) p = "'s";          // students' → people's
    return a + w + p;
  });
  enCache.set(text, out);
  return out;
}

// ── Spanish: the word, and the little words around it that must agree with it ──
const F2M = { la: 'el', las: 'los', una: 'un', unas: 'unos', esta: 'este', estas: 'estos', esa: 'ese', esas: 'esos', toda: 'todo', todas: 'todos',
  otra: 'otro', otras: 'otros', nueva: 'nuevo', nuevas: 'nuevos', alguna: 'algún', algunas: 'algunos', ninguna: 'ningún', primera: 'primer', segunda: 'segundo',
  misma: 'mismo', mismas: 'mismos', distintas: 'distintos', varias: 'varios', aquella: 'aquel', cuántas: 'cuántos', cuánta: 'cuánto', vuestra: 'vuestro', nuestra: 'nuestro', nuestras: 'nuestros' };
const M2F = Object.fromEntries(Object.entries(F2M).map(([f, m]) => [m, f]).concat([['del', 'de la'], ['al', 'a la'], ['un', 'una'], ['algún', 'alguna'], ['ningún', 'ninguna'], ['primer', 'primera']]));
// words that can come after the noun and agree with it
const ADJ_F2M = { nueva: 'nuevo', nuevas: 'nuevos', llamada: 'llamado', llamadas: 'llamados', vacía: 'vacío', vacías: 'vacíos', entera: 'entero', elegida: 'elegido',
  elegidas: 'elegidos', seleccionada: 'seleccionado', guardada: 'guardado', importada: 'importado', importadas: 'importados', creada: 'creado', abierta: 'abierto',
  fijadas: 'fijados', fijada: 'fijado', distintas: 'distintos', ausentes: 'ausentes', sentadas: 'sentados', sentada: 'sentado', marcadas: 'marcados', marcada: 'marcado',
  etiquetadas: 'etiquetados', etiquetada: 'etiquetado', nuevas: 'nuevos', juntas: 'juntos', separadas: 'separados', elegidas: 'elegidos', ubicadas: 'ubicados', ubicada: 'ubicado' };
const ADJ_M2F = Object.fromEntries(Object.entries(ADJ_F2M).map(([f, m]) => [m, f]));
const swapCase = (to, from) => (from[0] === from[0].toUpperCase() && from[0] !== from[0].toLowerCase() ? to[0].toUpperCase() + to.slice(1) : to);
const esCache = new Map();

export function termsEs(text) {
  if (!text || !/clase|estudiante|alumn/i.test(text)) return text;
  if (esCache.has(text)) return esCache.get(text);
  const { list, people } = read();
  // split into words and the gaps between them, so the words around the noun can be changed
  const parts = String(text).split(/([\p{L}]+)/u);
  for (let i = 1; i < parts.length; i += 2) {
    const word = parts[i], low = word.toLowerCase();
    let srcG, T, many;
    if (low === 'clase' || low === 'clases') { srcG = 'f'; T = list.es; many = low === 'clases'; }
    else if (low === 'estudiante' || low === 'estudiantes' || /^alumn[oa]s?$/.test(low)) { srcG = /^alumna/.test(low) ? 'f' : 'm'; T = people.es; many = /s$/.test(low); }
    else continue;
    let to = T[many ? 1 : 0];
    if (word === word.toUpperCase() && word.length > 1) to = to.toUpperCase(); else to = swapCase(to, word);
    parts[i] = to;
    const dstG = T[2];
    if (srcG === dstG) continue;
    const table = srcG === 'f' ? F2M : M2F, adj = srcG === 'f' ? ADJ_F2M : ADJ_M2F;
    // up to three words before ("de la", "toda la", "una nueva", "Esta es una")
    for (let back = i - 2, n = 0; back >= 1 && n < 3; back -= 2, n++) {
      if (!/^\s+$/.test(parts[back + 1])) break;      // only across plain spaces
      const w = parts[back], lw = w.toLowerCase();
      // "de la clase" → "del equipo"; "a la clase" → "al equipo"
      if (srcG === 'f' && lw === 'la' && back >= 3 && /^\s+$/.test(parts[back - 1]) && /^(de|a)$/i.test(parts[back - 2])) {
        parts[back - 2] = swapCase(parts[back - 2].toLowerCase() === 'de' ? 'del' : 'al', parts[back - 2]); parts[back - 1] = ''; parts[back] = ''; parts[back + 1] = ' '; break;
      }
      if (srcG === 'm' && (lw === 'del' || lw === 'al')) { parts[back] = swapCase(lw === 'del' ? 'de la' : 'a la', w); break; }
      if (table[lw]) parts[back] = swapCase(table[lw], w);
      else if (!/^(cada|tu|tus|su|sus|mi|mis|dos|tres|los|las|el|es)$/.test(lw)) break;
    }
    // one word after ("clase nueva", "una clase llamada")
    if (i + 2 < parts.length && /^\s+$/.test(parts[i + 1])) {
      const w = parts[i + 2], lw = w.toLowerCase();
      if (adj[lw]) parts[i + 2] = swapCase(adj[lw], w);
    }
  }
  const out = parts.join('').replace(/ {2,}/g, ' ');
  esCache.set(text, out);
  return out;
}
export const terms = (text, lang) => (lang === 'es' ? termsEs(text) : termsEn(text));

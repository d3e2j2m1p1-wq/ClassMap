// ═══════════════════════════════════════════════
//  The Spanish content pages (guides, privacy, contact), made from the English ones.
//    node tools/es-pages.mjs            writes es/… from the English pages and tools/es-pages.json
//    node tools/es-pages.mjs --check    fails if a page is out of date or a text has no Spanish
//    node tools/es-pages.mjs --missing  prints the English texts that have no Spanish yet
//  Each paragraph, heading, list item, cell, button and label is translated whole (its bold, links and
//  code included), so word order can change. Titles, descriptions, tooltips and the diagrams' words too.
//  Links to pages that have a Spanish version point to it; the page says it's Spanish (lang, canonical,
//  hreflang). After changing an English page: run --missing, add the Spanish to es-pages.json, run it.
// ═══════════════════════════════════════════════
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://classmap.dev';
// English page → its Spanish address
export const PAGES = {
  '/seating-chart-maker/': '/es/creador-de-mapas-de-asientos/',
  '/guides/': '/es/guias/',
  '/guides/how-to-make-a-seating-chart/': '/es/guias/como-hacer-un-mapa-de-asientos/',
  '/guides/classroom-seating-arrangements/': '/es/guias/distribucion-de-asientos-en-el-aula/',
  '/guides/boy-girl-seating-chart/': '/es/guias/mapa-de-asientos-nino-nina/',
  '/guides/group-seating-pairs-and-tables/': '/es/guias/asientos-para-trabajo-en-grupo/',
  '/guides/seating-chart-for-substitute-teachers/': '/es/guias/mapa-de-asientos-para-suplentes/',
  '/guides/separating-students/': '/es/guias/separar-estudiantes/',
  '/guides/classmap-notes/': '/es/guias/classmap-notes/',
  '/guides/classmap-slides/': '/es/guias/classmap-slides/',
  '/guides/classmap-library/': '/es/guias/classmap-library/',
  '/privacy/': '/es/privacidad/',
  '/contact/': '/es/contacto/',
};
// Pages kept for people who still use a retiring app, but left out of the sitemap and of search (noindex)
export const UNLISTED = new Set(['/guides/classmap-slides/']);
const DICT_FILE = path.join(ROOT, 'tools', 'es-pages.json');

const CONTAINERS = new Set(['title', 'h1', 'h2', 'h3', 'h4', 'p', 'li', 'dt', 'dd', 'th', 'td', 'figcaption', 'summary', 'legend', 'button', 'span', 'a', 'label', 'text', 'caption', 'small', 'b', 'strong', 'em', 'code', 'option']);
const INLINE = new Set(['b', 'i', 'em', 'strong', 'a', 'code', 'small', 'span', 'br', 'kbd', 'sup', 'sub', 'u', 'mark', 'abbr', 'time', 'wbr']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const ATTRS = ['aria-label', 'title', 'alt', 'placeholder'];
const norm = s => String(s).replace(/\s+/g, ' ').trim();
const words = s => /[A-Za-z]{2}/.test(s.replace(/<[^>]*>/g, '').replace(/&\w+;/g, ''));
// Not to translate: the product names, an email address
const KEEP = /^(Español|English|ClassMap|ClassMap Notes|ClassMap Slides|ClassMap Library|ClassMap Pixel|classmapcreate@gmail\.com|A|B|C|D|[A-Z]\d?)$/;

// ── Finding the texts in a page ──
// units: { start, end, key }  (start/end: the inner HTML of a leaf element, or a loose bit of text)
export function units(html) {
  const out = [];
  const re = /<!--[\s\S]*?-->|<![^>]*>|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<\/?([a-zA-Z][\w-]*)([^>]*)>|[^<]+/g;
  const stack = [];          // { tag, innerStart, leaf, hasText }
  let m;
  const textRuns = [];       // loose text (not inside a leaf container), checked after
  while ((m = re.exec(html))) {
    const tok = m[0];
    if (tok.startsWith('<!') || /^<(script|style)\b/i.test(tok)) continue;
    if (tok[0] !== '<') {
      if (stack.length && stack.some(s => s.tag === 'svg') && stack.at(-1).tag !== 'text' && stack.at(-1).tag !== 'title') continue;
      textRuns.push({ start: m.index, end: m.index + tok.length, owner: stack.at(-1) });
      continue;
    }
    const tag = m[1].toLowerCase();
    if (tok[1] === '/') {
      // close up to the matching tag
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag !== tag) continue;
        const el = stack[i];
        stack.length = i;
        if (CONTAINERS.has(tag) && el.leaf) {
          const inner = html.slice(el.innerStart, m.index);
          if (words(inner)) out.push({ start: el.innerStart, end: m.index, key: norm(inner), el });
        }
        // a parent with a non-inline child is not a leaf
        if (stack.length && !INLINE.has(tag)) stack.at(-1).leaf = false;
        break;
      }
      continue;
    }
    if (stack.length && !INLINE.has(tag)) stack.at(-1).leaf = false;
    if (VOID.has(tag) || tok.endsWith('/>')) continue;
    stack.push({ tag, innerStart: m.index + tok.length, leaf: true });
  }
  // nested leaves: keep the outermost leaf only (a <b> inside a <p> goes with its <p>)
  out.sort((a, b) => a.start - b.start || b.end - a.end);
  const leaves = [];
  for (const u of out) if (!leaves.some(l => u.start >= l.start && u.end <= l.end)) leaves.push(u);
  // loose text outside every leaf ("Message" in a label that also holds a box)
  for (const r of textRuns) {
    if (leaves.some(l => r.start >= l.start && r.end <= l.end)) continue;
    const k = norm(html.slice(r.start, r.end));
    if (k && words(k)) leaves.push({ start: r.start, end: r.end, key: k });
  }
  return leaves.filter(u => !KEEP.test(u.key)).sort((a, b) => a.start - b.start);
}
function attrUnits(html) {
  const out = [];
  const re = new RegExp(`\\s(${ATTRS.join('|')})="([^"]*)"`, 'g');
  let m;
  while ((m = re.exec(html))) if (words(m[2]) && !KEEP.test(m[2])) out.push({ start: m.index + m[0].indexOf('"') + 1, end: m.index + m[0].length - 1, key: norm(m[2]) });
  // the head's descriptions
  const meta = /<meta (?:name="description"|property="og:(?:title|description)") content="([^"]*)"/g;
  while ((m = meta.exec(html))) out.push({ start: m.index + m[0].length - 1 - m[1].length, end: m.index + m[0].length - 1, key: norm(m[1]) });
  return out;
}

// ── Making the Spanish page ──
const read = p => fs.readFileSync(path.join(ROOT, p.replace(/^\//, ''), 'index.html'), 'utf8');
const esFile = p => path.join(ROOT, p.replace(/^\//, ''), 'index.html');

function resolveLinks(html, from) {
  // every link and picture as a full path from the site's root; pages with a Spanish version → that
  return html.replace(/\s(href|src)="([^"#]*)(#[^"]*)?"/g, (all, a, url, hash = '') => {
    if (/^(https?:|mailto:|data:|tel:)/.test(url)) return all;
    let abs = url === '' ? from : new URL(url, SITE + from).pathname;
    if (a === 'href' && PAGES[abs]) abs = PAGES[abs];
    return ` ${a}="${abs}${hash}"`;
  });
}
function translateJsonLd(html, t) {
  return html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (all, a, json, c) => {
    const o = JSON.parse(json);
    for (const k of ['headline', 'name', 'description']) if (typeof o[k] === 'string' && t(o[k]) != null) o[k] = t(o[k]);
    if (o.url && PAGES[new URL(o.url).pathname]) o.url = SITE + PAGES[new URL(o.url).pathname];
    o.inLanguage = 'es';
    return a + '\n' + JSON.stringify(o, null, 2) + '\n' + c;
  });
}
// the head: language, canonical, hreflang; the language link in the menu
export function alternates(en) {
  const es = PAGES[en];
  return `<link rel="alternate" hreflang="en" href="${SITE}${en}">\n<link rel="alternate" hreflang="es" href="${SITE}${es}">\n<link rel="alternate" hreflang="x-default" href="${SITE}${en}">`;
}
export const langLink = (to, href) => (to === 'es'
  ? `<a class="lang-link keep" href="${href}" hreflang="es" lang="es" data-lang="es" data-short="ES">Español</a>`
  : `<a class="lang-link keep" href="${href}" hreflang="en" lang="en" data-lang="en" data-short="EN">English</a>`);

// Someone who chose a language in any ClassMap app ('cm-lang') goes to this page in it, before it draws
export const FOLLOW = `<script>try{var l=localStorage.getItem('cm-lang'),a=l&&l!==document.documentElement.lang&&document.querySelector('link[rel=alternate][hreflang='+l+']');if(a)location.replace(a.href.replace(/^https:\\/\\/classmap\\.dev/,'')+location.hash)}catch(e){}</script>`;
// The English page gets its hreflang links, the early language check and the Español link (once)
export function englishPage(en) {
  let html = read(en);
  if (!html.includes('hreflang="es"')) {
    html = html.replace(`<link rel="canonical" href="${SITE}${en}">`, `<link rel="canonical" href="${SITE}${en}">\n${alternates(en)}\n${FOLLOW}`);
    html = html.replace(/(<nav aria-label="Main">[\s\S]*?)(\s*<a class="btn btn-small")/, `$1\n      ${langLink('es', PAGES[en])}$2`);
  }
  return html.replace(/<a class="lang-link[^"]*"[^>]*>[^<]*<\/a>/, langLink('es', PAGES[en]));
}

export function buildPage(en, dict, missing = new Set()) {
  const t = k => (Object.prototype.hasOwnProperty.call(dict, norm(k)) ? dict[norm(k)] : null);
  let html = englishPage(en);
  // texts and attributes, from the end so the positions stay right
  const edits = [...units(html), ...attrUnits(html)].sort((a, b) => b.start - a.start);
  for (const u of edits) {
    const es = t(u.key);
    if (es == null) { missing.add(u.key); continue; }
    const raw = html.slice(u.start, u.end);
    html = html.slice(0, u.start) + raw.match(/^\s*/)[0] + es + raw.match(/\s*$/)[0] + html.slice(u.end);
  }
  html = translateJsonLd(html, t);
  html = resolveLinks(html, en);
  const es = PAGES[en];
  html = html.replace('<html lang="en">', '<html lang="es">')
    .replace(`<link rel="canonical" href="${SITE}${en}">`, `<link rel="canonical" href="${SITE}${es}">`)
    .replace(`<meta property="og:url" content="${SITE}${en}">`, `<meta property="og:url" content="${SITE}${es}">\n<meta property="og:locale" content="es_419">`)
    .replace(/<link rel="alternate" hreflang="en"[\s\S]*?hreflang="x-default"[^>]*>/, alternates(en))
    .replace(/<a class="lang-link[^"]*"[^>]*>[^<]*<\/a>/, langLink('en', en));
  return html.replace('<!DOCTYPE html>\n', '<!DOCTYPE html>\n<!-- Made by tools/es-pages.mjs from ' + en + 'index.html: change the English page and tools/es-pages.json, then run node tools/es-pages.mjs -->\n');
}

// ── Running it ──
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2] || '';
  const dict = fs.existsSync(DICT_FILE) ? Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(DICT_FILE, 'utf8'))).map(([k, v]) => [norm(k), v])) : {};
  const missing = new Set();
  const built = Object.keys(PAGES).map(en => [en, buildPage(en, dict, missing)]);
  if (mode === '--missing') { console.log(JSON.stringify(Object.fromEntries([...missing].map(k => [k, ''])), null, 2)); process.exit(0); }
  if (missing.size) { console.error(`${missing.size} texts have no Spanish yet (node tools/es-pages.mjs --missing):\n  ` + [...missing].slice(0, 20).join('\n  ')); process.exit(1); }
  let stale = 0;
  for (const en of Object.keys(PAGES)) {
    const f = esFile(en), html = englishPage(en);
    if (mode === '--check') { if (fs.readFileSync(f, 'utf8') !== html) { console.error('Out of date: ' + en + ' (its Spanish link)'); stale++; } continue; }
    fs.writeFileSync(f, html);
  }
  for (const [en, html] of built) {
    const f = esFile(PAGES[en]);
    if (mode === '--check') { if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== html) { console.error('Out of date: ' + PAGES[en]); stale++; } continue; }
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, html);
  }
  if (stale) process.exit(1);
  console.log(mode === '--check' ? 'The Spanish pages are up to date.' : `Wrote ${built.length} Spanish pages.`);
}

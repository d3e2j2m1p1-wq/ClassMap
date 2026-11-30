// ═══════════════════════════════════════════════
//  ClassMap Slides: a deck as one web page (a single .html file with everything inside it:
//  pictures, fonts and styles), to post in Google Classroom, Canvas, Google Sites or Drive.
//  The page scrolls through the slides (with a contents list and a gentle fade-in), and
//  "Present" shows them one at a time with the arrow keys or a swipe. Toggles, tabs, links
//  between slides and tap-to-load embeds keep working. Nothing on it calls ClassMap.
// ═══════════════════════════════════════════════
import { FORMATS } from './model.js';
import { stage } from './export.js';
import { getAsset } from './store.js';
import { getTheme } from './themes.js';
import { slideTitle } from './model.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });

// The page's own styles, with only the fonts this deck uses, each built into the file
async function collectCSS(families) {
  const want = new Set([...families].map(f => f.toLowerCase()));
  const out = [];
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const r of rules) {
      if (r instanceof CSSFontFaceRule) {
        const fam = r.style.getPropertyValue('font-family').replace(/["']/g, '').trim().toLowerCase();
        if (!want.has(fam)) continue;
        let text = r.cssText;
        const urls = [...text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map(m => m[1]);
        for (const u of urls) {
          // woff2 is enough for every browser that can open the page
          if (!/\.woff2(\?|$)/.test(u) && urls.some(x => /\.woff2(\?|$)/.test(x))) { text = text.replace(new RegExp(`,?\\s*url\\(\\s*["']?${u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']?\\s*\\)\\s*format\\([^)]*\\)`), ''); continue; }
          try {
            const abs = new URL(u, sheet.href || location.href).href;
            const data = await blobToDataURL(await (await fetch(abs)).blob());
            text = text.split(u).join(data);
          } catch { /* that face falls back to the next font */ }
        }
        out.push(text);
      } else out.push(r.cssText);
    }
  }
  return out.join('\n');
}
// custom fonts (from Theme → Custom) live on the device: built in the same way
async function customFontCSS(deck) {
  const fonts = deck.theme === 'custom' ? deck.customTheme?.fonts || [] : [];
  const out = [];
  for (const f of fonts) {
    const a = f.asset ? await getAsset(f.asset).catch(() => null) : null;
    if (a) out.push(`@font-face{font-family:${JSON.stringify(f.family)};src:url(${await blobToDataURL(a.blob)});font-display:swap}`);
  }
  return out.join('\n');
}

// opts = { t } (the words, in the page's language)
export async function deckWebPage(deck, opts = {}) {
  const t = opts.t || (s => s);
  const f = FORMATS[deck.format] || FORMATS.slides16;
  const th = getTheme(deck);
  const st = await stage(deck);
  try {
    const families = new Set(['Nunito', ...[th.fontH, th.fontB].map(s => String(s).split(',')[0].replace(/["']/g, '').trim())]);
    // pictures and videos into the file
    const cache = new Map();
    const inline = async hash => {
      if (!cache.has(hash)) { const a = await getAsset(hash).catch(() => null); cache.set(hash, a ? await blobToDataURL(a.blob) : ''); }
      return cache.get(hash);
    };
    const slides = [];
    for (const it of st.shells) {
      const s = it.shell.cloneNode(true);
      s.removeAttribute('inert');
      for (const m of s.querySelectorAll('[data-asset]')) { const u = await inline(m.dataset.asset); if (u) m.setAttribute('src', u); m.removeAttribute('data-asset'); }
      // embeds: the cover stays until it's tapped; then the page loads the address
      s.querySelectorAll('.sl-embed').forEach((fig, k) => {
        const b = it.slide.blocks.find(x => x.id === fig.dataset.id);
        if (b?.src) fig.dataset.src = b.src;
        void k;
      });
      s.querySelectorAll('details').forEach(d => { const b = it.slide.blocks.find(x => x.id === d.dataset.id); if (!b?.open) d.removeAttribute('open'); });
      s.querySelectorAll('.sl-tabpanel').forEach((p, i, all) => { if (p.previousElementSibling && !p.previousElementSibling.classList.contains('sl-tablist')) p.hidden = true; void all; void i; });
      slides.push({ html: s.outerHTML, title: slideTitle(it.slide) || '', id: it.slide.id, h: it.shell.offsetHeight });
    }
    const css = await collectCSS(families) + '\n' + await customFontCSS(deck);
    const title = deck.title || t('Untitled deck');
    const lang = document.documentElement.lang || 'en';
    const toc = slides.map((s, i) => `<li><a href="#s${i + 1}">${esc(s.title || t('Slide {}', i + 1))}</a></li>`).join('');
    const body = slides.map((s, i) => `<section class="wp-slide" id="s${i + 1}" data-slide="${esc(s.id)}" aria-label="${esc(t('Slide {}', i + 1))}"><div class="wp-fit" style="aspect-ratio:${f.w} / ${f.fixed ? f.h : s.h}">${s.html}</div></section>`).join('');
    const words = { present: t('Present'), contents: t('Contents'), close: t('Close'), prev: t('Previous slide'), next: t('Next slide'), made: t('Made with ClassMap Slides') };
    return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta property="og:title" content="${esc(title)}">
<meta name="generator" content="ClassMap Slides">
<style>
${css}
/* the web page */
html, body { height: auto !important; overflow: auto !important; margin: 0; padding: 0; }
body.wp { background: ${esc(th.bg)}; color: ${esc(th.fg)}; font-family: ${th.fontB}; }
.wp-top { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 12px; padding: 10px 16px; background: color-mix(in srgb, ${esc(th.bg)} 92%, transparent); backdrop-filter: blur(8px); border-bottom: 1px solid color-mix(in srgb, ${esc(th.fg)} 14%, transparent); }
.wp-top h1 { flex: 1; margin: 0; font: 800 1.1rem ${th.fontH}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wp-btn { font: 800 0.95rem ${th.fontB}; padding: 8px 14px; border-radius: 999px; border: 2px solid ${esc(th.fg)}; background: transparent; color: ${esc(th.fg)}; cursor: pointer; }
.wp-btn.go { background: ${esc(th.accent)}; border-color: ${esc(th.accent)}; color: #fff; }
.wp-toc { max-width: ${f.w}px; margin: 12px auto 0; padding: 0 16px; }
.wp-toc summary { cursor: pointer; font-weight: 800; }
.wp-toc ol { columns: 2 240px; margin: 8px 0 0; }
.wp-main { max-width: ${f.w}px; margin: 0 auto; padding: 16px; display: grid; gap: 24px; }
.wp-slide { scroll-margin-top: 70px; }
.wp-fit { position: relative; width: 100%; overflow: hidden; border-radius: 12px; box-shadow: 0 2px 14px rgb(0 0 0 / 0.12); }
.wp-fit > .sl-slide { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.wp-slide { opacity: 1; transform: none; transition: opacity 0.6s ease, transform 0.6s ease; }
.wp-anim .wp-slide:not(.seen) { opacity: 0; transform: translateY(24px); }
@media (prefers-reduced-motion: reduce) { .wp-slide { transition: none; } .wp-anim .wp-slide:not(.seen) { opacity: 1; transform: none; } }
.wp-foot { text-align: center; font-size: 0.85rem; opacity: 0.7; padding: 24px; }
/* present: one slide at a time */
.wp-show { position: fixed; inset: 0; z-index: 20; background: #000; display: grid; place-items: center; }
.wp-show[hidden] { display: none; }
.wp-show .wp-stage { position: relative; }
.wp-show .wp-stage > .sl-slide { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.wp-show nav { position: fixed; right: 12px; bottom: 12px; display: flex; gap: 8px; align-items: center; color: #fff; font: 800 0.9rem system-ui, sans-serif; }
.wp-show nav button { font: inherit; padding: 8px 12px; border-radius: 10px; border: 0; background: rgb(255 255 255 / 0.16); color: #fff; cursor: pointer; }
@media print { .wp-top, .wp-toc, .wp-foot { display: none; } .wp-slide { break-inside: avoid; opacity: 1 !important; transform: none !important; } .wp-fit { box-shadow: none; } }
</style>
</head>
<body class="wp">
<header class="wp-top"><h1>${esc(title)}</h1><button type="button" class="wp-btn go" data-wp="present">${esc(words.present)}</button></header>
${slides.length > 2 ? `<details class="wp-toc"><summary>${esc(words.contents)}</summary><ol>${toc}</ol></details>` : ''}
<main class="wp-main">${body}</main>
<footer class="wp-foot">${esc(words.made)}</footer>
<div class="wp-show" hidden role="dialog" aria-label="${esc(title)}"><div class="wp-stage"></div><nav><button type="button" data-wp="prev" aria-label="${esc(words.prev)}">‹</button><span class="wp-n"></span><button type="button" data-wp="next" aria-label="${esc(words.next)}">›</button><button type="button" data-wp="close">${esc(words.close)}</button></nav></div>
<script>
(function () {
  var W = ${f.w}, H = ${f.h}, FIXED = ${f.fixed ? 'true' : 'false'};
  var fits = [].slice.call(document.querySelectorAll('.wp-fit'));
  function fit() { fits.forEach(function (b) { var s = b.firstElementChild; s.style.transform = 'scale(' + (b.clientWidth / W) + ')'; }); if (!show.hidden) place(); }
  addEventListener('resize', fit);
  // fade the slides in as they scroll into view
  var slides = [].slice.call(document.querySelectorAll('.wp-slide'));
  if ('IntersectionObserver' in window) {
    document.body.classList.add('wp-anim');
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } }); }, { threshold: 0.12 });
    slides.forEach(function (s) { io.observe(s); });
  }
  // tabs, embeds, links between slides
  document.addEventListener('click', function (e) {
    var tab = e.target.closest('.sl-tab');
    if (tab) { var list = tab.parentElement, box = list.parentElement, i = [].indexOf.call(list.children, tab); [].forEach.call(list.children, function (c, j) { c.setAttribute('aria-selected', String(j === i)); }); [].forEach.call(box.querySelectorAll('.sl-tabpanel'), function (p, j) { p.hidden = j !== i; }); return; }
    var load = e.target.closest('.sl-embed-load, .sl-embed-cover');
    if (load) { var fig = load.closest('.sl-embed'); if (fig && fig.dataset.src) { var f = document.createElement('iframe'); f.src = fig.dataset.src; f.allow = 'fullscreen; picture-in-picture; encrypted-media'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.style.cssText = 'width:100%;aspect-ratio:16/9;border:0'; fig.querySelector('.sl-embed-cover').replaceWith(f); } return; }
    var go = e.target.closest('[data-goto]');
    if (go) { e.preventDefault(); var t = document.querySelector('[data-slide="' + go.dataset.goto + '"]'); if (!t) return; if (!show.hidden) { cur = slides.indexOf(t); place(); } else t.scrollIntoView({ behavior: 'smooth' }); return; }
    var b = e.target.closest('[data-wp]');
    if (b) { var a = b.dataset.wp; if (a === 'present') open(0); if (a === 'close') close(); if (a === 'next') step(1); if (a === 'prev') step(-1); }
  });
  // present
  var show = document.querySelector('.wp-show'), stage = show.querySelector('.wp-stage'), num = show.querySelector('.wp-n'), cur = 0;
  function place() {
    var src = slides[cur].querySelector('.sl-slide'), h = FIXED ? H : src.offsetHeight || H;
    stage.innerHTML = ''; var s = src.cloneNode(true); s.style.transform = ''; stage.appendChild(s);
    var k = Math.min(innerWidth / W, innerHeight / h); stage.style.width = W * k + 'px'; stage.style.height = h * k + 'px'; s.style.transform = 'scale(' + k + ')';
    num.textContent = (cur + 1) + ' / ' + slides.length;
  }
  function open(i) { cur = Math.max(0, Math.min(slides.length - 1, i)); show.hidden = false; place(); if (show.requestFullscreen) show.requestFullscreen().catch(function () {}); }
  function close() { show.hidden = true; if (document.fullscreenElement) document.exitFullscreen().catch(function () {}); slides[cur].scrollIntoView(); }
  function step(d) { var n = cur + d; if (n < 0 || n >= slides.length) return; cur = n; place(); }
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && !show.hidden) close(); });
  addEventListener('keydown', function (e) {
    if (show.hidden) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].indexOf(e.key) >= 0) { e.preventDefault(); step(1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].indexOf(e.key) >= 0) { e.preventDefault(); step(-1); }
    else if (e.key === 'Escape') close();
    else if (e.key === 'Home') { cur = 0; place(); } else if (e.key === 'End') { cur = slides.length - 1; place(); }
  });
  var x0 = null;
  show.addEventListener('pointerdown', function (e) { x0 = e.clientX; });
  show.addEventListener('pointerup', function (e) { if (x0 == null || e.target.closest('button, a, .sl-classroom, details, iframe')) { x0 = null; return; } var dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); else step(e.clientX > innerWidth / 3 ? 1 : -1); });
  fit();
})();
</script>
</body>
</html>`;
  } finally { st.done(); }
}

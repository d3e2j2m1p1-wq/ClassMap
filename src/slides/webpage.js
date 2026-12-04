// ═══════════════════════════════════════════════
//  ClassMap Slides: a deck as one web page (a single .html file with everything inside it:
//  pictures, fonts and styles), to post in Google Classroom, Canvas, Google Sites or Drive.
//  The page scrolls through the slides (with a contents list and a gentle fade-in), and
//  "Present" shows them one at a time with the arrow keys or a swipe. Toggles, tabs, links
//  between slides and tap-to-load embeds keep working. Nothing on it calls ClassMap.
//  Present plays the deck's animations, transitions, music and sound buttons (the sounds it uses
//  are built into the file too).
// ═══════════════════════════════════════════════
import { FORMATS, fmtOf } from './model.js';
import { stage } from './export.js';
import { getAsset } from './store.js';
import { getTheme } from './themes.js';
import { slideTitle } from './model.js';
import { motionRuntime } from './motion.js';
import { soundURL } from './sounds.js';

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
  const f = fmtOf(deck);
  const th = getTheme(deck);
  const st = await stage(deck);
  try {
    const families = new Set(['Nunito', ...[th.fontH, th.fontB].map(s => String(s).split(',')[0].replace(/["']/g, '').trim())]);
    deck.slides.forEach(sl => sl.blocks.forEach(b => { if (b.style?.font) families.add(b.style.font); }));   // fonts picked in Style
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
      const sl = it.slide;
      const motion = (sl.anims || sl.transition || sl.music || sl.advance) ? JSON.stringify({ anims: sl.anims, transition: sl.transition, music: sl.music, advance: sl.advance }) : '';
      slides.push({ html: s.outerHTML, title: slideTitle(sl) || '', id: sl.id, h: it.shell.offsetHeight, motion });
    }
    const css = await collectCSS(families) + '\n' + await customFontCSS(deck);
    // the sounds the deck uses, built into the file
    const ids = new Set();
    for (const sl of deck.slides) {
      (sl.anims || []).forEach(a => a.sound && ids.add(a.sound));
      if (sl.transition?.sound) ids.add(sl.transition.sound);
      if (sl.music?.id) ids.add(sl.music.id);
      sl.blocks.forEach(b => b.type === 'button' && b.sound && ids.add(b.sound));
    }
    const sounds = {};
    for (const id of ids) { try { const r = await fetch(soundURL(id)); if (r.ok) sounds[id] = await blobToDataURL(await r.blob()); } catch { /* left out: it plays nothing */ } }
    const title = deck.title || t('Untitled deck');
    const lang = document.documentElement.lang || 'en';
    const toc = slides.map((s, i) => `<li><a href="#s${i + 1}">${esc(s.title || t('Slide {}', i + 1))}</a></li>`).join('');
    const body = slides.map((s, i) => `<section class="wp-slide" id="s${i + 1}" data-slide="${esc(s.id)}"${s.motion ? ` data-motion="${esc(s.motion)}"` : ''} aria-label="${esc(t('Slide {}', i + 1))}"><div class="wp-fit" style="aspect-ratio:${f.w} / ${f.fixed ? f.h : s.h}">${s.html}</div></section>`).join('');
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
  var M = (${motionRuntime.toString()})();
  var SND = ${JSON.stringify(sounds).replace(/</g, '\\u003c')};
  var W = ${f.w}, H = ${f.h}, FIXED = ${f.fixed ? 'true' : 'false'};
  var fits = [].slice.call(document.querySelectorAll('.wp-fit'));
  function fit() { fits.forEach(function (b) { var s = b.firstElementChild; s.style.transform = 'scale(' + (b.clientWidth / W) + ')'; }); if (!show.hidden) rescale(); }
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
    var snd = e.target.closest('[data-sound]');
    if (snd) { e.preventDefault(); sfx(snd.dataset.sound); return; }
    var go = e.target.closest('[data-goto]');
    if (go) { e.preventDefault(); var t = document.querySelector('[data-slide="' + go.dataset.goto + '"]'); if (!t) return; if (!show.hidden) { cur = slides.indexOf(t); place(0); } else t.scrollIntoView({ behavior: 'smooth' }); return; }
    var b = e.target.closest('[data-wp]');
    if (b) { var a = b.dataset.wp; if (a === 'present') open(0); if (a === 'close') close(); if (a === 'next') step(1); if (a === 'prev') step(-1); }
  });
  // present: one slide at a time, with the deck's animations, transitions and music
  var show = document.querySelector('.wp-show'), stage = show.querySelector('.wp-stage'), num = show.querySelector('.wp-n'), cur = 0;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var wrap = null, groups = [], n = 0, moving = null, advT = 0, musicEl = null, musicId = '';
  function sfx(id) { if (SND[id]) { var a = new Audio(SND[id]); a.play().catch(function () {}); } }
  function data(i) { try { return JSON.parse(slides[i].dataset.motion || '{}'); } catch (e) { return {}; } }
  function music(i) {
    var m = null;
    for (var j = i; j >= 0; j--) { var mm = data(j).music; if (mm) { m = j === i || mm.carry ? mm : null; break; } }
    var id = m && SND[m.id] ? m.id : '';
    if (id === musicId) return;
    if (musicEl) { musicEl.pause(); musicEl = null; }
    musicId = id;
    if (id) { musicEl = new Audio(SND[id]); musicEl.loop = true; musicEl.volume = m.vol || 0.6; musicEl.play().catch(function () {}); }
  }
  function scaleOf() { var src = slides[cur].querySelector('.sl-slide'), h = FIXED ? H : src.offsetHeight || H; return { k: Math.min(innerWidth / W, innerHeight / h), h: h }; }
  function rescale() { var z = scaleOf(); stage.style.width = W * z.k + 'px'; stage.style.height = z.h * z.k + 'px'; [].forEach.call(stage.querySelectorAll('.sl-pwrap > .sl-slide'), function (x) { x.style.transform = 'scale(' + z.k + ')'; }); return z.k; }
  function arm() { clearTimeout(advT); var sec = data(cur).advance; if (sec && n >= groups.length && cur < slides.length - 1) advT = setTimeout(function () { step(1); }, sec * 1000); }
  function play() {
    var g = groups[n]; if (!g) return; n++;
    var r = M.play(g, { calm: calm, sound: sfx }); moving = r;
    r.done.then(function () { if (moving === r) { moving = null; if (n < groups.length && groups[n].auto) play(); else arm(); } });
  }
  function place(dir, end) {
    clearTimeout(advT);
    if (moving) { moving.finish(); moving = null; }
    var from = wrap, src = slides[cur].querySelector('.sl-slide');
    wrap = document.createElement('div'); wrap.className = 'sl-pwrap';
    var s = src.cloneNode(true); wrap.appendChild(s); stage.appendChild(wrap);
    var k = rescale(), d = data(cur);
    groups = M.plan(s, d.anims); n = end ? groups.length : 0; M.reset(groups, n);
    num.textContent = (cur + 1) + ' / ' + slides.length;
    music(cur);
    var tr = dir > 0 ? d.transition : null;
    function auto() { if (!end && groups[0] && groups[0].auto && n === 0) play(); else arm(); }
    if (from && tr && tr.kind !== 'none') {
      if (tr.sound) sfx(tr.sound);
      var r = M.transition(stage, from, wrap, tr.kind, { speed: tr.speed, calm: calm, k: k }); moving = r;
      r.done.then(function () { if (from.parentNode) from.parentNode.removeChild(from); if (moving === r) { moving = null; auto(); } });
    } else { if (from && from.parentNode) from.parentNode.removeChild(from); auto(); }
  }
  function open(i) { cur = Math.max(0, Math.min(slides.length - 1, i)); show.hidden = false; stage.innerHTML = ''; wrap = null; place(0); if (show.requestFullscreen) show.requestFullscreen().catch(function () {}); }
  function close() { show.hidden = true; clearTimeout(advT); if (moving) { moving.finish(); moving = null; } if (musicEl) { musicEl.pause(); musicEl = null; musicId = ''; } stage.innerHTML = ''; wrap = null; if (document.fullscreenElement) document.exitFullscreen().catch(function () {}); slides[cur].scrollIntoView(); }
  function step(d) {
    if (d > 0) {
      if (moving) { var m = moving; moving = null; m.finish(); return; }
      if (n < groups.length) { play(); return; }
      if (cur + 1 < slides.length) { cur++; place(1); }
    } else {
      clearTimeout(advT);
      if (moving) { var m2 = moving; moving = null; m2.finish(); }
      var floor = groups[0] && groups[0].auto ? 1 : 0;
      if (n > floor) { n--; M.reset(groups, n); return; }
      if (cur > 0) { cur--; place(0, true); }
    }
  }
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && !show.hidden) close(); });
  addEventListener('keydown', function (e) {
    if (show.hidden) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].indexOf(e.key) >= 0) { e.preventDefault(); step(1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].indexOf(e.key) >= 0) { e.preventDefault(); step(-1); }
    else if (e.key === 'Escape') close();
    else if (e.key === 'Home') { cur = 0; place(0); } else if (e.key === 'End') { cur = slides.length - 1; place(0); }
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

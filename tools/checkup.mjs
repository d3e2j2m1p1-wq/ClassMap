// ClassMap site checkup: opens every page and app the way a new teacher would, and writes down
// what a person would notice. Run against the built site served by wrangler (npm run build, then
// npx wrangler dev --port 8799 --ip 127.0.0.1), and optionally Notes on another port:
//   node tools/checkup.mjs http://127.0.0.1:8799 [http://127.0.0.1:8788]  > checkup.json
// For each page × (desktop, phone) × (English, Spanish), in a fresh browser (a first visit):
//   · how long the screen stays blank (first paint) and until the page is usable, on a "fast 4G" line
//   · how much it downloads; console errors; requests to other sites
//   · on a phone: anything wider than the screen
//   · buttons, links and fields with no name a screen reader can say; pictures with no alt text
//   · in Spanish: English words left on the screen
//   · whether there's a language switch; links inside the site that go nowhere
// Screenshots go to checkup-shots/.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.argv[2] || 'http://127.0.0.1:8799';
const NOTES = process.argv[3] || '';
const EXE = process.env.CHROME || undefined;
const OUT = process.env.SHOTS || 'checkup-shots';
mkdirSync(OUT, { recursive: true });

const PAGES = [
  ['Home', '/'], ['Apps', '/apps/'], ['Guides', '/guides/'], ['Guide: seating chart', '/guides/how-to-make-a-seating-chart/'],
  ['Guide: Notes', '/guides/classmap-notes/'], ['Privacy', '/privacy/'], ['Contact', '/contact/'],
  ['Seating (app)', '/app/'], ['Slides', '/slides/'], ['Library', '/library/'], ['Pixel', '/pixel/'],
];
if (NOTES) PAGES.push(['Notes', NOTES + '/notes/']);
// ONLY=Notes,Library runs just those
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
if (ONLY.length) PAGES.splice(0, PAGES.length, ...PAGES.filter(([n]) => ONLY.includes(n)));
const VIEWS = { desktop: { viewport: { width: 1366, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
// common English words that never appear in Spanish text
const EN = /\b(the|and|your|with|this|that|click|tap|delete|settings|add|new|open|save|cancel|close|search|share|download|upload|undo|redo|help|back|next|done|loading|untitled|welcome|sign in|try|make|view|edit|more|less|from|into|about)\b/i;

const browser = await chromium.launch({ executablePath: EXE, args: ['--autoplay-policy=no-user-gesture-required'] });
const results = [];
for (const [name, path] of PAGES) {
  for (const [view, opts] of Object.entries(VIEWS)) {
    for (const lang of ['en', 'es']) {
      const ctx = await browser.newContext({ ...opts, locale: lang === 'es' ? 'es-ES' : 'en-US' });
      await ctx.addInitScript(l => { try { localStorage.setItem('cm-lang', l); localStorage.setItem('classmap_lang', l); } catch { /* */ } }, lang);
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable');
      // a "fast 4G" line: 9 Mbit/s down, 40 ms
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 });
      let bytes = 0;
      cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength || 0; });
      const errors = [], other = new Set();
      page.on('pageerror', e => errors.push('page: ' + String(e.message || e).slice(0, 200)));
      page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
      const origin = new URL(path.startsWith('http') ? path : BASE).origin;
      page.on('request', r => { const u = new URL(r.url()); if (/^https?:$/.test(u.protocol) && u.origin !== origin) other.add(u.host); });
      const url = path.startsWith('http') ? path : BASE + path;
      const t0 = Date.now();
      let loadErr = '';
      try { await page.goto(url, { waitUntil: 'load', timeout: 90000 }); } catch (e) { loadErr = String(e.message).split('\n')[0]; }
      const loaded = Date.now() - t0;
      // usable: the page shows real words or controls (not just a spinner) and has settled
      let usable = null;
      try {
        await page.waitForFunction(() => {
          const t = (document.body?.innerText || '').trim();
          const ctl = document.querySelectorAll('button, a[href], input, [contenteditable="true"]').length;
          return t.length > 40 && ctl > 3;
        }, null, { timeout: 60000, polling: 100 });
        usable = Date.now() - t0;
      } catch { /* never */ }
      await page.waitForTimeout(1500);
      const m = await page.evaluate(() => {
        const paint = performance.getEntriesByType('paint').find(p => p.name === 'first-contentful-paint')?.startTime ?? null;
        const vw = innerWidth;
        const wide = [...document.querySelectorAll('body *')].filter(e => {
          const r = e.getBoundingClientRect(), s = getComputedStyle(e);
          return r.width > 0 && r.right > vw + 2 && s.position !== 'fixed' && s.visibility !== 'hidden' && !e.closest('[aria-hidden="true"], .hl, .fl, .trail, .floats, .snow');
        }).slice(0, 6).map(e => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')) + ` (${Math.round(e.getBoundingClientRect().right)}px)`);
        const named = e => (e.getAttribute('aria-label') || e.getAttribute('title') || e.getAttribute('aria-labelledby') || e.innerText || e.value || e.getAttribute('placeholder') || e.querySelector('img[alt]:not([alt=""])')?.alt || '').trim();
        const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
        const unnamed = [...document.querySelectorAll('button, a[href], [role="button"], input:not([type="hidden"]), select, textarea')].filter(vis).filter(e => {
          if (named(e)) return false;
          if (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)) return false;
          if (e.closest('label')?.innerText.trim()) return false;
          return true;
        }).slice(0, 8).map(e => e.outerHTML.slice(0, 120));
        const noAlt = [...document.querySelectorAll('img:not([alt])')].filter(vis).slice(0, 5).map(e => e.src.split('/').pop());
        const text = [];
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const s = n.nodeValue.trim();
          if (s.length < 3 || !n.parentElement || !vis(n.parentElement) || n.parentElement.closest('script, style, code, [translate="no"], .notranslate')) continue;
          text.push(s);
        }
        const switcher = !![...document.querySelectorAll('button, select, a, [role="button"], [role="menuitem"]')].find(e => /español|english|idioma|language|🌐/i.test((e.innerText || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.title || '')));
        const links = [...new Set([...document.querySelectorAll('a[href]')].map(a => a.href).filter(h => h.startsWith(location.origin) && !h.includes('#')))];
        return { paint, overflow: document.scrollingElement.scrollWidth - vw, wide, unnamed, noAlt, text, switcher, links, title: document.title, lang: document.documentElement.lang };
      }).catch(e => ({ error: String(e) }));
      const english = lang === 'es' ? [...new Set((m.text || []).filter(s => EN.test(s) && !/classmap|google|youtube|open library|powerpoint|excel|pdf|wifi|email|ok\b/i.test(s.replace(EN, ''))).map(s => s.slice(0, 80)))].slice(0, 12) : [];
      const shot = `${OUT}/${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${view}-${lang}.png`;
      await page.screenshot({ path: shot }).catch(() => {});
      results.push({ name, path, view, lang, loadErr, firstPaint: m.paint != null ? Math.round(m.paint) : null, loaded, usable, kb: Math.round(bytes / 1024), errors: [...new Set(errors)].slice(0, 8), otherSites: [...other], overflow: m.overflow, wide: m.wide, unnamed: m.unnamed, noAlt: m.noAlt, english, switcher: m.switcher, title: m.title, htmlLang: m.lang, links: m.links, shot });
      process.stderr.write(`${name} ${view} ${lang}: paint ${m.paint | 0}ms usable ${usable}ms ${Math.round(bytes / 1024)}KB errors ${errors.length}\n`);
      await ctx.close();
    }
  }
}
// links inside the site that go nowhere
const all = [...new Set(results.flatMap(r => r.links || []))];
const ctx = await browser.newContext();
const broken = [];
for (const u of all) {
  const r = await ctx.request.get(u, { maxRedirects: 5 }).catch(() => null);
  if (!r || r.status() >= 400) broken.push({ url: u, status: r ? r.status() : 'failed', from: results.filter(x => (x.links || []).includes(u)).map(x => x.path).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3) });
}
await browser.close();
results.forEach(r => { delete r.links; });
writeFileSync(process.env.OUTFILE || 'checkup.json', JSON.stringify({ base: BASE, when: new Date().toISOString(), results, broken }, null, 1));
process.stderr.write(`done: ${results.length} visits, ${all.length} links, ${broken.length} broken\n`);

// ═══════════════════════════════════════════════
//  The ClassMap loader (src/site/orbit.css): helpers for every app.
//
//    orbit()            the loader's HTML, to put in front of words that say what's happening
//    waitLine(text)     a "waiting" line: [∘ Getting a code…]  (text is escaped)
//    bootDone()         an app is ready: take down its starting screen (#cmBoot in its index.html)
//
//  Twin Orbit is adapted from Loading UI (https://loading-ui.com,
//  https://github.com/turbostarter/loading-ui), used under the MIT licence:
//
//    MIT License
//    Copyright (c) Loading UI contributors
//    Permission is hereby granted, free of charge, to any person obtaining a copy of this software
//    and associated documentation files (the "Software"), to deal in the Software without
//    restriction, including without limitation the rights to use, copy, modify, merge, publish,
//    distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
//    Software is furnished to do so, subject to the following conditions:
//    The above copyright notice and this permission notice shall be included in all copies or
//    substantial portions of the Software.
//    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
//    BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
//    NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
//    DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
//    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
// ═══════════════════════════════════════════════
// The styles (orbit.css) are linked in each app's index.html <head>, not imported here: importing them
// too gives the dev server two answers for one address, and after a reload the app's code wouldn't load.

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const orbit = (size = '') => `<span class="cm-orbit${size ? ' cm-orbit-' + size : ''}" aria-hidden="true"></span>`;

export const waitLine = (text, { tag = 'p', className = '', size = 'sm' } = {}) =>
  `<${tag} class="cm-wait${className ? ' ' + className : ''}" role="status">${orbit(size)}<span>${esc(text)}</span></${tag}>`;

export function bootDone() {
  const b = document.getElementById('cmBoot');
  if (!b || b.dataset.done) return;
  b.dataset.done = '1';
  b.classList.add('cm-boot-out');
  setTimeout(() => b.remove(), 220);
}
// if an app never says so, the starting screen still goes once the page has loaded
addEventListener('load', () => setTimeout(bootDone, 1500), { once: true });

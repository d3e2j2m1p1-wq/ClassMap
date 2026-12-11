// ═══════════════════════════════════════════════
//  ClassMap Pixel in Spanish. Pixel is written in English; in Spanish what shows on screen is
//  translated as it appears (src/site/pagetr.js) from the dictionary in es.js. The language is
//  ClassMap's ('cm-lang', the square EN / ES button in the app bar, which reloads the page).
//  Never translated: the app bar (it has its own words), shortcut keys, and names people typed
//  (unless a name is exactly one of Pixel's words, like the default "Untitled").
//  t() is for the few words that don't go on the page (the browser's own "Leave?" question).
// ═══════════════════════════════════════════════
import ES from './es.js';
import { pageTranslator } from '../site/pagetr.js';
import { currentLang } from '../site/appbar.js';

export const lang = currentLang();
// Not words to translate: keys, file formats, colour codes, sizes, product and palette names
const IGNORE = /^(?:(?:Ctrl|Alt|Shift|Meta|Cmd|Space|Tab|Enter|Esc|Escape|Backspace|Delete|Arrow\w*)(?:[+ ·].*)?|[A-Z]{2,5}(?: \d+)?|#?[0-9a-f]{3,8}|[\d\s×.,:%/+-]+(?:px|ms|s|MB|KB|%)?|[A-Z]{3}-\d{3}|ClassMap(?: Pixel| Paint)?|Pixel|Pixquare|Aseprite|Lospec|RotSprite|WebP|APNG|GIF|PNG|JPEG|iPad|iPhone|Android|Chromebook|Mac|Linux|Chrome|Edge|Firefox|Safari|Wren .*|Nunito.*|PICO-8|Sweetie 16|Endesga .*|DawnBringer .*|.*\.(?:png|gif|webp|mp4|webm|px|aseprite|cmpixel|gpl|hex|pal|json))$/i;
const tr = lang === 'es' ? pageTranslator({ dict: ES, skip: '[data-no-i18n], script, style, noscript, textarea, .px-key, .cm-bar', ignore: IGNORE }) : null;

export const t = s => (tr ? tr.t(s) : s);

export function startLanguage() {
  document.documentElement.lang = lang;
  if (!tr) return;
  document.title = tr.t('ClassMap Pixel — pixel art editor');
  tr.start(document.body);
  if (import.meta.env.DEV) window.__pixelMissing = tr.missing;   // for the tests: English left on screen
}

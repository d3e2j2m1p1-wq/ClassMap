// ═══════════════════════════════════════════════
//  ClassMap Slides: themes. A theme is colours, fonts and a few touches; switching theme never
//  changes a word. Text colours in slides are stored by NAME (ink, teal, coral, amber, green),
//  so each theme has its own five shades that read well on its background.
//  Every built-in theme passes 4.5:1 contrast for all text (checked by the tests).
//  Fonts are bundled with the site (no calls to font services); custom fonts stay on the device.
// ═══════════════════════════════════════════════
const N = "'Nunito', system-ui, sans-serif", LEX = "'Lexend', system-ui, sans-serif", ATK = "'Atkinson Hyperlegible', system-ui, sans-serif";
const MER = "'Merriweather', Georgia, serif", PLA = "'Playfair Display', Georgia, serif", FRE = "'Fredoka', 'Nunito', system-ui, sans-serif";
const PAT = "'Patrick Hand', 'Caveat', cursive";

export const FONTS = [
  ['Nunito', N], ['Lexend', LEX], ['Atkinson Hyperlegible', ATK], ['Fredoka', FRE],
  ['Merriweather', MER], ['Playfair Display', PLA], ['Patrick Hand', PAT],
  // Slides 10: the font catalogue (bundled with the site; OFL or Apache 2.0)
  ['Poppins', "'Poppins', system-ui, sans-serif"], ['Montserrat', "'Montserrat', system-ui, sans-serif"], ['Open Sans', "'Open Sans', system-ui, sans-serif"],
  ['Lato', "'Lato', system-ui, sans-serif"], ['Quicksand', "'Quicksand', system-ui, sans-serif"], ['Space Grotesk', "'Space Grotesk', system-ui, sans-serif"],
  ['Baloo 2', "'Baloo 2', 'Nunito', system-ui, sans-serif"], ['Comic Neue', "'Comic Neue', 'Patrick Hand', system-ui, sans-serif"],
  ['Oswald', "'Oswald', 'Arial Narrow', sans-serif"], ['Bebas Neue', "'Bebas Neue', 'Oswald', 'Arial Narrow', sans-serif"],
  ['Lora', "'Lora', Georgia, serif"], ['Roboto Slab', "'Roboto Slab', Georgia, serif"], ['DM Serif Display', "'DM Serif Display', Georgia, serif"], ['Abril Fatface', "'Abril Fatface', Georgia, serif"],
  ['Caveat', "'Caveat', cursive"], ['Pacifico', "'Pacifico', cursive"], ['Lobster', "'Lobster', cursive"], ['Permanent Marker', "'Permanent Marker', cursive"],
  ['Indie Flower', "'Indie Flower', cursive"], ['Amatic SC', "'Amatic SC', cursive"],
];
// how the catalogue is grouped in the font picker
export const FONT_GROUPS = [
  ['Clear', ['Nunito', 'Lexend', 'Atkinson Hyperlegible', 'Open Sans', 'Lato', 'Poppins', 'Montserrat', 'Quicksand', 'Space Grotesk']],
  ['Friendly', ['Fredoka', 'Baloo 2', 'Comic Neue', 'Patrick Hand']],
  ['Bold headlines', ['Bebas Neue', 'Oswald', 'Abril Fatface', 'DM Serif Display']],
  ['Classic', ['Merriweather', 'Playfair Display', 'Lora', 'Roboto Slab']],
  ['Handwritten', ['Caveat', 'Pacifico', 'Lobster', 'Permanent Marker', 'Indie Flower', 'Amatic SC']],
];
export const fontCSS = name => (FONTS.find(f => f[0] === name) || [])[1] || '';
// Font pairings: a title font and a text font that work together
export const PAIRINGS = [
  ['Classroom', 'Fredoka', 'Nunito'], ['Modern', 'Montserrat', 'Open Sans'], ['Clean', 'Poppins', 'Lato'],
  ['Headline', 'Bebas Neue', 'Lato'], ['Magazine', 'Abril Fatface', 'Lora'], ['Elegant', 'Playfair Display', 'Lato'],
  ['Storybook', 'DM Serif Display', 'Quicksand'], ['Notebook', 'Patrick Hand', 'Comic Neue'], ['Poster', 'Oswald', 'Roboto Slab'],
  ['Tech', 'Space Grotesk', 'Lexend'], ['Easy reading', 'Atkinson Hyperlegible', 'Atkinson Hyperlegible'], ['Hand-made', 'Permanent Marker', 'Indie Flower'],
];

// bg, fg (text), h (titles), sub (subheadings), muted (quiet text), accent (bullets, marks), link,
// card + cardFg (boxes in comparison, steps…), palette (the five text colours), fonts, weights
export const THEMES = [
  { id: 'paper', name: 'ClassMap paper', bg: '#FFFDF7', fg: '#2B1D1A', h: '#2B1D1A', sub: '#0B7D90', muted: '#5A4740', accent: '#F25F6B', link: '#0B7D90', card: '#F6ECD9', cardFg: '#2B1D1A', line: '#E4D6BC',
    palette: { ink: '#2B1D1A', teal: '#0B7D90', coral: '#C93644', amber: '#9A5B06', green: '#2E7D3A' }, fontH: N, fontB: N, hWeight: 900 },
  { id: 'chalkboard', name: 'Chalkboard', bg: '#23443A', fg: '#F3F1E7', h: '#FFFFFF', sub: '#F7D774', muted: '#CFD8CF', accent: '#F7D774', link: '#9EE6D9', card: '#2E5649', cardFg: '#F3F1E7', line: '#3D6A5B',
    palette: { ink: '#F3F1E7', teal: '#9EE6D9', coral: '#FFB3A8', amber: '#F7D774', green: '#B9E7A1' }, fontH: PAT, fontB: PAT, hWeight: 400, bodyWeight: 400,
    bgImage: 'radial-gradient(ellipse at 30% 20%, rgba(255,255,255,0.06), transparent 60%), radial-gradient(ellipse at 80% 90%, rgba(0,0,0,0.18), transparent 55%)' },
  { id: 'contrast', name: 'High contrast', bg: '#000000', fg: '#FFFFFF', h: '#FFFFFF', sub: '#FFE14D', muted: '#E6E6E6', accent: '#FFE14D', link: '#8FD3FF', card: '#1A1A1A', cardFg: '#FFFFFF', line: '#FFFFFF',
    palette: { ink: '#FFFFFF', teal: '#7FE3F0', coral: '#FF9C8F', amber: '#FFE14D', green: '#9CF29C' }, fontH: ATK, fontB: ATK, hWeight: 700, bodyWeight: 700 },
  { id: 'easy', name: 'Easy reading', bg: '#FAF6E9', fg: '#222222', h: '#222222', sub: '#1F5E7A', muted: '#4A4A4A', accent: '#1F5E7A', link: '#1F5E7A', card: '#EFE8D2', cardFg: '#222222', line: '#DCD3B8',
    palette: { ink: '#222222', teal: '#1F5E7A', coral: '#A8322D', amber: '#8A5300', green: '#2F6B2F' }, fontH: LEX, fontB: LEX, hWeight: 700, bodyWeight: 400, letter: '0.02em', lineH: 1.6, italic: 'normal' },
  { id: 'night', name: 'Teal night', bg: '#0A3740', fg: '#F6EFDF', h: '#FFFFFF', sub: '#3FE0D0', muted: '#B4D3D1', accent: '#F25F6B', link: '#3FE0D0', card: '#0E4954', cardFg: '#F6EFDF', line: '#1B5E6A',
    palette: { ink: '#F6EFDF', teal: '#3FE0D0', coral: '#FF8A94', amber: '#F5C065', green: '#8EE39B' }, fontH: N, fontB: N, hWeight: 900 },
  { id: 'coral', name: 'Coral pop', bg: '#FFFFFF', fg: '#2B1D1A', h: '#C93644', sub: '#0B7D90', muted: '#5A4740', accent: '#F25F6B', link: '#0B7D90', card: '#FFE9E4', cardFg: '#2B1D1A', line: '#F7C9C0',
    palette: { ink: '#2B1D1A', teal: '#0B7D90', coral: '#C93644', amber: '#965500', green: '#2E7D3A' }, fontH: FRE, fontB: N, hWeight: 700 },
  { id: 'notebook', name: 'Notebook', bg: '#FFFFFF', fg: '#1E2A44', h: '#1E2A44', sub: '#2A5DB0', muted: '#4B5570', accent: '#D9453F', link: '#2A5DB0', card: '#EEF3FB', cardFg: '#1E2A44', line: '#C9D8F0',
    palette: { ink: '#1E2A44', teal: '#1D6E8C', coral: '#C0362F', amber: '#8C5A00', green: '#2D6E3A' }, fontH: PAT, fontB: N, hWeight: 400,
    bgImage: 'linear-gradient(90deg, transparent 6.5%, rgba(217,69,63,0.45) 6.5%, rgba(217,69,63,0.45) calc(6.5% + 2px), transparent calc(6.5% + 2px)), repeating-linear-gradient(transparent 0 46px, #D6E2F3 46px 48px)' },
  { id: 'newspaper', name: 'Newspaper', bg: '#F4F1EA', fg: '#1A1A1A', h: '#111111', sub: '#7A1E1E', muted: '#444444', accent: '#1A1A1A', link: '#7A1E1E', card: '#E8E3D8', cardFg: '#1A1A1A', line: '#1A1A1A',
    palette: { ink: '#1A1A1A', teal: '#1F5560', coral: '#9B1C1C', amber: '#7A4B00', green: '#2B5A2B' }, fontH: PLA, fontB: MER, hWeight: 700, bodyWeight: 400, rule: true },
  { id: 'calm', name: 'Calm', bg: '#EEF4F1', fg: '#23332D', h: '#23332D', sub: '#3F6E57', muted: '#4A5C55', accent: '#5B8A72', link: '#2F6650', card: '#DDE9E3', cardFg: '#23332D', line: '#C5D8CE',
    palette: { ink: '#23332D', teal: '#2D6670', coral: '#A23B3B', amber: '#7E5506', green: '#2F6650' }, fontH: LEX, fontB: LEX, hWeight: 600, bodyWeight: 400 },
  { id: 'bold', name: 'Bold', bg: '#1F1A3D', fg: '#FFFFFF', h: '#FFB703', sub: '#8ECAE6', muted: '#D4D0EA', accent: '#FFB703', link: '#8ECAE6', card: '#2C2557', cardFg: '#FFFFFF', line: '#3D3570',
    palette: { ink: '#FFFFFF', teal: '#8ECAE6', coral: '#FF9E9E', amber: '#FFB703', green: '#A7E8A0' }, fontH: N, fontB: N, hWeight: 900 },
  { id: 'sunny', name: 'Sunny', bg: '#FFF4D6', fg: '#3B2A12', h: '#B84203', sub: '#7A4A00', muted: '#5C4A30', accent: '#E85D04', link: '#8A3C00', card: '#FFE7A8', cardFg: '#3B2A12', line: '#F2D48A',
    palette: { ink: '#3B2A12', teal: '#14646E', coral: '#B23A1E', amber: '#8A4B00', green: '#3A6B1F' }, fontH: FRE, fontB: FRE, hWeight: 700, bodyWeight: 400 },
  { id: 'ocean', name: 'Ocean', bg: '#E6F2F7', fg: '#12344D', h: '#0E2A40', sub: '#1572A1', muted: '#3C5A70', accent: '#1572A1', link: '#0F5E86', card: '#D0E6F0', cardFg: '#12344D', line: '#B5D4E3',
    palette: { ink: '#12344D', teal: '#0F5E86', coral: '#B0383A', amber: '#7F5200', green: '#24693C' }, fontH: N, fontB: N, hWeight: 900 },
  { id: 'moody', name: 'Dark and moody', bg: '#1E1E24', fg: '#EDEAE3', h: '#F3E9D2', sub: '#C9A66B', muted: '#B9B4AA', accent: '#C9A66B', link: '#E0C48F', card: '#2A2A32', cardFg: '#EDEAE3', line: '#3A3A44',
    palette: { ink: '#EDEAE3', teal: '#8FC7C2', coral: '#E89A8C', amber: '#E0C48F', green: '#A9C99A' }, fontH: PLA, fontB: N, hWeight: 700 },
];
export const COLOR_IDS = ['ink', 'teal', 'coral', 'amber', 'green'];
// Mood chips → a theme
export const MOODS = [['calm', 'Calm', 'calm'], ['bold', 'Bold', 'bold'], ['playful', 'Playful', 'sunny'], ['newspaper', 'Newspaper', 'newspaper'], ['moody', 'Dark and moody', 'moody'], ['classroom', 'Classroom', 'chalkboard']];

export function getTheme(deck) {
  const th = deck?.customTheme && deck.theme === 'custom' ? { ...THEMES[0], ...deck.customTheme, id: 'custom' } : THEMES.find(t => t.id === deck?.theme) || THEMES[0];
  // a font pairing chosen for this deck goes over the theme's own fonts
  const fp = deck?.fonts;
  if (fp && (fontCSS(fp.h) || fontCSS(fp.b))) return { ...th, fontH: fontCSS(fp.h) || th.fontH, fontB: fontCSS(fp.b) || th.fontB, hWeight: fp.h && /Bebas|Abril|DM Serif|Pacifico|Lobster|Permanent|Indie|Amatic|Patrick/.test(fp.h) ? 400 : th.hWeight };
  return th;
}

// CSS variables for a slide in this theme (prefixed --s- so they never clash with the app's own)
export function themeVars(th) {
  const v = {
    '--s-bg': th.bg, '--s-fg': th.fg, '--s-h': th.h, '--s-sub': th.sub, '--s-muted': th.muted, '--s-accent': th.accent, '--s-link': th.link,
    '--s-card': th.card, '--s-card-fg': th.cardFg, '--s-rule': th.line, '--s-font-h': th.fontH, '--s-font-b': th.fontB,
    '--s-h-weight': th.hWeight || 900, '--s-b-weight': th.bodyWeight || 600, '--s-letter': th.letter || 'normal', '--s-line-h': th.lineH || 1.4,
    '--s-bg-image': th.bgImage || 'none', '--s-radius': (th.radius ?? 14) + 'px', '--s-italic': th.italic || 'italic',
  };
  for (const c of COLOR_IDS) v['--s-c-' + c] = th.palette?.[c] || th.fg;
  return Object.entries(v).map(([k, x]) => `${k}:${x}`).join(';');
}

// ── Contrast (WCAG) ──
const lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export function luminance(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(x => x + x).join('') : h.slice(0, 6), 16);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
// Every text colour a theme uses, with its background
export const textPairs = th => [
  ['text', th.fg, th.bg], ['titles', th.h, th.bg], ['subheadings', th.sub, th.bg], ['quiet text', th.muted, th.bg], ['links', th.link, th.bg],
  ['text in boxes', th.cardFg, th.card], ...COLOR_IDS.map(c => ['colour ' + c, th.palette[c], th.bg]),
];

// ── Building a theme from a few choices (theme builder, Match a picture) ──
const hexToRgb = h => { const n = parseInt(h.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbToHex = ([r, g, b]) => '#' + [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('').toUpperCase();
function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToRgb([h, s, l]) {
  const f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return [f(0), f(8), f(4)];
}
// Darken (on light backgrounds) or lighten (on dark ones) until the colour reads at `min`:1.
// If that way can't get there (a mid-tone background), try the other way, then plain black or white.
export function readable(color, bg, min = 4.5) {
  const [h, s, l0] = rgbToHsl(hexToRgb(color));
  const walk = up => {
    let l = l0;
    for (let i = 0; i < 41 && contrast(rgbToHex(hslToRgb([h, s, l])), bg) < min; i++) l = up ? Math.min(1, l + 0.025) : Math.max(0, l - 0.025);
    return rgbToHex(hslToRgb([h, s, l]));
  };
  const darkBg = luminance(bg) < 0.4;
  for (const up of [darkBg, !darkBg]) { const c = walk(up); if (contrast(c, bg) >= min) return c; }
  if (min > 4.5) return readable(color, bg, 4.5);
  return contrast('#000000', bg) >= contrast('#FFFFFF', bg) ? '#000000' : '#FFFFFF';
}
const shade = (hex, dl) => { const [h, s, l] = rgbToHsl(hexToRgb(hex)); return rgbToHex(hslToRgb([h, s, Math.max(0, Math.min(1, l + dl))])); };

// A whole theme from background, text, title and accent colours (every text colour made readable)
export function buildTheme({ name = 'My theme', bg = '#FFFDF7', fg = '#2B1D1A', h = '#2B1D1A', accent = '#F25F6B', fontH = N, fontB = N, logo = '', logoPos = 'none', radius = 14 } = {}) {
  const dark = luminance(bg) < 0.4;
  const card = shade(bg, dark ? 0.06 : -0.05);
  const base = { ink: fg, teal: '#0B7D90', coral: '#C93644', amber: '#9A5B06', green: '#2E7D3A' };
  // a colour that already reads well stays as chosen; one that doesn't is moved well clear (7:1), not just over the line
  const fix = (c, on = bg) => (contrast(c, on) >= 4.5 ? c : readable(c, on, 7));
  const palette = Object.fromEntries(Object.entries(base).map(([k, c]) => [k, k === 'ink' ? fix(fg) : readable(dark ? shade(c, 0.35) : c, bg)]));
  return {
    name, bg, fg: fix(fg), h: fix(h), sub: readable(accent, bg), muted: fix(fg),
    accent, link: readable(accent, bg), card, cardFg: fix(fix(fg), card), line: shade(bg, dark ? 0.12 : -0.12),
    palette, fontH, fontB, hWeight: 800, bodyWeight: 500, logo, logoPos, radius,
  };
}

// Match a picture: its main colours → a theme (runs on the device; the picture goes nowhere)
export async function themeFromImage(blob) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, 96 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d');
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const px = g.getImageData(0, 0, c.width, c.height).data;
  const buckets = new Map();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const key = (px[i] >> 4) << 8 | (px[i + 1] >> 4) << 4 | (px[i + 2] >> 4);
    const b = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    b.n++; b.r += px[i]; b.g += px[i + 1]; b.b += px[i + 2];
    buckets.set(key, b);
  }
  const colors = [...buckets.values()].sort((a, b) => b.n - a.n).slice(0, 12).map(b => rgbToHex([b.r / b.n, b.g / b.n, b.b / b.n]));
  if (!colors.length) throw new Error('empty');
  const hsl = colors.map(x => [x, rgbToHsl(hexToRgb(x))]);
  // accent = the most colourful of the common colours; background = a soft tint of the most common one
  const accent = [...hsl].sort((a, b) => b[1][1] * (1 - Math.abs(b[1][2] - 0.5)) - a[1][1] * (1 - Math.abs(a[1][2] - 0.5)))[0][0];
  const [h0, s0] = hsl[0][1];
  const bg = rgbToHex(hslToRgb([h0, Math.min(0.35, s0), 0.95]));
  const fg = rgbToHex(hslToRgb([h0, Math.min(0.4, s0), 0.14]));
  return { theme: buildTheme({ name: 'From your picture', bg, fg, h: fg, accent }), colors };
}

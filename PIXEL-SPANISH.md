# Batch D: Pixel in Spanish

Roadmap item 3, ClassMap repo only. Pixel (and Paint) now follow ClassMap's language: the square EN / ES button in the app bar, or the language set in any other ClassMap app.

This zip also has the three catalog parts, so it works whatever is deployed already.

## How it works
- Pixel is still written in English. In Spanish, what shows on screen is translated as it appears: text, tooltips, labels and placeholders.
  - The words come from a dictionary of about 1,300 phrases (`src/pixel/es.js`).
  - This is the same idea as Seating's translator, written as a general module (`src/site/pagetr.js`) that other apps could use too.
- Entries can carry parts that change, such as numbers or names: "Frame {n} · {n} ms" → "Fotograma {n} · {n} ms".
  - A part marked {t} must itself be one of Pixel's words, so "Brush (B)" becomes "Pincel (B)".
- **Never translated:** the app bar (it has its own words), shortcut keys, and the names you type.
  - The one exception is a name that's exactly one of Pixel's words, like the default "Untitled" or "Layer 1". Those read in Spanish ("Sin título", "Capa 1").
  - New artworks and rename boxes start with the Spanish default ("Sin título").
- Latin American Spanish with *tú*, like the other apps. Some of the words used:

| English | Spanish |
|---|---|
| layer | capa |
| frame | fotograma |
| cel | celda |
| tag | etiqueta |
| onion skin | papel cebolla |
| tile | mosaico |
| bucket | bote de pintura |
| eye dropper | cuentagotas |
| artwork | dibujo |
| Paint picture | pintura |

- **Long Spanish words:** a row of choices that doesn't fit now wraps onto a second row instead of running off the panel. The brush tip row (Redondo, Cuadrado, Personalizado, Revuelto, Desenfoque) needed this.
- The one question the browser itself asks ("Leave without saving your changes?") is translated too.

## Files
- **New:** src/site/pagetr.js, src/pixel/i18n.js, src/pixel/es.js, tests/pixel-spanish.spec.js, PIXEL-SPANISH.md, deploy-pixel-spanish.ps1
- **Changed:** src/pixel/main.js (starts the translation; the browser's question), src/pixel/gallery.js and src/pixel/ui/dialogs.js (names offered for editing start in Spanish), src/pixel/ui/library.js (the text tool's "¡Hola!"), src/pixel/pixel.css (rows of choices wrap)
- No new packages.

## Tests
- `tests/pixel-spanish.spec.js`, 10 tests:
  - In Spanish, it opens every button in the gallery, each tool, the top bar, the palette and colour tools, layers, the timeline, the sliders, the selection bar and Paint.
  - It opens each menu item and dialog there, with its tabs, then checks that no English was left on screen. Everything it reaches is fully Spanish.
  - One test checks that Pixel in English stays exactly as it was.
- All Pixel and Paint tests (in English) pass, as do the app bar and catalog tests.

## Hand checks after deploying
1. Open classmap.dev/pixel, tap **ES** in the top bar, then open an artwork, a tool's options, Settings and Export.
2. Make a new Paint picture and open the brush library.

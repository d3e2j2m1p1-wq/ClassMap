# Slides phase 10: shapes, lines, connectors, fills, text effects, fonts

Roadmap push 2 of 13. Rebuilt from scratch (nothing copied from HyCanvas or Doory).

## What's new
- **Style** button in the toolbar opens a panel beside the slide (like Animate; one at a time).
  - Nothing picked: **Fonts for this deck**, 12 pairings (title font + body font). "Use the theme's fonts" undoes it.
  - Text, boxes, shapes, buttons: **Text presets** (Big title, Headline, Handwritten, Marker, Neon sign, Sticker, Quote, Chalk), **Font** and **Size**, **Text effect** (shadow, lift, hollow, outline, glow, neon, echo, splice, blur) with colour and strength, and **Curve** (text on an arc).
  - Anything with a frame: **Fill** (colour, gradient, glow, pattern, picture), **Border** (colour, thickness, solid/dashed/dotted), **Corners**, **See-through**, **Shadow**. **Reset the look** clears it all.
  - Lines and connectors: start and end (arrow, triangle, dot, diamond, bar), solid/dashed/dotted, colour, thickness; connectors also pick a route (straight, elbow, curve).
- **17 new shapes**: pentagon, octagon, 4- and 6-point stars, burst, parallelogram, trapezoid, plus, heart, speech bubble, thought bubble, cloud, banner, tag, ring, two-way arrow, frame. Plus line with an arrow, line with two arrows, dashed line.
- **Connectors** (Insert → Connector between two things): join two things on a slide; they follow when either moves, and go away when either is deleted.
- **20 new fonts**, bundled with the site (no requests to other sites): Poppins, Montserrat, Open Sans, Lato, Quicksand, Space Grotesk, Oswald, Bebas Neue, Baloo 2, Lora, DM Serif Display, Roboto Slab, Abril Fatface, Pacifico, Permanent Marker, Indie Flower, Amatic SC, Comic Neue, Lobster (and Caveat, already there). All OFL except Roboto Slab and Permanent Marker (Apache 2.0).
- Everything shows in Present, the presenter view, the web page export and PDF. In PowerPoint, a styled block or a connector goes in as a picture so it looks the same.
- Spanish for every new label.

## Files
- New: `src/slides/style.js`, `src/slides/stylepanel.js`, `tests/slides-style.spec.js`
- Changed: `package.json`, `package-lock.json` (the @fontsource packages), `src/slides/main.js`, `themes.js`, `model.js`, `blocks.js`, `blockdata.js`, `render.js`, `editor.js`, `export.js`, `webpage.js`, `motionpanel.js`, `slides.css`, `es.js`

## Deploy
Unzip over the repo, then run `deploy-slides-phase10.ps1`. It runs `npm install` first (new font packages).

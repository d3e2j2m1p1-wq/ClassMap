# ClassMap Slides — Phase 2. Run from the repo folder, after unzipping over it.
$ErrorActionPreference = 'Stop'
npm ci
npm install @fontsource/lexend@5.3.0 @fontsource/atkinson-hyperlegible@5.3.0 @fontsource/merriweather@5.3.0 @fontsource/playfair-display@5.3.0 @fontsource/fredoka@5.3.0 @fontsource/patrick-hand@5.3.0
npm run build
npx playwright test tests/slides.spec.js
git add -A
git commit -m "Slides Phase 2: layouts, freeform, themes, theme builder, page setup"
git push

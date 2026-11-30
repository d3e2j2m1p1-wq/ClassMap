# ClassMap Slides — Phase 4. Run from the repo folder, after unzipping over it (Phases 1–3 first).
$ErrorActionPreference = 'Stop'
npm ci
npm install pdfjs-dist@6.5.438 mammoth@1.13.0
npm run build
npx playwright test tests/slides.spec.js
git add -A
git commit -m "Slides Phase 4: starter wizard, paste in text, complete import, Make a copy as, templates, links"
git push

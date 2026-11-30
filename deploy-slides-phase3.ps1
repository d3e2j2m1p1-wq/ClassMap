# ClassMap Slides — Phase 3. Run from the repo folder, after unzipping over it (Phases 1 and 2 first).
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path public/art/library | Out-Null
npm ci
npm run build
npx playwright test tests/slides.spec.js
git add -A
git commit -m "Slides Phase 3: tables, charts, diagrams, media, embeds, interactive blocks"
git push

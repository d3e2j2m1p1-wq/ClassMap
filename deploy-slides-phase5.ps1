# ClassMap Slides — Phase 5. Run from the repo folder, after unzipping over it (Phases 1–4 first).
$ErrorActionPreference = 'Stop'
npm ci
npm run build
npx playwright test tests/slides.spec.js tests/share.spec.js tests/site.spec.js
git add -A
git commit -m "Slides Phase 5: present mode tools, presenter view, phone clicker, classroom blocks"
git push

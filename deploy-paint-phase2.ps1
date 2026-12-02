# ClassMap Pixel - Paint mode, Phases 1 and 2: paintings next to pixel art, and brushes
# (presets, tips, sensors with curves, the brush editor and library, the pop-up palette, the colour sampler).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-paint-phase2.zip over it.
# Installs packages, builds, runs every test, and commits and pushes only if they all pass.
# Tests tagged @speed time themselves, so they run on their own after the rest (other test windows
# running at the same time would slow them down).
# -SpeedOnly: skip the main run and only run the @speed tests (use it when the main run already
# passed on these same files and only a @speed test failed).
param([switch]$SpeedOnly)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

npm install; Check 'npm install'
npm run build; Check 'the build'
if (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A src/pixel/paint src/pixel/main.js src/pixel/gallery.js src/pixel/pixel.css src/pixel/core/format.js src/pixel/ui/export.js src/pixel/storage/db.js tests/paint.spec.js tests/paint2.spec.js tests/slides-launch.spec.js PIXEL-PAINT-PHASE1.md PIXEL-PAINT-PHASE2.md deploy-paint-phase1.ps1 deploy-paint-phase2.ps1; Check 'git add'
git commit -m "Pixel: Paint mode phases 1-2 - paintings on WebGL2 tiles, layers and blend modes, and brushes: 31 presets, tips, sensors with curves, brush editor, library, pop-up palette, colour sampler"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare deploys it in a minute or two: open classmap.dev/pixel/ and choose New artwork, Painting' -ForegroundColor Green

# ClassMap Pixel - Paint mode, Phase 1: paintings next to pixel art (tiled layers on the graphics chip,
# soft round brush and eraser with pen pressure, layers, groups and blend modes, zoom/rotate/mirror,
# undo, autosave, PNG/JPEG export, Simple and Full modes).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-paint-phase1.zip over it.
# Installs packages, builds, runs every test, and commits and pushes only if they all pass.
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

npm install; Check 'npm install'
npm run build; Check 'the build'
npx playwright test; Check 'the tests'
git add -A src/pixel/paint src/pixel/main.js src/pixel/gallery.js src/pixel/pixel.css src/pixel/core/format.js src/pixel/ui/export.js src/pixel/storage/db.js tests/paint.spec.js PIXEL-PAINT-PHASE1.md deploy-paint-phase1.ps1; Check 'git add'
git commit -m "Pixel: Paint mode phase 1 - paintings with tiled layers on WebGL2, pressure brush and eraser, layers, groups, 19 blend modes, zoom/rotate/mirror, undo, autosave, export, Simple and Full modes"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare deploys it in a minute or two: open classmap.dev/pixel/ and choose New artwork, Painting' -ForegroundColor Green

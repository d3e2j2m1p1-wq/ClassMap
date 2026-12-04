# ClassMap Slides phase 10: the Style panel (fills, gradients, patterns, borders, corners, see-through,
# shadows, text effects, text on an arc, presets), 17 new shapes, lines with ends, connectors,
# 20 new bundled fonts and 12 font pairings.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase10.zip over it.
# Installs packages, builds, runs every test, and commits and pushes only if they all pass.
# Tests tagged @speed time themselves, so they run on their own after the rest.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests (use it when a fix
# changed only test files, so everything that passed before still passes).
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A package.json package-lock.json src/slides tests/slides-style.spec.js SLIDES-PHASE10.md deploy-slides-phase10.ps1; Check 'git add'
git commit -m "Slides phase 10: Style panel, new shapes, lines with ends, connectors, fills, text effects, curved text, presets, 20 fonts and font pairings"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Open a deck in classmap.dev/slides, pick something, then press Style.' -ForegroundColor Green

# ClassMap Slides phase 9: animations (entrance, emphasis, exit, one paragraph at a time), 16 slide
# transitions with Magic Move, next slide by itself, music and sound effects (CC0 library in public/sounds).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase9.zip over it.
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
git add -A src/slides public/sounds tests/slides-motion.spec.js tests/slides.spec.js SLIDES-PHASE9.md deploy-slides-phase9.ps1; Check 'git add'
git commit -m "Slides phase 9: animations, 16 transitions with Magic Move, next slide by itself, music and sound effects (CC0), in present, the web page and PowerPoint"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Open a deck in classmap.dev/slides, press Animate, then Preview.' -ForegroundColor Green

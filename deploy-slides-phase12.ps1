# ClassMap Slides phase 12: Layers (order, names, hide, lock), groups, lining up and spreading out,
# position fields, a right-click menu, copy and paste of blocks, zoom, rulers and a minimap.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase12.zip over it.
# Builds, runs every test, and commits and pushes only if they all pass.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests.
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A src/slides tests/slides-arrange.spec.js tests/slides-motion.spec.js SLIDES-PHASE12.md deploy-slides-phase12.ps1; Check 'git add'
git commit -m "Slides phase 12: layers, groups, align and spread, right-click menu, copy and paste blocks, zoom, rulers, minimap"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. In Slides, press Layers, or right-click anything on a slide.' -ForegroundColor Green

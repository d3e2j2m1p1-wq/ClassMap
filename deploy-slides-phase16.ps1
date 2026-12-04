# ClassMap Slides phase 16: 13 ready-made templates, brand kits (colours, fonts, logo), and one
# slide per spreadsheet row (CSV, pasted rows or Excel).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase16.zip over it.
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
git add -A src/slides privacy/index.html tests/slides-brand.spec.js tests/slides-record.spec.js SLIDES-PHASE16.md deploy-slides-phase16.ps1; Check 'git add'
git commit -m "Slides phase 16: templates, brand kits, one slide per spreadsheet row"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. In Slides: New deck > Templates; deck menu > Brand kits or One slide per row.' -ForegroundColor Green

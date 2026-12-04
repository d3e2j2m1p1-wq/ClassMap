# ClassMap Slides phase 18: formulas in tables, nine kinds of chart, charts that follow their table,
# and chart data pasted from a spreadsheet or brought in from a CSV or Excel file.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase18.zip over it.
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
git add -A src/slides tests/slides-data.spec.js SLIDES-PHASE18.md deploy-slides-phase18.ps1; Check 'git add'
git commit -m "Slides phase 18: table formulas, nine chart kinds, charts that follow a table, data from files"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. In Slides: type =SUM(B2:B5) in a table cell; Insert > Chart for the nine kinds.' -ForegroundColor Green

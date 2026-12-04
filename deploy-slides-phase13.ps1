# ClassMap Slides phase 13: any size (posters, cards, bookmarks, A4, your own), Magic Resize, and
# PDFs at the real size, with bleed and crop marks for a print shop.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase13.zip over it.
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
git add -A src/slides tests/slides-sizes.spec.js SLIDES-PHASE13.md deploy-slides-phase13.ps1; Check 'git add'
git commit -m "Slides phase 13: any size, Magic Resize, print PDFs with bleed and crop marks"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. In Slides: New deck > Any size, or the deck menu > Resize.' -ForegroundColor Green

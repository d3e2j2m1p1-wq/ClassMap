# ClassMap Slides phase 21: accessibility tools. Contrast measured on the drawn slide (with a fix),
# reading order for freeform slides, and high contrast while presenting (and as a preview).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase21.zip over it.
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
git add -A src/slides tests/slides-access.spec.js SLIDES-PHASE21.md deploy-slides-phase21.ps1; Check 'git add'
git commit -m "Slides phase 21: contrast checker, reading order, high contrast"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. In Slides: Deck check, Reading order and High contrast (bottom right), and C while presenting.' -ForegroundColor Green

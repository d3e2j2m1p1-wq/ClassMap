# ClassMap Slides phase 15: questions and reactions from the class (locked through the relay), zoom
# on a spot, rehearse timings, play by itself, and a teleprompter in presenter view.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase15.zip over it.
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
git add -A src/slides privacy/index.html tests/slides-live.spec.js SLIDES-PHASE15.md deploy-slides-phase15.ps1; Check 'git add'
git commit -m "Slides phase 15: class questions and reactions, zoom, rehearse timings, play by itself, teleprompter"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Present, then press Q for questions and reactions.' -ForegroundColor Green

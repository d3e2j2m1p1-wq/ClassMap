# ClassMap Slides phase 20: a video editor with a timeline (split, delete, trim, move, join, speed,
# mute, words over a clip), for videos on slides and for recordings. Made in the browser, never uploaded.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase20.zip over it.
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
git add -A src/slides tests/slides-videoedit.spec.js SLIDES-PHASE20.md deploy-slides-phase20.ps1; Check 'git add'
git commit -m "Slides phase 20: video editor with a timeline for videos and recordings"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. In Slides: pick a video on a slide, then Edit. Or Record yourself presenting, then Edit.' -ForegroundColor Green

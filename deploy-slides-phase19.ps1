# ClassMap Slides phase 19: Edit together. Teachers edit one deck at the same time, live, through
# ClassMap's relay, locked end to end with a key that stays in the link (Yjs, MIT licence).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-phase19.zip over it.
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
git add -A src/slides privacy/index.html package.json package-lock.json tests/slides-together.spec.js SLIDES-PHASE19.md deploy-slides-phase19.ps1; Check 'git add'
git commit -m "Slides phase 19: Edit together, live co-editing through the relay, locked end to end"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. In Slides: Share > Edit together, then send the link to another teacher.' -ForegroundColor Green

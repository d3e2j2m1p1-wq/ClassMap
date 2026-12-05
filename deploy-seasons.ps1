# ClassMap seasons: the home page dresses up in October (witch costume, pumpkin, bats, candy, a web)
# and December (holiday sweater, a big tree, snowman, presents, candy canes, falling snow), by the date
# on the visitor's own device. Make it yours has a Seasonal looks switch. Preview: /?season=october
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-seasons.zip over it.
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
git add -A index.html src/site/home.css src/site/home.js src/site/shell.js src/site/strings.js public/art/season tests/home.spec.js SEASONS.md deploy-seasons.ps1; Check 'git add'
git commit -m "Home page seasons: October and December looks by the visitor's date, with a Seasonal looks switch"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. See it now: classmap.dev (December), or classmap.dev/?season=october' -ForegroundColor Green

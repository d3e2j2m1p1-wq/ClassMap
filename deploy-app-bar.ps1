# ClassMap: one app bar for Seating charts, Slides, Library and Pixel (the apps, the language switch,
# the account), phone overlaps fixed, wording for anyone, and the site checkup tool.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-app-bar.zip over it.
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
git add -A src/site/appbar.js src/site/appbar.css app/index.html src/main.js slides/index.html src/slides/main.js pixel/index.html src/pixel/main.js src/collection/components/layout/AppShell.tsx src/ai/assistant.js src/styles/mobile.css src/ai/help.js src/landing/charts.js src/i18n/es.js index.html apps/index.html src/site/strings.js library/index.html tests/appbar.spec.js tests/account.spec.js tests/seating-refresh.spec.js tests/spanish.spec.js src/collection/manga/MangaReader.tsx tools/checkup.mjs APP-BAR.md deploy-app-bar.ps1; Check 'git add'
git commit -m "One app bar for every app, phone overlap fixes, wording for anyone, site checkup tool"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Open classmap.dev/app/, /slides/, /library/ and /pixel/ to see the shared bar.' -ForegroundColor Green

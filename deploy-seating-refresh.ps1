# ClassMap Seating refresh (push 3): the header like Slides and Pixel, Send at the top, line icons,
# chart cards with a picture of the room, the Make it yours themes, the backup reminder in the gear menu,
# Save as picture, and the welcome first on phones.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-seating-refresh.zip over it.
# Installs packages, builds, runs every test, and commits and pushes only if they all pass.
# Tests tagged @speed time themselves, so they run on their own after the rest.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests (use it when a fix
# changed only test files, so everything that passed before still passes).
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A app/index.html src/main.js src/ui/icons.js src/ui/themes.js src/styles/refresh.css src/styles/themes.css src/landing/charts.js src/landing/chartPreview.js src/landing/welcome.js src/editor/present.js src/assign/attendanceMode.js src/assign/participationMode.js src/share/shareUI.js src/share/transfer.js src/ai/help.js src/i18n/es.js src/library/es.js src/slides/es.js src/site/strings.js src/site/demos/seating.js src/site/demos/demos.css tests/seating-refresh.spec.js tests/share.spec.js tests/spanish.spec.js tests/app.spec.js tests/pixel-share.spec.js SEATING-REFRESH.md deploy-seating-refresh.ps1; Check 'git add'
git commit -m "Seating refresh: slim header like Slides and Pixel, Send at the top, line icons, chart cards with a picture of the room, Make it yours themes, backup reminder in the gear menu, Save as picture, welcome first on phones"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Open classmap.dev/app/ and try a theme from the gear menu.' -ForegroundColor Green

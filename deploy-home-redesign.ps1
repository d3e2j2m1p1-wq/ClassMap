# ClassMap website - new home page and a new Apps page.
# Home: a glass hero over the teacher, then one panel per app with a frozen copy of the app,
# parallax as you scroll, and "Make it yours" (language, theme, light / dark, motion).
# Apps page (/apps/): every app as a small working copy you can try right on the page.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-home-redesign.zip over it.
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
git add -A index.html apps src/site vite.config.js public/sitemap.xml public/sw.js tests/home.spec.js tests/apps.spec.js tests/site.spec.js tests/library4.spec.js tests/slides-launch.spec.js HOME-REDESIGN.md deploy-home-redesign.ps1; Check 'git add'
git commit -m "Website: new home page (glass hero, one panel per app, parallax, Make it yours with language, themes, light and dark, motion) and a new Apps page where every app can be tried right on the page"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Open classmap.dev, pick a theme in Make it yours, then try the apps at classmap.dev/apps/' -ForegroundColor Green

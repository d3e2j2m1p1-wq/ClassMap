# Pixel retires, step 1: it's no longer listed anywhere, and it says it's leaving, with a button that
# downloads all the art. Builds on commit af98b61.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-pixel-sunset.zip over it. Builds, runs
# every test, and commits and pushes only if they all pass.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests.
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

# the test servers must start fresh (an old one would be reused)
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'vite|wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A PIXEL-SUNSET.md apps/index.html deploy-pixel-sunset.ps1 index.html pixel/index.html public/sitemap.xml src/pixel/es.js src/pixel/gallery.js src/pixel/pixel.css src/site/appbar.js src/site/apps.css src/site/apps.js src/site/catalog.js src/site/grab.js src/site/home.js src/site/strings.js src/slides/editor.js src/slides/export.js src/slides/render.js tests/app.spec.js tests/appbar.spec.js tests/apps.spec.js tests/catalog.spec.js tests/home.spec.js tests/phone-site.spec.js tests/pixel-share.spec.js tests/pixel-sunset.spec.js tests/seating-refresh.spec.js tests/slides-launch.spec.js tests/slides-videoedit.spec.js; Check 'git add'
git commit -m "Pixel retires (step 1): no longer listed on the home page, the Apps page, the apps menu, the sitemap or in search; offered in From ClassMap and Slides only where there is Pixel art; Pixel says it is leaving, with Download all my art"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two.' -ForegroundColor Green

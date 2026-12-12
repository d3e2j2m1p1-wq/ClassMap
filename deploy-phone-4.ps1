# ClassMap on phones, batch 4: the website on phones. Includes everything since 7db9e7d: phone batches
# 1 to 3, the Spanish pages, Pixel in Spanish and the catalog parts.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-phone-4.zip over it. Builds, runs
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
git add -A src/site/catalog.js src/site/grab.js src/site/grab.css src/site/grabpage.js src/site/seatingdraw.js src/slides/parcel.js src/pixel/paint/flat.js src/site/pagetr.js src/pixel/i18n.js src/pixel/es.js src/pixel/ui/dialogs.js src/pixel/ui/library.js src/pixel/pixel.css src/site/appbar.js src/site/appbar.css src/slides/editor.js src/slides/main.js src/slides/insert.js src/slides/classroom.js src/slides/ui.js src/slides/es.js src/slides/slides.css src/pixel/gallery.js src/pixel/main.js src/library/main.js src/library/es.js library/index.html src/collection/main.tsx src/collection/pages/class.tsx src/landing/charts.js src/landing/chartOpen.js src/landing/roster.js app/index.html src/pixel/ui/refs.js src/main.js src/i18n/es.js src/styles/refresh.css privacy/index.html grab/index.html vite.config.js tests/catalog.spec.js tests/pixel-spanish.spec.js CATALOG.md CATALOG-NOTES.md CATALOG-APPS.md PIXEL-SPANISH.md deploy-catalog.ps1 deploy-catalog-notes.ps1 deploy-catalog-apps.ps1 deploy-pixel-spanish.ps1 es guides contact tools/es-pages.mjs tools/es-pages.json src/site/sub.js src/site/site.css public/sitemap.xml src/pixel/paint/editor.js tests/site-es.spec.js tests/terms.spec.js tests/pixel2.spec.js tests/collection2.spec.js tests/library4.spec.js ES-PAGES.md deploy-es-pages.ps1 src/site/phone src/assign/phoneSeats.js src/assign/panel.js src/assign/sidePanel.js src/assign/autoAssign.js src/ui/zoom.js src/ui/icons.js src/styles/mobile.css src/share/shareNudge.js tests/phone-checks.js tests/phone-seating.spec.js tests/mobile.spec.js tests/slides-board.spec.js PHONE-1.md deploy-phone-1.ps1 src/slides/phone.js src/slides/editor.js src/slides/main.js src/slides/slides.css src/slides/es.js src/layout/tableGroups.js tests/phone-slides.spec.js PHONE-2.md deploy-phone-2.ps1 src/collection/components/layout/AppShell.tsx src/collection/es.js src/library/embed.css pixel/index.html src/pixel/ui/phone.js tests/phone-library.spec.js tests/phone-pixel.spec.js tests/pixel6.spec.js PHONE-3.md deploy-phone-3.ps1 index.html src/site/strings.js src/site/shell.js src/site/shell.css src/site/home.js src/site/home.css src/site/apps.js src/site/apps.css tests/apps.spec.js tests/share.spec.js tests/phone-site.spec.js PHONE-4.md deploy-phone-4.ps1; Check 'git add'
git commit -m "ClassMap on phones: Seating, Slides, Library, Pixel and the website (the phone kit, bottom tabs and sheets, seating by tapping), with the Spanish pages, Pixel in Spanish and the shared catalog"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two.' -ForegroundColor Green

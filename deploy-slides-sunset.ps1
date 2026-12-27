# Slides retires, step 1 (like Pixel): it's no longer listed anywhere, nothing sends to it, and it says it's
# leaving, with a button that downloads every deck as a PowerPoint file. And quicker deploys: Pixel's and
# Slides' own tests are skipped unless asked. Builds on cb23ba5 (Notes N8).
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-slides-sunset.zip over it. Builds, runs the
# tests, and commits and pushes only if they all pass.
#   (no switch)  every test except Pixel's and Slides' own (about 360 of 615): roughly half the time of a full run
#   -Full        every test, Pixel's and Slides' too, and the two speed tests (as before, about 15 minutes)
#   -Retry       only the tests that failed last time
param([switch]$Full, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

# the test servers must start fresh (an old one would be reused)
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'vite|wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
if ($Full) { $env:CM_ALL_TESTS = '1' } else { Remove-Item Env:CM_ALL_TESTS -ErrorAction SilentlyContinue }
npm install; Check 'npm install'
npm run build; Check 'the build'
npm run test:unit; Check 'the unit tests'
node tools/es-pages.mjs --check; Check 'the Spanish pages check'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
else {
  npx playwright test --grep-invert "@speed"; Check 'the tests'
  if ($Full) { npx playwright test --grep "@speed" --workers=1; Check 'the speed tests' }
}
Remove-Item Env:CM_ALL_TESTS -ErrorAction SilentlyContinue
git add -A SLIDES-SUNSET.md deploy-slides-sunset.ps1 README.md playwright.config.js index.html apps/index.html slides/index.html public/sitemap.xml guides es tools/es-pages.mjs tools/es-pages.json src/site src/slides/gallery.js src/slides/slides.css src/slides/es.js src/notes src/library/main.js src/landing/charts.js src/landing/phoneHome.js src/ui/icons.js src/i18n/es.js src/pixel/gallery.js tests; Check 'git add'
git commit -m "Slides retires (step 1): no longer listed on the home page, the Apps page, the apps menu, the guides, the sitemap or in search; nothing sends to it any more (Seating, Notes, Library, Pixel), and From ClassMap offers it only where there are decks; Slides says it is leaving, with Download all my decks (PowerPoint files in a zip). Deploys skip Pixel's and Slides' own tests unless -Full."; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two.' -ForegroundColor Green

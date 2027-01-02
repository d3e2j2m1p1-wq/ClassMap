# A page built for "seating chart maker" searches (/seating-chart-maker/ and the Spanish one), with the home
# page, the footers, the app page and the sitemap pointing to it. Builds on 288d477.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-seating-search.zip over it. Builds, runs the
# tests, and commits and pushes only if they all pass. Then do the Search Console steps in SEARCH-SEATING.md.
#   (no switch)  every test except Pixel's and Slides' own
#   -Full        every test, Pixel's and Slides' too, and the two speed tests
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
git add -A SEARCH-SEATING.md deploy-search-seating.ps1 seating-chart-maker index.html app/index.html vite.config.js public/sitemap.xml public/art/seating-chart-maker.webp guides privacy contact es tools/es-pages.mjs tools/es-pages.json src/site/site.css src/site/strings.js src/i18n/es.js tests; Check 'git add'
git commit -m "A seating chart maker page for search (/seating-chart-maker/ and /es/creador-de-mapas-de-asientos/): how it works, what it does, questions, a picture of the app; the home page title leads with Free Seating Chart Maker, and the home page, every footer and the sitemap point to it; the app page has one real heading."; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Next: Search Console (SEARCH-SEATING.md, "What only you can do").' -ForegroundColor Green

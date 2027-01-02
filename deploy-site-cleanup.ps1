# Site cleanup after Slides and Pixel retired: home panels numbered 01 to 04, the footers name the three apps,
# and the privacy policy keeps Slides in one section near the end (no Send to Slides, no Pixel). Builds on 7b3409d.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-site-cleanup.zip over it. Builds, runs the
# tests, and commits and pushes only if they all pass.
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
git add -A SITE-CLEANUP.md deploy-site-cleanup.ps1 index.html apps/index.html privacy es tools/es-pages.json src/site/strings.js public/sw.js public/sitemap.xml tests/site-cleanup.spec.js tests/phone-site.spec.js; Check 'git add'
git commit -m "Site cleanup after Slides and Pixel retired: the home page's panels are numbered 01 to 04; the footers name the three apps; the privacy policy keeps Slides in one section near the end, with no Send to Slides and no Pixel (dated January 1, 2027); a steadier phone home test."; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two.' -ForegroundColor Green

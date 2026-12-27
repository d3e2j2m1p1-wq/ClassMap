# The Notes demo on the home and Apps pages shows ClassMap Notes as it is now (cards, the typing bar, a page,
# a list, a live board), and the scrollbars fit the site (none in panels and demos, a slim themed one on the page).
# Builds on 644a5ef. Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-notes-demo.zip over it.
# Builds, runs the tests, and commits and pushes only if they all pass.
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
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
else {
  npx playwright test --grep-invert "@speed"; Check 'the tests'
  if ($Full) { npx playwright test --grep "@speed" --workers=1; Check 'the speed tests' }
}
Remove-Item Env:CM_ALL_TESTS -ErrorAction SilentlyContinue
git add -A NOTES-DEMO.md deploy-notes-demo.ps1 src/site/demos/notes.js src/site/demos/demos.css src/site/shell.css src/site/site.css tests/apps.spec.js tests/home.spec.js tests/phone-home.spec.js; Check 'git add'
git commit -m "The Notes demo on the home and Apps pages shows ClassMap Notes as it is now: cards, the typing bar, a page with its checklist and / menu, a list to cross off, and a board with sticky notes, a pen and Live. Scrollbars fit the site: none in panels and demos, a slim one in the theme colour on the page."; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two.' -ForegroundColor Green

# ClassMap: "What do you call them?" - your own words for lists and people (List/Class/Team/Group or your
# own; People/Students/Players/Members or your own), in Seating charts, Library and the homepage demo.
# Run from C:\Users\D3E2J\ClassMap-repo after unzipping classmap-words.zip over it.
# Builds, runs every test, and commits and pushes only if they all pass.
# -SpeedOnly: skip the main run and only run the @speed tests.
# -Retry: run again only the tests that failed last time, then the @speed tests.
param([switch]$SpeedOnly, [switch]$Retry)
function Check($what) { if ($LASTEXITCODE -ne 0) { Write-Host "Stopped: $what failed. Nothing was committed." -ForegroundColor Red; exit 1 } }

# the test servers must start fresh, with the test words (an old one would be reused)
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'vite|wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
npm install; Check 'npm install'
npm run build; Check 'the build'
if ($Retry) { npx playwright test --last-failed --pass-with-no-tests; Check 'the tests that failed last time' }
elseif (-not $SpeedOnly) { npx playwright test --grep-invert "@speed"; Check 'the tests' }
npx playwright test --grep "@speed" --workers=1; Check 'the speed tests'
git add -A src/site/terms.js src/site/termspicker.js src/site/termspicker.css src/i18n/i18n.js src/i18n/es.js src/library/i18n.js src/main.js app/index.html src/site/shell.js src/site/demos/seating.js src/share/shareUI.js src/tools/tools.js playwright.config.js tests/terms.spec.js tests/spanish.spec.js tests/share.spec.js WORDS.md deploy-words.ps1; Check 'git add'
git commit -m "What do you call them: your own words for lists and people, in Seating, Library and the homepage"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. On classmap.dev, Make it yours (or the gear menu in Seating) has "What do you call them?".' -ForegroundColor Green

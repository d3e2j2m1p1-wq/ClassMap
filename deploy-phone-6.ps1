# ClassMap on phones, batch 6: the apps menu and Seating's settings menu fit on a phone, one at a time.
# Builds on batch 5 (commit fc071c5). Run from C:\Users\D3E2J\ClassMap-repo after unzipping
# classmap-phone-6.zip over it. Builds, runs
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
git add -A src/site/appbar.js src/site/appbar.css src/landing/homeMore.js src/styles/mobile.css tests/phone-menus.spec.js src/main.js tests/boot.spec.js tests/slides-live.spec.js PHONE-6.md deploy-phone-6.ps1; Check 'git add'
git commit -m "Phones: the apps menu and the settings menu come up from the bottom, full width, above the tab bar; only one menu open at a time. Seating takes down its didn't-start screen if it starts late"; Check 'git commit'
git push; Check 'git push'
Write-Host 'Pushed. Cloudflare builds the site from main in a minute or two.' -ForegroundColor Green
